# 📖 SQL Notebook Data Profiler & Chart Cells Wiki

> [!IMPORTANT]
> **LOCAL DEVELOPMENT USE ONLY:** This file is excluded from public Git tracking (via `.gitignore`) and must not be committed to GitHub or disclosed publicly. Keep it secure and local.

Welcome to the **SQL Notebook Developer & User Wiki**! This documentation serves as a comprehensive reference guide for the data visualization and analysis pipelines. It details the end-to-end architecture, database-native algorithms, interactive frontend layouts, manual/automatic refresh synchronization, and real-time data grid highlighting.

---

## 🗺️ System Architecture

The following diagram illustrates how raw SQL queries are visualized and profiled, showing how statistics are computed database-natively, how charts aggregate data, and how the refresh states flow.

```mermaid
graph TD
    A["User SQL Input Cell"] --> B["Backend Database Execution (/api/execute)"]
    B -->|Check Column Datatypes| C["Profiler Engine (PostgreSQL-Native)"]
    B -->|Chart Settings Config| D["Chart Aggregator Engine"]
    
    C -->|Generate Stats & Histograms| E["SummaryCell.tsx (Profiler View)"]
    D -->|Generate Series & Groups| F["ChartCell.tsx (ECharts Builder)"]
    
    E -->|Mean & StdDev| G["Table Grid Cell Highlighter"]
    G -->|Interactive Overlays| H["Outliers & Nulls Highlight Toggles"]
    
    E -->|Manual/Auto Triggers| I["Profiler Refresh State Machine"]
    F -->|Manual/Auto Triggers| J["Chart Refresh State Machine"]
```

---

## ⚙️ Backend Profiling Engine

The backend profiler computes statistical summaries **entirely inside PostgreSQL** instead of pulling raw rows into Node.js memory. This guarantees high performance and scalability. The SQL compilation is handled by the `ProfilerQueryBuilder` in `backend/src/engines/profiler-query.ts`.

### 1. Base Structure (CTEs & Duplicate Evaluation)
The profiler wraps the original SQL statement inside a Common Table Expression (CTE) named `_sqlnb_base`.

- **Global Row Count**: `COUNT(*)` counts the base dataset observations.
- **Global Duplicates**:
  ```sql
  (SELECT COUNT(*) - COUNT(DISTINCT base_row::text) FROM _sqlnb_base base_row) AS "_sqlnb_duplicate_rows"
  ```
  *Note: Casting the row to `text` creates a string representation of the entire record, which enables accurate distinct testing across all columns simultaneously.*

---

### 2. Variable Profiling Strategies

For each column, the builder determines its type (Numeric, String, or Date) and appends specialized subqueries:

#### A. Numeric Strategy (`NumericProfileStrategy`)
Calculates standard descriptive stats, percentiles, and a 10-bin histogram. To protect calculations, it casts non-numeric text columns safely via a regex pattern check:
`numExpr` = `CASE WHEN val::text ~ '^[-+]?[0-9]*\.?([0-9]+)?([eE][-+]?[0-9]+)?$' AND val::text != '' AND val::text != '.' THEN val::numeric ELSE NULL END`

##### Stats Calculations:
| Metric | SQL / Formula | Explanation |
| :--- | :--- | :--- |
| **Count** | `COUNT(numExpr)` | Ignores null values. |
| **Min / Max** | `MIN(numExpr)`, `MAX(numExpr)` | Boundaries. |
| **Mean** | `AVG(numExpr)` | Sample arithmetic mean ($\mu$). |
| **Sum** | `SUM(numExpr)` | Total sum. |
| **Std Dev** | `STDDEV(numExpr)` | Sample standard deviation ($\sigma$). |
| **Variance** | `VARIANCE(numExpr)` | Sample variance ($\sigma^2$). |
| **Zeros** | `SUM(CASE WHEN numExpr = 0 THEN 1 ELSE 0 END)` | Zero-value observation frequency. |
| **Percentiles** | `PERCENTILE_CONT(p) WITHIN GROUP (ORDER BY numExpr)` | Interpolates exact quantiles (25th, 50th, 75th). |

##### 10-Bin PostgreSQL Histogram Subquery:
To avoid fetching raw arrays of numbers, the engine partitions numeric columns into 10 buckets using `width_bucket` and aggregates them into a JSON array:
```sql
(
    SELECT json_agg(json_build_object('bin', bin, 'min_val', min_val, 'max_val', max_val, 'count', count))
    FROM (
        SELECT 
            (CASE WHEN stats.mn = stats.mx THEN 1 ELSE width_bucket(numExpr, stats.mn, stats.mx, 10) END) AS bin,
            MIN(numExpr) AS min_val,
            MAX(numExpr) AS max_val,
            COUNT(*) AS count
        FROM _sqlnb_base,
        (SELECT MIN(numExpr) AS mn, MAX(numExpr) AS mx FROM _sqlnb_base) stats
        WHERE numExpr IS NOT NULL AND stats.mn IS NOT NULL AND stats.mx IS NOT NULL
        GROUP BY bin
        ORDER BY bin
    ) t
) AS "column__histogram"
```
> [!NOTE]
> If `min = max` (a constant dataset), `width_bucket` would fail or error. The `CASE WHEN stats.mn = stats.mx THEN 1` branch safely resolves this by grouping all points into a single bin.

---

#### B. String/Categorical Strategy (`StringProfileStrategy`)
Generates frequency tables for distinct strings.

##### Top-5 Distribution Subquery:
Returns the most frequent 5 values along with their count, aggregated into a JSON structure:
```sql
(
    SELECT json_agg(json_build_object('val', val, 'freq', freq))
    FROM (
        SELECT column AS val, COUNT(*) AS freq
        FROM _sqlnb_base
        WHERE column IS NOT NULL
        GROUP BY column
        ORDER BY freq DESC, val ASC
        LIMIT 5
    ) t
) AS "column__value_counts"
```
##### Most Frequent (Top 1) CTE:
We create a separate CTE for each string column to extract the single most frequent value and join it back to the primary row:
```sql
_sqlnb_top_N AS (
  SELECT column AS val, COUNT(*) AS freq
  FROM _sqlnb_base
  WHERE column IS NOT NULL
  GROUP BY column
  ORDER BY freq DESC, val ASC
  LIMIT 1
)
```

---

#### C. Date Strategy (`DateProfileStrategy`)
Retrieves date boundaries:
- **Count**: `COUNT(date_column)`
- **Earliest**: `MIN(date_column)`
- **Latest**: `MAX(date_column)`

---

### 3. Example Profiler Output JSON
Below is a mock representation of the JSON returned by the Hono API for a dataset containing an `age` column (numeric) and a `city` column (string):

```json
{
  "rowCount": 1,
  "rows": [
    {
      "_sqlnb_total_rows": "1000",
      "_sqlnb_duplicate_rows": "5",
      
      "age__distinct": "42",
      "age__nulls": "8",
      "age__count": "992",
      "age__min": "18",
      "age__max": "85",
      "age__mean": "43.25",
      "age__sum": "42904",
      "age__stddev": "15.42",
      "age__variance": "237.78",
      "age__zeros": "0",
      "age__p25": "30",
      "age__p50": "42",
      "age__p75": "56",
      "age__histogram": [
        { "bin": 1, "min_val": 18, "max_val": 24, "count": 120 },
        { "bin": 2, "min_val": 25, "max_val": 31, "count": 210 },
        { "bin": 3, "min_val": 32, "max_val": 38, "count": 180 },
        { "bin": 4, "min_val": 39, "max_val": 45, "count": 140 },
        { "bin": 5, "min_val": 46, "max_val": 52, "count": 90 },
        { "bin": 6, "min_val": 53, "max_val": 59, "count": 80 },
        { "bin": 7, "min_val": 60, "max_val": 66, "count": 70 },
        { "bin": 8, "min_val": 67, "max_val": 73, "count": 50 },
        { "bin": 9, "min_val": 74, "max_val": 80, "count": 30 },
        { "bin": 10, "min_val": 81, "max_val": 85, "count": 22 }
      ],

      "city__distinct": "8",
      "city__nulls": "0",
      "city__count": "1000",
      "city__top": "New York",
      "city__top_freq": "450",
      "city__value_counts": [
        { "val": "New York", "freq": 450 },
        { "val": "London", "freq": 250 },
        { "val": "Paris", "freq": 150 },
        { "val": "Tokyo", "freq": 100 },
        { "val": "Berlin", "freq": 50 }
      ]
    }
  ],
  "fields": [
    { "name": "_sqlnb_total_rows" },
    { "name": "_sqlnb_duplicate_rows" },
    { "name": "age__distinct" },
    { "name": "age__nulls" }
  ],
  "command": "SELECT",
  "elapsedMs": 42
}
```

---

## 📊 Chart Aggregator Engine

Chart cell data is fetched using specific field configurations from `<ChartBuilder>` to compute client/server aggregated values.

### 1. Example Chart API Request Payload
```json
{
  "datasetKey": "table_1",
  "xCol": "city",
  "yCol": "sales",
  "aggFn": "sum",
  "colorCol": "category"
}
```

### 2. Example Chart Response JSON
```json
{
  "rows": [
    { "city": "New York", "category": "Electronics", "_sqlnb_agg_value": 45000 },
    { "city": "New York", "category": "Furniture", "_sqlnb_agg_value": 32000 },
    { "city": "London", "category": "Electronics", "_sqlnb_agg_value": 29000 },
    { "city": "London", "category": "Furniture", "_sqlnb_agg_value": 15000 }
  ],
  "fields": [
    { "name": "city" },
    { "name": "category" },
    { "name": "_sqlnb_agg_value" }
  ],
  "elapsedMs": 15
}
```

---

## 🔄 Sync & Refresh Pipelines

Both the **Data Profiler (`SummaryCell.tsx`)** and the **Chart (`ChartCell.tsx`)** support automated and manual refresh routines to guarantee details never fall out of sync with database writes.

### 1. Profiler Synchronization Life Cycle

#### A. Automatic Output-Sync (State Sync):
We track the SQL execution output reference (`sourceCell?._outputData`). If the user re-runs the source SQL cell, the profile statistics automatically invalidate and recalculate:
```typescript
const [prevSourceOutput, setPrevSourceOutput] = useState<unknown>(null);

if (sourceCell?._outputData !== prevSourceOutput) {
  setPrevSourceOutput(sourceCell?._outputData);
  setProfileData(null); // Triggers useEffect to run runProfile()
}
```

#### B. Manual Refresh Button:
Added a premium action button to the bottom of the "Profile Settings" config panel:
```tsx
<button 
  className="btn-action" 
  onClick={runProfile}
  disabled={loading || !sourceCell}
  style={{ 
    display: 'flex', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: '8px', 
    width: '100%', 
    marginTop: '16px' 
  }}
>
  {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
  Refresh Profile
</button>
```

---

### 2. Chart Synchronization Life Cycle

#### A. Automatic Config-Sync:
Whenever any dependency in the Chart settings panel is modified, or if `sourceCell?._outputData` is updated, the Chart re-queries the aggregation endpoint.

#### B. Manual Refresh Button:
To support manual reloads (e.g. for long-running aggregations or connection shifts), we introduced a `refreshTrigger` state in `ChartCell.tsx` and wired it into the layout dependencies.

##### ChartCell State & useEffect:
```typescript
const [refreshTrigger, setRefreshTrigger] = useState(0);

useEffect(() => {
  if (!ds || !state.x || !state.y) return;
  if (!sourceCell?._outputData || sourceCell._outputData.error) return;

  const fetchData = async () => {
    setLoading(true);
    try {
      // API call to Chart Aggregator...
    } finally {
      setLoading(false);
    }
  };

  fetchData();
}, [ds, state.x, state.y, state.agg, state.color, sourceCell?._outputData, refreshTrigger]);
```

##### ChartBuilder Refresh Button:
Placed in the "Chart Settings" panel, this button increments the trigger:
```tsx
{onRefresh && (
  <button 
    className="btn-action" 
    onClick={onRefresh}
    disabled={loading || !config.ds || !config.x || !config.y}
    style={{ 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center', 
      gap: '8px', 
      width: '100%', 
      marginTop: '16px', 
      padding: '8px 12px' 
    }}
  >
    {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
    Refresh Chart
  </button>
)}
```

---

## ⚡ Interactive Data Grid Highlights

When a dataset is profiled, its statistical metadata (specifically **mean** and **standard deviation**) is cached in context. Toggles in the table toolbar of `frontend/src/components/outputs/table/TableContainer.tsx` allow users to apply highlights directly to cells in the scrollable grid:

```typescript
// Evaluates formatting for a specific cell value
export function getCellHighlightStyle(
  val: string | null,
  colName: string,
  colType: string,
  stats: Record<string, any> | null,
  highlightNulls: boolean,
  highlightOutliers: boolean
): React.CSSProperties {
  const styles: React.CSSProperties = {};

  // 1. Highlight Nulls (Soft Red)
  if (highlightNulls && (val === null || val === 'NULL' || val === '')) {
    styles.background = 'rgba(239, 68, 68, 0.25)'; // tailwind red-500 @ 25% opacity
    styles.color = '#f87171'; // red-400 text
    return styles;
  }

  // 2. Highlight Outliers via Three-Sigma rule (Soft Orange)
  if (highlightOutliers && val !== null && colType === 'numeric' && stats) {
    const num = Number(val);
    if (!isNaN(num)) {
      const mean = stats[`${colName}__mean`];
      const stddev = stats[`${colName}__stddev`];
      
      if (mean !== undefined && stddev !== undefined && stddev > 0) {
        // Outlier condition: |x - mean| > 3 * stddev
        if (Math.abs(num - mean) > 3 * stddev) {
          styles.background = 'rgba(245, 158, 11, 0.25)'; // tailwind orange-500 @ 25% opacity
          styles.color = '#fbbf24'; // amber-400 text
          styles.fontWeight = 'bold';
        }
      }
    }
  }

  return styles;
}
```

---

## 📝 Developer Reference

### Core Files
- **Backend Query Compiler**: `backend/src/engines/profiler-query.ts` (translates schemas to PostgreSQL aggregation structures).
- **Profiler Cell**: `frontend/src/components/cells/SummaryCell.tsx` (controls summary cell settings dropdown and manual/auto-refresh states).
- **Chart Cell**: `frontend/src/components/cells/ChartCell.tsx` (controls chart cell parameters, manages the `refreshTrigger` reload states).
- **Chart Renderer**: `frontend/src/components/outputs/ChartBuilder.tsx` (builds Apache ECharts options, binds data series, and exposes the manual Refresh Chart button).
- **Profiler View**: `frontend/src/components/outputs/ProfilerView.tsx` (renders widescreen statistical cards, interactive SVG histograms, and collapsible warnings sidebar).
- **Data Table Highlighter**: `frontend/src/components/outputs/table/TableContainer.tsx` (handles highlight toggles, evaluates cell bounds for 3-sigma outliers).
