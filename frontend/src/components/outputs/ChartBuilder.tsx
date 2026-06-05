import React, { useEffect, useRef, useMemo } from 'react';
import * as echarts from 'echarts';
import type { ExecuteResult } from '../../api/client';
import { formatCompactNumber } from '../ui-utils';
import Dropdown from '../ui/Dropdown';
import { Loader2, RefreshCw } from 'lucide-react';

interface ChartConfig {
  type: string;
  x: string;
  y: string;
  color?: string;
  agg: string;
  sortBy?: string;
  sortOrder?: string;
  ds?: string;
  [key: string]: unknown;
}

interface ChartBuilderProps {
  idx: number;
  data?: ExecuteResult;
  initialConfig?: Partial<ChartConfig>;
  onConfigChange?: (config: ChartConfig) => void;
  availableDataSources?: string[];
  // Available tables/result sets for the dropdown
  availableDataSets?: { name: string; columns: string[] }[];
  sourceFields?: { name: string }[];
  loading?: boolean;
  error?: string | null;
  onRefresh?: () => void;
}

const ChartBuilder: React.FC<ChartBuilderProps> = ({ 
  data, 
  initialConfig, 
  onConfigChange, 
  availableDataSources = [],
  sourceFields,
  loading = false,
  error = null,
  idx,
  onRefresh
}) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  
  const config = useMemo<ChartConfig>(() => ({
    type: 'bar',
    x: '',
    y: '',
    color: '',
    agg: 'sum',
    sortBy: 'default',
    sortOrder: 'asc',
    ds: '',
    ...(initialConfig || {})
  }), [initialConfig]);

  const updateConfig = (key: string, value: string) => {
    const newConfig = { ...config, [key]: value };
    if (onConfigChange) onConfigChange(newConfig);
  };

  const columns = useMemo(() => {
    if (sourceFields && sourceFields.length > 0) {
      return sourceFields.map((f) => f.name);
    }
    return data?.fields?.map((f) => f.name) || [];
  }, [sourceFields, data?.fields]);

  // Validate and clean up invalid columns when data source changes
  useEffect(() => {
    if (columns.length > 0) {
      let updated = false;
      const newConfig = { ...config };

      if (config.x && !columns.includes(config.x)) {
        newConfig.x = '';
        updated = true;
      }
      if (config.y && !columns.includes(config.y)) {
        newConfig.y = '';
        updated = true;
      }
      if (config.color && !columns.includes(config.color)) {
        newConfig.color = '';
        updated = true;
      }

      if (updated && onConfigChange) {
        onConfigChange(newConfig);
      }
    }
  }, [columns]);

  // Initialize & resize chart
  useEffect(() => {
    if (!chartRef.current) return;
    
    const chart = echarts.init(chartRef.current, 'dark');
    chartInstance.current = chart;

    const handleResize = () => {
      chart.resize();
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.dispose();
      chartInstance.current = null;
    };
  }, [idx]);

  // Draw chart when data or config changes
  useEffect(() => {
    if (!chartInstance.current || !data || !data.rows) return;
    
    if (data.rows.length === 0) {
      chartInstance.current.clear();
      return;
    }
    
    const rows = data.rows;
    const { x: xCol, y: yCol, color: colorCol, agg: aggFn, type, sortBy, sortOrder } = config;
    
    if (!xCol || !yCol) {
      chartInstance.current.clear();
      return;
    }

    const actualX = xCol;
    const actualY = yCol;

    const labelSet: Record<string, boolean> = {};
    const labelOrder: string[] = [];
    rows.forEach((r) => {
        const xVal = String(r[actualX] != null ? r[actualX] : '');
        if (!labelSet[xVal]) { labelSet[xVal] = true; labelOrder.push(xVal); }
    });

    // In a real implementation, we'd fetch the aggregated data from the backend
    // Since this is a UI component, we'll try to do basic client-side aggregation
    // if the backend hasn't already provided _sqlnb_agg_value
    const yKey = aggFn === 'none' ? actualY : (rows[0] && '_sqlnb_agg_value' in rows[0] ? '_sqlnb_agg_value' : actualY);

    const series: { name: string; data: number[] }[] = [];
    if (colorCol) {
        const groups: Record<string, Record<string, number[]>> = {};
        rows.forEach((r) => {
            const xVal = String(r[actualX] != null ? r[actualX] : '');
            const g = String(r[colorCol] != null ? r[colorCol] : '');
            const yVal = Number(r[yKey]) || 0;
            if (!groups[g]) groups[g] = {};
            if (!groups[g][xVal]) groups[g][xVal] = [];
            groups[g][xVal].push(yVal);
        });
        Object.keys(groups).forEach(g => {
            const vals = labelOrder.map(lbl => {
                const arr = groups[g][lbl] || [];
                return aggFn !== 'none' ? (arr[0] || 0) : arr.reduce((a, b) => a + b, 0);
            });
            series.push({ name: g, data: vals });
        });
    } else {
        const vals = labelOrder.map(lbl => {
            const match = rows.find((r) => String(r[actualX] != null ? r[actualX] : '') === lbl);
            return match ? (Number(match[yKey]) || 0) : 0;
        });
        series.push({ name: actualY, data: vals });
    }

    // Apply sorting
    if (sortBy !== 'default' && labelOrder.length > 0) {
        const indices = labelOrder.map((_, i) => i);
        if (sortBy === 'x') {
            indices.sort((a, b) => {
                const va = labelOrder[a];
                const vb = labelOrder[b];
                const na = Number(va), nb = Number(vb);
                const cmp = (!isNaN(na) && !isNaN(nb)) ? na - nb : va.localeCompare(vb);
                return sortOrder === 'desc' ? -cmp : cmp;
            });
        } else if (sortBy === 'y' && series.length > 0) {
            const firstData = series[0].data;
            indices.sort((a, b) => {
                const cmp = (firstData[a] || 0) - (firstData[b] || 0);
                return sortOrder === 'desc' ? -cmp : cmp;
            });
        }
        const sortedLabels = indices.map(i => labelOrder[i]);
        labelOrder.length = 0;
        labelOrder.push(...sortedLabels);
        series.forEach(s => {
            const sortedData = indices.map(i => s.data[i]);
            s.data = sortedData;
        });
    }

    const valFormatter = (value: unknown) => {
        if (typeof value !== 'number') return String(value);
        return formatCompactNumber(value);
    };

    const option: echarts.EChartsOption = {
        backgroundColor: 'transparent',
        tooltip: { trigger: type === 'pie' ? 'item' : 'axis' },
        legend: { bottom: 0 },
        grid: { left: '3%', right: '4%', bottom: '10%', containLabel: true },
        xAxis: {},
        yAxis: {},
        series: []
    };

    const catAxis = { type: 'category' as const, data: labelOrder, name: actualX };
    const valAxis = { type: 'value' as const, name: actualY, axisLabel: { formatter: valFormatter } };

    if (type === 'pie') {
        option.xAxis = { show: false };
        option.yAxis = { show: false };
        const ds = series[0];
        if (ds) {
            option.series = [{
                name: ds.name,
                type: 'pie',
                radius: ['40%', '70%'],
                itemStyle: { borderRadius: 'var(--border-radius-sm)', borderColor: 'transparent', borderWidth: 2 },
                data: labelOrder.map((lbl, i) => ({ name: lbl, value: ds.data[i] }))
            }];
        }
    } else if (type === 'scatter') {
        option.xAxis = catAxis;
        option.yAxis = valAxis;
        option.series = series.map(s => ({ ...s, type: 'scatter', symbolSize: 10 }));
    } else {
        const isHBar = type === 'hbar';
        const eType = type === 'line' ? 'line' : 'bar';
        if (isHBar) {
            option.xAxis = valAxis;
            option.yAxis = { ...catAxis, inverse: true };
        } else {
            option.xAxis = catAxis;
            option.yAxis = valAxis;
        }
        option.series = series.map(s => ({
            ...s, type: eType, smooth: type === 'line',
            itemStyle: { borderRadius: type === 'bar' ? [4, 4, 0, 0] : (isHBar ? [0, 4, 4, 0] : 0) },
        }));
    }

    chartInstance.current.setOption(option, true);
  }, [config, data, columns]);

  const getDropdownOptions = (currentValue: string, defaultLabel: string = '(Select)') => {
    const opts = [{ value: '', label: defaultLabel }];
    if (currentValue && !columns.includes(currentValue)) {
      opts.push({ value: currentValue, label: currentValue });
    }
    columns.forEach((c: string) => opts.push({ value: c, label: c }));
    return opts;
  };

  return (
    <div style={{ display: 'flex', gap: 0, borderTop: '1px solid var(--border-color)' }}>
      <div 
        className="chart_config_panel" 
        style={{ flex: '0 0 240px', background: 'var(--bg-surface-hover)', padding: 16, borderRight: '1px solid var(--border-color)' }}
      >
        <h4 style={{ margin: '0 0 16px 0', fontSize: 'var(--text-base)', fontWeight: 600, color: 'var(--text-main)' }}>Chart Settings</h4>
        
        <div className="block-field">
          <label className="block-label">Source</label>
          <Dropdown<string>
            options={availableDataSources.map(name => ({ value: name, label: name }))}
            value={config.ds || ''}
            onChange={val => updateConfig('ds', val)}
          />
        </div>

        <div className="block-field">
          <label className="block-label">Chart Type</label>
          <Dropdown<string>
            options={[
              { value: 'bar', label: 'Bar' },
              { value: 'hbar', label: 'Horizontal Bar' },
              { value: 'line', label: 'Line' },
              { value: 'scatter', label: 'Scatter' },
              { value: 'pie', label: 'Pie' }
            ]}
            value={config.type}
            onChange={val => updateConfig('type', val)}
          />
        </div>

        <div className="block-field">
          <label className="block-label">X Axis</label>
          <Dropdown<string>
            options={getDropdownOptions(config.x)}
            value={config.x}
            onChange={val => updateConfig('x', val)}
          />
        </div>

        <div className="block-field">
          <label className="block-label">Y Axis</label>
          <Dropdown<string>
            options={getDropdownOptions(config.y)}
            value={config.y}
            onChange={val => updateConfig('y', val)}
          />
        </div>

        <div className="block-field">
          <label className="block-label">Color / Group</label>
          <Dropdown<string>
            options={getDropdownOptions(config.color || '', '(None)')}
            value={config.color || ''}
            onChange={val => updateConfig('color', val)}
          />
        </div>

        <div className="block-field">
          <label className="block-label">Aggregation</label>
          <Dropdown<string>
            options={[
              { value: 'none', label: 'None' },
              { value: 'sum', label: 'Sum' },
              { value: 'count', label: 'Count' },
              { value: 'count_distinct', label: 'Count Distinct' },
              { value: 'avg', label: 'Average' },
              { value: 'min', label: 'Min' },
              { value: 'max', label: 'Max' }
            ]}
            value={config.agg}
            onChange={val => updateConfig('agg', val)}
          />
        </div>

        <div style={{ borderTop: '1px solid var(--border-color)', margin: '4px 0 12px 0' }}></div>

        <div className="block-field">
          <label className="block-label">Sort By</label>
          <Dropdown<string>
            options={[
              { value: 'default', label: 'Default' },
              { value: 'x', label: 'X Axis' },
              { value: 'y', label: 'Y Axis' }
            ]}
            value={config.sortBy || 'default'}
            onChange={val => updateConfig('sortBy', val)}
          />
        </div>

        <div className="block-field">
          <label className="block-label">Sort Order</label>
          <Dropdown<string>
            options={[
              { value: 'asc', label: 'Ascending' },
              { value: 'desc', label: 'Descending' }
            ]}
            value={config.sortOrder || 'asc'}
            onChange={val => updateConfig('sortOrder', val)}
          />
        </div>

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
              padding: '8px 12px',
              fontSize: 'var(--text-sm)',
              fontWeight: 500
            }}
            title="Recalculate and reload chart data"
          >
            {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            Refresh Chart
          </button>
        )}
      </div>
      <div 
        className="chart_rendered_panel" 
        style={{ flex: 1, minHeight: 400, position: 'relative', background: 'var(--bg-surface)' }}
      >
        <div ref={chartRef} style={{ position: 'absolute', top: 12, left: 12, right: 12, bottom: 12, zIndex: 2 }} />
        {(!data?.rows || data.rows.length === 0) && !loading && !error ? (
          <div className="block-body-empty" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
            Run the source SQL cell to visualize data.
          </div>
        ) : (!config.x || !config.y) && !loading && !error ? (
          <div className="block-body-empty" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
            Please select X and Y axes to visualize data.
          </div>
        ) : null}

        {loading && (
          <div style={{
            position: 'absolute',
            top: 0, left: 0, right: 0, bottom: 0,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            background: 'color-mix(in srgb, var(--bg-surface) 70%, transparent)',
            zIndex: 10,
            color: 'var(--text-main)',
            gap: 12
          }}>
            <Loader2 className="animate-spin" size={24} style={{ color: 'var(--primary)' }} />
            <span style={{ fontSize: 'var(--text-md)', color: 'var(--text-muted)' }}>Running aggregation query...</span>
          </div>
        )}
        
        {error && (
          <div style={{
            position: 'absolute',
            top: 0, left: 0, right: 0, bottom: 0,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            background: 'var(--bg-surface)',
            zIndex: 9,
            color: 'var(--text-main)',
            padding: 24,
            textAlign: 'center'
          }}>
            <div style={{ fontSize: 'var(--text-base)', fontWeight: 600, marginBottom: 8, color: 'var(--danger)' }}>Query Error</div>
            <pre style={{
              background: 'var(--bg-surface-hover)',
              padding: 12,
              borderRadius: 'var(--border-radius-sm)',
              border: '1px solid var(--border-color)',
              maxWidth: '90%',
              maxHeight: '70%',
              overflow: 'auto',
              fontSize: 'var(--text-sm)',
              fontFamily: 'monospace',
              color: 'var(--text-main)',
              textAlign: 'left',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}>{error}</pre>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChartBuilder;
