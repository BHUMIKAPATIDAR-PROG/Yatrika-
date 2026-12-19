import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icons';
import { Alert, Empty, Loader, useDocTitle } from '../components/UI';
import { SupportForm } from './Support';
import { useToast } from '../context/ToastContext';
import { api } from '../api';
import { fmtDate, istDate } from '../utils/format';

const Doc = ({ title, children }) => { useDocTitle(title); return <div className="page"><div className="container prose"><h1>{title}</h1>{children}</div></div>; };

export const About = () => (
  <Doc title="About Yatrika">
    <p className="lead">Yatrika is an online bus booking platform built to make intercity travel in India calmer, clearer and faster.</p>
    <h2>What we do</h2>
    <p>We bring buses from 25+ operators across 40+ cities onto one platform. You compare timings, prices, ratings and facilities, choose the exact seat you want on a live seat map and pay through Razorpay – with an instant PDF e-ticket and QR code.</p>
    <h2>What we believe</h2>
    <ul><li><b>Honest pricing.</b> Fare, taxes and convenience fee are shown up front.</li><li><b>No double bookings.</b> Seats are locked the moment you pick them and released automatically if you leave.</li><li><b>Simple cancellations.</b> A clear refund policy and live refund status.</li></ul>
    <p><Link className="btn btn-primary" to="/">Book a bus</Link></p>
  </Doc>
);

export function Contact() {
  const toast = useToast();
  useDocTitle('Contact us');
  return (
    <div className="page"><div className="container" style={{ maxWidth: 900 }}>
      <h1>Contact us</h1>
      <div className="contact-grid">
        <div className="card card-pad"><h3>Reach us</h3>
          <p><Icon name="headset" size={16} style={{ display: 'inline', verticalAlign: '-3px' }} /> <b>Helpline</b><br /><span className="muted">Daily 7 AM – 11 PM IST</span></p>
          <p><Icon name="chat" size={16} style={{ display: 'inline', verticalAlign: '-3px' }} /> <b>Email</b><br /><span className="muted">support@yatrika.in</span></p>
          <p><Icon name="pin" size={16} style={{ display: 'inline', verticalAlign: '-3px' }} /> <b>Office</b><br /><span className="muted">Indore, Madhya Pradesh, India</span></p>
          <p className="muted small">Already have a booking? <Link className="link" to="/support">Use the help centre</Link> to track replies.</p>
        </div>
        <div className="card card-pad"><h3>Send a message</h3><SupportForm compact onDone={() => toast.info('We will get back to you by email.')} /></div>
      </div>
    </div></div>
  );
}

export const Privacy = () => (
  <Doc title="Privacy policy">
    <p className="muted">Last updated: {fmtDate(new Date())}</p>
    <h2>Information we collect</h2><p>Account details (name, email, mobile), passenger details you enter for bookings, booking and payment references, and basic usage logs needed to keep the service secure.</p>
    <h2>How we use it</h2><p>To process bookings, issue e-tickets, send trip updates and refunds, provide support and prevent fraud. We do not sell your personal data.</p>
    <h2>Payments</h2><p>Card, UPI and net-banking details are entered on Razorpay's secure checkout and never stored on Yatrika servers. We keep only the payment and order identifiers.</p>
    <h2>Your choices</h2><p>You can update your profile, remove saved passengers and delete your account from the Profile page. Booking records are retained in anonymised form for accounting and legal requirements.</p>
    <h2>Contact</h2><p>Questions about privacy? Write to support@yatrika.in.</p>
  </Doc>
);

export const Terms = () => (
  <Doc title="Terms & conditions">
    <h2>Booking</h2><p>A booking is confirmed only after successful payment. Yatrika acts as a booking platform between you and the bus operator, who is responsible for the journey.</p>
    <h2>Seats</h2><p>Selected seats are held for 5 minutes. If payment is not completed in that time the hold is released.</p>
    <h2>Travelling</h2><p>Carry a valid photo ID and be at the boarding point 15 minutes early. Operators may refuse boarding for invalid identification.</p>
    <h2>Cancellations &amp; refunds</h2><p>See the <Link className="link" to="/cancellation-policy">cancellation policy</Link>.</p>
    <h2>Operator changes</h2><p>If a trip is cancelled by the operator you receive a full refund including the convenience fee.</p>
  </Doc>
);

export const CancellationPolicy = () => (
  <Doc title="Cancellation policy">
    <p>Refunds are calculated on fare + taxes, based on how long before departure you cancel. The convenience fee is non-refundable.</p>
    <table className="table"><thead><tr><th>Cancelled</th><th>Refund</th></tr></thead><tbody>
      <tr><td>24 hours or more before departure</td><td><b>90%</b></td></tr><tr><td>12 to 24 hours before departure</td><td><b>75%</b></td></tr>
      <tr><td>6 to 12 hours before departure</td><td><b>50%</b></td></tr><tr><td>2 to 6 hours before departure</td><td><b>25%</b></td></tr>
      <tr><td>Less than 2 hours before departure</td><td><b>0%</b></td></tr></tbody></table>
    <p className="mt-1">Refunds are credited to the original payment method in 5–7 working days. Trips cancelled by the operator are refunded in full.</p>
  </Doc>
);

export function Offers() {
  useDocTitle('Offers & coupons');
  const toast = useToast();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/coupons').then((r) => setList(r.coupons)).catch((e) => setError(e.message)); }, []);
  const copy = (c) => navigator.clipboard.writeText(c).then(() => toast.success(`Copied ${c}`)).catch(() => toast.info(`Use code ${c}`));
  return (
    <div className="page"><div className="container">
      <h1>Offers &amp; coupons</h1><p className="muted">Apply a code on the payment step to save on your trip.</p>
      {error && <Alert>{error}</Alert>}{!list && !error && <Loader />}
      {list && list.length === 0 && <Empty icon="tag" title="No active offers">New offers will show up here.</Empty>}
      <div className="offer-grid mt-2">{(list || []).map((c) => (
        <div className="offer" key={c.code}><div className="offer-top"><Icon name="tag" size={22} /><b>{c.type === 'percent' ? `${c.value}% OFF` : `₹${c.value} OFF`}</b></div>
          <h3>{c.title}</h3><p className="muted small">{c.description}</p>
          <div className="offer-code"><code>{c.code}</code><button className="btn btn-outline btn-sm" onClick={() => copy(c.code)}><Icon name="copy" size={15} /> Copy</button></div>
          <span className="small muted">Valid till {fmtDate(c.validTo)}{c.minAmount ? ` · min ₹${c.minAmount}` : ''}</span></div>))}</div>
      <p className="mt-3"><Link className="btn btn-primary" to={`/`}>Book a bus</Link> <span className="muted small" style={{ marginLeft: 10 }}>Today is {fmtDate(istDate())}</span></p>
    </div></div>
  );
}

export function VerifyTicket() {
  useDocTitle('Verify ticket');
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    const m = window.location.pathname.split('/').pop();
    const sig = new URLSearchParams(window.location.search).get('sig') || '';
    api.get(`/tickets/verify/${m}`, { sig }).then((r) => setState({ data: r })).catch((e) => setState({ error: e.message }));
  }, []);
  if (state.loading) return <Loader text="Verifying ticket…" />;
  const d = state.data;
  return (
    <div className="page"><div className="container" style={{ maxWidth: 560 }}>
      {state.error && <div className="verify bad"><span className="tick bad"><Icon name="x" size={30} /></span><h2>Invalid ticket</h2><p>{state.error}</p></div>}
      {d && (
        <div className={`verify ${d.valid ? 'ok' : 'bad'}`}>
          <span className={`tick ${d.valid ? '' : 'bad'}`}><Icon name={d.valid ? 'check' : 'x'} size={30} /></span>
          <h2>{d.valid ? 'Valid ticket' : `Ticket ${d.status}`}</h2>
          {d.boarded && <p className="badge badge-amber">Already used for boarding</p>}
          <div className="card card-pad" style={{ textAlign: 'left', marginTop: 16 }}>
            <div className="row between"><b>PNR</b><b>{d.ticket.pnr}</b></div>
            <div className="row between"><span className="muted">Route</span><b>{d.ticket.from} → {d.ticket.to}</b></div>
            <div className="row between"><span className="muted">Bus</span><span>{d.ticket.busName}</span></div>
            <div className="row between"><span className="muted">Departure</span><span>{new Date(d.ticket.departureAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span></div>
            <div className="row between"><span className="muted">Boarding</span><span>{d.ticket.boarding}</span></div>
            <hr className="hr" />
            {d.ticket.passengers.map((p) => <div className="row between" key={p.seat}><span>{p.name}</span><b>Seat {p.seat}</b></div>)}
          </div>
        </div>
      )}
    </div></div>
  );
}

export const NotFound = () => { useDocTitle('Page not found'); return <div className="page"><Empty icon="route" title="404 – this road doesn't lead anywhere" action={<Link className="btn btn-primary" to="/">Back to home</Link>}>The page you're looking for has moved or never existed.</Empty></div>; };
