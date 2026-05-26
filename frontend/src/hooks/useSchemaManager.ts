import { useState, useCallback, useEffect } from 'react';
import { apiClient } from '../api/client';
import type { ExecuteResult, SchemaLoadResult } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { getSafeQualifiedName } from '../components/ui-utils';

interface UseSchemaManagerProps {
  isConnected: boolean;
}

export function useSchemaManager({ isConnected }: UseSchemaManagerProps) {
  const toast = useToast();
  const { confirm } = useConfirm();

  const [schemaData, setSchemaData] = useState<SchemaLoadResult | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [showFullscreenErd, setShowFullscreenErd] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  // Table Preview State
  const [previewTable, setPreviewTable] = useState<{ name: string; data: ExecuteResult | null } | null>(null);

  // Global DDL Modal State
  const [ddlInfo, setDdlInfo] = useState<{ tableName: string; tableType: string; schemaName: string } | null>(null);
  const [ddlContent, setDdlContent] = useState<string | undefined>(undefined);
  const [ddlLoading, setDdlLoading] = useState<boolean>(false);
  const [ddlError, setDdlError] = useState<string | undefined>(undefined);

  const fetchSchema = useCallback(async () => {
    if (!isConnected) {
      setSchemaData(null);
      return;
    }
    setSchemaLoading(true);
    try {
      const res = await apiClient.loadSchema();
      setSchemaData(res);
    } catch (err) {
      console.error('Failed to load schema', err);
    } finally {
      setSchemaLoading(false);
    }
  }, [isConnected]);

  const handleDropObject = useCallback(async (tableName: string, tableType: string, schemaName: string) => {
    const readableType = tableType === 'materialized_view' ? 'materialized view' : 'view';
    const fullName = schemaName !== 'public' ? `${schemaName}.${tableName}` : tableName;
    
    const confirmed = await confirm({
      title: `Drop ${tableType === 'materialized_view' ? 'Materialized View' : 'View'}`,
      message: `Are you sure you want to drop the ${readableType} "${fullName}"?`,
      confirmLabel: 'Drop',
      cancelLabel: 'Cancel',
      isDanger: true
    });
    if (!confirmed) return;

    setSchemaLoading(true);
    try {
      const res = await apiClient.dropObject(tableName, tableType, schemaName);
      if (res.error) {
        toast.error(`Failed to drop ${readableType}: ${res.error}`);
      } else {
        toast.success(`Dropped ${readableType} "${fullName}" successfully`);
        await fetchSchema();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to drop ${readableType}: ${msg}`);
    } finally {
      setSchemaLoading(false);
    }
  }, [fetchSchema, toast, confirm]);

  const handlePreviewTable = useCallback(async (tableName: string) => {
    setPreviewTable({ name: tableName, data: null });
    try {
      const safeTable = getSafeQualifiedName(tableName);
      const res = await apiClient.execute(`SELECT * FROM ${safeTable} LIMIT 100;`, 'preview');
      setPreviewTable({ name: tableName, data: res });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setPreviewTable({ 
        name: tableName, 
        data: { error: msg, rows: [], fields: [], rowCount: 0, command: '', elapsedMs: 0, hasMore: false, maxRows: 0 } 
      });
    }
  }, []);

  const handleGlobalViewDdl = useCallback(async (tableName: string, tableType: string, schemaName: string) => {
    setDdlInfo({ tableName, tableType, schemaName });
    setDdlLoading(true);
    setDdlError(undefined);
    setDdlContent(undefined);
    try {
      const res = await apiClient.viewDdl(tableName, tableType, schemaName);
      if (res.error) {
        setDdlError(res.error);
      } else {
        setDdlContent(res.ddl);
      }
    } catch (err: unknown) {
      setDdlError(err instanceof Error ? err.message : String(err));
    } finally {
      setDdlLoading(false);
    }
  }, []);

  // Listen to open-ddl events
  useEffect(() => {
    const handleOpenDdlEvent = (e: Event) => {
      const customEvent = e as CustomEvent;
      const { tableName, tableType, schemaName } = customEvent.detail || {};
      if (tableName) {
        handleGlobalViewDdl(tableName, tableType || 'unknown', schemaName || 'public');
      }
    };
    window.addEventListener('open-ddl', handleOpenDdlEvent);
    return () => {
      window.removeEventListener('open-ddl', handleOpenDdlEvent);
    };
  }, [handleGlobalViewDdl]);

  // Load schema on isConnected change
  useEffect(() => {
    if (isConnected) {
      Promise.resolve().then(() => {
        fetchSchema();
      });
    } else {
      Promise.resolve().then(() => {
        setSchemaData(null);
      });
    }
  }, [isConnected, fetchSchema]);

  return {
    schemaData,
    schemaLoading,
    showFullscreenErd,
    showDetails,
    previewTable,
    ddlInfo,
    ddlContent,
    ddlLoading,
    ddlError,
    fetchSchema,
    handleDropObject,
    handlePreviewTable,
    handleGlobalViewDdl,
    setShowFullscreenErd,
    setShowDetails,
    setPreviewTable,
    setDdlInfo
  };
}
