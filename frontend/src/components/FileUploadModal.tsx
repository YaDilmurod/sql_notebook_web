import React, { useState, useCallback, useRef, useEffect } from 'react';
import Modal from './ui/Modal';
import Input from './ui/Input';
import { apiClient } from '../api/client';
import type { UploadColumnInfo, UploadPreviewResult, ImportOptions } from '../api/client';
import { useToast } from '../context/ToastContext';
import { Upload, FileSpreadsheet, Loader2, CheckCircle2, AlertCircle, X, ArrowRight, Table2, Eye } from 'lucide-react';

interface FileUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (tableName: string, schema: string) => void;
}

const PG_TYPES = [
  'TEXT', 'INTEGER', 'BIGINT', 'NUMERIC', 'BOOLEAN',
  'DATE', 'TIMESTAMP', 'VARCHAR(255)', 'JSONB', 'UUID'
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function sanitizeTableName(filename: string): string {
  const base = filename.replace(/\.(csv|xlsx|xls|parquet)$/i, '');
  return base
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    || 'imported_table';
}

function getFileExtension(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return ext;
}

const FileUploadModal: React.FC<FileUploadModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step management
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 state
  const [file, setFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  // Step 2 state
  const [preview, setPreview] = useState<UploadPreviewResult | null>(null);
  const [tableName, setTableName] = useState('');
  const [schema, setSchema] = useState('public');
  const [schemas, setSchemas] = useState<string[]>(['public']);
  const [ifExists, setIfExists] = useState<'fail' | 'replace' | 'append'>('fail');
  const [headerRow, setHeaderRow] = useState(true);
  const [activeSheet, setActiveSheet] = useState<string | undefined>(undefined);
  const [delimiter, setDelimiter] = useState<string | undefined>(undefined);
  const [columns, setColumns] = useState<{ name: string; targetType: string; skip: boolean; originalName: string }[]>([]);
  const [detailView, setDetailView] = useState<'columns' | 'preview' | null>(null);

  // Step 3 state
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ success: boolean; rowCount?: number; tableName?: string; schema?: string; error?: string } | null>(null);

  // Reset all state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setFile(null);
      setIsDragOver(false);
      setIsLoadingPreview(false);
      setPreview(null);
      setTableName('');
      setSchema('public');
      setSchemas(['public']);
      setIfExists('fail');
      setHeaderRow(true);
      setActiveSheet(undefined);
      setDelimiter(undefined);
      setColumns([]);
      setIsImporting(false);
      setImportResult(null);
    }
  }, [isOpen]);

  // Fetch schemas when moving to step 2
  const fetchSchemas = useCallback(async () => {
    try {
      const res = await apiClient.getSchemas();
      if (res.success && res.schemas && res.schemas.length > 0) {
        setSchemas(res.schemas);
      }
    } catch {
      // silently fallback to ['public']
    }
  }, []);

  // Fetch preview from API
  const fetchPreview = useCallback(async (selectedFile: File, sheetName?: string, hasHeader?: boolean, csvDelimiter?: string) => {
    setIsLoadingPreview(true);
    try {
      const res = await apiClient.uploadPreview(selectedFile, sheetName, hasHeader, csvDelimiter);
      if (res.success && res.columns) {
        setPreview(res);
        setColumns(res.columns.map((col: UploadColumnInfo) => ({
          name: col.name,
          targetType: col.inferredType,
          skip: false,
          originalName: col.originalName
        })));
        if (res.hasHeaderRow !== undefined) {
          setHeaderRow(res.hasHeaderRow);
        }
        if (res.activeSheet) {
          setActiveSheet(res.activeSheet);
        }
        if (res.detectedDelimiter) {
          setDelimiter(res.detectedDelimiter);
        }
        setStep(2);
      } else {
        toast.error(res.error || 'Failed to preview file');
        setFile(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Preview failed: ${msg}`);
      setFile(null);
    } finally {
      setIsLoadingPreview(false);
    }
  }, [toast]);

  const handleFileSelect = useCallback((selectedFile: File) => {
    setFile(selectedFile);
    setTableName(sanitizeTableName(selectedFile.name));
    fetchSchemas();
    fetchPreview(selectedFile);
  }, [fetchSchemas, fetchPreview]);

  // Drag and drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      handleFileSelect(droppedFile);
    }
  }, [handleFileSelect]);

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      handleFileSelect(selectedFile);
    }
  }, [handleFileSelect]);

  const handleRemoveFile = useCallback(() => {
    setFile(null);
    setStep(1);
    setPreview(null);
    setColumns([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  // Header row change → re-fetch preview
  const handleHeaderRowChange = useCallback((checked: boolean) => {
    setHeaderRow(checked);
    if (file) {
      fetchPreview(file, activeSheet, checked);
    }
  }, [file, activeSheet, fetchPreview]);

  // Sheet change → re-fetch preview
  const handleSheetChange = useCallback((sheetName: string) => {
    setActiveSheet(sheetName);
    if (file) {
      fetchPreview(file, sheetName, headerRow);
    }
  }, [file, headerRow, fetchPreview]);

  // Delimiter change → re-fetch preview (CSV only)
  const handleDelimiterChange = useCallback((newDelimiter: string) => {
    setDelimiter(newDelimiter);
    if (file) {
      fetchPreview(file, undefined, headerRow, newDelimiter);
    }
  }, [file, headerRow, fetchPreview]);

  // Column updates
  const updateColumn = useCallback((idx: number, field: 'name' | 'targetType' | 'skip', value: string | boolean) => {
    setColumns(prev => prev.map((col, i) => i === idx ? { ...col, [field]: value } : col));
  }, []);

  // Import handler
  const handleImport = useCallback(async () => {
    if (!file || !tableName.trim()) return;
    setStep(3);
    setIsImporting(true);
    setImportResult(null);

    const options: ImportOptions = {
      tableName: tableName.trim(),
      schema,
      ifExists,
      columns: columns.map(c => ({ name: c.name, targetType: c.targetType, skip: c.skip })),
      headerRow,
      sheetName: activeSheet,
      delimiter: delimiter || preview?.detectedDelimiter
    };

    try {
      const res = await apiClient.uploadImport(file, options);
      if (res.success) {
        setImportResult({
          success: true,
          rowCount: res.rowCount,
          tableName: res.tableName,
          schema: res.schema
        });
        toast.success(`Successfully imported ${res.rowCount?.toLocaleString()} rows into "${res.schema}.${res.tableName}"`);
      } else {
        setImportResult({ success: false, error: res.error || 'Import failed' });
        toast.error(res.error || 'Import failed');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setImportResult({ success: false, error: msg });
      toast.error(`Import failed: ${msg}`);
    } finally {
      setIsImporting(false);
    }
  }, [file, tableName, schema, ifExists, columns, headerRow, activeSheet, preview, toast]);

  // Keyboard: Enter on Step 2 triggers import
  useEffect(() => {
    if (!isOpen || step !== 2) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') return;
        if (tableName.trim()) {
          handleImport();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, step, tableName, handleImport]);

  const fileExt = file ? getFileExtension(file.name) : '';
  const isExcel = fileExt === 'xlsx' || fileExt === 'xls';
  const isCsv = fileExt === 'csv';

  // ─── Render Steps Indicator ───
  const renderSteps = () => (
    <div className="upload-steps">
      <div className={`upload-step ${step === 1 ? 'active' : ''} ${step > 1 ? 'completed' : ''}`}>
        <span className="upload-step-dot">{step > 1 ? <CheckCircle2 size={14} /> : '1'}</span>
        <span>Select File</span>
      </div>
      <div className={`upload-step-connector ${step > 1 ? 'completed' : ''}`} />
      <div className={`upload-step ${step === 2 ? 'active' : ''} ${step > 2 ? 'completed' : ''}`}>
        <span className="upload-step-dot">{step > 2 ? <CheckCircle2 size={14} /> : '2'}</span>
        <span>Configure</span>
      </div>
      <div className={`upload-step-connector ${step > 2 ? 'completed' : ''}`} />
      <div className={`upload-step ${step === 3 ? 'active' : ''}`}>
        <span className="upload-step-dot">3</span>
        <span>Import</span>
      </div>
    </div>
  );

  // ─── Step 1: File Selection ───
  const renderStep1 = () => {
    if (isLoadingPreview) {
      return (
        <div className="upload-loading">
          <Loader2 size={24} className="spin" />
          <span>Analyzing file and generating preview…</span>
        </div>
      );
    }

    return (
      <div
        className={`upload-dropzone ${isDragOver ? 'dragover' : ''} ${file ? 'has-file' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={!file ? handleBrowseClick : undefined}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls,.parquet"
          onChange={handleFileInputChange}
          style={{ display: 'none' }}
        />
        {file ? (
          <div className="upload-file-badge">
            <div className="upload-file-icon">
              <FileSpreadsheet size={20} />
            </div>
            <div className="upload-file-details">
              <div className="upload-file-name">{file.name}</div>
              <div className="upload-file-meta">
                <span>{formatFileSize(file.size)}</span>
                <span className="upload-file-format-tag">{fileExt}</span>
              </div>
            </div>
            <button className="upload-file-remove" onClick={(e) => { e.stopPropagation(); handleRemoveFile(); }} title="Remove file">
              <X size={14} />
            </button>
          </div>
        ) : (
          <>
            <Upload size={36} className="upload-dropzone-icon" />
            <div className="upload-dropzone-text">
              <strong>Drag and drop</strong> your file here, or click to browse
            </div>
            <div className="upload-dropzone-hint">
              Supports CSV, Excel (.xlsx, .xls), and Parquet files
            </div>
            <button className="upload-browse-btn" onClick={(e) => { e.stopPropagation(); handleBrowseClick(); }}>
              Browse Files
            </button>
          </>
        )}
      </div>
    );
  };

  // ─── Step 2: Preview & Configuration ───
  const renderStep2 = () => {
    if (!preview || !preview.columns) return null;

    return (
      <div className="upload-step2-layout">
        {/* ── Config Section ── */}
        <div className="upload-step2-top">
          <div className="upload-config-grid">
            <div className="upload-config-field">
              <label>Table Name</label>
              <Input
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                placeholder="table_name"
                style={{ fontFamily: 'var(--font-mono)' }}
                error={!tableName.trim()}
              />
            </div>
            <div className="upload-config-field">
              <label>Schema</label>
              <select
                className="upload-col-select"
                value={schema}
                onChange={(e) => setSchema(e.target.value)}
                style={{ padding: '8px 10px', fontSize: 'var(--text-md)' }}
              >
                {schemas.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="upload-config-field">
              <label>If Table Exists</label>
              <select
                className="upload-col-select"
                value={ifExists}
                onChange={(e) => setIfExists(e.target.value as 'fail' | 'replace' | 'append')}
                style={{ padding: '8px 10px', fontSize: 'var(--text-md)' }}
              >
                <option value="fail">Fail — Error out</option>
                <option value="replace">Replace — Drop & create</option>
                <option value="append">Append — Add rows</option>
              </select>
            </div>
          </div>

          {ifExists === 'replace' && (
            <div className="upload-warning">
              <AlertCircle size={14} />
              <span>This will <strong>DROP</strong> the existing table and recreate it with the imported data.</span>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            {isExcel && preview.sheetNames && preview.sheetNames.length >= 1 && (
              <div className="upload-sheet-selector">
                <label>Sheet:</label>
                <select
                  className="upload-col-select"
                  value={activeSheet || ''}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  style={{ width: '180px', padding: '4px 8px' }}
                >
                  {preview.sheetNames.map((s, idx) => (
                    <option key={s} value={s}>{s} (Sheet {idx + 1})</option>
                  ))}
                </select>
              </div>
            )}
            {isCsv && (
              <div className="upload-sheet-selector">
                <label>Delimiter:</label>
                <select
                  className="upload-col-select"
                  value={delimiter || preview.detectedDelimiter || ','}
                  onChange={(e) => handleDelimiterChange(e.target.value)}
                  style={{ width: '130px', padding: '4px 8px' }}
                >
                  <option value=",">Comma (,)</option>
                  <option value=";">Semicolon (;)</option>
                  <option value="\t">Tab (⇥)</option>
                  <option value="|">Pipe (|)</option>
                </select>
              </div>
            )}
            <label className="upload-toggle">
              <input
                type="checkbox"
                checked={headerRow}
                onChange={(e) => handleHeaderRowChange(e.target.checked)}
              />
              <span>First row is header</span>
            </label>
          </div>
        </div>

        {/* ── Detail Buttons ── */}
        <div className="upload-detail-buttons">
          <button className="upload-detail-btn" onClick={() => setDetailView('columns')}>
            <Table2 size={15} />
            <span>Columns & Types</span>
            <span className="upload-detail-btn-badge">{columns.filter(c => !c.skip).length} / {columns.length}</span>
          </button>
          <button className="upload-detail-btn" onClick={() => setDetailView('preview')}>
            <Eye size={15} />
            <span>Data Preview</span>
            <span className="upload-detail-btn-badge">{preview.totalRowCount?.toLocaleString() || '?'} rows</span>
          </button>
        </div>

        {/* ── Summary + Actions ── */}
        <div className="upload-step2-bottom">
          <div className="upload-summary-bar">
            <span>
              <strong>{columns.filter(c => !c.skip).length}</strong> columns selected
              {preview.totalRowCount !== undefined && (
                <>, <strong>{preview.totalRowCount.toLocaleString()}</strong> rows total</>
              )}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {file && (
                <span className="upload-file-format-tag">{fileExt}</span>
              )}
              <span>{file?.name}</span>
            </span>
          </div>
          <div className="upload-step2-actions">
            <button className="upload-btn-secondary" onClick={handleRemoveFile}>
              Cancel
            </button>
            <button
              className="upload-btn-primary"
              onClick={handleImport}
              disabled={!tableName.trim()}
            >
              <ArrowRight size={14} />
              Import Data
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ─── Step 3: Import Progress / Result ───
  const renderStep3 = () => {
    if (isImporting) {
      return (
        <div className="upload-progress-container">
          <Loader2 size={32} className="spin" style={{ color: 'var(--border-focus)' }} />
          <span className="upload-progress-text">Importing data into PostgreSQL…</span>
          <div className="upload-progress-bar-wrap">
            <div className="upload-progress-bar" style={{ width: '100%' }} />
          </div>
        </div>
      );
    }

    if (importResult?.success) {
      return (
        <div className="upload-success">
          <div className="upload-success-icon">
            <CheckCircle2 size={28} />
          </div>
          <div className="upload-success-title">Import Successful</div>
          <div className="upload-success-detail">
            {importResult.rowCount?.toLocaleString()} rows imported into{' '}
            <strong>"{importResult.schema}"."{importResult.tableName}"</strong>
          </div>
          <div className="upload-success-actions">
            <button className="upload-btn-secondary" onClick={onClose}>
              Close
            </button>
            <button
              className="upload-btn-success"
              onClick={() => onSuccess(importResult.tableName!, importResult.schema!)}
            >
              Open in New Cell
            </button>
          </div>
        </div>
      );
    }

    if (importResult && !importResult.success) {
      return (
        <div className="upload-error">
          <div className="upload-error-icon">
            <AlertCircle size={28} />
          </div>
          <div className="upload-error-title">Import Failed</div>
          <div className="upload-error-message">{importResult.error}</div>
          <div className="upload-error-actions">
            <button className="upload-btn-secondary" onClick={onClose}>
              Close
            </button>
            <button className="upload-btn-primary" onClick={() => setStep(2)}>
              Try Again
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <>
      <Modal
        id="file-upload"
        title="Import File"
        icon={<Upload size={16} style={{ color: 'var(--success)' }} />}
        subtitle="CSV · Excel · Parquet → PostgreSQL"
        isOpen={isOpen}
        onClose={onClose}
        size="lg"
      >
        {renderSteps()}
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
      </Modal>

      {/* Detail Sub-Modal: Columns & Types / Data Preview */}
      <Modal
        id="upload-detail"
        title={detailView === 'columns' ? 'Columns & Types' : 'Data Preview'}
        icon={detailView === 'columns' ? <Table2 size={16} /> : <Eye size={16} />}
        subtitle={detailView === 'columns' ? `${columns.length} columns` : `${preview?.totalRowCount?.toLocaleString() || '?'} rows`}
        isOpen={detailView !== null}
        onClose={() => setDetailView(null)}
        size="xl"
      >
        {detailView === 'columns' && (
          <div className="upload-detail-content">
            <div className="upload-columns-wrap" style={{ maxHeight: 'none' }}>
              <table className="upload-columns-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>Skip</th>
                    <th>Column Name</th>
                    <th style={{ width: '140px' }}>Type</th>
                    <th style={{ width: '80px', textAlign: 'right' }}>Nulls</th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((col, idx) => (
                    <tr key={idx} className={col.skip ? 'skipped' : ''}>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          className="upload-col-skip-check"
                          checked={col.skip}
                          onChange={(e) => updateColumn(idx, 'skip', e.target.checked)}
                        />
                      </td>
                      <td>
                        <input
                          className="upload-col-input"
                          value={col.name}
                          onChange={(e) => updateColumn(idx, 'name', e.target.value)}
                          disabled={col.skip}
                        />
                        {col.originalName !== col.name && (
                          <span className="upload-col-original">was: {col.originalName}</span>
                        )}
                      </td>
                      <td>
                        <select
                          className="upload-col-select"
                          value={col.targetType}
                          onChange={(e) => updateColumn(idx, 'targetType', e.target.value)}
                          disabled={col.skip}
                        >
                          {PG_TYPES.map(t => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <span className="upload-col-nulls">
                          {preview?.columns?.[idx] ? `${preview.columns[idx].nullCount}/${preview.columns[idx].totalCount}` : '—'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {detailView === 'preview' && preview?.previewRows && (
          <div className="upload-detail-content">
            <div className="upload-preview-wrap" style={{ maxHeight: 'none' }}>
              <table className="upload-preview-table">
                <thead>
                  <tr>
                    {columns.filter(c => !c.skip).map((col, idx) => (
                      <th key={idx}>{col.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.previewRows.slice(0, 50).map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      {columns.filter(c => !c.skip).map((col, colIdx) => {
                        const val = row[col.name];
                        const isNull = val === null || val === undefined;
                        return (
                          <td key={colIdx} className={isNull ? 'null-val' : ''}>
                            {isNull ? 'NULL' : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

export default FileUploadModal;
