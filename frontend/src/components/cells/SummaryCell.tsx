import React, { useState, useEffect } from 'react';
import type { CellData } from '../../types';
import ProfilerView from '../outputs/ProfilerView';
import { apiClient } from '../../api/client';
import type { ExecuteResult } from '../../api/client';
import { SPINNER_SVG } from '../ui-utils';
import Dropdown from '../ui/Dropdown';
import { Loader2, RefreshCw } from 'lucide-react';


interface SummaryCellProps {
  cell: CellData;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  cells: CellData[];
  idx: number;
}

const SummaryCell: React.FC<SummaryCellProps> = ({ cell, updateCell, cells, idx }) => {
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState<ExecuteResult | null>(null);

  // Try to parse the cell content to find the selected data source (ds)
  let ds = '';
  try {
    const state = JSON.parse(cell.content || '{}');
    if (state.ds) ds = state.ds;
  } catch {
    // ignore
  }

  const [prevDs, setPrevDs] = useState(ds);
  if (ds !== prevDs) {
    setPrevDs(ds);
    setProfileData(null);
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

  const [prevSourceOutput, setPrevSourceOutput] = useState<unknown>(null);
  if (sourceCell?._outputData !== prevSourceOutput) {
    setPrevSourceOutput(sourceCell?._outputData);
    setProfileData(null);
  }

  const runProfile = async () => {
    if (!sourceCell) return;
    setLoading(true);
    try {
      const res = await apiClient.execute(sourceCell.content, ds, undefined, undefined, undefined, true);
      setProfileData(res);
      updateCell(cell.id, c => ({ ...c, _lastStatus: { type: 'success', text: `Profiled ${res.rowCount || 0} columns` } }));
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setProfileData({ error: errMsg, rows: [], fields: [], rowCount: 0, command: '', elapsedMs: 0, hasMore: false, maxRows: 0 });
      updateCell(cell.id, c => ({ ...c, _lastStatus: { type: 'error', text: 'Profile Failed' } }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!profileData && sourceCell?._outputData) {
      const timer = setTimeout(() => {
        runProfile();
      }, 0);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileData, sourceCell?._outputData]);

  const handleSourceChange = React.useCallback((val: string) => {
    try {
      const state = JSON.parse(cell.content || '{}');
      updateCell(cell.id, c => ({ ...c, content: JSON.stringify({ ...state, ds: val }) }));
    } catch {
      updateCell(cell.id, c => ({ ...c, content: JSON.stringify({ ds: val }) }));
    }
  }, [cell.id, cell.content, updateCell]);

  const renderRightPanel = () => {
    if (loading) {
      return (
        <div style={{ padding: 20, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div dangerouslySetInnerHTML={{ __html: SPINNER_SVG }} style={{ display: 'inline-flex', width: 16, height: 16 }} />
          Profiling data...
        </div>
      );
    }

    if (!profileData) {
      return (
        <div className="block-body-empty" style={{ padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 200 }}>
          Run Profile to view stats.
        </div>
      );
    }

    return (
      <ProfilerView 
        idx={idx} 
        data={profileData} 
      />
    );
  };

  return (
    <div style={{ display: 'flex', gap: 0, borderTop: '1px solid var(--border-color)' }}>
      <div 
        className="chart_config_panel" 
        style={{ flex: '0 0 240px', background: 'var(--bg-surface-hover)', padding: 16, borderRight: '1px solid var(--border-color)' }}
      >
        <h4 style={{ margin: '0 0 16px 0', fontSize: 14, fontWeight: 600, color: 'var(--text-main)' }}>Profile Settings</h4>
        
        <div className="block-field">
          <label className="block-label">Source</label>
          <Dropdown<string>
            options={availableDs.map(name => ({ value: name, label: name }))}
            value={ds || ''}
            onChange={handleSourceChange}
          />
        </div>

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
            marginTop: '16px', 
            padding: '8px 12px',
            fontSize: '12px',
            fontWeight: 500
          }}
          title="Recalculate profile stats for the selected dataset"
        >
          {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          Refresh Profile
        </button>
      </div>
      <div 
        className="chart_rendered_panel" 
        style={{ flex: 1, minHeight: 400, position: 'relative', background: 'var(--bg-surface)' }}
      >
        {renderRightPanel()}
      </div>
    </div>
  );
};

export default React.memo(SummaryCell);
