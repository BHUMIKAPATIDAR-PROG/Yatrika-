import React, { useEffect, useState } from 'react';
import { Alert, Pager, Spinner } from '../../components/UI';
import Icon from '../../components/Icons';

export function SearchInput({ value, onChange, placeholder = 'Search…' }) {
  const [v, setV] = useState(value || '');
  useEffect(() => { const t = setTimeout(() => v !== (value || '') && onChange(v), 350); return () => clearTimeout(t); }, [v]); // eslint-disable-line
  return (
    <div style={{ position: 'relative', minWidth: 220 }}>
      <Icon name="search" size={17} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--muted)' }} />
      <input className="input" style={{ paddingLeft: 38 }} value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

/** columns: [{ key, label, render?(row), align? }] */
export function DataTable({ list, columns, empty = 'No records found.', actions }) {
  const { items, loading, error, page, pages, total, setPage } = list;
  return (
    <div className="card">
      {error && <div style={{ padding: 16 }}><Alert>{error}</Alert></div>}
      <div className="table-wrap" style={{ opacity: loading && items.length ? 0.55 : 1 }}>
        <table className="table">
          <thead><tr>{columns.map((c) => <th key={c.key} style={{ textAlign: c.align }}>{c.label}</th>)}{actions && <th style={{ textAlign: 'right' }}>Actions</th>}</tr></thead>
          <tbody>
            {loading && !items.length && <tr><td colSpan={columns.length + 1} className="center" style={{ padding: 40 }}><Spinner /></td></tr>}
            {!loading && !items.length && !error && <tr><td colSpan={columns.length + 1} className="center muted" style={{ padding: 40 }}>{empty}</td></tr>}
            {items.map((row) => (
              <tr key={row._id || row.key}>
                {columns.map((c) => <td key={c.key} style={{ textAlign: c.align }}>{c.render ? c.render(row) : row[c.key]}</td>)}
                {actions && <td><div className="actions">{actions(row)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={pages} total={total} onChange={setPage} />
    </div>
  );
}

export const PageHead = ({ title, children, sub }) => (
  <div className="row between wrap mb-2" style={{ alignItems: 'flex-end' }}>
    <div><h1 className="admin-h" style={{ marginBottom: 0 }}>{title}</h1>{sub && <span className="muted small">{sub}</span>}</div>
    <div className="row wrap" style={{ gap: 10 }}>{children}</div>
  </div>
);

export const IconBtn = ({ icon, label, onClick, danger }) => (
  <button className="btn btn-ghost btn-sm" onClick={onClick} title={label} aria-label={label} style={danger ? { color: 'var(--red)' } : undefined}><Icon name={icon} size={16} /></button>
);
