import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  count?: number;
  timestamp?: number;
}

interface ToastItemProps {
  toast: Toast;
  onClose: (id: string) => void;
}

export const ToastItem: React.FC<ToastItemProps> = ({ toast, onClose }) => {
  const [isHovered, setIsHovered] = useState(false);
  const remainingRef = React.useRef(6000);
  const startTimeRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    remainingRef.current = 6000;
  }, [toast.count, toast.timestamp]);

  useEffect(() => {
    if (isHovered) {
      if (startTimeRef.current !== null) {
        const elapsed = Date.now() - startTimeRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
        startTimeRef.current = null;
      }
      return;
    }

    startTimeRef.current = Date.now();
    const timer = setTimeout(() => {
      onClose(toast.id);
    }, remainingRef.current);

    return () => {
      clearTimeout(timer);
      if (startTimeRef.current !== null) {
        const elapsed = Date.now() - startTimeRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      }
    };
  }, [isHovered, toast.id, onClose, toast.count, toast.timestamp]);

  const renderIcon = () => {
    switch (toast.type) {
      case 'success':
        return <CheckCircle2 size={16} />;
      case 'error':
        return <AlertCircle size={16} />;
      case 'info':
      default:
        return <Info size={16} />;
    }
  };

  return (
    <div
      className={`toast-item toast-${toast.type}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="toast-body">
        <span className="toast-icon">
          {renderIcon()}
        </span>
        <span className="toast-message">
          {toast.message}
          {toast.count && toast.count > 1 ? (
            <span className="toast-badge" style={{
              marginLeft: '8px',
              padding: '2px 6px',
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
              backgroundColor: 'color-mix(in srgb, var(--text-main) 15%, transparent)',
              borderRadius: 'var(--border-radius-md)',
              color: 'var(--text-muted)',
              display: 'inline-block',
              verticalAlign: 'middle'
            }}>
              x{toast.count}
            </span>
          ) : null}
        </span>
        <button className="toast-close-btn" onClick={() => onClose(toast.id)} aria-label="Close notification">
          &times;
        </button>
      </div>
    </div>
  );
};
