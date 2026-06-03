import { cleanTrailingSemicolons } from '../utils/sql-utils';

export interface ProfileQueryStrategy {
    type: string;
    getSelects(col: string, qCol: string): string[];
    getCTEs?(col: string, qCol: string, cteAlias: string): { cte: string, joinSelects: string[] } | null;
}

export const NumericProfileStrategy: ProfileQueryStrategy = {
    type: 'numeric',
    getSelects: (col, qCol) => {
        const numExpr = `CASE WHEN ${qCol}::text ~ '^[-+]?[0-9]*[.]?([0-9]+)?([eE][-+]?[0-9]+)?$' AND ${qCol}::text != '' AND ${qCol}::text != '.' THEN ${qCol}::numeric ELSE NULL END`;
        
        const histogramSubquery = `(
            SELECT json_agg(json_build_object('bin', bin, 'min_val', min_val, 'max_val', max_val, 'count', count))
            FROM (
                SELECT 
                    (CASE WHEN stats.mn = stats.mx THEN 1 ELSE width_bucket(${numExpr}, stats.mn, stats.mx, 10) END) AS bin,
                    MIN(${numExpr}) AS min_val,
                    MAX(${numExpr}) AS max_val,
                    COUNT(*) AS count
                FROM _sqlnb_base,
                (SELECT MIN(${numExpr}) AS mn, MAX(${numExpr}) AS mx FROM _sqlnb_base) stats
                WHERE ${numExpr} IS NOT NULL AND stats.mn IS NOT NULL AND stats.mx IS NOT NULL
                GROUP BY bin
                ORDER BY bin
            ) t
        ) AS "${col}__histogram"`;

        return [
            `COUNT(${numExpr}) AS "${col}__count"`,
            `MIN(${numExpr}) AS "${col}__min"`,
            `MAX(${numExpr}) AS "${col}__max"`,
            `AVG(${numExpr}) AS "${col}__mean"`,
            `SUM(${numExpr}) AS "${col}__sum"`,
            `STDDEV(${numExpr}) AS "${col}__stddev"`,
            `VARIANCE(${numExpr}) AS "${col}__variance"`,
            `SUM(CASE WHEN ${numExpr} = 0 THEN 1 ELSE 0 END) AS "${col}__zeros"`,
            `PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY ${numExpr}) AS "${col}__p25"`,
            `PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY ${numExpr}) AS "${col}__p50"`,
            `PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY ${numExpr}) AS "${col}__p75"`,
            histogramSubquery
        ];
    }
};

export const DateProfileStrategy: ProfileQueryStrategy = {
    type: 'date',
    getSelects: (col, qCol) => [
        `COUNT(${qCol}) AS "${col}__count"`,
        `MIN(${qCol}) AS "${col}__min"`,
        `MAX(${qCol}) AS "${col}__max"`
    ]
};

export const StringProfileStrategy: ProfileQueryStrategy = {
    type: 'string',
    getSelects: (col, qCol) => {
        const top5Subquery = `(
            SELECT json_agg(json_build_object('val', val, 'freq', freq))
            FROM (
                SELECT ${qCol} AS val, COUNT(*) AS freq
                FROM _sqlnb_base
                WHERE ${qCol} IS NOT NULL
                GROUP BY ${qCol}
                ORDER BY freq DESC, val ASC
                LIMIT 5
            ) t
        ) AS "${col}__value_counts"`;

        return [
            `COUNT(${qCol}) AS "${col}__count"`,
            top5Subquery
        ];
    },
    getCTEs: (col, qCol, cteAlias) => {
        return {
            cte: `${cteAlias} AS (\n  SELECT ${qCol} AS val, COUNT(*) AS freq\n  FROM _sqlnb_base\n  WHERE ${qCol} IS NOT NULL\n  GROUP BY ${qCol}\n  ORDER BY freq DESC, val ASC\n  LIMIT 1\n)`,
            joinSelects: [
                `${cteAlias}.val AS "${col}__top"`,
                `${cteAlias}.freq AS "${col}__top_freq"`
            ]
        };
    }
};

export class ProfilerQueryBuilder {
    private strategies: Map<string, ProfileQueryStrategy> = new Map();

    constructor() {
        this.registerStrategy(NumericProfileStrategy);
        this.registerStrategy(DateProfileStrategy);
        this.registerStrategy(StringProfileStrategy);
    }

    public registerStrategy(strategy: ProfileQueryStrategy) {
        this.strategies.set(strategy.type, strategy);
    }

    public buildQuery(
        originalQuery: string,
        columnTypes: Record<string, string>,
        profileColumn?: string
    ): string {
        const cleanOriginal = cleanTrailingSemicolons(originalQuery);
        
        const selects: string[] = [
            `COUNT(*) AS "_sqlnb_total_rows"`,
            profileColumn 
                ? `0 AS "_sqlnb_duplicate_rows"`
                : `(SELECT COUNT(*) - COUNT(DISTINCT base_row::text) FROM _sqlnb_base base_row) AS "_sqlnb_duplicate_rows"`
        ];
        const topCTEs: string[] = [];
        const topJoinSelects: string[] = [];
        let cteIndex = 0;

        for (const [col, type] of Object.entries(columnTypes)) {
            if (profileColumn && col !== profileColumn) continue;

            // Escape double quotes in column names to prevent SQL injection/breakage
            const safeCol = col.replace(/"/g, '""');
            const qCol = `"${safeCol}"`;
            
            // Common selects for all types
            selects.push(`COUNT(DISTINCT ${qCol}) AS "${safeCol}__distinct"`);
            selects.push(`SUM(CASE WHEN ${qCol} IS NULL THEN 1 ELSE 0 END) AS "${safeCol}__nulls"`);

            const strategy = this.strategies.get(type) || this.strategies.get('string')!;
            
            selects.push(...strategy.getSelects(safeCol, qCol));

            if (strategy.getCTEs) {
                const cteAlias = `_sqlnb_top_${cteIndex++}`;
                const cteData = strategy.getCTEs(safeCol, qCol, cteAlias);
                if (cteData) {
                    topCTEs.push(cteData.cte);
                    topJoinSelects.push(...cteData.joinSelects);
                }
            }
        }

        let query = `WITH _sqlnb_base AS (\n${cleanOriginal}\n),\n`;
        query += `_sqlnb_main AS (\n  SELECT \n    ${selects.join(', \n    ')} \n  FROM _sqlnb_base\n)`;
        
        if (topCTEs.length > 0) {
            query += `,\n${topCTEs.join(',\n')}`;
        }
        
        query += `\nSELECT _sqlnb_main.*`;
        if (topJoinSelects.length > 0) {
            query += `, ${topJoinSelects.join(', ')}`;
        }
        query += `\nFROM _sqlnb_main`;
        
        for (let i = 0; i < cteIndex; i++) {
            query += `\nLEFT JOIN _sqlnb_top_${i} ON TRUE`;
        }

        return query;
    }
}

export const defaultProfilerQueryBuilder = new ProfilerQueryBuilder();

