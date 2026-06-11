import { useState, useCallback, useEffect } from 'react';
import { apiClient } from '../api/client';
import type { SchemaLoadResult } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';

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
  const [previewTable, setPreviewTable] = useState<string | null>(null);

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
    const readableType = tableType === 'materialized_view' ? 'materialized view' : tableType === 'view' ? 'view' : 'table';
    const titleType = tableType === 'materialized_view' ? 'Materialized View' : tableType === 'view' ? 'View' : 'Table';
    const fullName = schemaName !== 'public' ? `${schemaName}.${tableName}` : tableName;
    
    const warningMsg = tableType === 'table' 
      ? `Are you sure you want to drop the table "${fullName}"? This will permanently delete all data.`
      : `Are you sure you want to drop the ${readableType} "${fullName}"?`;

    const confirmed = await confirm({
      title: `Drop ${titleType}`,
      message: warningMsg,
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

  const handleRefreshMatView = useCallback(async (tableName: string, schemaName: string) => {
    const fullName = schemaName !== 'public' ? `${schemaName}.${tableName}` : tableName;
    const escapedSchema = schemaName.includes('"') ? schemaName : `"${schemaName}"`;
    const escapedTable = tableName.includes('"') ? tableName : `"${tableName}"`;
    toast.info(`Refreshing materialized view "${fullName}"...`);
    try {
      const res = await apiClient.execute(
        `REFRESH MATERIALIZED VIEW ${escapedSchema}.${escapedTable}`,
        '_refresh', undefined, undefined, undefined, undefined, 0
      );
      if (res.error) {
        toast.error(`Refresh failed: ${res.error}`);
      } else {
        toast.success(`Materialized view "${fullName}" refreshed successfully`);
        await fetchSchema();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Refresh failed: ${msg}`);
    }
  }, [fetchSchema, toast]);

  const handlePreviewTable = useCallback(async (tableName: string) => {
    setPreviewTable(tableName);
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
    handleRefreshMatView,
    handlePreviewTable,
    handleGlobalViewDdl,
    setShowFullscreenErd,
    setShowDetails,
    setPreviewTable,
    setDdlInfo
  };
}
