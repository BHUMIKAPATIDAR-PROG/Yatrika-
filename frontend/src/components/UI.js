import React, { useEffect } from 'react';
import Icon from './Icons';

export const Spinner = ({ light, lg }) => <span className={`spinner${light ? ' light' : ''}${lg ? ' lg' : ''}`} role="progressbar" aria-label="Loading" />;

export const Loader = ({ text = 'Loading…' }) => (
  <div className="loader">
    <Spinner lg />
    <span>{text}</span>
  </div>
);

export function Empty({ icon = 'bus', title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={34} /></div>
      <h3>{title}</h3>
      <div className="muted">{children}</div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export const Alert = ({ type = 'error', children }) => (children ? <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : 'status'}>{children}</div> : null);

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          {onClose && <button className="modal-x" onClick={onClose} aria-label="Close">×</button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ title, message, confirmText = 'Confirm', danger, busy, onConfirm, onClose }) {
  return (
    <Modal
      title={title}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>Keep it</button>
          <button className={`btn ${danger ? 'btn-danger' : ''}`} onClick={onConfirm} disabled={busy}>
            {busy && <Spinner light />} {confirmText}
          </button>
        </>
      }
    >
      <div>{message}</div>
    </Modal>
  );
}

/** Labelled input/select/textarea with inline error. */
export function Field({ label, error, hint, as = 'input', children, className = '', id, ...props }) {
  const fid = id || `f-${(props.name || label || '').toString().replace(/\W+/g, '-')}`;
  const Tag = as === 'select' ? 'select' : as === 'textarea' ? 'textarea' : 'input';
  const cls = `${as === 'select' ? 'select' : as === 'textarea' ? 'textarea' : 'input'}${error ? ' invalid' : ''}`;
  return (
    <div className={`field ${className}`}>
      {label && <label htmlFor={fid}>{label}</label>}
      <Tag id={fid} className={cls} aria-invalid={Boolean(error)} {...props}>{children}</Tag>
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

export function Stars({ value = 0, size = 16 }) {
  return (
    <span className="stars" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={size} className={i <= Math.round(value) ? '' : 'off'} />
      ))}
    </span>
  );
}

export function RatingPill({ rating, count }) {
  if (!count) return <span className="rating-pill none"><Icon name="star" size={12} /> New</span>;
  const cls = rating >= 4 ? '' : rating >= 3 ? 'mid' : 'low';
  return <span className={`rating-pill ${cls}`}><Icon name="star" size={12} /> {rating.toFixed(1)}</span>;
}

export function StarPicker({ value, onChange }) {
  return (
    <div className="row" style={{ gap: 4 }} role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" className="btn-ghost" style={{ border: 0, background: 'none', padding: 2, color: i <= value ? '#f2b01e' : '#d6cfbd' }} onClick={() => onChange(i)} aria-label={`${i} star`}>
          <Icon name="star" size={30} />
        </button>
      ))}
    </div>
  );
}

export function Pager({ page, pages, total, onChange }) {
  if (pages <= 1) return <div className="pager muted small">{total} record{total === 1 ? '' : 's'}</div>;
  return (
    <div className="pager">
      <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Prev</button>
      <span className="muted">Page {page} of {pages} · {total} records</span>
      <button className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next →</button>
    </div>
  );
}

export function StatusBadge({ status }) {
  const map = {
    confirmed: 'badge-green', captured: 'badge-green', processed: 'badge-green', resolved: 'badge-green', refunded: 'badge-green',
    cancelled: 'badge-red', failed: 'badge-red', expired: 'badge-red',
    pending_payment: 'badge-amber', pending: 'badge-amber', refund_pending: 'badge-amber', in_progress: 'badge-amber', confirming: 'badge-amber', created: 'badge-amber', open: 'badge-blue',
    partially_refunded: 'badge-blue',
  };
  return <span className={`badge ${map[status] || ''}`}>{String(status).replace(/_/g, ' ')}</span>;
}

export const useDocTitle = (title) => {
  useEffect(() => {
    document.title = title ? `${title} – Yatrika` : 'Yatrika – Online Bus Booking';
  }, [title]);
};
