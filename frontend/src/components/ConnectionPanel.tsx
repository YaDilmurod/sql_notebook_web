import React, { useState, useEffect, useImperativeHandle, forwardRef } from 'react';
import type { CellData } from '../types';
import { apiClient } from '../api/client';
import type { SavedConnection, DbPrivilegesResult } from '../api/client';
import Modal from './ui/Modal';
import Dropdown from './ui/Dropdown';
import Input from './ui/Input';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { Database, Plus, Edit3, Trash2, Plug, Unplug, Loader2, AlertCircle, Sparkles, Shield, Search, UserCheck } from 'lucide-react';

export interface CredentialProfile {
  id: string;
  roleName: string;
  username: string;
  password?: string;
}

interface ConnectionPanelProps {
  connectionCell: CellData | undefined;
  updateCell: (id: string, updater: (cell: CellData) => CellData) => void;
  isConnected: boolean;
  setIsConnected: (connected: boolean) => void;
  dbName: string;
  setDbName: (name: string) => void;
  onConnectionSaved?: (newDriver: string, newConnId: number | 'new', newConnStr: string) => void;
}

function parseConnStr(cs: string) {
  let host = 'localhost', port = '5432', database = 'postgres', user = 'postgres', password = '';
  if (!cs) return { host, port, database, user, password };
  const m = cs.match(/postgres(?:ql)?:\/\/([^:]+)(?::([^@]*))?@([^:]+)(?::(\d+))?\/(.+)/);
  if (m) {
    user = m[1] || 'postgres';
    password = m[2] || '';
    host = m[3] || 'localhost';
    port = m[4] || '5432';
    database = m[5] || 'postgres';
  }
  return { host, port, database, user, password };
}

function composeConnStr(host: string, port: string, database: string, user: string, password: string) {
  return `postgres://${user}${password ? ':'+password : ''}@${host}:${port}/${database}`;
}

export interface ConnectionPanelHandle {
  openPrivileges: () => void;
}

const ConnectionPanel = forwardRef<ConnectionPanelHandle, ConnectionPanelProps>(({
  connectionCell,
  updateCell,
  isConnected,
  setIsConnected,
  dbName,
  setDbName,
  onConnectionSaved
}, ref) => {
  const toast = useToast();
  const { confirm } = useConfirm();
  
  // Extract initial values directly
  const { initialDriver, initialConnId, initialConn } = React.useMemo(() => {
    if (!connectionCell) {
      return { initialDriver: 'postgres', initialConnId: 'new' as const, initialConn: '' };
    }
    const parts = connectionCell.content.split('||');
    let driverVal = 'postgres';
    let idVal: number | 'new' = 'new';
    let connVal = connectionCell.content;

    if (parts.length === 3) {
      driverVal = parts[0];
      idVal = parts[1] === 'new' ? 'new' : (parts[1] ? parseInt(parts[1], 10) : 'new');
      connVal = parts[2];
    } else if (parts.length > 1) {
      driverVal = parts[0];
      connVal = parts.slice(1).join('||');
    }
    return { initialDriver: driverVal, initialConnId: idVal, initialConn: connVal };
  }, [connectionCell]);

  const [driver, setDriver] = useState(initialDriver);
  const [connStr, setConnStr] = useState(initialConn);
  const [connName, setConnName] = useState('');
  const [savedConnections, setSavedConnections] = useState<SavedConnection[]>([]);
  const [selectedConnId, setSelectedConnId] = useState<number | 'new'>(initialConnId);
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [prevInitial, setPrevInitial] = useState({
    driver: initialDriver,
    connId: initialConnId,
    conn: initialConn
  });

  if (
    initialDriver !== prevInitial.driver ||
    initialConnId !== prevInitial.connId ||
    initialConn !== prevInitial.conn
  ) {
    setPrevInitial({
      driver: initialDriver,
      connId: initialConnId,
      conn: initialConn
    });
    setDriver(initialDriver);
    setConnStr(initialConn);
    setSelectedConnId(initialConnId);
    if (initialConnId === 'new') {
      setConnName('');
    } else {
      const saved = savedConnections.find(c => c.id === initialConnId);
      if (saved) {
        setConnName(saved.name);
      }
    }
  }

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalHost, setModalHost] = useState('localhost');
  const [modalPort, setModalPort] = useState('5432');
  const [modalDb, setModalDb] = useState('postgres');
  const [modalUser, setModalUser] = useState('postgres');
  const [modalPass, setModalPass] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testingStatus, setTestingStatus] = useState<{ success: boolean; message: string } | null>(null);

  // User profiles state for modal inline editor
  const [modalProfiles, setModalProfiles] = useState<CredentialProfile[]>([]);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileUser, setNewProfileUser] = useState('');
  const [newProfilePass, setNewProfilePass] = useState('');

  // Privileges Modal State
  const [isPrivModalOpen, setIsPrivModalOpen] = useState(false);
  const [privData, setPrivData] = useState<DbPrivilegesResult | null>(null);
  const [privLoading, setPrivLoading] = useState(false);
  const [privTab, setPrivTab] = useState<'schema' | 'relation'>('relation');
  const [privSearch, setPrivSearch] = useState('');

  // Custom profiles associated with the selected connection
  const currentProfiles = React.useMemo<CredentialProfile[]>(() => {
    if (selectedConnId === 'new') return [];
    const saved = savedConnections.find(c => c.id === selectedConnId);
    if (!saved || !saved.credentials) return [];
    try {
      return JSON.parse(saved.credentials) as CredentialProfile[];
    } catch {
      return [];
    }
  }, [selectedConnId, savedConnections]);

  // Combine default credentials (from connection string) and custom profiles
  const allProfiles = React.useMemo<CredentialProfile[]>(() => {
    let activeConnStrVal = connStr;
    if (selectedConnId !== 'new') {
      const saved = savedConnections.find(c => c.id === selectedConnId);
      if (saved) activeConnStrVal = saved.connection_string;
    }
    
    const baseP = parseConnStr(activeConnStrVal);
    const defaultProfile: CredentialProfile = {
      id: 'default',
      roleName: 'Default',
      username: baseP.user,
      password: baseP.password
    };
    
    return [defaultProfile, ...currentProfiles];
  }, [selectedConnId, connStr, savedConnections, currentProfiles]);

  // Find which profile is currently active in the connection string
  const activeProfileId = React.useMemo<string>(() => {
    const activeP = parseConnStr(connStr);
    const matched = allProfiles.find(p => p.username === activeP.user && p.id !== 'default');
    return matched ? matched.id : 'default';
  }, [connStr, allProfiles]);

  // Switch profile handler (either in connected switcher or disconnected panel)
  const handleSelectProfile = async (profileId: string) => {
    const targetProfile = allProfiles.find(p => p.id === profileId);
    if (!targetProfile) return;

    const baseConnStr = selectedConnId !== 'new' 
      ? (savedConnections.find(c => c.id === selectedConnId)?.connection_string || connStr)
      : connStr;
    
    const baseP = parseConnStr(baseConnStr);
    const newConnStr = composeConnStr(baseP.host, baseP.port, baseP.database, targetProfile.username, targetProfile.password || '');
    
    if (isConnected) {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await apiClient.connect(newConnStr);
        if (res.success) {
          setConnStr(newConnStr);
          saveContent(driver, selectedConnId, newConnStr);
          setDbName(res.dbName || '');
          toast.success(`Switched user profile to "${targetProfile.roleName}" (${targetProfile.username})`);
          await apiClient.loadSchema();
        } else {
          toast.error(`Failed to switch profile: ${res.error || 'Unknown error'}`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.error(`Failed to switch profile: ${msg}`);
      } finally {
        setLoading(false);
      }
    } else {
      setConnStr(newConnStr);
      saveContent(driver, selectedConnId, newConnStr);
    }
  };

  const handleAddModalProfile = () => {
    if (!newProfileName.trim() || !newProfileUser.trim()) {
      toast.error('Role name and username are required.');
      return;
    }
    const newProfile: CredentialProfile = {
      id: crypto.randomUUID(),
      roleName: newProfileName.trim(),
      username: newProfileUser.trim(),
      password: newProfilePass
    };
    setModalProfiles(prev => [...prev, newProfile]);
    setNewProfileName('');
    setNewProfileUser('');
    setNewProfilePass('');
  };

  const handleDeleteModalProfile = (id: string) => {
    setModalProfiles(prev => prev.filter(p => p.id !== id));
  };

  const handleOpenPrivileges = async () => {
    setPrivLoading(true);
    setIsPrivModalOpen(true);
    try {
      const res = await apiClient.getDbPrivileges();
      if (res.success) {
        setPrivData(res);
      } else {
        toast.error('Failed to load privileges: ' + (res.error || 'Unknown error'));
        setIsPrivModalOpen(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('Failed to load privileges: ' + msg);
      setIsPrivModalOpen(false);
    } finally {
      setPrivLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    openPrivileges: handleOpenPrivileges
  }));

  const loadSavedConnections = React.useCallback(async () => {
    try {
      const res = await apiClient.getSavedConnections();
      if (res.success && res.connections) {
        setSavedConnections(res.connections);
      }
    } catch (err) {
      console.error('Failed to load saved connections', err);
    }
  }, []);

  // Load saved connections on mount and sync initial connection name
  useEffect(() => {
    let active = true;
    apiClient.getSavedConnections()
      .then((res) => {
        if (active && res.success && res.connections) {
          setSavedConnections(res.connections);
          if (initialConnId !== 'new') {
            const saved = res.connections.find(c => c.id === initialConnId);
            if (saved) {
              setConnName(saved.name);
            }
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load saved connections', err);
      });
    return () => {
      active = false;
    };
  }, [initialConnId]);

  const saveContent = (newDriver: string, newConnId: number | 'new', newConn: string) => {
    if (onConnectionSaved) {
      onConnectionSaved(newDriver, newConnId, newConn);
    } else if (connectionCell) {
      updateCell(connectionCell.id, c => ({ ...c, content: `${newDriver}||${newConnId}||${newConn}` }));
    }
  };

  const handleSelectSaved = (val: number | 'new') => {
    if (val === 'new') {
      setSelectedConnId('new');
      setConnName('');
      setConnStr('');
      saveContent(driver, 'new', '');
    } else {
      setSelectedConnId(val);
      const saved = savedConnections.find(c => c.id === val);
      if (saved) {
        setDriver(saved.driver);
        setConnStr(saved.connection_string);
        setConnName(saved.name);
        saveContent(saved.driver, val, saved.connection_string);
      }
    }
  };

  const handleSaveAndConnect = async (customStr?: string, customName?: string) => {
    const cStr = customStr || connStr;
    const cName = customName || connName;
    
    if (!cStr.trim()) {
      toast.error('Connection parameters are not configured.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    
    try {
      let finalConnId = selectedConnId;
      if (selectedConnId === 'new' && cName.trim()) {
        const credentialsStr = modalProfiles.length > 0 ? JSON.stringify(modalProfiles) : undefined;
        const saveRes = await apiClient.saveConnection(cName, driver, cStr, credentialsStr);
        if (saveRes.success && saveRes.connection) {
          await loadSavedConnections();
          setSelectedConnId(saveRes.connection.id);
          finalConnId = saveRes.connection.id;
        }
      }

      saveContent(driver, finalConnId, cStr);

      const res = await apiClient.connect(cStr);
      if (res.success) {
        setIsConnected(true);
        setDbName(res.dbName || '');
        setConnStr(cStr);
        toast.success(`Connected to database "${res.dbName || 'postgres'}"`);
      } else {
        setErrorMsg(res.error || 'Connection failed');
        toast.error(`Connection failed: ${res.error || 'Unknown error'}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(`Connection failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const [setupPassword, setSetupPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  const handleSetupLocalDB = async (passwordOverride?: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiClient.setupLocalDB(passwordOverride || setupPassword || undefined);
      if (res.success && res.dbName) {
        setIsConnected(true);
        setDbName(res.dbName);
        setShowSetupPassword(false);
        setSetupPassword('');
        if (res.connection) {
          await loadSavedConnections();
          setSelectedConnId(res.connection.id);
          setConnName(res.connection.name);
          setConnStr(res.connection.connection_string);
          saveContent(res.connection.driver, res.connection.id, res.connection.connection_string);
        }
        toast.success(`Successfully set up and connected to "${res.dbName}"! Created sample tables and mock data.`);
      } else {
        if (res.authError) {
          setShowSetupPassword(true);
          setErrorMsg('Password required — enter your PostgreSQL password below.');
        } else {
          setErrorMsg(res.error || 'Failed to setup local database');
        }
        toast.error(`Setup failed: ${res.error || 'Unknown error'}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(`Setup failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      await apiClient.disconnect();
      setIsConnected(false);
      setDbName('');
      saveContent(driver, 'new', '');
      toast.success("Disconnected from database");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(err);
      toast.error(`Disconnect failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const openConfigModal = () => {
    const p = parseConnStr(connStr);
    setConnName('');
    setModalHost(p.host);
    setModalPort(p.port);
    setModalDb(p.database);
    setModalUser(p.user);
    setModalPass(p.password);
    setModalProfiles([]);
    setTestingStatus(null);
    setIsModalOpen(true);
  };

  const openEditModal = () => {
    if (selectedConnId === 'new') {
      const p = parseConnStr(connStr);
      setConnName('Local Connection');
      setModalHost(p.host);
      setModalPort(p.port);
      setModalDb(p.database);
      setModalUser(p.user);
      setModalPass(p.password);
      setModalProfiles([]);
      setTestingStatus(null);
      setIsModalOpen(true);
      return;
    }
    const saved = savedConnections.find(c => c.id === selectedConnId);
    if (!saved) return;
    const p = parseConnStr(saved.connection_string);
    setConnName(saved.name);
    setModalHost(p.host);
    setModalPort(p.port);
    setModalDb(p.database);
    setModalUser(p.user);
    setModalPass(p.password);
    try {
      setModalProfiles(saved.credentials ? JSON.parse(saved.credentials) : []);
    } catch {
      setModalProfiles([]);
    }
    setTestingStatus(null);
    setIsModalOpen(true);
  };

  const handleDeleteConnection = async () => {
    if (selectedConnId === 'new') return;
    const confirmed = await confirm({ // ignore-reusable
      title: 'Delete Connection',
      message: 'Are you sure you want to delete this saved connection?',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      isDanger: true
    });
    if (!confirmed) return;
    
    setLoading(true);
    try {
      const res = await apiClient.deleteConnection(selectedConnId as number);
      if (res.success) {
        toast.success('Connection deleted successfully');
        await loadSavedConnections();
        setSelectedConnId('new');
        setConnName('');
        setConnStr('');
        saveContent(driver, 'new', '');
      } else {
        toast.error('Failed to delete connection: ' + (res.error || 'Unknown error'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('Failed to delete connection: ' + msg);
    } finally {
      setLoading(false);
    }
  };

  const handleTestConnection = async () => {
    const tempStr = composeConnStr(modalHost, modalPort, modalDb, modalUser, modalPass);
    if (!tempStr.trim()) {
      toast.error('Connection parameters are not configured.');
      return;
    }
    setIsTesting(true);
    setTestingStatus(null);
    try {
      const res = await apiClient.connect(tempStr);
      if (res.success) {
        setTestingStatus({ success: true, message: 'Successfully connected!' });
        toast.success(`Successfully connected to "${res.dbName || 'postgres'}"!`);
      } else {
        setTestingStatus({ success: false, message: res.error || 'Connection failed.' });
        toast.error(`Connection failed: ${res.error || 'Unknown error'}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestingStatus({ success: false, message: msg });
      toast.error(`Connection failed: ${msg}`);
    } finally {
      setIsTesting(false);
    }
  };

  const handleModalSave = async () => {
    const newStr = composeConnStr(modalHost, modalPort, modalDb, modalUser, modalPass);
    setIsModalOpen(false);
    const credentialsStr = modalProfiles.length > 0 ? JSON.stringify(modalProfiles) : undefined;
    
    if (selectedConnId === 'new') {
      setConnStr(newStr);
      handleSaveAndConnect(newStr, connName || 'Local Connection');
    } else {
      setLoading(true);
      setErrorMsg('');
      try {
        const updateRes = await apiClient.updateConnection(selectedConnId as number, connName || 'Connection', driver, newStr, credentialsStr);
        if (updateRes.success && updateRes.connection) {
          toast.success(`Connection "${connName}" updated successfully`);
          await loadSavedConnections();
          
          const res = await apiClient.connect(newStr);
          if (res.success) {
            setIsConnected(true);
            setDbName(res.dbName || '');
            setConnStr(newStr);
            saveContent(driver, selectedConnId, newStr);
            toast.success(`Connected to database "${res.dbName || 'postgres'}"`);
          } else {
            setErrorMsg(res.error || 'Connection failed');
            toast.error(`Connection failed: ${res.error || 'Unknown error'}`);
          }
        } else {
          setErrorMsg(updateRes.error || 'Failed to update connection');
          toast.error(`Update failed: ${updateRes.error || 'Unknown error'}`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
        toast.error(`Update failed: ${msg}`);
      } finally {
        setLoading(false);
      }
    }
  };

  if (isConnected) {
    let hostPortText = 'localhost:5432';
    if (connStr) {
      try {
        const urlMatch = connStr.match(/@([^/]+)/);
        if (urlMatch) hostPortText = urlMatch[1];
      } catch {
        /* ignore invalid URL */
      }
    }
    
    return (
      <div className="sidebar-conn-panel connected">
        <div className="sidebar-conn-status">
          <Database size={16} className="conn-icon text-success" />
          <div className="conn-details">
            <span className="conn-name">{connName || dbName || 'Connected Database'}</span>
            <span className="conn-host">{hostPortText}</span>
          </div>
          <button
            className="btn-conn-edit"
            onClick={openEditModal}
            disabled={loading}
            title="Edit Connection Parameters & Credentials"
            style={{ marginRight: '6px', padding: '4px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-subtle)' }}
          >
            <Edit3 size={14} />
          </button>
          <button
            className="btn-conn-disconnect"
            onClick={handleDisconnect}
            disabled={loading}
            title="Disconnect Connection"
          >
            {loading ? <Loader2 size={14} className="spin" /> : <Unplug size={14} />}
          </button>
        </div>

        {allProfiles.length > 1 && (
          <div className="connected-profile-bar" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: '1px solid var(--border-color)',
            fontSize: 'var(--text-sm)'
          }}>
            <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <UserCheck size={12} style={{ color: 'var(--success)' }} />
              Role:
            </span>
            <div style={{ position: 'relative', width: '130px' }}>
              <Dropdown<string>
                options={allProfiles.map(p => ({ 
                  value: p.id, 
                  label: p.roleName 
                }))}
                value={activeProfileId}
                onChange={handleSelectProfile}
                style={{ 
                  width: '100%', 
                  padding: '2px 4px', 
                  fontSize: 'var(--text-xs)',
                  height: '24px',
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)'
                }}
              />
            </div>
          </div>
        )}

        <Modal
          id="privileges-modal"
          isOpen={isPrivModalOpen}
          onClose={() => setIsPrivModalOpen(false)}
          title="Database Credentials Permissions"
          icon={<Shield size={16} style={{ color: 'var(--success)' }} />}
          size="lg"
          footer={
            <div style={{ display: 'flex', width: '100%', justifyContent: 'flex-end' }}>
              <button 
                className="conn-modal-cancel-btn" 
                onClick={() => setIsPrivModalOpen(false)}
              >
                Close
              </button>
            </div>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Metadata */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--border-radius-sm)',
              padding: '10px 14px',
              fontSize: 'var(--text-md)'
            }}>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Connected User: </span>
                <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>
                  {privData?.currentUser || '...'}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Database: </span>
                <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>
                  {privData?.currentDatabase || '...'}
                </strong>
              </div>
            </div>

            {/* Tabs */}
            <div style={{
              display: 'flex',
              borderBottom: '1px solid var(--border-color)',
              gap: '8px'
            }}>
              <button
                onClick={() => setPrivTab('relation')}
                style={{
                  padding: '8px 16px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: privTab === 'relation' ? '2px solid var(--success)' : '2px solid transparent',
                  color: privTab === 'relation' ? 'var(--text-main)' : 'var(--text-muted)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: 'var(--text-md)',
                  transition: 'all 0.2s'
                }}
              >
                Relation Permissions (Tables/Views)
              </button>
              <button
                onClick={() => setPrivTab('schema')}
                style={{
                  padding: '8px 16px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: privTab === 'schema' ? '2px solid var(--success)' : '2px solid transparent',
                  color: privTab === 'schema' ? 'var(--text-main)' : 'var(--text-muted)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: 'var(--text-md)',
                  transition: 'all 0.2s'
                }}
              >
                Schema Permissions
              </button>
            </div>

            {/* Search bar for relations */}
            {privTab === 'relation' && (
              <div className="project-search-container" style={{ marginBottom: 0 }}>
                <Search size={16} style={{ color: 'var(--text-muted)' }} />
                <input // ignore-reusable
                  type="text"
                  placeholder="Search tables/views..."
                  value={privSearch}
                  onChange={(e) => setPrivSearch(e.target.value)}
                  className="project-search-input"
                />
              </div>
            )}

            {/* Content */}
            <div style={{ maxHeight: '400px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-sm)' }}>
              {privLoading ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '120px', color: 'var(--text-muted)', gap: '8px' }}>
                  <Loader2 size={16} className="spin" />
                  <span>Loading privileges...</span>
                </div>
              ) : privTab === 'schema' ? (
                /* Schema Privileges Table */
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--text-md)' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-color)' }}>
                      <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)' }}>Schema Name</th>
                      <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>USAGE</th>
                      <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>CREATE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {privData?.schemas && privData.schemas.length > 0 ? (
                      privData.schemas.map((s, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)', background: idx % 2 === 0 ? 'transparent' : 'var(--bg-surface-inset)' }}>
                          <td style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)' }}>{s.schema_name}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'center', color: s.has_usage ? 'var(--success)' : 'var(--danger)', fontWeight: 'bold' }}>
                            {s.has_usage ? '✓' : '✗'}
                          </td>
                          <td style={{ padding: '8px 12px', textAlign: 'center', color: s.has_create ? 'var(--success)' : 'var(--danger)', fontWeight: 'bold' }}>
                            {s.has_create ? '✓' : '✗'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          No schemas found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                /* Relation Privileges Table */
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)' }}>Relation</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)' }}>Type</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>SELECT</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>INSERT</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>UPDATE</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>DELETE</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>TRUNCATE</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>REFERENCES</th>
                        <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center' }}>TRIGGER</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const filtered = (privData?.relations || []).filter(r => 
                          `${r.schema_name}.${r.relation_name}`.toLowerCase().includes(privSearch.toLowerCase())
                        );
                        if (filtered.length > 0) {
                          return filtered.map((r, idx) => {
                            let typeColor = 'var(--border-focus)'; // table
                            if (r.relation_type === 'view') typeColor = 'var(--border-color)';
                            else if (r.relation_type === 'materialized_view') typeColor = 'var(--border-focus)';
                            else if (r.relation_type === 'foreign_table') typeColor = 'var(--warning)';

                            return (
                              <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)', background: idx % 2 === 0 ? 'transparent' : 'var(--bg-surface-inset)' }}>
                                <td style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)' }}>
                                  <span style={{ color: 'var(--text-muted)' }}>{r.schema_name}.</span>{r.relation_name}
                                </td>
                                <td style={{ padding: '8px 12px' }}>
                                  <span style={{
                                    fontSize: 'var(--text-xs)',
                                    padding: '2px 6px',
                                    borderRadius: 'var(--border-radius-sm)',
                                    background: `color-mix(in srgb, ${typeColor} 15%, transparent)`,
                                    color: typeColor,
                                    border: `1px solid color-mix(in srgb, ${typeColor} 30%, transparent)`,
                                    fontWeight: 600,
                                    textTransform: 'uppercase'
                                  }}>
                                    {r.relation_type.replace('_', ' ')}
                                  </span>
                                </td>
                                <td style={{ padding: '8px 12px', textAlign: 'center', color: r.can_select ? 'var(--success)' : 'var(--text-subtle)' }}>{r.can_select ? '✓' : '-'}</td>
                                <td style={{ padding: '8px 12px', textAlign: 'center', color: r.can_insert ? 'var(--success)' : 'var(--text-subtle)' }}>{r.can_insert ? '✓' : '-'}</td>
                                <td style={{ padding: '8px 12px', textAlign: 'center', color: r.can_update ? 'var(--success)' : 'var(--text-subtle)' }}>{r.can_update ? '✓' : '-'}</td>
                                <td style={{ padding: '8px 12px', textAlign: 'center', color: r.can_delete ? 'var(--success)' : 'var(--text-subtle)' }}>{r.can_delete ? '✓' : '-'}</td>
                                <td style={{ padding: '8px 12px', textAlign: 'center', color: r.can_truncate ? 'var(--success)' : 'var(--text-subtle)' }}>{r.can_truncate ? '✓' : '-'}</td>
                                <td style={{ padding: '8px 12px', textAlign: 'center', color: r.can_reference ? 'var(--success)' : 'var(--text-subtle)' }}>{r.can_reference ? '✓' : '-'}</td>
                                <td style={{ padding: '8px 12px', textAlign: 'center', color: r.can_trigger ? 'var(--success)' : 'var(--text-subtle)' }}>{r.can_trigger ? '✓' : '-'}</td>
                              </tr>
                            );
                          });
                        }
                        return (
                          <tr>
                            <td colSpan={9} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                              No matching relations found.
                            </td>
                          </tr>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="sidebar-conn-panel disconnected">
      <div className="sidebar-conn-header">
        <Database size={14} />
        <span>Database Connection</span>
      </div>
      
      <div className="sidebar-conn-form">
        <div className="form-group">
          <Dropdown<number | 'new'>
            options={[
              { value: 'new', label: '-- Select Connection --' },
              ...savedConnections.map(c => ({ value: c.id, label: c.name }))
            ]}
            value={selectedConnId}
            onChange={handleSelectSaved}
            style={{ width: '100%' }}
          />
        </div>

        {allProfiles.length > 1 && (
          <div className="form-group" style={{ marginTop: '8px' }}>
            <label style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontWeight: 600 }}>
              Connect As Role / Profile
            </label>
            <Dropdown<string>
              options={allProfiles.map(p => ({ 
                value: p.id, 
                label: `${p.roleName} (${p.username})` 
              }))}
              value={activeProfileId}
              onChange={handleSelectProfile}
              style={{ width: '100%' }}
            />
          </div>
        )}

        <div className="sidebar-conn-actions">
          {selectedConnId === 'new' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
              <button
                className="btn-sidebar-conn primary"
                onClick={openConfigModal}
                title="Configure Connection Parameters"
                style={{ width: '100%' }}
              >
                <Plus size={14} />
                Configure Connection
              </button>
              {!showSetupPassword ? (
                <button
                  className="btn-sidebar-conn secondary"
                  onClick={() => handleSetupLocalDB()}
                  disabled={loading}
                  title="Quickly set up a local test database"
                  style={{
                    width: '100%',
                    background: 'color-mix(in srgb, var(--success) 8%, var(--bg-surface-hover))',
                    borderColor: 'color-mix(in srgb, var(--success) 30%, var(--border-color))',
                    color: 'var(--success)',
                    fontWeight: 600
                  }}
                >
                  {loading ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                  {loading ? 'Setting up...' : 'Quick Setup Local DB'}
                </button>
              ) : (
                <div style={{
                  display: 'flex', flexDirection: 'column', gap: '6px',
                  padding: '10px', borderRadius: 'var(--border-radius-sm)',
                  border: '1px solid color-mix(in srgb, var(--warning) 40%, var(--border-color))',
                  background: 'color-mix(in srgb, var(--warning) 5%, var(--bg-surface))'
                }}>
                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--warning)' }}>
                    PostgreSQL Password Required
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                    Your PostgreSQL requires a password (common on Windows).
                  </div>
                  <input
                    type="password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && setupPassword) handleSetupLocalDB(); }}
                    placeholder="Enter postgres password"
                    autoFocus
                    style={{
                      width: '100%', boxSizing: 'border-box',
                      padding: '6px 10px', fontSize: 'var(--text-sm)',
                      borderRadius: 'var(--border-radius-sm)',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-app)', color: 'var(--text-main)',
                      outline: 'none'
                    }}
                  />
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="btn-sidebar-conn secondary"
                      onClick={() => handleSetupLocalDB()}
                      disabled={loading || !setupPassword}
                      style={{
                        flex: 1,
                        background: 'color-mix(in srgb, var(--success) 8%, var(--bg-surface-hover))',
                        borderColor: 'color-mix(in srgb, var(--success) 30%, var(--border-color))',
                        color: 'var(--success)', fontWeight: 600
                      }}
                    >
                      {loading ? <Loader2 size={14} className="spin" /> : <Plug size={14} />}
                      {loading ? 'Connecting...' : 'Retry with Password'}
                    </button>
                    <button
                      className="btn-sidebar-conn secondary"
                      onClick={() => { setShowSetupPassword(false); setSetupPassword(''); setErrorMsg(''); }}
                      disabled={loading}
                      style={{ padding: '4px 10px', color: 'var(--text-muted)' }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="btn-group-row">
              <button
                className="btn-sidebar-conn primary"
                onClick={() => handleSaveAndConnect()}
                disabled={loading}
                title="Connect to Database"
              >
                {loading ? <Loader2 size={14} className="spin" /> : <Plug size={14} />}
                Connect
              </button>
              <button
                className="btn-sidebar-conn icon"
                onClick={openEditModal}
                disabled={loading}
                title="Edit Saved Connection"
              >
                <Edit3 size={14} />
              </button>
              <button
                className="btn-sidebar-conn icon danger"
                onClick={handleDeleteConnection}
                disabled={loading}
                title="Delete Saved Connection"
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="sidebar-conn-error">
            <AlertCircle size={12} />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <Modal
        id="connection-modal"
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedConnId === 'new' ? 'Configure PostgreSQL Connection' : 'Edit Saved Connection'}
        size="md"
        footer={
          <div style={{ display: 'flex', width: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', marginTop: 16 }}>
            {testingStatus && (
              <span className={`conn-modal-test-result ${testingStatus.success ? 'test-success' : 'test-error'}`} style={{ marginRight: 'auto' }}>
                {testingStatus.success ? '✓' : '✗'} {testingStatus.message}
              </span>
            )}
            <button 
              className="conn-modal-test-btn" 
              onClick={handleTestConnection}
              disabled={isTesting || loading}
            >
              {isTesting ? <Loader2 size={14} className="spin" style={{ display: 'inline-block', marginRight: '6px' }} /> : null}
              {isTesting ? 'Testing...' : 'Test Connection'}
            </button>
            <button 
              className="conn-modal-save-btn" 
              onClick={handleModalSave}
              disabled={isTesting || loading}
              style={{ marginLeft: 0 }}
            >
              Save & Connect
            </button>
          </div>
        }
      >

        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 24px' }}>
          <div className="block-field" style={{ gridColumn: '1 / -1' }}>
            <label className="block-label">Connection Name</label>
            <input // ignore-reusable 
              type="text" 
              className="conn-input" 
              placeholder="e.g. Local Database" 
              value={connName}
              onChange={(e) => setConnName(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          <div className="block-field">
            <label className="block-label">Host</label>
            <input // ignore-reusable 
              type="text" 
              className="conn-input" 
              placeholder="localhost" 
              value={modalHost}
              onChange={(e) => setModalHost(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>
          <div className="block-field">
            <label className="block-label">Port</label>
            <input // ignore-reusable 
              type="text" 
              className="conn-input" 
              placeholder="5432" 
              value={modalPort}
              onChange={(e) => setModalPort(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>
          
          <div className="block-field" style={{ gridColumn: '1 / -1' }}>
            <label className="block-label">Database</label>
            <input // ignore-reusable 
              type="text" 
              className="conn-input" 
              placeholder="postgres" 
              value={modalDb}
              onChange={(e) => setModalDb(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          <div className="block-field">
            <label className="block-label">User</label>
            <input // ignore-reusable 
              type="text" 
              className="conn-input" 
              placeholder="postgres" 
              value={modalUser}
              onChange={(e) => setModalUser(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>
          <div className="block-field">
            <label className="block-label">Password</label>
            <input // ignore-reusable 
              type="text" 
              className="conn-input" 
              placeholder="password" 
              value={modalPass}
              onChange={(e) => setModalPass(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--border-color)', paddingTop: '16px', marginTop: '8px' }}>
            <h4 style={{ fontSize: 'var(--text-md)', fontWeight: 600, color: 'var(--text-main)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Shield size={16} className="text-primary" />
              <span>Alternative User Profiles / Credentials</span>
            </h4>
            
            {modalProfiles.length > 0 && (
              <div style={{ 
                maxHeight: '120px', 
                overflowY: 'auto', 
                border: '1px solid var(--border-color)', 
                borderRadius: 'var(--border-radius-sm)',
                marginBottom: '12px',
                background: 'var(--bg-surface-inset)'
              }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                      <th style={{ padding: '6px 10px', fontWeight: 600, color: 'var(--text-muted)' }}>Role/Name</th>
                      <th style={{ padding: '6px 10px', fontWeight: 600, color: 'var(--text-muted)' }}>Username</th>
                      <th style={{ padding: '6px 10px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalProfiles.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '6px 10px', fontWeight: 500 }}>{p.roleName}</td>
                        <td style={{ padding: '6px 10px', fontFamily: 'var(--font-mono)' }}>{p.username}</td>
                        <td style={{ padding: '6px 10px', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn-action danger"
                            style={{ padding: '2px 6px', height: 'auto', display: 'inline-flex', alignItems: 'center' }}
                            onClick={() => handleDeleteModalProfile(p.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: '1fr 1fr 1fr auto', 
              gap: '8px', 
              alignItems: 'end',
              background: 'var(--bg-surface)',
              border: '1px dashed var(--border-color)',
              borderRadius: 'var(--border-radius-sm)',
              padding: '12px'
            }}>
              <div>
                <label className="block-label" style={{ fontSize: 'var(--text-xs)', marginBottom: '4px' }}>Role / Name</label>
                <Input 
                  type="text" 
                  className="conn-input" 
                  style={{ height: '32px', fontSize: 'var(--text-sm)' }}
                  placeholder="e.g. Read Only" 
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                />
              </div>
              <div>
                <label className="block-label" style={{ fontSize: 'var(--text-xs)', marginBottom: '4px' }}>Username</label>
                <Input 
                  type="text" 
                  className="conn-input" 
                  style={{ height: '32px', fontSize: 'var(--text-sm)' }}
                  placeholder="e.g. ro_user" 
                  value={newProfileUser}
                  onChange={(e) => setNewProfileUser(e.target.value)}
                />
              </div>
              <div>
                <label className="block-label" style={{ fontSize: 'var(--text-xs)', marginBottom: '4px' }}>Password</label>
                <Input 
                  type="password" 
                  className="conn-input" 
                  style={{ height: '32px', fontSize: 'var(--text-sm)' }}
                  placeholder="Password" 
                  value={newProfilePass}
                  onChange={(e) => setNewProfilePass(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn-sidebar-conn primary"
                style={{ height: '32px', padding: '0 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                onClick={handleAddModalProfile}
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
});

ConnectionPanel.displayName = 'ConnectionPanel';

export default React.memo(ConnectionPanel);
