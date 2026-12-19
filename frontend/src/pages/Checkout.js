import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Countdown from '../components/Countdown';
import Icon from '../components/Icons';
import { Alert, Field, Loader, Modal, Spinner, useDocTitle } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api';
import { computeFare, fmtDateTime, fmtTime, money } from '../utils/format';
import { loadRazorpay } from '../utils/razorpay';
import DemoPay from '../components/DemoPay';

const MOBILE = /^[6-9]\d{9}$/;
const blank = (seat) => ({ seatNumber: seat, name: '', age: '', gender: '' });

export default function Checkout() {
  useDocTitle('Passenger details & payment');
  const { scheduleId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [trip, setTrip] = useState(null);
  const [lock, setLock] = useState(null);
  const [skew, setSkew] = useState(0);
  const [pax, setPax] = useState([]);
  const [contact, setContact] = useState({ mobile: user ? user.mobile : '', email: user ? user.email : '', emergencyName: '', emergencyMobile: '' });
  const [errors, setErrors] = useState({});
  const [coupon, setCoupon] = useState({ input: '', applied: null, busy: false, error: '' });
  const [offers, setOffers] = useState([]);
  const [payCfg, setPayCfg] = useState(null);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [booking, setBooking] = useState(null);
  const [phase, setPhase] = useState('idle'); // idle | creating | paying | verifying | pending | dismissed
  const [payError, setPayError] = useState('');
  const [demoOpen, setDemoOpen] = useState(false);
  const poll = useRef(null);
  const points = useRef(null);

  useEffect(() => {
    try { points.current = JSON.parse(sessionStorage.getItem(`yatrika_trip_${scheduleId}`) || 'null'); } catch (e) { points.current = null; }
    (async () => {
      try {
        const [t, l, c, o] = await Promise.all([
          api.get(`/buses/schedule/${scheduleId}`),
          api.get(`/seats/${scheduleId}/my-lock`),
          api.get('/payments/config'),
          api.get('/coupons').catch(() => ({ coupons: [] })),
        ]);
        if (!l.seats.length) { toast.error('Your seat hold has expired. Please select your seats again.'); nav(`/trip/${scheduleId}`, { replace: true }); return; }
        setTrip(t); setLock(l); setPayCfg(c); setOffers(o.coupons);
        setSkew(new Date(l.serverTime).getTime() - Date.now());
        const sorted = [...l.seats].sort((a, b) => a.deck.localeCompare(b.deck) || a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true }));
        setPax(sorted.map((s, i) => (i === 0 && user ? { ...blank(s.seatNumber), name: user.name, gender: user.gender || '' } : blank(s.seatNumber))));
      } catch (e) { setError(e.message); }
    })();
    return () => poll.current && clearInterval(poll.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleId]);

  const base = useMemo(() => (lock ? lock.seats.reduce((s, x) => s + x.price, 0) : 0), [lock]);
  const fare = useMemo(() => computeFare(base, coupon.applied ? coupon.applied.discount : 0), [base, coupon.applied]);

  const setP = (i, k, v) => { setPax((p) => p.map((x, j) => (j === i ? { ...x, [k]: v } : x))); if (booking) setBooking(null); };
  const fillSaved = (i, id) => {
    const sp = user.savedPassengers.find((p) => p._id === id);
    if (sp) { setPax((p) => p.map((x, j) => (j === i ? { ...x, name: sp.name, age: String(sp.age), gender: sp.gender } : x))); setBooking(null); }
  };

  const applyCoupon = async (code) => {
    const c = (code || coupon.input).trim();
    if (!c) return setCoupon((s) => ({ ...s, error: 'Enter a coupon code' }));
    setCoupon((s) => ({ ...s, busy: true, error: '' }));
    try {
      const r = await api.post('/coupons/validate', { code: c, amount: base });
      setCoupon({ input: r.code, applied: { code: r.code, discount: r.discount, title: r.title }, busy: false, error: '' });
      toast.success(r.message);
      setBooking(null);
    } catch (e) { setCoupon((s) => ({ ...s, busy: false, applied: null, error: e.message })); }
  };

  const validate = () => {
    const er = {};
    pax.forEach((p, i) => {
      if (!p.name || p.name.trim().length < 2) er[`name${i}`] = 'Enter the passenger name';
      const a = Number(p.age);
      if (!a || a < 1 || a > 120) er[`age${i}`] = 'Enter a valid age';
      if (!p.gender) er[`gender${i}`] = 'Select gender';
    });
    if (!MOBILE.test(contact.mobile)) er.mobile = 'Enter a valid 10-digit mobile number';
    if (!/^\S+@\S+\.\S+$/.test(contact.email)) er.email = 'Enter a valid email address';
    if (contact.emergencyMobile && !MOBILE.test(contact.emergencyMobile)) er.emergencyMobile = 'Enter a valid 10-digit number';
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const finish = useCallback((id) => { try { sessionStorage.removeItem(`yatrika_trip_${scheduleId}`); } catch (e) { /* ignore */ } nav(`/bookings/${id}?paid=1`, { replace: true }); }, [nav, scheduleId]);

  const startPolling = (id) => {
    let tries = 0;
    clearInterval(poll.current);
    poll.current = setInterval(async () => {
      tries += 1;
      try {
        const r = await api.get(`/payments/status/${id}`);
        if (r.status === 'success') { clearInterval(poll.current); finish(id); }
        else if (['failed', 'cancelled', 'expired'].includes(r.status) || tries > 24) { clearInterval(poll.current); setPhase('dismissed'); setPayError('We could not confirm your payment yet. If money was deducted it will be refunded automatically, or use "Check payment status".'); }
      } catch (e) { /* keep polling */ }
    }, 5000);
  };

  const demoCheckout = async (bk, method) => {
    setPhase('verifying'); setPayError('');
    await new Promise((r) => setTimeout(r, 1500)); // a short pause so the payment feels like a real round trip
    try {
      const r = await api.post('/payments/demo-pay', { bookingId: bk._id, method });
      if (r.status === 'success') finish(bk._id);
      else { setPhase('idle'); setDemoOpen(false); setPayError('The demo payment could not be completed. Please select your seats again.'); }
    } catch (e) { setPhase('idle'); setDemoOpen(false); setPayError(e.message); if (e.status === 410) setExpired(true); }
  };

  const openCheckout = async (bk) => {
    if (payCfg && !payCfg.configured && payCfg.demo) { setPhase('idle'); setDemoOpen(true); return undefined; }
    setPhase('paying'); setPayError('');
    let order;
    try { ({ order } = await api.post('/payments/create-order', { bookingId: bk._id })); }
    catch (e) { setPhase('idle'); setPayError(e.message); if (e.status === 410) setExpired(true); return; }
    let Razorpay;
    try { Razorpay = await loadRazorpay(); } catch (e) { setPhase('idle'); setPayError(e.message); return; }
    const rz = new Razorpay({
      key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId, name: 'Yatrika',
      description: `${trip.schedule.route.fromName} → ${trip.schedule.route.toName} · PNR ${order.pnr}`, prefill: order.prefill, theme: { color: '#101a3a' },
      retry: { enabled: true, max_count: 3 },
      modal: { ondismiss: () => setPhase((p) => (p === 'paying' ? 'dismissed' : p)), confirm_close: true },
      handler: async (resp) => {
        setPhase('verifying');
        try {
          const v = await api.post('/payments/verify', resp);
          if (v.status === 'success') finish(bk._id);
          else { setPhase('pending'); startPolling(bk._id); }
        } catch (e) { setPhase('pending'); setPayError(e.message); startPolling(bk._id); }
      },
    });
    rz.on('payment.failed', (r) => {
      const reason = (r.error && r.error.description) || 'Payment failed';
      api.post('/payments/failed', { orderId: order.orderId, reason }).catch(() => {});
      toast.error(`${reason}. You can try again.`);
    });
    rz.open();
  };

  const pay = async () => {
    if (!validate()) { toast.error('Please fix the highlighted fields.'); const el = document.querySelector('.invalid'); el && el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    setPayError('');
    let bk = booking;
    if (!bk) {
      setPhase('creating');
      try {
        const bp = (points.current && points.current.boarding) || trip.boardingPoints[0]._id;
        const dp = (points.current && points.current.dropping) || trip.droppingPoints[0]._id;
        const r = await api.post('/bookings', {
          scheduleId, boardingPointId: bp, droppingPointId: dp, couponCode: coupon.applied ? coupon.applied.code : '',
          contact, passengers: pax.map((p) => ({ ...p, name: p.name.trim(), age: Number(p.age) })),
        });
        bk = r.booking; setBooking(bk);
      } catch (e) {
        setPhase('idle'); setPayError(e.message);
        if (e.status === 410) setExpired(true);
        return;
      }
    }
    await openCheckout(bk);
  };

  const checkStatus = async () => {
    try {
      const r = await api.get(`/payments/status/${booking._id}`);
      if (r.status === 'success') return finish(booking._id);
      toast.info(r.status === 'pending' ? 'No payment received yet.' : 'The last payment attempt did not go through. You can retry.');
    } catch (e) { toast.error(e.message); }
  };

  if (error) return <div className="container page"><Alert>{error}</Alert><Link className="btn" to="/">Back to home</Link></div>;
  if (!trip || !lock) return <Loader text="Preparing your booking…" />;

  const { schedule, bus } = trip;
  const bp = trip.boardingPoints.find((p) => p._id === (points.current && points.current.boarding)) || trip.boardingPoints[0];
  const dp = trip.droppingPoints.find((p) => p._id === (points.current && points.current.dropping)) || trip.droppingPoints[0];
  const busy = ['creating', 'paying', 'verifying'].includes(phase);
  const locked = busy || phase === 'pending';

  return (
    <div className="page">
      <div className="container">
        <div className="row between wrap mb-2">
          <div><h1 style={{ fontSize: '1.8rem', marginBottom: 2 }}>Passenger details</h1><Link className="link small" to={`/trip/${scheduleId}`}>← Change seats</Link></div>
          <Countdown expiresAt={lock.expiresAt} skewMs={skew} onExpire={() => setExpired(true)} />
        </div>

        {payCfg && !payCfg.configured && payCfg.demo && <Alert type="info"><b>Demo payment mode.</b> No Razorpay keys are set, so paying here confirms the booking with a simulated payment and no money moves. Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to <code>backend/.env</code> for real test payments.</Alert>}
        {payCfg && !payCfg.configured && !payCfg.demo && <Alert type="warn"><b>Payments are not configured.</b> The server has no Razorpay keys, so payment cannot start. Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> (test keys) to <code>backend/.env</code>.</Alert>}
        {payError && <Alert>{payError}</Alert>}
        {demoOpen && booking && <DemoPay amount={fare.total} busy={phase === 'verifying'} onClose={() => setDemoOpen(false)} onPay={(m) => demoCheckout(booking, m)} />}
        {phase === 'dismissed' && booking && <Alert type="info">Payment was not completed. Your seats are still held until the timer ends – you can retry, or <button className="link" onClick={checkStatus}>check payment status</button>.</Alert>}

        <div className="checkout-layout">
          <div>
            <div className="card card-pad mb-2">
              <h3>Passengers</h3>
              {pax.map((p, i) => (
                <fieldset className="pax" key={p.seatNumber} disabled={locked}>
                  <legend>Passenger {i + 1} · Seat <b>{p.seatNumber}</b></legend>
                  {user && user.savedPassengers.length > 0 && (
                    <div className="field"><label htmlFor={`sp${i}`}>Fill from saved passengers</label>
                      <select id={`sp${i}`} className="select" defaultValue="" onChange={(e) => fillSaved(i, e.target.value)}><option value="">Select…</option>{user.savedPassengers.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.age})</option>)}</select></div>
                  )}
                  <div className="grid-3">
                    <Field label="Full name" name={`name${i}`} value={p.name} onChange={(e) => setP(i, 'name', e.target.value)} error={errors[`name${i}`]} autoComplete="off" placeholder="As on ID proof" />
                    <Field label="Age" name={`age${i}`} type="number" min="1" max="120" inputMode="numeric" value={p.age} onChange={(e) => setP(i, 'age', e.target.value)} error={errors[`age${i}`]} />
                    <Field label="Gender" as="select" name={`gender${i}`} value={p.gender} onChange={(e) => setP(i, 'gender', e.target.value)} error={errors[`gender${i}`]}>
                      <option value="">Select</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
                    </Field>
                  </div>
                </fieldset>
              ))}
            </div>

            <div className="card card-pad mb-2">
              <h3>Contact details</h3>
              <p className="muted small">Your e-ticket and trip updates will be sent here.</p>
              <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
                <div className="grid-2">
                  <Field label="Mobile number" name="mobile" inputMode="numeric" maxLength={10} value={contact.mobile} onChange={(e) => { setContact({ ...contact, mobile: e.target.value.replace(/\D/g, '') }); setBooking(null); }} error={errors.mobile} placeholder="10-digit number" />
                  <Field label="Email" name="email" type="email" value={contact.email} onChange={(e) => { setContact({ ...contact, email: e.target.value }); setBooking(null); }} error={errors.email} />
                  <Field label="Emergency contact name (optional)" name="emergencyName" value={contact.emergencyName} onChange={(e) => setContact({ ...contact, emergencyName: e.target.value })} />
                  <Field label="Emergency contact mobile (optional)" name="emergencyMobile" inputMode="numeric" maxLength={10} value={contact.emergencyMobile} onChange={(e) => setContact({ ...contact, emergencyMobile: e.target.value.replace(/\D/g, '') })} error={errors.emergencyMobile} />
                </div>
              </fieldset>
            </div>

            <div className="card card-pad">
              <h3>Offers &amp; coupons</h3>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <Field className="grow" label="Have a coupon code?" name="coupon" value={coupon.input} onChange={(e) => setCoupon({ ...coupon, input: e.target.value.toUpperCase(), error: '' })} error={coupon.error} disabled={locked} placeholder="e.g. YATRIKA10" />
                <button className="btn btn-outline" style={{ marginTop: 26 }} onClick={() => applyCoupon()} disabled={coupon.busy || locked}>{coupon.busy ? <Spinner /> : 'Apply'}</button>
              </div>
              {coupon.applied && <Alert type="success">{coupon.applied.code} applied – you save {money(coupon.applied.discount)} <button className="link" style={{ marginLeft: 8 }} onClick={() => { setCoupon({ input: '', applied: null, busy: false, error: '' }); setBooking(null); }}>Remove</button></Alert>}
              <div className="row wrap" style={{ gap: 8 }}>
                {offers.slice(0, 4).map((o) => <button key={o.code} type="button" className="chip" disabled={locked || (coupon.applied && coupon.applied.code === o.code)} onClick={() => applyCoupon(o.code)} title={o.description}>{o.code}</button>)}
              </div>
            </div>
          </div>

          <aside className="summary card card-pad">
            <h3>Trip summary</h3>
            <div className="sum-route"><b>{schedule.route.fromName}</b><Icon name="arrow" size={16} /><b>{schedule.route.toName}</b></div>
            <p className="muted small" style={{ margin: '2px 0 10px' }}>{bus.operator.name} · {bus.busType} {bus.isAC ? 'AC' : 'Non-AC'}</p>
            <div className="small"><b>Departs</b> {fmtDateTime(schedule.departureAt)}</div>
            <div className="small"><b>Boarding</b> {fmtTime(bp.time)} · {bp.name}</div>
            <div className="small"><b>Dropping</b> {fmtTime(dp.time)} · {dp.name}</div>
            <div className="small mb-1"><b>Seats</b> {pax.map((p) => p.seatNumber).join(', ')}</div>
            <hr className="hr" />
            <div className="fare">
              <div><span>Base fare ({pax.length} seat{pax.length > 1 ? 's' : ''})</span><span>{money(fare.baseFare)}</span></div>
              {fare.discount > 0 && <div className="disc"><span>Coupon discount</span><span>− {money(fare.discount)}</span></div>}
              <div><span>Taxes (GST 5%)</span><span>{money(fare.taxes)}</span></div>
              <div><span>Convenience fee</span><span>{money(fare.convenienceFee)}</span></div>
              <div className="fare-total"><span>Final payable</span><span>{money(fare.total)}</span></div>
            </div>
            <button className="btn btn-primary btn-block btn-lg mt-2" onClick={pay} disabled={busy || phase === 'pending' || expired}>
              {busy ? <Spinner /> : <Icon name="lock" size={18} />} {phase === 'creating' ? 'Creating booking…' : phase === 'paying' ? 'Waiting for payment…' : phase === 'verifying' ? 'Verifying payment…' : booking ? `Retry payment · ${money(fare.total)}` : `Pay ${money(fare.total)} securely`}
            </button>
            {phase === 'pending' && <p className="muted small center mt-1"><Spinner /> Confirming your payment with the bank…</p>}
            <p className="muted small center mt-1">{payCfg && !payCfg.configured && payCfg.demo ? 'Demo payment · no real money is charged' : 'UPI · Cards · Net banking via Razorpay'}</p>
          </aside>
        </div>
      </div>

      {expired && (
        <Modal title="Seat hold expired" footer={<button className="btn btn-primary" onClick={() => nav(`/trip/${scheduleId}`)}>Select seats again</button>}>
          <p>Your 5-minute hold on these seats has ended and they were released for other travellers. Nothing was charged. Please choose your seats again.</p>
          {phase === 'pending' && <p className="small muted">If a payment was already made it will be reconciled automatically or refunded.</p>}
        </Modal>
      )}
    </div>
  );
}
