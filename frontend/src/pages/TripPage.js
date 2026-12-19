import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import SeatMap from '../components/SeatMap';
import BusArt from '../components/BusArt';
import Icon from '../components/Icons';
import { Alert, Empty, Loader, RatingPill, Spinner, Stars, useDocTitle } from '../components/UI';
import { AMENITY_ICON } from '../components/amenities';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getToken, SOCKET_URL } from '../api';
import { dateLabel, duration, fmtTime, fmtDateTime, money, moneyRound } from '../utils/format';

const TABS = [['seats', 'Select seats'], ['photos', 'Bus photos'], ['facilities', 'Facilities'], ['points', 'Boarding & dropping'], ['policy', 'Cancellation policy'], ['reviews', 'Ratings & reviews'], ['operator', 'Operator']];

export default function TripPage() {
  const { scheduleId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('seats');
  const [selected, setSelected] = useState([]);
  const [boarding, setBoarding] = useState('');
  const [dropping, setDropping] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const initialised = useRef(false);
  useDocTitle(data ? `${data.bus.operator.name} – ${data.schedule.route.fromName} to ${data.schedule.route.toName}` : 'Select seats');

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/buses/schedule/${scheduleId}`);
      setData(r);
      if (!initialised.current) {
        initialised.current = true;
        setBoarding(r.boardingPoints[0] ? r.boardingPoints[0]._id : '');
        setDropping(r.droppingPoints[0] ? r.droppingPoints[0]._id : '');
        const mine = r.seats.filter((s) => s.mine).map((s) => s.seatNumber);
        if (mine.length) setSelected(mine);
      }
      return r;
    } catch (e) {
      setError(e.message);
      return null;
    }
  }, [scheduleId]);

  useEffect(() => { initialised.current = false; load(); }, [load]);

  // Real-time seat updates
  useEffect(() => {
    const socket = io(SOCKET_URL || undefined, { auth: { token: getToken() }, transports: ['websocket', 'polling'] });
    socket.on('connect', () => { setLive(true); socket.emit('schedule:join', scheduleId); });
    socket.on('disconnect', () => setLive(false));
    socket.on('seats:update', (p) => {
      if (p.scheduleId !== scheduleId) return;
      setData((d) => {
        if (!d) return d;
        const map = new Map(p.seats.map((s) => [s.seatNumber, s.status]));
        return { ...d, seats: d.seats.map((s) => (map.has(s.seatNumber) ? { ...s, status: map.get(s.seatNumber), mine: map.get(s.seatNumber) === 'locked' ? s.mine : false } : s)) };
      });
      setSelected((sel) => {
        const taken = p.seats.filter((s) => s.status !== 'available').map((s) => s.seatNumber);
        return sel.filter((n) => !taken.includes(n));
      });
    });
    return () => { socket.emit('schedule:leave', scheduleId); socket.disconnect(); };
  }, [scheduleId]);

  const seatByNo = useMemo(() => new Map((data ? data.seats : []).map((s) => [s.seatNumber, s])), [data]);
  const total = selected.reduce((sum, n) => sum + (seatByNo.get(n) ? seatByNo.get(n).price : 0), 0);
  const maxSeats = 6;

  const onToggle = (seat, limit) => {
    if (limit) { toast.error(`You can select up to ${maxSeats} seats per booking.`); return; }
    setSelected((s) => (s.includes(seat.seatNumber) ? s.filter((n) => n !== seat.seatNumber) : [...s, seat.seatNumber]));
  };

  const proceed = async () => {
    if (!selected.length) return toast.error('Please select at least one seat.');
    if (!user) { toast.info('Please log in to continue with your booking.'); return nav('/login', { state: { from: `/trip/${scheduleId}` } }); }
    setBusy(true);
    try {
      await api.post('/seats/lock', { scheduleId, seats: selected });
      try { sessionStorage.setItem(`yatrika_trip_${scheduleId}`, JSON.stringify({ boarding, dropping })); } catch (e) { /* ignore */ }
      nav(`/checkout/${scheduleId}`);
    } catch (e) {
      toast.error(e.message);
      await load();
      setSelected((s) => s.filter((n) => { const st = seatByNo.get(n); return st && st.status === 'available'; }));
    } finally { setBusy(false); }
  };

  if (error) return <div className="container page"><Alert>{error}</Alert><Link className="btn" to="/">Back to home</Link></div>;
  if (!data) return <Loader text="Loading seat map…" />;

  const { bus, schedule } = data;
  const dep = new Date(schedule.departureAt);
  const departed = dep <= new Date() || schedule.status !== 'scheduled';
  const availableCount = data.seats.filter((s) => s.status === 'available' || s.mine).length;

  return (
    <div className="page" style={{ paddingTop: 20 }}>
      <div className="container">
        <div className="trip-head card card-pad">
          <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="row wrap" style={{ gap: 8 }}>
                <h1 className="trip-title">{bus.operator.name}</h1><RatingPill rating={bus.rating} count={bus.ratingCount} />
              </div>
              <p className="muted" style={{ margin: '2px 0 8px' }}>{bus.name} · {bus.busNumber}</p>
              <div className="row wrap" style={{ gap: 6 }}>
                <span className={`badge ${bus.isAC ? 'badge-blue' : ''}`}>{bus.isAC ? 'AC' : 'Non-AC'}</span><span className="badge">{bus.busType}</span>
                <span className="badge badge-green">{availableCount} seats available</span>
                <span className={`badge ${live ? 'badge-green' : ''}`}>{live ? '● Live seat updates' : '○ Connecting…'}</span>
              </div>
            </div>
            <div className="trip-times">
              <div><b>{fmtTime(schedule.departureAt)}</b><span className="muted small">{schedule.route.fromName}</span></div>
              <div className="bus-line"><span>{duration(bus.durationMin)}</span><i /></div>
              <div><b>{fmtTime(schedule.arrivalAt)}</b><span className="muted small">{schedule.route.toName}</span></div>
              <div className="muted small" style={{ gridColumn: '1 / -1', textAlign: 'center' }}>{dateLabel(schedule.date)}</div>
            </div>
          </div>
        </div>

        <div className="tabs mt-2" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>

        <div className="trip-layout mt-2">
          <div className="card card-pad trip-body">
            {tab === 'seats' && (departed
              ? <Empty icon="clock" title="This trip is no longer bookable">The bus has departed or the trip was cancelled. <Link to="/" className="link">Search again</Link></Empty>
              : <SeatMap seats={data.seats} layout={bus.layout} selected={selected} onToggle={onToggle} maxSeats={maxSeats} />)}

            {tab === 'photos' && (
              <div className="photo-grid">
                {bus.photos.map((p) => <img key={p.url} src={p.url} alt={`${bus.name}`} loading="lazy" />)}
                <div className="art"><BusArt seed={bus.operator.name} sleeper={bus.layout === 'sleeper'} ac={bus.isAC} /></div>
                <div className="art"><BusArt seed={bus.operator.name} view="front" /></div>
                <div className="art"><BusArt seed={bus.operator.name} view="interior" sleeper={bus.layout === 'sleeper'} ac={bus.isAC} /></div>
                {bus.photos.length === 0 && <p className="muted small" style={{ gridColumn: '1/-1' }}>Illustrations shown. Operator photos appear here once uploaded by the admin.</p>}
              </div>
            )}

            {tab === 'facilities' && (
              <div className="amen-grid">
                {bus.amenities.map((a) => <div className="amen-card" key={a}><Icon name={AMENITY_ICON[a] || 'check'} size={22} /><span>{a}</span></div>)}
                {bus.amenities.length === 0 && <p className="muted">No facility information provided.</p>}
              </div>
            )}

            {tab === 'points' && (
              <div className="points-grid">
                <div><h3>Boarding points</h3>{data.boardingPoints.map((p) => <div className="point" key={p._id}><b>{fmtTime(p.time)}</b><div><b>{p.name}</b><div className="muted small">{p.landmark}</div></div></div>)}</div>
                <div><h3>Dropping points</h3>{data.droppingPoints.map((p) => <div className="point" key={p._id}><b>{fmtTime(p.time)}</b><div><b>{p.name}</b><div className="muted small">{p.landmark}</div></div></div>)}</div>
              </div>
            )}

            {tab === 'policy' && (
              <div>
                <h3>Cancellation &amp; refund policy</h3>
                <table className="table"><thead><tr><th>When you cancel</th><th>Refund</th></tr></thead><tbody>
                  {data.cancellationPolicy.map((p) => <tr key={p.label}><td>{p.label}</td><td><b>{p.refundPercent}%</b></td></tr>)}
                </tbody></table>
                <p className="muted small mt-1">Refund is calculated on fare + taxes. The convenience fee is non-refundable. Refunds reach your original payment method in 5–7 working days.</p>
              </div>
            )}

            {tab === 'reviews' && (
              <div>
                <div className="row wrap" style={{ gap: 28, alignItems: 'flex-start' }}>
                  <div className="center"><div className="big-rating">{bus.ratingCount ? bus.rating.toFixed(1) : '–'}</div><Stars value={bus.rating} size={20} /><div className="muted small">{bus.ratingCount} reviews</div></div>
                  <div className="grow" style={{ minWidth: 220 }}>
                    {data.ratingDistribution.map((r) => {
                      const max = Math.max(1, ...data.ratingDistribution.map((x) => x.count));
                      return <div className="dist" key={r.star}><span>{r.star}★</span><div><i style={{ width: `${(r.count / max) * 100}%` }} /></div><span className="muted small">{r.count}</span></div>;
                    })}
                  </div>
                </div>
                <div className="mt-2">
                  {data.reviews.length === 0 && <p className="muted">No reviews yet. Travel with this operator and be the first to review!</p>}
                  {data.reviews.map((r) => (
                    <div className="rev" key={r._id}>
                      <div className="row between"><b>{r.name}</b><span className="muted small">{fmtDateTime(r.createdAt).split(',')[0]}</span></div>
                      <Stars value={r.rating} />{r.title && <b style={{ display: 'block' }}>{r.title}</b>}
                      <p className="muted" style={{ margin: '4px 0 0' }}>{r.comment}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'operator' && (
              <div>
                <h3>{bus.operator.name}</h3>
                <p className="muted">{bus.operator.about}</p>
                <div className="op-grid">
                  {bus.operator.since && <div><span className="muted small">Operating since</span><b>{bus.operator.since}</b></div>}
                  {bus.operator.phone && <div><span className="muted small">Helpline</span><b>{bus.operator.phone}</b></div>}
                  {bus.operator.email && <div><span className="muted small">Email</span><b>{bus.operator.email}</b></div>}
                  <div><span className="muted small">Bus number</span><b>{bus.busNumber}</b></div>
                </div>
              </div>
            )}
          </div>

          <aside className="summary card card-pad">
            <h3>Your booking</h3>
            <div className="field"><label htmlFor="bp">Boarding point</label>
              <select id="bp" className="select" value={boarding} onChange={(e) => setBoarding(e.target.value)}>{data.boardingPoints.map((p) => <option key={p._id} value={p._id}>{fmtTime(p.time)} · {p.name}</option>)}</select></div>
            <div className="field"><label htmlFor="dp">Dropping point</label>
              <select id="dp" className="select" value={dropping} onChange={(e) => setDropping(e.target.value)}>{data.droppingPoints.map((p) => <option key={p._id} value={p._id}>{fmtTime(p.time)} · {p.name}</option>)}</select></div>
            <hr className="hr" />
            {selected.length === 0 ? <p className="muted small">Select up to {maxSeats} seats from the seat map.</p> : (
              <div className="sel-list">
                {selected.map((n) => { const s = seatByNo.get(n); return <div className="row between" key={n}><span><b>{n}</b> <span className="muted small">{s.position === 'window' ? 'Window' : 'Aisle'}{bus.layout === 'sleeper' ? ` · ${s.deck}` : ''}</span></span><b>{money(s.price)}</b></div>; })}
              </div>
            )}
            <div className="row between total"><span>Total (before taxes)</span><b>{moneyRound(total)}</b></div>
            <p className="muted small">Taxes, convenience fee and coupons are applied on the next step.</p>
            <button className="btn btn-primary btn-block btn-lg" onClick={proceed} disabled={busy || !selected.length || departed}>{busy ? <Spinner /> : null} {user ? 'Continue to passenger details' : 'Log in to continue'}</button>
            <p className="muted small center mt-1"><Icon name="lock" size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Seats are held for 5 minutes once you continue.</p>
          </aside>
        </div>
      </div>
    </div>
  );
}
