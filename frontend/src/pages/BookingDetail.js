import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons';
import { Alert, Confirm, Field, Loader, Modal, Spinner, StarPicker, StatusBadge, useDocTitle } from '../components/UI';
import { useToast } from '../context/ToastContext';
import { api, download } from '../api';
import { fmtDateTime, fmtTime, money, statusLabel, cap } from '../utils/format';

export default function BookingDetail() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dl, setDl] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rv, setRv] = useState({ rating: 0, title: '', comment: '' });
  useDocTitle(d ? `Booking ${d.booking.pnr}` : 'Booking');

  const load = useCallback(() => api.get(`/bookings/${id}`).then(setD).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="container page"><Alert>{error}</Alert><Link to="/bookings" className="btn">My bookings</Link></div>;
  if (!d) return <Loader text="Loading your ticket…" />;
  const { booking: b, payment } = d;

  const doCancel = async () => {
    setBusy(true);
    try { const r = await api.post(`/bookings/${id}/cancel`, { reason }); toast.success(r.message); setCancelOpen(false); await load(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const pdf = async () => {
    setDl(true);
    try { await download(`/bookings/${id}/ticket.pdf`, `Yatrika-Ticket-${b.pnr}.pdf`); } catch (e) { toast.error(e.message); } finally { setDl(false); }
  };
  const submitReview = async () => {
    if (!rv.rating) return toast.error('Please choose a star rating.');
    setBusy(true);
    try { const r = await api.post('/reviews', { bookingId: id, ...rv }); toast.success(r.message); setReviewOpen(false); await load(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const justPaid = Boolean(sp.get('paid')) && b.status === 'confirmed';
  const firstName = ((b.seats[0] && b.seats[0].passenger && b.seats[0].passenger.name) || '').split(' ')[0];
  const bg = b.status === 'confirmed' ? 'ok' : b.status === 'cancelled' ? 'bad' : '';
  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 900 }}>
        {justPaid && (
          <section className="thanks" aria-label="Thank you">
            <div className="confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.15}s` }} />)}</div>
            <span className="tick"><Icon name="check" size={34} /></span>
            <h1>Thank you for choosing Yatrika{firstName ? `, ${firstName}` : ''}!</h1>
            <p className="thanks-lead">Your seat{b.seats.length > 1 ? 's are' : ' is'} confirmed on <b>{b.fromName} → {b.toName}</b>. Your e-ticket is ready below{payment && String(payment.method).startsWith('demo') ? ' (this was a demo payment, no money was charged)' : ''}.</p>
            <div className="thanks-chips">
              <span><Icon name="ticket" size={16} /> PNR <b>{b.pnr}</b></span>
              <span><Icon name="calendar" size={16} /> {fmtDateTime(b.departureAt)}</span>
              <span><Icon name="users" size={16} /> {b.seats.length} passenger{b.seats.length > 1 ? 's' : ''} · Seat {b.seats.map((s) => s.seatNumber).join(', ')}</span>
              <span><Icon name="rupee" size={16} /> {money(b.fare.total)} paid</span>
            </div>
            <div className="row wrap" style={{ gap: 10, justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={pdf} disabled={dl}>{dl ? <Spinner /> : <Icon name="download" size={18} />} Download e-ticket</button>
              <Link className="btn btn-outline-light" to="/bookings">My trips</Link>
              <Link className="btn btn-outline-light" to="/">Book another bus</Link>
            </div>
            <p className="thanks-mail">A copy of the e-ticket has been sent to <b>{b.contact.email}</b>.</p>
          </section>
        )}
        {b.status === 'failed' && <Alert>{b.failureReason || 'This booking could not be completed.'}</Alert>}

        <div className={`ticket ${bg}`}>
          <div className="ticket-main">
            <div className="row between wrap">
              <div><span className="label" style={{ color: 'rgba(255,255,255,.7)' }}>PNR</span><div className="pnr">{b.pnr}</div></div>
              <StatusBadge status={b.status} />
            </div>
            <div className="ticket-route">
              <div><b>{b.fromName}</b><span>{fmtTime(b.departureAt)}</span></div>
              <div className="bus-line light"><i /></div>
              <div style={{ textAlign: 'right' }}><b>{b.toName}</b><span>{fmtTime(b.arrivalAt)}</span></div>
            </div>
            <div className="ticket-grid">
              <div><span>Departure</span><b>{fmtDateTime(b.departureAt)}</b></div>
              <div><span>Bus</span><b>{b.busName}</b></div>
              <div><span>Operator</span><b>{b.operatorName}</b></div>
              <div><span>Type</span><b>{b.busType} · {b.isAC ? 'AC' : 'Non-AC'}</b></div>
              <div><span>Boarding</span><b>{b.boarding && b.boarding.name}</b><small>{b.boarding && fmtTime(b.boarding.time)} · {b.boarding && b.boarding.landmark}</small></div>
              <div><span>Dropping</span><b>{b.dropping && b.dropping.name}</b><small>{b.dropping && fmtTime(b.dropping.time)}</small></div>
            </div>
          </div>
          <div className="ticket-stub">
            {d.qr ? <img src={d.qr} alt={`QR code for ticket ${b.pnr}`} width="170" height="170" /> : <div className="qr-off"><Icon name="ticket" size={44} /><span>QR available for confirmed tickets</span></div>}
            <span className="small muted">Show this QR at boarding</span>
          </div>
        </div>

        <div className="detail-grid mt-2">
          <div className="card card-pad">
            <h3>Passengers</h3>
            <table className="table"><thead><tr><th>Name</th><th>Age</th><th>Gender</th><th>Seat</th><th>Fare</th></tr></thead><tbody>
              {b.seats.map((s) => <tr key={s.seatNumber}><td>{s.passenger.name}</td><td>{s.passenger.age}</td><td>{cap(s.passenger.gender)}</td><td><b>{s.seatNumber}</b></td><td>{money(s.price)}</td></tr>)}
            </tbody></table>
            <p className="muted small mt-1">Contact: {b.contact.mobile} · {b.contact.email}{b.contact.emergencyName ? ` · Emergency: ${b.contact.emergencyName} ${b.contact.emergencyMobile}` : ''}</p>
          </div>
          <div className="card card-pad">
            <h3>Payment</h3>
            <div className="fare">
              <div><span>Base fare</span><span>{money(b.fare.baseFare)}</span></div>
              {b.fare.discount > 0 && <div className="disc"><span>Discount {b.coupon && b.coupon.code ? `(${b.coupon.code})` : ''}</span><span>− {money(b.fare.discount)}</span></div>}
              <div><span>Taxes</span><span>{money(b.fare.taxes)}</span></div>
              <div><span>Convenience fee</span><span>{money(b.fare.convenienceFee)}</span></div>
              <div className="fare-total"><span>Total paid</span><span>{money(b.fare.total)}</span></div>
            </div>
            {payment && <p className="small muted mt-1">Status: <StatusBadge status={payment.status} /> {payment.method && `· ${payment.method.toUpperCase()}`}<br />{payment.razorpayPaymentId && <>Payment ID: <code>{payment.razorpayPaymentId}</code></>}</p>}
            {b.status === 'cancelled' && b.cancellation && (
              <div className="alert alert-info mt-1" style={{ marginBottom: 0 }}>
                <b>Cancelled</b> on {fmtDateTime(b.cancellation.cancelledAt)}.<br />Refund: <b>{money(b.cancellation.refundAmount)}</b> ({b.cancellation.refundPercent}%)
                {payment && payment.refund && payment.refund.status !== 'none' && <> · Refund status: <StatusBadge status={payment.refund.status} /></>}
              </div>
            )}
          </div>
        </div>

        <div className="row wrap mt-2" style={{ gap: 10 }}>
          {(b.status === 'confirmed' || b.status === 'cancelled') && <button className="btn" onClick={pdf} disabled={dl}>{dl ? <Spinner light /> : <Icon name="download" size={18} />} Download PDF ticket</button>}
          {b.status === 'confirmed' && <button className="btn btn-outline" onClick={() => window.print()}><Icon name="print" size={18} /> Print</button>}
          {d.canCancel && <button className="btn btn-outline" style={{ color: 'var(--red)', borderColor: '#f0b3b5' }} onClick={() => setCancelOpen(true)}>Cancel booking</button>}
          {d.canReview && <button className="btn btn-primary" onClick={() => setReviewOpen(true)}><Icon name="star" size={16} /> Rate this trip</button>}
          <Link className="btn btn-ghost" to="/support">Need help?</Link>
        </div>
        <p className="muted small mt-1">Booked {fmtDateTime(b.createdAt)} · Status: {statusLabel(b.status)}</p>

        {b.status === 'confirmed' && (
          <>
            <div className="next-grid mt-2">
              <div className="card card-pad">
                <h3>Before you travel</h3>
                <ul className="tips">
                  <li><Icon name="clock" size={16} /><span>Reach the boarding point <b>15 minutes early</b>: {b.boarding && b.boarding.name}{b.boarding && b.boarding.landmark ? `, ${b.boarding.landmark}` : ''}.</span></li>
                  <li><Icon name="ticket" size={16} /><span>Show the QR code or PNR <b>{b.pnr}</b> to the staff.</span></li>
                  <li><Icon name="user" size={16} /><span>Carry a valid photo ID for every passenger.</span></li>
                  <li><Icon name="chat" size={16} /><span>Keep your phone on. Operators call the number <b>{b.contact.mobile}</b> if the bus is delayed.</span></li>
                </ul>
              </div>
              <div className="card card-pad">
                <h3>Need to change plans?</h3>
                <ul className="tips">
                  <li><Icon name="refund" size={16} /><span>Cancel from this page. Refund depends on how early you cancel (up to 90%).</span></li>
                  <li><Icon name="shield" size={16} /><span>Refunds go back to your original payment method in 5–7 working days.</span></li>
                  <li><Icon name="headset" size={16} /><span>Our support team can help with boarding point or timing issues.</span></li>
                </ul>
                <Link className="btn btn-outline mt-1" to="/cancellation-policy">View cancellation policy</Link>
              </div>
            </div>
            <div className="thanks-foot mt-2">
              <h3>Thank you for travelling with us</h3>
              <p>We hope your journey from {b.fromName} to {b.toName} is smooth and comfortable. Once you have arrived, tell other travellers how it went and rate the trip on this page. Safe travels!</p>
              <div className="row wrap" style={{ gap: 10, justifyContent: 'center' }}>
                <Link className="btn btn-primary" to="/">Plan your next trip</Link>
                <Link className="btn btn-outline-light" to="/offers">See offers</Link>
              </div>
            </div>
          </>
        )}
      </div>

      {cancelOpen && d.cancellationPreview && (
        <Confirm title="Cancel this booking?" danger confirmText="Yes, cancel booking" busy={busy} onClose={() => setCancelOpen(false)} onConfirm={doCancel}
          message={<>
            <p>You will receive a refund of <b>{money(d.cancellationPreview.amount)}</b> ({d.cancellationPreview.percent}% of fare + taxes). The convenience fee is non-refundable.</p>
            <table className="table small"><tbody>{d.policy.map((p) => <tr key={p.label}><td>{p.label}</td><td><b>{p.percent}%</b></td></tr>)}</tbody></table>
            <Field as="textarea" label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} style={{ minHeight: 70 }} />
          </>} />
      )}
      {reviewOpen && (
        <Modal title="Rate your journey" onClose={() => setReviewOpen(false)} footer={<><button className="btn btn-outline" onClick={() => setReviewOpen(false)}>Not now</button><button className="btn btn-primary" onClick={submitReview} disabled={busy}>{busy && <Spinner />} Submit review</button></>}>
          <StarPicker value={rv.rating} onChange={(rating) => setRv({ ...rv, rating })} />
          <Field label="Title (optional)" value={rv.title} maxLength={100} onChange={(e) => setRv({ ...rv, title: e.target.value })} className="mt-1" />
          <Field as="textarea" label="Your experience" value={rv.comment} maxLength={1000} onChange={(e) => setRv({ ...rv, comment: e.target.value })} />
        </Modal>
      )}
    </div>
  );
}
