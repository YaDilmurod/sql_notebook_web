import React, { useMemo, useState } from 'react';
import type { ExecuteResult } from '../../api/client';
import { formatPercentage, formatNumber } from '../ui-utils';

interface ProfilerViewProps {
  idx: number;
  data: ExecuteResult;
}

function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const fmtNum = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  if (isNaN(n)) return '—';
  return formatNumber(n);
};

// --- Sub-components for Widescreen Data Profiler ---

interface DatasetOverviewProps {
  numCols: number;
  totalRows: number;
  totalNulls: number;
  duplicateRows: number;
}

const DatasetOverview: React.FC<DatasetOverviewProps> = ({
  numCols,
  totalRows,
  totalNulls,
  duplicateRows
}) => {
  const totalCells = totalRows * numCols;
  const missingCellsPct = totalCells > 0 ? (totalNulls / totalCells) * 100 : 0;
  const duplicatePct = totalRows > 0 ? (duplicateRows / totalRows) * 100 : 0;

  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-md)', padding: 12 }}>
      <h4 style={{ margin: '0 0 10px 0', fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Dataset Overview</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}>
          <span style={{ color: 'var(--text-muted)' }}>Variables</span>
          <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{numCols}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}>
          <span style={{ color: 'var(--text-muted)' }}>Observations</span>
          <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{formatNumber(totalRows)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}>
          <span style={{ color: 'var(--text-muted)' }}>Missing Cells</span>
          <span style={{ fontWeight: 600, color: totalNulls > 0 ? 'var(--danger)' : 'var(--text-main)' }}>
            {missingCellsPct.toFixed(1)}% ({formatNumber(totalNulls)})
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}>
          <span style={{ color: 'var(--text-muted)' }}>Duplicate Rows</span>
          <span style={{ fontWeight: 600, color: duplicateRows > 0 ? 'var(--warning)' : 'var(--text-main)' }}>
            {duplicatePct.toFixed(1)}% ({formatNumber(duplicateRows)})
          </span>
        </div>
      </div>
    </div>
  );
};

interface AlertItem {
  col: string;
  type: string;
  message: string;
  severity: 'warning' | 'info' | 'danger';
}

interface AlertsPanelProps {
  alerts: AlertItem[];
  onAlertClick: (col: string) => void;
}

const AlertsPanel: React.FC<AlertsPanelProps> = ({ alerts, onAlertClick }) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-md)', overflow: 'hidden' }}>
      <div 
        onClick={() => setCollapsed(prev => !prev)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--bg-surface-hover)', cursor: 'pointer', borderBottom: collapsed ? 'none' : '1px solid var(--border-color)' }}
      >
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-main)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span>Quality Alerts</span>
          <span style={{ background: alerts.length > 0 ? 'var(--danger-light)' : 'var(--border-color)', color: alerts.length > 0 ? 'var(--danger)' : 'var(--text-muted)', fontSize: 'var(--text-xs)', padding: '1px 6px', borderRadius: 'var(--border-radius-md)', fontWeight: 700 }}>
            {alerts.length}
          </span>
        </span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform 0.2s', color: 'var(--text-muted)' }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>
      
      {!collapsed && (
        <div style={{ padding: '8px 12px', maxHeight: '250px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {alerts.length > 0 ? (
            alerts.map((alert, index) => {
              let badgeColor = 'var(--text-muted)';
              let badgeBg = 'var(--bg-surface-inset)';
              if (alert.severity === 'danger') {
                badgeColor = 'var(--danger)';
                badgeBg = 'color-mix(in srgb, var(--danger) 10%, transparent)';
              } else if (alert.severity === 'warning') {
                badgeColor = 'var(--warning)';
                badgeBg = 'color-mix(in srgb, var(--warning) 10%, transparent)';
              } else if (alert.severity === 'info') {
                badgeColor = 'var(--border-focus)';
                badgeBg = 'color-mix(in srgb, var(--border-focus) 10%, transparent)';
              }

              return (
                <div 
                  key={index} 
                  onClick={() => onAlertClick(alert.col)}
                  style={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    gap: '4px', 
                    padding: '6px 8px', 
                    borderRadius: 'var(--border-radius-sm)', 
                    background: 'var(--bg-surface-inset)', 
                    borderLeft: `3px solid ${alert.severity === 'danger' ? 'var(--danger)' : alert.severity === 'warning' ? 'var(--warning)' : 'var(--border-focus)'}`,
                    cursor: 'pointer',
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-surface-hover)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg-surface-inset)'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, padding: '1px 5px', borderRadius: 'var(--border-radius-sm)', background: badgeBg, color: badgeColor, textTransform: 'uppercase' }}>
                      {alert.type.replace('_', ' ')}
                    </span>
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-main)', lineHeight: '1.4' }}>
                    {alert.message}
                  </div>
                </div>
              );
            })
          ) : (
            <div style={{ color: 'var(--text-subtle)', fontSize: 'var(--text-xs)', fontStyle: 'italic', padding: '8px 0', textAlign: 'center' }}>
              No warnings detected!
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface VariableCardProps {
  col: string;
  row: Record<string, unknown>;
  totalRows: number;
  esc: (s: string) => string;
}

const NumericCard: React.FC<VariableCardProps> = ({ col, row, totalRows, esc }) => {
  const [hoveredBin, setHoveredBin] = useState<{ min: number; max: number; count: number } | null>(null);

  const nulls = Number(row[col + '__nulls'] || 0);
  const distinct = Number(row[col + '__distinct'] || 0);
  const nullPct = formatPercentage(nulls, totalRows);
  const stddev = row[col + '__stddev'];
  const variance = row[col + '__variance'];
  const zeros = Number(row[col + '__zeros'] || 0);

  const histogramData = row[col + '__histogram'];
  let histogram: { bin: number; min_val: number; max_val: number; count: number }[] = [];
  if (typeof histogramData === 'string') {
    try {
      histogram = JSON.parse(histogramData);
    } catch {
      // Ignore invalid JSON format, fallback to empty array
    }
  } else if (Array.isArray(histogramData)) {
    histogram = histogramData;
  }

  const validHistogram = histogram.filter(h => h.bin !== null && h.bin !== undefined);
  const maxCount = Math.max(...validHistogram.map(b => Number(b.count || 0)), 1);

  return (
    <div id={`var-card-${col}`} style={{ background: 'var(--bg-surface)', borderRadius: 'var(--border-radius-md)', border: '1px solid var(--border-color)', overflow: 'hidden', display: 'flex', flexDirection: 'column', transition: 'all 0.2s' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'var(--bg-surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
        <strong style={{ fontSize: 'var(--text-md)', color: 'var(--text-main)' }}>{esc(col)}</strong>
        <span style={{ fontSize: 'var(--text-xs)', padding: '2px 8px', borderRadius: 'var(--border-radius-sm)', background: 'color-mix(in srgb, var(--border-focus) 15%, transparent)', color: 'var(--border-focus)', fontWeight: 600, marginLeft: 'auto' }}>Numeric</span>
      </div>
      <div style={{ display: 'flex', gap: 16, padding: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 200px' }}>
          <table style={{ width: '100%', fontSize: 'var(--text-xs)', borderCollapse: 'collapse' }}>
            <tbody>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Nulls</td><td style={{ padding: '4px 0', textAlign: 'right', color: nulls > 0 ? 'var(--danger)' : 'inherit' }}>{nullPct} ({formatNumber(nulls)})</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Distinct</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{formatNumber(distinct)}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Zeros</td><td style={{ padding: '4px 0', textAlign: 'right', color: zeros > 0 ? 'var(--warning)' : 'inherit' }}>{zeros > 0 ? `${formatPercentage(zeros, totalRows)} (${formatNumber(zeros)})` : '0'}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Min / Max</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{fmtNum(row[col + '__min'])} / {fmtNum(row[col + '__max'])}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Mean</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{fmtNum(row[col + '__mean'])}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Std Dev</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{fmtNum(stddev)}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Variance</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{fmtNum(variance)}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Percentiles (25/50/75)</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{fmtNum(row[col + '__p25'])} / {fmtNum(row[col + '__p50'])} / {fmtNum(row[col + '__p75'])}</td></tr>
            </tbody>
          </table>
        </div>
        <div style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minWidth: '240px' }}>
          {validHistogram.length > 0 ? (
            <div style={{ width: '100%', position: 'relative' }}>
              <svg width="100%" height="110" viewBox="0 0 280 110" style={{ overflow: 'visible' }}>
                <defs>
                  <linearGradient id={`barGrad-${col}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--border-focus)" />
                    <stop offset="100%" stopColor="var(--border-focus)" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="90" x2="280" y2="90" stroke="var(--border-color)" strokeWidth="1" />
                {validHistogram.map((bin, index) => {
                  const spacing = 3;
                  const barWidth = (280 - (validHistogram.length - 1) * spacing) / validHistogram.length;
                  const x = index * (barWidth + spacing);
                  const barHeight = (Number(bin.count || 0) / maxCount) * 80;
                  const y = 90 - barHeight;
                  return (
                    <g key={index}>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={Math.max(barHeight, 2)}
                        rx="1.5"
                        fill={`url(#barGrad-${col})`}
                        style={{ transition: 'opacity 0.2s', cursor: 'pointer' }}
                        opacity={hoveredBin && hoveredBin.min === bin.min_val ? 1 : 0.85}
                        onMouseEnter={() => setHoveredBin({ min: Number(bin.min_val), max: Number(bin.max_val), count: Number(bin.count) })}
                        onMouseLeave={() => setHoveredBin(null)}
                      >
                        <title>{`Bin ${index + 1}: [${Number(bin.min_val).toFixed(2)}, ${Number(bin.max_val).toFixed(2)}] count: ${bin.count}`}</title>
                      </rect>
                    </g>
                  );
                })}
              </svg>
              <div style={{ height: '20px', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textAlign: 'center', marginTop: '6px' }}>
                {hoveredBin ? (
                  <span>
                    Range: <strong>{hoveredBin.min.toFixed(2)} - {hoveredBin.max.toFixed(2)}</strong> | Count: <strong>{hoveredBin.count}</strong>
                  </span>
                ) : (
                  <span style={{ color: 'var(--text-subtle)', fontStyle: 'italic' }}>Hover bars to inspect bins</span>
                )}
              </div>
            </div>
          ) : (
            <div style={{ color: 'var(--text-subtle)', fontSize: 'var(--text-xs)', fontStyle: 'italic' }}>No histogram data</div>
          )}
        </div>
      </div>
    </div>
  );
};

const CategoricalCard: React.FC<VariableCardProps> = ({ col, row, totalRows, esc }) => {
  const nulls = Number(row[col + '__nulls'] || 0);
  const distinct = Number(row[col + '__distinct'] || 0);
  const nullPct = formatPercentage(nulls, totalRows);
  const count = Number(row[col + '__count'] || 0);
  const topVal = row[col + '__top'] ?? '—';
  const topFreq = row[col + '__top_freq'] != null ? Number(row[col + '__top_freq']) : null;

  const valueCountsData = row[col + '__value_counts'];
  let valueCounts: { val: string; freq: number }[] = [];
  if (typeof valueCountsData === 'string') {
    try {
      valueCounts = JSON.parse(valueCountsData);
    } catch {
      // Ignore invalid JSON format, fallback to empty array
    }
  } else if (Array.isArray(valueCountsData)) {
    valueCounts = valueCountsData;
  }

  return (
    <div id={`var-card-${col}`} style={{ background: 'var(--bg-surface)', borderRadius: 'var(--border-radius-md)', border: '1px solid var(--border-color)', overflow: 'hidden', display: 'flex', flexDirection: 'column', transition: 'all 0.2s' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'var(--bg-surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
        <strong style={{ fontSize: 'var(--text-md)', color: 'var(--text-main)' }}>{esc(col)}</strong>
        <span style={{ fontSize: 'var(--text-xs)', padding: '2px 8px', borderRadius: 'var(--border-radius-sm)', background: 'color-mix(in srgb, var(--success) 15%, transparent)', color: 'var(--success)', fontWeight: 600, marginLeft: 'auto' }}>Categorical</span>
      </div>
      <div style={{ display: 'flex', gap: 16, padding: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 200px' }}>
          <table style={{ width: '100%', fontSize: 'var(--text-xs)', borderCollapse: 'collapse' }}>
            <tbody>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Nulls</td><td style={{ padding: '4px 0', textAlign: 'right', color: nulls > 0 ? 'var(--danger)' : 'inherit' }}>{nullPct} ({formatNumber(nulls)})</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Distinct</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{formatNumber(distinct)}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Total Count</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{formatNumber(count)}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Top Value</td><td style={{ padding: '4px 0', textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }} title={String(topVal)}>{esc(String(topVal))}</td></tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '4px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Top Freq</td><td style={{ padding: '4px 0', textAlign: 'right' }}>{topFreq != null ? `${formatPercentage(topFreq, totalRows)} (${formatNumber(topFreq)})` : '—'}</td></tr>
            </tbody>
          </table>
        </div>
        <div style={{ flex: '1 1 240px', display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '240px' }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Top 5 Distributions</div>
          {valueCounts.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {valueCounts.map((vc, index) => {
                const valStr = vc.val === null ? 'NULL' : String(vc.val);
                const pct = totalRows > 0 ? (vc.freq / totalRows) * 100 : 0;
                return (
                  <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}>
                      <span style={{ color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' }} title={valStr}>
                        {valStr}
                      </span>
                      <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                        {pct.toFixed(1)}% ({vc.freq})
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: 'var(--bg-surface-inset)', borderRadius: 'var(--border-radius-sm)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, var(--success), var(--success-light))', borderRadius: 'var(--border-radius-sm)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ color: 'var(--text-subtle)', fontSize: 'var(--text-xs)', fontStyle: 'italic' }}>No value counts</div>
          )}
        </div>
      </div>
    </div>
  );
};

const DateCard: React.FC<VariableCardProps> = ({ col, row, totalRows, esc }) => {
  const nulls = Number(row[col + '__nulls'] || 0);
  const distinct = Number(row[col + '__distinct'] || 0);
  const nullPct = formatPercentage(nulls, totalRows);
  const count = Number(row[col + '__count'] || 0);
  const minVal = row[col + '__min'] ?? '—';
  const maxVal = row[col + '__max'] ?? '—';
  
  let rangeStr = '—';
  if (minVal && minVal !== '—' && maxVal && maxVal !== '—') {
    const d1 = new Date(minVal as string | number | Date);
    const d2 = new Date(maxVal as string | number | Date);
    if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
      const diffDays = Math.round(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays >= 365) rangeStr = (diffDays / 365).toFixed(1) + ' years';
      else if (diffDays >= 30) rangeStr = Math.round(diffDays / 30) + ' months';
      else rangeStr = diffDays + ' days';
    }
  }

  return (
    <div id={`var-card-${col}`} style={{ background: 'var(--bg-surface)', borderRadius: 'var(--border-radius-md)', border: '1px solid var(--border-color)', overflow: 'hidden', display: 'flex', flexDirection: 'column', transition: 'all 0.2s' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'var(--bg-surface-hover)', borderBottom: '1px solid var(--border-color)' }}>
        <strong style={{ fontSize: 'var(--text-md)', color: 'var(--text-main)' }}>{esc(col)}</strong>
        <span style={{ fontSize: 'var(--text-xs)', padding: '2px 8px', borderRadius: 'var(--border-radius-sm)', background: 'color-mix(in srgb, var(--danger) 15%, transparent)', color: 'var(--danger)', fontWeight: 600, marginLeft: 'auto' }}>Date</span>
      </div>
      <div style={{ padding: 12 }}>
        <table style={{ width: '100%', fontSize: 'var(--text-xs)', borderCollapse: 'collapse' }}>
          <tbody>
            <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '6px 0', color: 'var(--text-muted)', fontWeight: 600, width: '30%' }}>Nulls</td><td style={{ padding: '6px 0', color: nulls > 0 ? 'var(--danger)' : 'inherit' }}>{nullPct} ({formatNumber(nulls)})</td></tr>
            <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '6px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Distinct</td><td style={{ padding: '6px 0' }}>{formatNumber(distinct)}</td></tr>
            <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '6px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Count</td><td style={{ padding: '6px 0' }}>{formatNumber(count)}</td></tr>
            <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '6px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Min (Earliest)</td><td style={{ padding: '6px 0', fontFamily: 'var(--font-mono)' }}>{esc(String(minVal))}</td></tr>
            <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '6px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Max (Latest)</td><td style={{ padding: '6px 0', fontFamily: 'var(--font-mono)' }}>{esc(String(maxVal))}</td></tr>
            <tr style={{ borderBottom: '1px solid var(--border-color)' }}><td style={{ padding: '6px 0', color: 'var(--text-muted)', fontWeight: 600 }}>Date Range</td><td style={{ padding: '6px 0', color: 'var(--success)', fontWeight: 500 }}>{rangeStr}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

// --- Main ProfilerView Revamped component ---

const ProfilerView: React.FC<ProfilerViewProps> = ({ idx, data }) => {
  const handleAlertClick = (colName: string) => {
    const element = document.getElementById(`var-card-${colName}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      element.classList.add('sqlnb-highlight-flash');
      setTimeout(() => {
        element.classList.remove('sqlnb-highlight-flash');
      }, 1500);
    }
  };

  const content = useMemo(() => {
    if (data.error) {
      return <div style={{ color: 'var(--danger)', padding: 8 }}>{escapeHtml(data.error)}</div>;
    }

    if (!data.rows || data.rows.length === 0) {
      return <div className="block-body-empty">No profile data available.</div>;
    }

    const profileRow = data.rows[0];
    
    // Extract original column names from keys
    const cols = new Set<string>();
    for (const key of Object.keys(profileRow)) {
      if (key === '_sqlnb_total_rows' || key === '_sqlnb_duplicate_rows') continue;
      const match = key.match(/^(.*)__(nulls|distinct|count|min|max|mean|sum|stddev|variance|zeros|p25|p50|p75|histogram|value_counts)$/);
      if (match) {
        cols.add(match[1]);
      }
    }
    
    const colNames = Array.from(cols).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    const totalRows = Number(profileRow['_total_rows'] || profileRow['_sqlnb_total_rows'] || 0);
    const duplicateRows = Number(profileRow['_sqlnb_duplicate_rows'] || 0);

    // Infer column types based on aggregations
    const columnTypes: Record<string, string> = {};
    let totalNulls = 0;

    for (const col of colNames) {
      totalNulls += Number(profileRow[col + '__nulls'] || 0);
      const minVal = profileRow[col + '__min'];
      if (profileRow[col + '__mean'] !== undefined && profileRow[col + '__mean'] !== null) {
        columnTypes[col] = 'numeric';
      } else if (minVal !== undefined && typeof minVal === 'string' && minVal.match(/^\d{4}-\d{2}-\d{2}/)) {
        columnTypes[col] = 'date';
      } else {
        columnTypes[col] = 'string';
      }
    }

    // Compile warnings / quality alerts
    const alerts: AlertItem[] = [];
    for (const col of colNames) {
      const nulls = Number(profileRow[col + '__nulls'] || 0);
      const distinct = Number(profileRow[col + '__distinct'] || 0);
      const zeros = Number(profileRow[col + '__zeros'] || 0);
      const type = columnTypes[col];

      if (distinct === 1) {
        alerts.push({
          col,
          type: 'constant',
          message: `"${col}" has a constant value (all values are identical).`,
          severity: 'warning'
        });
      }

      if (totalRows > 0 && nulls / totalRows > 0.1) {
        alerts.push({
          col,
          type: 'high_nulls',
          message: `"${col}" has high missingness: ${formatPercentage(nulls, totalRows)} cells are null.`,
          severity: 'danger'
        });
      }

      if (type === 'numeric' && totalRows > 0 && zeros / totalRows > 0.1) {
        alerts.push({
          col,
          type: 'high_zeros',
          message: `"${col}" has high zero occurrence: ${formatPercentage(zeros, totalRows)} cells are 0.`,
          severity: 'warning'
        });
      }

      if (type === 'string' && distinct > 50) {
        alerts.push({
          col,
          type: 'high_cardinality',
          message: `"${col}" has high cardinality: ${distinct} distinct values detected.`,
          severity: 'info'
        });
      }
    }

    return (
      <div style={{ display: 'flex', gap: '20px', height: '480px', overflow: 'hidden' }}>
        {/* Left Column: Dataset Overview & Collapsible Alerts */}
        <div style={{ flex: '0 0 280px', display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto' }}>
          <DatasetOverview 
            numCols={colNames.length} 
            totalRows={totalRows} 
            totalNulls={totalNulls} 
            duplicateRows={duplicateRows} 
          />
          <AlertsPanel 
            alerts={alerts} 
            onAlertClick={handleAlertClick} 
          />
        </div>

        {/* Right Column: Scrollable Variable Profile Cards */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px', paddingRight: '4px' }}>
          {colNames.map(col => {
            const type = columnTypes[col];
            if (type === 'numeric') {
              return (
                <NumericCard 
                  key={col} 
                  col={col} 
                  row={profileRow} 
                  totalRows={totalRows} 
                  esc={escapeHtml} 
                />
              );
            } else if (type === 'date') {
              return (
                <DateCard 
                  key={col} 
                  col={col} 
                  row={profileRow} 
                  totalRows={totalRows} 
                  esc={escapeHtml} 
                />
              );
            } else {
              return (
                <CategoricalCard 
                  key={col} 
                  col={col} 
                  row={profileRow} 
                  totalRows={totalRows} 
                  esc={escapeHtml} 
                />
              );
            }
          })}
        </div>
      </div>
    );
  }, [data]);

  return (
    <div className="profiler-root" id={`profiler-root-${idx}`} style={{ height: '100%', padding: '12px', background: 'var(--bg-surface)', borderRadius: '0 0 var(--border-radius-md) var(--border-radius-md)' }}>
      {content}
    </div>
  );
};

export default ProfilerView;
