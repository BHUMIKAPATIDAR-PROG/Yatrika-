import React, { useState } from 'react';
import { Alert, Confirm, Field, Modal, Spinner, StatusBadge, useDocTitle } from '../../components/UI';
import Icon from '../../components/Icons';
import { useToast } from '../../context/ToastContext';
import { api } from '../../api';
import { addDays, fmtDateTime, fmtTime, istDate, money } from '../../utils/format';
import { useList } from './hooks';
import { DataTable, IconBtn, PageHead, SearchInput } from './Shared';

/* ------------------------------------------------------------------ Schedules */
export function Schedules() {
  useDocTitle('Schedules – Admin');
  const toast = useToast();
  const today = istDate();
  const list = useList('/admin/schedules', { date: today });
  const [gen, setGen] = useState(null);
  const [cancel, setCancel] = useState(null);
  const [busy, setBusy] = useState(false);

  const generate = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api.post('/admin/schedules/generate', { from: gen.from, to: gen.to }); toast.success(r.message); setGen(null); list.reload(); } catch (e2) { toast.error(e2.message); } finally { setBusy(false); }
  };
  const doCancel = async () => {
    setBusy(true);
    try { const r = await api.put(`/admin/schedules/${cancel._id}`, { status: 'cancelled' }); toast.success(r.message); setCancel(null); list.reload(); } catch (e) { toast.error(e.message); setCancel(null); } finally { setBusy(false); }
  };
  const reopen = async (s) => { try { await api.put(`/admin/schedules/${s._id}`, { status: 'scheduled' }); toast.success('Trip re-opened for sale.'); list.reload(); } catch (e) { toast.error(e.message); } };

  return (
    <div>
      <PageHead title="Schedules" sub="One row per bus departure. Schedules for the next days are generated automatically.">
        <input type="date" className="input" style={{ width: 'auto' }} value={list.query.date || ''} onChange={(e) => list.setQuery({ date: e.target.value })} aria-label="Date" />
        <select className="select" style={{ width: 'auto' }} value={list.query.status || ''} onChange={(e) => list.setQuery({ status: e.target.value })} aria-label="Status"><option value="">All</option><option value="scheduled">Scheduled</option><option value="cancelled">Cancelled</option></select>
        <button className="btn btn-primary" onClick={() => setGen({ from: today, to: addDays(today, 6) })}><Icon name="plus" size={16} /> Generate schedules</button>
      </PageHead>
      <DataTable list={list} empty="No trips on this date."
        columns={[
          { key: 'bus', label: 'Bus', render: (s) => <div><b>{s.bus ? s.bus.name : '-'}</b><div className="muted small">{s.bus && s.bus.operator.name}</div></div> },
          { key: 'route', label: 'Route', render: (s) => (s.route ? `${s.route.fromName} → ${s.route.toName}` : '-') },
          { key: 'dep', label: 'Departure', render: (s) => `${s.date} · ${fmtTime(s.departureAt)}` },
          { key: 'seats', label: 'Seats', render: (s) => { const st = s.seatStats; const booked = st.booked || 0; const locked = st.locked || 0; const total = booked + locked + (st.available || 0); return <span><b>{booked}</b>/{total} booked{locked ? <span className="muted small"> · {locked} held</span> : null}</span>; } },
          { key: 'mult', label: 'Price ×', render: (s) => s.priceMultiplier },
          { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status === 'scheduled' ? 'confirmed' : 'cancelled'} /> },
        ]}
        actions={(s) => (s.status === 'scheduled' ? <button className="btn btn-sm btn-outline" style={{ color: 'var(--red)' }} onClick={() => setCancel(s)}>Cancel trip</button> : <button className="btn btn-sm btn-outline" onClick={() => reopen(s)}>Re-open</button>)} />
      {gen && (
        <Modal title="Generate schedules" onClose={() => setGen(null)} footer={<><button className="btn btn-outline" onClick={() => setGen(null)}>Close</button><button className="btn btn-primary" form="genform" disabled={busy}>{busy && <Spinner />} Generate</button></>}>
          <form id="genform" onSubmit={generate}><p className="muted">Creates trips and seat maps for every active bus in the date range (max 31 days). Existing schedules are kept.</p>
            <div className="grid-2"><Field label="From date" type="date" min={today} value={gen.from} onChange={(e) => setGen({ ...gen, from: e.target.value })} /><Field label="To date" type="date" min={gen.from} value={gen.to} onChange={(e) => setGen({ ...gen, to: e.target.value })} /></div></form>
        </Modal>
      )}
      {cancel && <Confirm title="Cancel this trip?" danger confirmText="Cancel trip & refund" busy={busy} onClose={() => setCancel(null)} onConfirm={doCancel} message="All confirmed bookings on this trip will be cancelled and refunded in full (including the convenience fee). Customers are notified." />}
    </div>
  );
}

/* ------------------------------------------------------------------ Bookings */
export function Bookings() {
  useDocTitle('Bookings – Admin');
  const toast = useToast();
  const list = useList('/admin/bookings');
  const [detail, setDetail] = useState(null);
  const [cancel, setCancel] = useState(null);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);

  const open = async (b) => { try { setDetail(await api.get(`/admin/bookings/${b._id}`)); } catch (e) { toast.error(e.message); } };
  const doCancel = async () => {
    setBusy(true);
    try { await api.post(`/admin/bookings/${cancel._id}/cancel`, { fullRefund: full, reason: full ? 'Cancelled by admin – full refund' : 'Cancelled by admin' }); toast.success('Booking cancelled.'); setCancel(null); setDetail(null); list.reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const board = async (b) => { try { const r = await api.post(`/admin/tickets/${b.pnr}/board`); toast.success(r.message); setDetail(null); list.reload(); } catch (e) { toast.error(e.message); } };

  return (
    <div>
      <PageHead title="Bookings" sub={`${list.total} bookings`}>
        <SearchInput value={list.query.q} onChange={(q) => list.setQuery({ q })} placeholder="PNR, name, mobile, email, city" />
        <input type="date" className="input" style={{ width: 'auto' }} value={list.query.date || ''} onChange={(e) => list.setQuery({ date: e.target.value })} aria-label="Journey date" />
        <select className="select" style={{ width: 'auto' }} value={list.query.status || ''} onChange={(e) => list.setQuery({ status: e.target.value })} aria-label="Status"><option value="">All (paid)</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option><option value="failed">Failed</option><option value="pending_payment">Pending payment</option><option value="expired">Expired</option></select>
      </PageHead>
      <DataTable list={list}
        columns={[
          { key: 'pnr', label: 'PNR', render: (b) => <b>{b.pnr}</b> },
          { key: 'user', label: 'Customer', render: (b) => <div>{b.user ? b.user.name : '-'}<div className="muted small">{b.contact.mobile}</div></div> },
          { key: 'route', label: 'Route', render: (b) => `${b.fromName} → ${b.toName}` },
          { key: 'journey', label: 'Journey', render: (b) => fmtDateTime(b.departureAt) },
          { key: 'seats', label: 'Seats', render: (b) => b.seats.map((s) => s.seatNumber).join(', ') },
          { key: 'amt', label: 'Amount', render: (b) => money(b.fare.total) },
          { key: 'status', label: 'Status', render: (b) => <div><StatusBadge status={b.status} />{b.boardedAt && <div className="muted small">boarded</div>}</div> },
        ]}
        actions={(b) => <IconBtn icon="arrow" label="View details" onClick={() => open(b)} />} />

      {detail && (
        <Modal wide title={`Booking ${detail.booking.pnr}`} onClose={() => setDetail(null)}
          footer={<>
            {detail.booking.status === 'confirmed' && !detail.booking.boardedAt && <button className="btn btn-outline" onClick={() => board(detail.booking)}>Mark as boarded</button>}
            {detail.booking.status === 'confirmed' && <button className="btn btn-danger" onClick={() => { setFull(false); setCancel(detail.booking); }}>Cancel booking</button>}
            <button className="btn" onClick={() => setDetail(null)}>Close</button></>}>
          {(() => { const b = detail.booking; const p = detail.payment; return (
            <div className="detail-grid">
              <div><h3>Journey</h3><p><b>{b.fromName} → {b.toName}</b><br />{b.busName} · {b.operatorName}<br />{fmtDateTime(b.departureAt)}<br />Boarding: {b.boarding && b.boarding.name}<br />Dropping: {b.dropping && b.dropping.name}</p>
                <h3>Customer</h3><p>{b.user && b.user.name}<br />{b.contact.mobile} · {b.contact.email}{b.contact.emergencyName && <><br />Emergency: {b.contact.emergencyName} {b.contact.emergencyMobile}</>}</p></div>
              <div><h3>Passengers</h3>{b.seats.map((s) => <div className="row between small" key={s.seatNumber}><span>{s.passenger.name}, {s.passenger.age} ({s.passenger.gender})</span><b>{s.seatNumber} · {money(s.price)}</b></div>)}
                <h3 className="mt-2">Fare</h3><div className="fare"><div><span>Base</span><span>{money(b.fare.baseFare)}</span></div>{b.fare.discount > 0 && <div className="disc"><span>Discount {b.coupon && b.coupon.code}</span><span>− {money(b.fare.discount)}</span></div>}<div><span>Taxes</span><span>{money(b.fare.taxes)}</span></div><div><span>Convenience fee</span><span>{money(b.fare.convenienceFee)}</span></div><div className="fare-total"><span>Total</span><span>{money(b.fare.total)}</span></div></div>
                {p && <p className="small mt-1">Payment: <StatusBadge status={p.status} /> {p.method} <br /><code>{p.razorpayPaymentId || p.razorpayOrderId}</code>{p.refund && p.refund.status !== 'none' && <><br />Refund {money(p.refund.amount)}: <StatusBadge status={p.refund.status} /></>}</p>}</div>
            </div>); })()}
        </Modal>
      )}
      {cancel && (
        <Confirm title="Cancel this booking?" danger confirmText="Cancel & refund" busy={busy} onClose={() => setCancel(null)} onConfirm={doCancel}
          message={<><p>Seats will be released and the customer notified.</p><label className="check"><input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} /> Refund 100% (including convenience fee) – e.g. operator-side issue</label><p className="muted small mt-1">Otherwise the standard cancellation policy applies.</p></>} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Payments */
export function Payments() {
  useDocTitle('Payments – Admin');
  const list = useList('/admin/payments');
  return (
    <div>
      <PageHead title="Payments" sub="Transaction history">
        <SearchInput value={list.query.q} onChange={(q) => list.setQuery({ q })} placeholder="Order / payment id" />
        <select className="select" style={{ width: 'auto' }} value={list.query.status || ''} onChange={(e) => list.setQuery({ status: e.target.value })} aria-label="Status"><option value="">All</option><option value="captured">Captured</option><option value="created">Created</option><option value="failed">Failed</option><option value="refund_pending">Refund pending</option><option value="refunded">Refunded</option><option value="partially_refunded">Partially refunded</option></select>
      </PageHead>
      <DataTable list={list}
        columns={[
          { key: 'date', label: 'Date', render: (p) => fmtDateTime(p.createdAt) },
          { key: 'pnr', label: 'Booking', render: (p) => (p.booking ? <div><b>{p.booking.pnr}</b><div className="muted small">{p.booking.fromName} → {p.booking.toName}</div></div> : '–') },
          { key: 'user', label: 'Customer', render: (p) => (p.user ? p.user.name : '–') },
          { key: 'ids', label: 'Razorpay IDs', render: (p) => <div className="small"><code>{p.razorpayOrderId}</code><br /><code>{p.razorpayPaymentId || '—'}</code></div> },
          { key: 'method', label: 'Method', render: (p) => (p.method || '–').toUpperCase() },
          { key: 'amount', label: 'Amount', render: (p) => <b>{money(p.amount)}</b> },
          { key: 'status', label: 'Status', render: (p) => <div><StatusBadge status={p.status} />{p.failureReason && <div className="muted small">{p.failureReason}</div>}{p.seeded && <div className="muted small">demo data</div>}</div> },
        ]} />
    </div>
  );
}

/* ------------------------------------------------------------------ Refunds */
export function Refunds() {
  useDocTitle('Refunds – Admin');
  const toast = useToast();
  const list = useList('/admin/refunds');
  const [busyId, setBusyId] = useState(null);
  const act = async (id, path, okMsg) => {
    setBusyId(id);
    try { const r = await api.post(`/admin/refunds/${id}/${path}`); toast.success(okMsg || r.message); if (r.message && /failed/i.test(r.message)) toast.error(r.message); list.reload(); } catch (e) { toast.error(e.message); } finally { setBusyId(null); }
  };
  return (
    <div>
      <PageHead title="Refunds" sub="Cancellations and failed payments that need money returned">
        <select className="select" style={{ width: 'auto' }} value={list.query.status || ''} onChange={(e) => list.setQuery({ status: e.target.value })} aria-label="Refund status"><option value="">All</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="processed">Processed</option></select>
      </PageHead>
      <Alert type="info">Refunds are sent to Razorpay automatically. If one shows <b>failed</b> (e.g. insufficient balance), top up your Razorpay balance and press <b>Retry</b>. Use <b>Mark processed</b> only if you refunded manually.</Alert>
      <DataTable list={list}
        columns={[
          { key: 'req', label: 'Requested', render: (p) => (p.refund.requestedAt ? fmtDateTime(p.refund.requestedAt) : '–') },
          { key: 'pnr', label: 'Booking', render: (p) => (p.booking ? <div><b>{p.booking.pnr}</b><div className="muted small">{p.booking.fromName} → {p.booking.toName}</div></div> : '–') },
          { key: 'user', label: 'Customer', render: (p) => (p.user ? <div>{p.user.name}<div className="muted small">{p.user.email}</div></div> : '–') },
          { key: 'paid', label: 'Paid', render: (p) => money(p.amount) },
          { key: 'ref', label: 'Refund', render: (p) => <div><b>{money(p.refund.amount)}</b><div className="muted small">{p.refund.percent}%</div></div> },
          { key: 'status', label: 'Status', render: (p) => <div><StatusBadge status={p.refund.status} />{p.refund.status === 'failed' && p.refund.note && <div className="muted small" style={{ maxWidth: 220 }}>{p.refund.note}</div>}</div> },
        ]}
        actions={(p) => (['pending', 'failed'].includes(p.refund.status) ? (<>
          <button className="btn btn-sm" disabled={busyId === p._id} onClick={() => act(p._id, 'retry')}>{busyId === p._id ? <Spinner light /> : 'Retry'}</button>
          <button className="btn btn-sm btn-outline" disabled={busyId === p._id} onClick={() => act(p._id, 'mark-processed')}>Mark processed</button></>) : null)} />
    </div>
  );
}
