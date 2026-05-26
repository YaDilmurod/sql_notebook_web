import React, { useState, useEffect } from 'react';
import type { CellData } from '../../types';
import ChartBuilder from '../outputs/ChartBuilder';
import { apiClient } from '../../api/client';
import type { ExecuteResult } from '../../api/client';

interface ChartCellProps {
  cell: CellData;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  cells: CellData[];
  idx: number;
}

interface ChartConfig {
  ds?: string;
  x?: string;
  y?: string;
  agg?: string;
  color?: string;
}

const ChartCell: React.FC<ChartCellProps> = ({ cell, updateCell, cells, idx }) => {
  // Try to parse the cell content to find the selected data source (ds)
  let ds = '';
  let state: ChartConfig = {};
  try {
    state = JSON.parse(cell.content || '{}');
    if (state.ds) ds = state.ds;
  } catch {
    // ignore
  }

  const availableDs = cells.filter(c => c.type === 'sql').map(c => c.name || `table_${cells.indexOf(c)}`);
  if (!ds || !availableDs.includes(ds)) {
    const beforeCells = cells.slice(0, idx).reverse().filter(c => c.type === 'sql');
    if (beforeCells.length > 0) {
      ds = beforeCells[0].name || `table_${cells.indexOf(beforeCells[0])}`;
    } else if (availableDs.length > 0) {
      ds = availableDs[0];
    }
  }

  // Find the selected data source's output data
  const sourceCell = cells.find(c => c.type === 'sql' && (c.name || `table_${cells.indexOf(c)}`) === ds);
  const sourceFields = sourceCell?._outputData?.fields;

  // Local state for querying the aggregated data
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartData, setChartData] = useState<ExecuteResult | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Update config when the dropdowns change
  const handleUpdateState = React.useCallback((newState: ChartConfig) => {
    updateCell(cell.id, c => ({ ...c, content: JSON.stringify(newState) }));
  }, [cell.id, updateCell]);

  const handleRefresh = React.useCallback(() => {
    setRefreshTrigger(prev => prev + 1);
  }, []);

  const currentInputs = {
    ds,
    x: state.x || '',
    y: state.y || '',
    agg: state.agg || '',
    color: state.color || '',
    sourceOutput: sourceCell?._outputData
  };

  const [prevInputs, setPrevInputs] = useState<typeof currentInputs | null>(null);

  const inputsChanged = !prevInputs ||
    prevInputs.ds !== currentInputs.ds ||
    prevInputs.x !== currentInputs.x ||
    prevInputs.y !== currentInputs.y ||
    prevInputs.agg !== currentInputs.agg ||
    prevInputs.color !== currentInputs.color ||
    prevInputs.sourceOutput !== currentInputs.sourceOutput;

  if (inputsChanged) {
    setPrevInputs(currentInputs);
    if (!currentInputs.ds || !currentInputs.x || !currentInputs.y) {
      setChartData(null);
      setError(null);
    } else if (!currentInputs.sourceOutput || currentInputs.sourceOutput.error) {
      setChartData(null);
      setError(currentInputs.sourceOutput?.error || 'Run the source SQL cell first.');
    }
  }

  useEffect(() => {
    if (!ds || !state.x || !state.y) {
      return;
    }

    // Check if the sourceCell actually has output data (if they haven't run it yet, or it's empty)
    if (!sourceCell?._outputData || sourceCell._outputData.error) {
      return;
    }

    let isMounted = true;
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const payload = {
          datasetKey: ds,
          xCol: state.x!,
          yCol: state.y!,
          aggFn: state.agg || 'none',
          colorCol: state.color || undefined,
        };
        const res = await apiClient.chartAggregate(payload);
        if (!isMounted) return;
        
        if (res.error) {
          setError(res.error);
          setChartData(null);
        } else {
          setChartData({
            rows: res.rows || [],
            fields: res.fields || [],
            rowCount: res.rows?.length || 0,
            command: 'SELECT',
            elapsedMs: res.elapsedMs || 0,
            hasMore: false,
            maxRows: 5000,
          });
        }
      } catch (err: unknown) {
        if (!isMounted) return;
        const msg = err instanceof Error ? err.message : 'An error occurred while fetching chart data.';
        setError(msg);
        setChartData(null);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      isMounted = false;
    };
  }, [ds, state.x, state.y, state.agg, state.color, sourceCell?._outputData, refreshTrigger]);

  return (
    <div>
      <ChartBuilder 
        idx={idx} 
        data={chartData || undefined} 
        sourceFields={sourceFields}
        loading={loading}
        error={error}
        initialConfig={{ ...state, ds }} 
        onConfigChange={handleUpdateState} 
        availableDataSources={availableDs}
        onRefresh={handleRefresh}
      />
    </div>
  );
};

export default React.memo(ChartCell);
