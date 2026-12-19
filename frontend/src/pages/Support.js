import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Empty, Field, Spinner, StatusBadge, useDocTitle } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api';
import { fmtDateTime } from '../utils/format';

const CATS = [['booking', 'Booking'], ['payment', 'Payment'], ['refund', 'Refund'], ['cancellation', 'Cancellation'], ['bus', 'Bus / operator'], ['account', 'Account'], ['other', 'Other']];

export function SupportForm({ onDone, compact }) {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: user ? user.name : '', email: user ? user.email : '', mobile: user ? user.mobile || '' : '', category: 'booking', subject: '', message: '', pnr: '' });
  const [er, setEr] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    const x = {};
    if (f.name.trim().length < 2) x.name = 'Enter your name';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) x.email = 'Enter a valid email';
    if (f.mobile && !/^[6-9]\d{9}$/.test(f.mobile)) x.mobile = 'Enter a valid 10-digit number';
    if (f.subject.trim().length < 4) x.subject = 'Add a short subject';
    if (f.message.trim().length < 10) x.message = 'Please describe your issue (min 10 characters)';
    setEr(x); if (Object.keys(x).length) return;
    setBusy(true);
    try { const r = await api.post('/support', f); toast.success(r.message); setF({ ...f, subject: '', message: '', pnr: '' }); onDone && onDone(); } catch (e2) { toast.error(e2.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className="grid-2">
        <Field label="Your name" value={f.name} onChange={set('name')} error={er.name} />
        <Field label="Email" type="email" value={f.email} onChange={set('email')} error={er.email} />
        <Field label="Mobile (optional)" inputMode="numeric" maxLength={10} value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value.replace(/\D/g, '') })} error={er.mobile} />
        {!compact && <Field label="Category" as="select" value={f.category} onChange={set('category')}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Field>}
        <Field label="PNR (if related to a booking)" value={f.pnr} onChange={(e) => setF({ ...f, pnr: e.target.value.toUpperCase() })} maxLength={20} />
        <Field label="Subject" value={f.subject} onChange={set('subject')} error={er.subject} />
      </div>
      <Field label="How can we help?" as="textarea" value={f.message} onChange={set('message')} error={er.message} maxLength={3000} />
      <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />} Submit request</button>
    </form>
  );
}

function Thread({ t, onReply }) {
  const toast = useToast();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (msg.trim().length < 2) return;
    setBusy(true);
    try { await api.post(`/support/${t._id}/reply`, { message: msg }); setMsg(''); onReply(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <details className="card card-pad ticket-t">
      <summary><div className="row between wrap"><b>{t.subject}</b><StatusBadge status={t.status} /></div><span className="muted small">#{String(t._id).slice(-6).toUpperCase()} · {fmtDateTime(t.createdAt)}</span></summary>
      <div className="thread">
        <div className="msg user"><b>You</b><p>{t.message}</p></div>
        {t.replies.map((r, i) => <div key={i} className={`msg ${r.by}`}><b>{r.by === 'admin' ? 'Yatrika Support' : 'You'} <span className="muted small">· {fmtDateTime(r.at)}</span></b><p>{r.message}</p></div>)}
        <div className="row" style={{ alignItems: 'flex-end' }}><Field className="grow" as="textarea" label="Add a reply" value={msg} onChange={(e) => setMsg(e.target.value)} style={{ minHeight: 60 }} /><button className="btn" style={{ marginBottom: 14 }} onClick={send} disabled={busy}>{busy ? <Spinner light /> : 'Send'}</button></div>
      </div>
    </details>
  );
}

export default function Support() {
  useDocTitle('Help & support');
  const { user } = useAuth();
  const [tickets, setTickets] = useState(null);
  const load = useCallback(() => { if (user) api.get('/support/mine').then((r) => setTickets(r.tickets)).catch(() => setTickets([])); }, [user]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="page"><div className="container" style={{ maxWidth: 900 }}>
      <h1>Help &amp; support</h1>
      <p className="muted">Questions about a booking, payment or refund? Send us a request – we usually reply within 24 hours.</p>
      <div className="faq card card-pad mb-2">
        <h3>Quick answers</h3>
        <details><summary>How long are my seats held?</summary><p className="muted">Seats are held for 5 minutes after you continue to passenger details. Complete payment within that time.</p></details>
        <details><summary>When will I get my refund?</summary><p className="muted">Refunds are sent to your original payment method within 5–7 working days after cancellation. See the <Link className="link" to="/cancellation-policy">cancellation policy</Link>.</p></details>
        <details><summary>Money was deducted but I got no ticket</summary><p className="muted">Open My bookings – confirmation can take a minute. If the booking is not confirmed, the amount is refunded automatically; otherwise raise a request below with the PNR.</p></details>
      </div>
      <div className="card card-pad mb-3"><h3>New request</h3><SupportForm onDone={load} /></div>
      {user ? (
        <>
          <h2 style={{ fontSize: '1.4rem' }}>My requests</h2>
          {!tickets && <div className="skeleton" style={{ height: 70 }} />}
          {tickets && tickets.length === 0 && <Empty icon="chat" title="No requests yet">Your support conversations will appear here.</Empty>}
          {tickets && tickets.map((t) => <Thread key={t._id} t={t} onReply={load} />)}
        </>
      ) : <Alert type="info"><Link className="link" to="/login" state={{ from: '/support' }}>Log in</Link> to track replies to your requests.</Alert>}
    </div></div>
  );
}
