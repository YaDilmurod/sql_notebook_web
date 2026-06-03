import React, { useState, useEffect, useRef } from 'react';
import Modal from '../../ui/Modal';
import { Download, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { apiClient } from '../../../api/client';

interface ExportModalProps {
  id: string;
  isOpen: boolean;
  onClose: () => void;
  query: string;
  currentSort?: { column: string; direction: 'ASC' | 'DESC' | null } | null;
  activeFilter?: string;
  defaultFilename?: string;
}

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const ExportModal: React.FC<ExportModalProps> = ({
  id,
  isOpen,
  onClose,
  query,
  currentSort,
  activeFilter,
  defaultFilename = 'export'
}) => {
  const [filename, setFilename] = useState(defaultFilename);
  const [format, setFormat] = useState<'csv' | 'xlsx' | 'parquet'>('csv');
  const [batchSize, setBatchSize] = useState<number>(2000);
  
  const [isExporting, setIsExporting] = useState(false);
  const [bytesProcessed, setBytesProcessed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Sync default filename when it changes
  useEffect(() => {
    if (isOpen) {
      setFilename(defaultFilename.replace(/[^a-zA-Z0-9_-]/g, '_'));
      setBytesProcessed(0);
      setError(null);
      setSuccess(false);
    }
  }, [isOpen, defaultFilename]);

  // Clean up ongoing request on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleInterrupt = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleStartExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filename.trim()) {
      setError('Please provide a file name.');
      return;
    }
    if (batchSize <= 0 || isNaN(batchSize)) {
      setError('Please specify a positive batch size.');
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsExporting(true);
    setError(null);
    setBytesProcessed(0);
    setSuccess(false);

    try {
      const response = await fetch(`${apiClient.API_BASE}/export`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        signal: controller.signal,
        body: JSON.stringify({
          query,
          format,
          batchSize,
          sortColumn: currentSort?.column || undefined,
          sortDirection: currentSort?.direction || undefined,
          filterExpr: activeFilter || undefined,
          cellName: filename
        })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Export failed with status code ${response.status}`);
      }

      if (!response.body) {
        throw new Error('Response body is empty or not streamable.');
      }

      const contentType = response.headers.get('Content-Type') || 'application/octet-stream';
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        if (value) {
          chunks.push(value);
          loaded += value.length;
          setBytesProcessed(loaded);
        }
      }

      const blob = new Blob(chunks as any, { type: contentType });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      
      const ext = format === 'csv' ? 'csv' : (format === 'parquet' ? 'parquet' : 'xlsx');
      const safeFilename = filename.replace(/[^a-zA-Z0-9_-]/g, '_') || 'export';
      a.download = `${safeFilename}.${ext}`;
      
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      setSuccess(true);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setError('Export was cancelled by user.');
      } else {
        console.error('Export Error:', err);
        setError(err.message || 'An error occurred during export.');
      }
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
    }
  };

  return (
    <Modal
      id={id}
      isOpen={isOpen}
      onClose={() => {
        if (isExporting) {
          handleInterrupt();
        } else {
          onClose();
        }
      }}
      title="Export Query Results"
      icon={<Download size={18} />}
      size="sm"
    >
      <form onSubmit={handleStartExport} style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '4px 0' }}>
        <div className="conn-modal-field">
          <label htmlFor={`export-filename-${id}`}>File Name</label>
          <input
            id={`export-filename-${id}`}
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            disabled={isExporting || success}
            placeholder="export_name"
            required
            className="sqlnb-input"
            style={{ width: '100%', boxSizing: 'border-box' }}
          />
        </div>

        <div className="conn-modal-row" style={{ display: 'flex', gap: '12px' }}>
          <div className="conn-modal-field" style={{ flex: 1 }}>
            <label htmlFor={`export-format-${id}`}>Format</label>
            <select
              id={`export-format-${id}`}
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              disabled={isExporting || success}
              style={{
                padding: '9px 12px',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--border-radius-sm)',
                fontFamily: 'var(--font-sans)',
                fontSize: '13px',
                color: 'var(--text-main)',
                background: 'var(--bg-surface)',
                outline: 'none',
                cursor: 'pointer',
                width: '100%',
                boxSizing: 'border-box'
              }}
            >
              <option value="csv">CSV (Comma-Separated)</option>
              <option value="xlsx">Excel Spreadsheet (XLSX)</option>
              <option value="parquet">Apache Parquet</option>
            </select>
          </div>

          <div className="conn-modal-field" style={{ flex: 1 }}>
            <label htmlFor={`export-batch-${id}`}>Batch Size</label>
            <input
              id={`export-batch-${id}`}
              type="number"
              min={100}
              max={100000}
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value))}
              disabled={isExporting || success}
              required
              className="sqlnb-input"
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
          </div>
        </div>

        {/* State Display Panel */}
        {(isExporting || success || error) && (
          <div
            style={{
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-surface-hover)',
              fontSize: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              marginTop: '4px'
            }}
          >
            {isExporting && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-main)' }}>
                <Loader2 className="spin" size={16} style={{ color: 'var(--primary)' }} />
                <div>
                  <span style={{ fontWeight: 600 }}>Streaming data from database...</span>
                  <div style={{ color: 'var(--text-muted)', fontSize: '11px', marginTop: '2px' }}>
                    Downloaded size: <strong>{formatBytes(bytesProcessed)}</strong>
                  </div>
                </div>
              </div>
            )}

            {success && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--success)' }}>
                <CheckCircle2 size={16} />
                <div>
                  <span style={{ fontWeight: 600 }}>Export completed successfully!</span>
                  <div style={{ color: 'var(--text-muted)', fontSize: '11px', marginTop: '2px' }}>
                    Total file size: <strong>{formatBytes(bytesProcessed)}</strong>. File download triggered.
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', color: 'var(--danger)' }}>
                <AlertCircle size={16} style={{ marginTop: '2px', flexShrink: 0 }} />
                <div>
                  <span style={{ fontWeight: 600 }}>Export failed</span>
                  <div style={{ color: 'var(--text-main)', fontSize: '11px', marginTop: '2px', wordBreak: 'break-all' }}>
                    {error}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Actions Row */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'end',
            gap: '8px',
            marginTop: '8px',
            borderTop: '1px solid var(--border-color)',
            paddingTop: '12px'
          }}
        >
          <button
            type="button"
            onClick={isExporting ? handleInterrupt : onClose}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--border-radius-sm)',
              border: '1px solid var(--border-color)',
              background: isExporting ? 'rgba(239, 68, 68, 0.1)' : 'var(--bg-surface)',
              color: isExporting ? 'var(--danger, #ef4444)' : 'var(--text-main)',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 500
            }}
          >
            {success ? 'Close' : (isExporting ? 'Interrupt' : 'Cancel')}
          </button>
          {!success && (
            <button
              type="submit"
              disabled={isExporting}
              style={{
                padding: '6px 12px',
                borderRadius: 'var(--border-radius-sm)',
                border: 'none',
                background: isExporting ? 'var(--primary-light)' : 'var(--primary)',
                color: 'white',
                cursor: isExporting ? 'not-allowed' : 'pointer',
                fontSize: '12px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              {isExporting ? (
                <>
                  <Loader2 className="spin" size={14} />
                  <span>Exporting...</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>Start Export</span>
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
};

export default ExportModal;
