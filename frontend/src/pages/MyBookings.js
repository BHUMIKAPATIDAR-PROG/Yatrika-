import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icons';
import { Alert, Empty, StatusBadge, useDocTitle } from '../components/UI';
import { api } from '../api';
import { fmtDateTime, money } from '../utils/format';

const TABS = [['upcoming', 'Upcoming'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];

export default function MyBookings() {
  useDocTitle('My bookings');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('upcoming');
  useEffect(() => { api.get('/bookings/mine').then((r) => setList(r.bookings)).catch((e) => setError(e.message)); }, []);

  const groups = useMemo(() => {
    const l = list || [];
    return {
      upcoming: l.filter((b) => b.isUpcoming).sort((a, b) => new Date(a.departureAt) - new Date(b.departureAt)),
      completed: l.filter((b) => b.status === 'confirmed' && !b.isUpcoming),
      cancelled: l.filter((b) => b.status === 'cancelled' || b.status === 'failed'),
    };
  }, [list]);

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 900 }}>
        <h1>My bookings</h1>
        <div className="tabs mb-2">{TABS.map(([k, l]) => <button key={k} className={`tab${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}>{l} {list && <span className="badge" style={{ marginLeft: 6 }}>{groups[k].length}</span>}</button>)}</div>
        {error && <Alert>{error}</Alert>}
        {!list && !error && Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton mb-2" style={{ height: 110 }} />)}
        {list && groups[tab].length === 0 && <Empty icon="ticket" title={`No ${tab} trips`} action={tab === 'upcoming' ? <Link to="/" className="btn btn-primary">Book a bus</Link> : null}>{tab === 'upcoming' ? 'Your next adventure is one search away.' : 'Nothing to show here yet.'}</Empty>}
        {groups[tab].map((b) => (
          <Link to={`/bookings/${b._id}`} className="booking-row card" key={b._id}>
            <div className="grow">
              <div className="row wrap" style={{ gap: 8 }}><b style={{ fontSize: '1.05rem' }}>{b.fromName} <Icon name="arrow" size={15} style={{ display: 'inline', verticalAlign: '-2px' }} /> {b.toName}</b><StatusBadge status={b.status} /></div>
              <div className="muted small">{b.operatorName} · {b.busName}</div>
              <div className="small">{fmtDateTime(b.departureAt)} · Seats {b.seats.map((s) => s.seatNumber).join(', ')}</div>
            </div>
            <div className="right"><b>{money(b.fare.total)}</b><span className="muted small">PNR {b.pnr}</span>{b.canReview && <span className="badge badge-amber">Rate trip</span>}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
