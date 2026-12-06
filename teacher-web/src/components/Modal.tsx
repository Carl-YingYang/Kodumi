import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

/**
 * Neo-brutalist modal + confirm dialog used by the Game management screens.
 * Closes on Escape and on overlay clicks; content clicks stay inside.
 */
export function Modal({
  labelledBy,
  title,
  onClose,
  children,
  small = false,
}: {
  labelledBy: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
  small?: boolean;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <section
        className={`neo-card modal-card${small ? ' modal-card-sm' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id={labelledBy} className="section-title">
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

/** Small confirmation modal for destructive actions (pause, archive, remove). */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  busy = false,
  danger = false,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  danger?: boolean;
}) {
  return (
    <Modal labelledBy="confirm-dialog-title" title={title} onClose={onCancel} small>
      <p className="muted" style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5 }}>
        {message}
      </p>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Working...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
