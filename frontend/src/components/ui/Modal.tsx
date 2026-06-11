import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  id: string;
  title: string | React.ReactNode;
  icon?: React.ReactNode;
  subtitle?: string | React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  isOpen: boolean;
  onClose: () => void;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const CLOSE_SVG = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/>
    <line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);

const Modal: React.FC<ModalProps> = ({
  id,
  title,
  icon,
  subtitle,
  size = 'md',
  isOpen,
  onClose,
  headerRight,
  footer,
  children
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Only close the topmost modal (last overlay in DOM)
        const overlays = document.querySelectorAll('.sqlnb-modal-overlay');
        const thisOverlay = document.getElementById(`sqlnb-modal-${id}`);
        if (overlays.length > 0 && overlays[overlays.length - 1] === thisOverlay) {
          onClose();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose, id]);

  if (!isOpen) return null;

  return createPortal(
    <div 
      className="sqlnb-modal-overlay" 
      id={`sqlnb-modal-${id}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className={`sqlnb-modal sqlnb-modal-${size}`}>
        <div className="sqlnb-modal-header">
          <div className="sqlnb-modal-title">
            {icon && <span className="sqlnb-modal-icon">{icon}</span>}
            <span>{title}</span>
            {subtitle && <span className="sqlnb-modal-subtitle">{subtitle}</span>}
          </div>
          <div className="sqlnb-modal-header-actions">
            {headerRight && <span>{headerRight}</span>}
            <button className="sqlnb-modal-close" title="Close (Esc)" onClick={onClose}>
              {CLOSE_SVG}
            </button>
          </div>
        </div>
        <div className="sqlnb-modal-body" id={`sqlnb-modal-body-${id}`}>
          {children}
        </div>
        {footer && (
          <div className="sqlnb-modal-footer" id={`sqlnb-modal-footer-${id}`}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
