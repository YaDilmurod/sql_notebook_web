/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useCallback } from 'react';
import Modal from '../components/ui/Modal';

export interface ConfirmOptions {
  title: string | React.ReactNode;
  message: string | React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  isDanger?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'full';
}

interface ConfirmContextType {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextType | undefined>(undefined);

export const useConfirm = (): ConfirmContextType => {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error('useConfirm must be used within a ConfirmProvider');
  }
  return context;
};

interface ConfirmState extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ConfirmState | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({
        ...options,
        resolve,
      });
    });
  }, []);

  const handleCancel = useCallback(() => {
    if (state?.resolve) {
      state.resolve(false);
    }
    setState(null);
  }, [state]);

  const handleConfirm = useCallback(() => {
    if (state?.resolve) {
      state.resolve(true);
    }
    setState(null);
  }, [state]);

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      {state && (
        <Modal
          id="confirm-modal"
          title={state.title}
          isOpen={!!state}
          onClose={handleCancel}
          size={state.size || 'sm'}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px' }}>
            <div style={{ fontSize: 'var(--text-base)', color: 'var(--text-muted)', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>
              {state.message}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button 
                className="conn-modal-cancel-btn" 
                onClick={handleCancel}
              >
                {state.cancelLabel || 'Cancel'}
              </button>
              <button 
                className={state.isDanger ? 'btn-danger' : 'btn-primary'} 
                onClick={handleConfirm}
              >
                {state.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
};
