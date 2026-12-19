import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Alert, Confirm, Field, Modal, Spinner, Stars, StatusBadge, useDocTitle } from '../../components/UI';
import Icon from '../../components/Icons';
import { useToast } from '../../context/ToastContext';
import { api, download } from '../../api';
import { addDays, fmtDate, fmtDateTime, istDate, money, moneyRound } from '../../utils/format';
import { useList } from './hooks';
import { DataTable, IconBtn, PageHead, SearchInput } from './Shared';

/* ------------------------------------------------------------------ Coupons */
const blankCoupon = () => ({ code: '', title: '', description: '', type: 'percent', value: 10, maxDiscount: 0, minAmount: 0, validFrom: istDate(), validTo: addDays(istDate(), 180), usageLimit: 0, perUserLimit: 1, showOnHome: true, active: true });

export function Coupons() {
  useDocTitle('Coupons – Admin');
  const toast = useToast();
  const list = useList('/admin/coupons');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { ...edit, value: Number(edit.value), maxDiscount: Number(edit.maxDiscount), minAmount: Number(edit.minAmount), usageLimit: Number(edit.usageLimit), perUserLimit: Number(edit.perUserLimit), validFrom: new Date(`${String(edit.validFrom).slice(0, 10)}T00:00:00+05:30`), validTo: new Date(`${String(edit.validTo).slice(0, 10)}T23:59:59+05:30`) };
      delete body._id; delete body.__v; delete body.createdAt; delete body.updatedAt; delete body.usedCount;
      if (edit._id) await api.put(`/admin/coupons/${edit._id}`, body); else await api.post('/admin/coupons', body);
      toast.success('Coupon saved.'); setEdit(null); list.reload();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { await api.del(`/admin/coupons/${del._id}`); toast.success('Coupon deleted.'); setDel(null); list.reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };

  return (
    <div>
      <PageHead title="Coupons" sub="Offers and discounts">
        <button className="btn btn-primary" onClick={() => { setEdit(blankCoupon()); setErr(''); }}><Icon name="plus" size={16} /> New coupon</button>
      </PageHead>
      <DataTable list={list}
        columns={[
          { key: 'code', label: 'Code', render: (c) => <code style={{ fontWeight: 800 }}>{c.code}</code> },
          { key: 'title', label: 'Offer', render: (c) => <div><b>{c.title}</b><div className="muted small">{c.type === 'percent' ? `${c.value}%${c.maxDiscount ? ` up to ₹${c.maxDiscount}` : ''}` : `Flat ₹${c.value}`}{c.minAmount ? ` · min ₹${c.minAmount}` : ''}</div></div> },
          { key: 'valid', label: 'Validity', render: (c) => `${fmtDate(c.validFrom)} – ${fmtDate(c.validTo)}` },
          { key: 'used', label: 'Used', render: (c) => `${c.usedCount}${c.usageLimit ? ` / ${c.usageLimit}` : ''}` },
          { key: 'active', label: 'Status', render: (c) => <StatusBadge status={c.active && new Date(c.validTo) > new Date() ? 'confirmed' : 'expired'} /> },
        ]}
        actions={(c) => (<><IconBtn icon="edit" label="Edit" onClick={() => { setEdit({ ...c, validFrom: c.validFrom.slice(0, 10), validTo: c.validTo.slice(0, 10) }); setErr(''); }} /><IconBtn icon="trash" label="Delete" danger onClick={() => setDel(c)} /></>)} />
      {edit && (
        <Modal wide title={edit._id ? `Edit ${edit.code}` : 'New coupon'} onClose={() => setEdit(null)} footer={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" form="cform" disabled={busy}>{busy && <Spinner />} Save coupon</button></>}>
          <form id="cform" onSubmit={save}><Alert>{err}</Alert>
            <div className="grid-2"><Field label="Code" required value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase().replace(/\s/g, '') })} disabled={Boolean(edit._id)} /><Field label="Title" required value={edit.title} onChange={set('title')} /></div>
            <Field label="Description" value={edit.description} onChange={set('description')} />
            <div className="grid-3"><Field label="Type" as="select" value={edit.type} onChange={set('type')}><option value="percent">Percent (%)</option><option value="flat">Flat (₹)</option></Field><Field label={edit.type === 'percent' ? 'Percent' : 'Amount (₹)'} type="number" min="1" max={edit.type === 'percent' ? 100 : undefined} required value={edit.value} onChange={set('value')} /><Field label="Max discount (₹, 0 = none)" type="number" min="0" value={edit.maxDiscount} onChange={set('maxDiscount')} disabled={edit.type === 'flat'} /></div>
            <div className="grid-3"><Field label="Minimum booking (₹)" type="number" min="0" value={edit.minAmount} onChange={set('minAmount')} /><Field label="Valid from" type="date" value={String(edit.validFrom).slice(0, 10)} onChange={set('validFrom')} /><Field label="Valid until" type="date" value={String(edit.validTo).slice(0, 10)} onChange={set('validTo')} /></div>
            <div className="grid-2"><Field label="Total usage limit (0 = unlimited)" type="number" min="0" value={edit.usageLimit} onChange={set('usageLimit')} /><Field label="Per-user limit (0 = unlimited)" type="number" min="0" value={edit.perUserLimit} onChange={set('perUserLimit')} /></div>
            <label className="check"><input type="checkbox" checked={edit.showOnHome} onChange={set('showOnHome')} /> Show on home page &amp; offers page</label>
            <label className="check mt-1"><input type="checkbox" checked={edit.active} onChange={set('active')} /> Active</label>
          </form>
        </Modal>
      )}
      {del && <Confirm title="Delete coupon?" danger confirmText="Delete" busy={busy} onClose={() => setDel(null)} onConfirm={remove} message={`Delete ${del.code}? Past bookings that used it are not affected.`} />}
    </div>
  );
}

/* ------------------------------------------------------------------ Reviews */
export function Reviews() {
  useDocTitle('Reviews – Admin');
  const toast = useToast();
  const list = useList('/admin/reviews');
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const patch = async (r, body) => { try { await api.put(`/admin/reviews/${r._id}`, body); list.reload(); } catch (e) { toast.error(e.message); } };
  const remove = async () => { setBusy(true); try { await api.del(`/admin/reviews/${del._id}`); toast.success('Review deleted.'); setDel(null); list.reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };
  return (
    <div>
      <PageHead title="Reviews" sub="Moderate ratings and choose what appears on the home page">
        <select className="select" style={{ width: 'auto' }} value={list.query.visible || ''} onChange={(e) => list.setQuery({ visible: e.target.value })} aria-label="Visibility"><option value="">All</option><option value="true">Visible</option><option value="false">Hidden</option></select>
      </PageHead>
      <DataTable list={list}
        columns={[
          { key: 'user', label: 'Customer', render: (r) => (r.user ? r.user.name : '–') },
          { key: 'bus', label: 'Bus', render: (r) => (r.bus ? <div><b>{r.bus.name}</b><div className="muted small">{r.bus.operator && r.bus.operator.name}</div></div> : '–') },
          { key: 'rating', label: 'Review', render: (r) => <div style={{ maxWidth: 380 }}><Stars value={r.rating} /><div><b>{r.title}</b></div><div className="muted small">{r.comment}</div></div> },
          { key: 'date', label: 'Date', render: (r) => fmtDate(r.createdAt) },
          { key: 'flags', label: 'Flags', render: (r) => <div className="row wrap" style={{ gap: 4 }}>{!r.visible && <span className="badge badge-red">Hidden</span>}{r.featured && <span className="badge badge-amber">Featured</span>}</div> },
        ]}
        actions={(r) => (<>
          <button className="btn btn-sm btn-outline" onClick={() => patch(r, { featured: !r.featured })}>{r.featured ? 'Unfeature' : 'Feature'}</button>
          <button className="btn btn-sm btn-outline" onClick={() => patch(r, { visible: !r.visible })}>{r.visible ? 'Hide' : 'Show'}</button>
          <IconBtn icon="trash" label="Delete" danger onClick={() => setDel(r)} /></>)} />
      {del && <Confirm title="Delete review?" danger confirmText="Delete" busy={busy} onClose={() => setDel(null)} onConfirm={remove} message="This permanently removes the review and updates the bus rating." />}
    </div>
  );
}

/* ------------------------------------------------------------------ Support */
export function SupportInbox() {
  useDocTitle('Support – Admin');
  const toast = useToast();
  const list = useList('/admin/support');
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const reply = async () => {
    if (msg.trim().length < 2) return;
    setBusy(true);
    try { const r = await api.post(`/admin/support/${open._id}/reply`, { message: msg }); setOpen(r.item); setMsg(''); toast.success('Reply sent.'); list.reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const status = async (s) => { try { const r = await api.put(`/admin/support/${open._id}`, { status: s }); setOpen(r.item); list.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <div>
      <PageHead title="Support" sub="Customer complaints and queries">
        <select className="select" style={{ width: 'auto' }} value={list.query.status || ''} onChange={(e) => list.setQuery({ status: e.target.value })} aria-label="Status"><option value="">All</option><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select>
      </PageHead>
      <DataTable list={list} empty="Inbox zero 🎉"
        columns={[
          { key: 'id', label: '#', render: (t) => `#${String(t._id).slice(-6).toUpperCase()}` },
          { key: 'who', label: 'From', render: (t) => <div>{t.name}<div className="muted small">{t.email}</div></div> },
          { key: 'subject', label: 'Subject', render: (t) => <div style={{ maxWidth: 320 }}><b>{t.subject}</b><div className="muted small">{t.category}{t.pnr ? ` · PNR ${t.pnr}` : ''}</div></div> },
          { key: 'date', label: 'Updated', render: (t) => fmtDateTime(t.updatedAt) },
          { key: 'replies', label: 'Replies', render: (t) => t.replies.length },
          { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.status} /> },
        ]}
        actions={(t) => <button className="btn btn-sm" onClick={() => { setOpen(t); setMsg(''); }}>Open</button>} />
      {open && (
        <Modal wide title={open.subject} onClose={() => setOpen(null)} footer={<>
          <select className="select" style={{ width: 'auto' }} value={open.status} onChange={(e) => status(e.target.value)} aria-label="Change status"><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select>
          <button className="btn" onClick={() => setOpen(null)}>Close</button></>}>
          <p className="muted small">{open.name} · {open.email}{open.mobile ? ` · ${open.mobile}` : ''}{open.pnr ? ` · PNR ${open.pnr}` : ''}</p>
          <div className="thread">
            <div className="msg user"><b>{open.name} <span className="muted small">· {fmtDateTime(open.createdAt)}</span></b><p>{open.message}</p></div>
            {open.replies.map((r, i) => <div key={i} className={`msg ${r.by}`}><b>{r.by === 'admin' ? 'Yatrika Support' : open.name} <span className="muted small">· {fmtDateTime(r.at)}</span></b><p>{r.message}</p></div>)}
          </div>
          <Field as="textarea" label="Your reply (also emailed to the customer)" value={msg} onChange={(e) => setMsg(e.target.value)} />
          <button className="btn btn-primary" onClick={reply} disabled={busy}>{busy && <Spinner />} Send reply</button>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Customers */
export function Users() {
  useDocTitle('Customers – Admin');
  const toast = useToast();
  const list = useList('/admin/users');
  const toggle = async (u) => { try { const r = await api.put(`/admin/users/${u._id}/block`, { blocked: !u.isBlocked }); toast.success(r.message); list.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <div>
      <PageHead title="Customers" sub={`${list.total} registered customers`}><SearchInput value={list.query.q} onChange={(q) => list.setQuery({ q })} placeholder="Name, email, mobile" /></PageHead>
      <DataTable list={list}
        columns={[
          { key: 'name', label: 'Customer', render: (u) => <div><b>{u.name}</b><div className="muted small">{u.email}</div></div> },
          { key: 'mobile', label: 'Mobile' },
          { key: 'bookings', label: 'Bookings' },
          { key: 'spent', label: 'Spent', render: (u) => moneyRound(u.spent) },
          { key: 'joined', label: 'Joined', render: (u) => fmtDate(u.createdAt) },
          { key: 'status', label: 'Status', render: (u) => (u.isActive === false ? <span className="badge">Deleted</span> : <StatusBadge status={u.isBlocked ? 'cancelled' : 'confirmed'} />) },
        ]}
        actions={(u) => (u.isActive === false ? null : <button className="btn btn-sm btn-outline" style={u.isBlocked ? undefined : { color: 'var(--red)' }} onClick={() => toggle(u)}>{u.isBlocked ? 'Unblock' : 'Block'}</button>)} />
    </div>
  );
}

/* ------------------------------------------------------------------ Reports */
export function Reports() {
  useDocTitle('Reports – Admin');
  const toast = useToast();
  const today = istDate();
  const [q, setQ] = useState({ from: addDays(today, -29), to: today, groupBy: 'day' });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async (e) => {
    e && e.preventDefault();
    setLoading(true); setError('');
    try { setData(await api.get('/admin/reports', q)); } catch (e2) { setError(e2.message); } finally { setLoading(false); }
  };
  React.useEffect(() => { run(); }, []); // eslint-disable-line
  const csv = async () => { try { await download('/admin/reports', `yatrika-report-${q.groupBy}-${q.from}_to_${q.to}.csv`, { ...q, format: 'csv' }); } catch (e) { toast.error(e.message); } };

  return (
    <div>
      <PageHead title="Reports" sub="Booking and revenue reports (by confirmation date)" />
      <form className="card card-pad row wrap mb-2" style={{ alignItems: 'flex-end', gap: 14 }} onSubmit={run}>
        <Field label="From" type="date" value={q.from} max={q.to} onChange={(e) => setQ({ ...q, from: e.target.value })} className="" />
        <Field label="To" type="date" value={q.to} min={q.from} max={today} onChange={(e) => setQ({ ...q, to: e.target.value })} />
        <Field label="Group by" as="select" value={q.groupBy} onChange={(e) => setQ({ ...q, groupBy: e.target.value })}><option value="day">Day</option><option value="route">Route</option><option value="operator">Operator</option></Field>
        <div className="row" style={{ marginBottom: 14 }}><button className="btn btn-primary" disabled={loading}>{loading && <Spinner />} Run report</button><button type="button" className="btn btn-outline" onClick={csv}><Icon name="download" size={16} /> Export CSV</button></div>
      </form>
      <Alert>{error}</Alert>
      {data && (
        <>
          <div className="kpi-grid mb-2">
            <div className="kpi card"><div><span className="muted small">Revenue</span><b>{moneyRound(data.totals.revenue)}</b></div></div>
            <div className="kpi card"><div><span className="muted small">Bookings</span><b>{data.totals.bookings}</b></div></div>
            <div className="kpi card"><div><span className="muted small">Seats sold</span><b>{data.totals.seats}</b></div></div>
            <div className="kpi card"><div><span className="muted small">Cancellations</span><b>{data.totals.cancelled}</b></div></div>
            <div className="kpi card"><div><span className="muted small">Refunds</span><b>{moneyRound(data.totals.refunds)}</b></div></div>
          </div>
          {data.rows.length > 0 && (
            <div className="card card-pad mb-2" style={{ height: 300 }}>
              <ResponsiveContainer><BarChart data={data.rows.slice(0, data.groupBy === 'day' ? 400 : 12)} margin={{ left: -10 }}><CartesianGrid stroke="#eee8da" vertical={false} /><XAxis dataKey="key" tick={{ fontSize: 10 }} interval="preserveStartEnd" tickLine={false} axisLine={false} /><YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip formatter={(v) => [money(v), 'Revenue']} /><Bar dataKey="revenue" fill="#ff9f1c" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
            </div>
          )}
          <div className="card"><div className="table-wrap"><table className="table"><thead><tr><th>{data.groupBy}</th><th>Bookings</th><th>Seats</th><th>Revenue</th><th>Cancelled</th><th>Refunds</th></tr></thead><tbody>
            {data.rows.map((r) => <tr key={r.key}><td><b>{r.key}</b></td><td>{r.bookings}</td><td>{r.seats}</td><td>{money(r.revenue)}</td><td>{r.cancelled}</td><td>{money(r.refunds)}</td></tr>)}
            {data.rows.length === 0 && <tr><td colSpan="6" className="center muted" style={{ padding: 30 }}>No data for this period.</td></tr>}
          </tbody></table></div></div>
        </>
      )}
    </div>
  );
}
