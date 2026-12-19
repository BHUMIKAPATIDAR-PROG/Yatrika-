import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import SearchBox from '../components/SearchBox';
import Icon from '../components/Icons';
import { Alert, Empty, RatingPill, useDocTitle } from '../components/UI';
import { AMENITY_ICON } from '../components/amenities';
import { api } from '../api';
import { addDays, dateLabel, duration, fmtTime, istDate, moneyRound } from '../utils/format';

const BANDS = [
  ['early', 'Before 6 AM', 0, 6], ['morning', '6 AM – 12 PM', 6, 12], ['afternoon', '12 PM – 6 PM', 12, 18], ['night', 'After 6 PM', 18, 24],
];
const SORTS = [['departure', 'Earliest departure'], ['price', 'Lowest price'], ['duration', 'Shortest journey'], ['rating', 'Highest rating']];
const istHour = (d) => new Date(new Date(d).getTime() + 330 * 60000).getUTCHours();
const EMPTY = { ac: 'all', types: [], depart: [], arrive: [], minRating: 0, maxPrice: null };

function toggle(arr, v) { return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]; }

function Filters({ f, setF, bounds, onClose }) {
  const active = f.ac !== 'all' || f.types.length || f.depart.length || f.arrive.length || f.minRating || (f.maxPrice != null && f.maxPrice < bounds.max);
  return (
    <div className="filters card card-pad">
      <div className="row between mb-2">
        <b><Icon name="filter" size={16} style={{ display: 'inline', verticalAlign: '-3px' }} /> Filters</b>
        <span className="row">
          {active && <button className="link small" onClick={() => setF(EMPTY)}>Clear all</button>}
          {onClose && <button className="btn btn-sm btn-outline" onClick={onClose}>Done</button>}
        </span>
      </div>
      <div className="fgroup"><span className="label">Bus type</span>
        {[['all', 'All'], ['true', 'AC'], ['false', 'Non-AC']].map(([v, l]) => (
          <label className="check" key={v}><input type="radio" name="ac" checked={f.ac === v} onChange={() => setF({ ...f, ac: v })} /> {l}</label>
        ))}
      </div>
      <div className="fgroup"><span className="label">Seat type</span>
        {['Seater', 'Sleeper', 'Semi-Sleeper'].map((t) => (
          <label className="check" key={t}><input type="checkbox" checked={f.types.includes(t)} onChange={() => setF({ ...f, types: toggle(f.types, t) })} /> {t}</label>
        ))}
      </div>
      <div className="fgroup"><span className="label">Max price: {moneyRound(f.maxPrice == null ? bounds.max : f.maxPrice)}</span>
        <input type="range" min={bounds.min} max={bounds.max} step="10" value={f.maxPrice == null ? bounds.max : f.maxPrice} onChange={(e) => setF({ ...f, maxPrice: Number(e.target.value) })} style={{ accentColor: 'var(--amber-d)' }} aria-label="Maximum price" />
        <div className="row between small muted"><span>{moneyRound(bounds.min)}</span><span>{moneyRound(bounds.max)}</span></div>
      </div>
      <div className="fgroup"><span className="label">Departure time</span>
        {BANDS.map(([k, l]) => <label className="check" key={k}><input type="checkbox" checked={f.depart.includes(k)} onChange={() => setF({ ...f, depart: toggle(f.depart, k) })} /> {l}</label>)}
      </div>
      <div className="fgroup"><span className="label">Arrival time</span>
        {BANDS.map(([k, l]) => <label className="check" key={k}><input type="checkbox" checked={f.arrive.includes(k)} onChange={() => setF({ ...f, arrive: toggle(f.arrive, k) })} /> {l}</label>)}
      </div>
      <div className="fgroup" style={{ marginBottom: 0 }}><span className="label">Rating</span>
        {[0, 3, 4, 4.5].map((r) => <label className="check" key={r}><input type="radio" name="rating" checked={f.minRating === r} onChange={() => setF({ ...f, minRating: r })} /> {r === 0 ? 'Any' : `${r}★ & above`}</label>)}
      </div>
    </div>
  );
}

function BusCard({ bus, date }) {
  const [open, setOpen] = useState(false);
  const low = bus.availableSeats > 0 && bus.availableSeats <= 6;
  const sold = bus.availableSeats === 0;
  return (
    <article className="bus card">
      <div className="bus-main">
        <div className="bus-id">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h3>{bus.operator}</h3>
            <RatingPill rating={bus.rating} count={bus.ratingCount} />
            {bus.ratingCount > 0 && <span className="muted small">{bus.ratingCount} reviews</span>}
          </div>
          <p className="muted small">{bus.busName}</p>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className={`badge ${bus.isAC ? 'badge-blue' : ''}`}>{bus.isAC ? 'AC' : 'Non-AC'}</span>
            <span className="badge">{bus.busType}</span>
          </div>
        </div>
        <div className="bus-time">
          <div><b>{fmtTime(bus.departureAt)}</b><span className="muted small">{bus.boardingPoints[0] ? bus.boardingPoints[0].name.replace(/^\S+\s/, '') : ''}</span></div>
          <div className="bus-line"><span>{duration(bus.durationMin)}</span><i /></div>
          <div><b>{fmtTime(bus.arrivalAt)}{bus.dayOffset > 0 && <sup className="dayoff"> +{bus.dayOffset}d</sup>}</b><span className="muted small">{bus.droppingPoints[0] ? bus.droppingPoints[0].name.replace(/^\S+\s/, '') : ''}</span></div>
        </div>
        <div className="bus-buy">
          <div className="bus-price"><small>from</small> {moneyRound(bus.price)}</div>
          <div className={`small ${sold ? 'text-red' : low ? 'text-amber' : 'muted'}`}>{sold ? 'Sold out' : `${bus.availableSeats} seats left`}</div>
          {sold ? <button className="btn btn-outline" disabled>Sold out</button> : <Link className="btn btn-primary" to={`/trip/${bus.scheduleId}`}>View seats</Link>}
        </div>
      </div>
      <div className="bus-foot">
        <div className="row wrap" style={{ gap: 12 }}>
          {bus.amenities.slice(0, 5).map((a) => <span className="amen" key={a} title={a}><Icon name={AMENITY_ICON[a] || 'check'} size={15} /> {a}</span>)}
        </div>
        <button className="link small" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? 'Hide' : 'Boarding & dropping points'}</button>
      </div>
      {open && (
        <div className="bus-points">
          <div><b className="small">Boarding</b>{bus.boardingPoints.map((p) => <div key={p._id} className="small"><b>{fmtTime(p.time)}</b> {p.name} <span className="muted">· {p.landmark}</span></div>)}</div>
          <div><b className="small">Dropping</b>{bus.droppingPoints.map((p) => <div key={p._id} className="small"><b>{fmtTime(p.time)}</b> {p.name} <span className="muted">· {p.landmark}</span></div>)}</div>
        </div>
      )}
    </article>
  );
}

export default function SearchResults() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const from = sp.get('from') || '';
  const to = sp.get('to') || '';
  const date = sp.get('date') || '';
  useDocTitle(from && to ? `${from} to ${to} buses` : 'Search buses');

  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [f, setF] = useState(EMPTY);
  const [sort, setSort] = useState('departure');
  const [drawer, setDrawer] = useState(false);
  const [showModify, setShowModify] = useState(false);
  const today = istDate();

  useEffect(() => {
    if (!from || !to || !date) { nav('/', { replace: true }); return undefined; }
    const ctrl = new AbortController();
    setState({ loading: true, error: '', data: null });
    setF(EMPTY);
    api.get('/buses/search', { from, to, date }).then((data) => setState({ loading: false, error: '', data })).catch((e) => {
      if (e.name !== 'AbortError') setState({ loading: false, error: e.message, data: null });
    });
    return () => ctrl.abort();
  }, [from, to, date, nav]);

  const all = useMemo(() => (state.data ? state.data.buses : []), [state.data]);
  const bounds = useMemo(() => {
    if (!all.length) return { min: 0, max: 0 };
    const prices = all.map((b) => b.price);
    return { min: Math.floor(Math.min(...prices) / 10) * 10, max: Math.ceil(Math.max(...prices) / 10) * 10 };
  }, [all]);

  const results = useMemo(() => {
    const inBand = (h, keys) => !keys.length || keys.some((k) => { const b = BANDS.find((x) => x[0] === k); return h >= b[2] && h < b[3]; });
    const list = all.filter((b) =>
      (f.ac === 'all' || String(b.isAC) === f.ac) &&
      (!f.types.length || f.types.includes(b.busType)) &&
      (f.maxPrice == null || b.price <= f.maxPrice) &&
      inBand(istHour(b.departureAt), f.depart) && inBand(istHour(b.arrivalAt), f.arrive) &&
      b.rating >= f.minRating
    );
    const cmp = {
      departure: (a, b) => new Date(a.departureAt) - new Date(b.departureAt),
      price: (a, b) => a.price - b.price,
      duration: (a, b) => a.durationMin - b.durationMin,
      rating: (a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount,
    }[sort];
    return [...list].sort(cmp);
  }, [all, f, sort]);

  const go = (d) => nav(`/search?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${d}`);

  return (
    <div className="page" style={{ paddingTop: 0 }}>
      <div className="search-bar">
        <div className="container row between wrap">
          <div>
            <h1 className="search-title">{from} <Icon name="arrow" size={20} style={{ display: 'inline', verticalAlign: '-3px' }} /> {to}</h1>
            <span className="muted small">{date && dateLabel(date)} {state.data && `· ${state.data.count} buses found`}</span>
          </div>
          <div className="row wrap">
            <button className="btn btn-outline btn-sm" disabled={date <= today} onClick={() => go(addDays(date, -1))}>← Previous day</button>
            <button className="btn btn-outline btn-sm" onClick={() => go(addDays(date, 1))}>Next day →</button>
            <button className="btn btn-sm" onClick={() => setShowModify((s) => !s)}>{showModify ? 'Close' : 'Modify search'}</button>
          </div>
        </div>
        {showModify && <div className="container mt-2"><SearchBox compact initial={{ from, to, date }} onSearch={() => setShowModify(false)} /></div>}
      </div>

      <div className="container search-layout">
        <aside className="filter-col">
          {state.data && all.length > 0 && <Filters f={f} setF={setF} bounds={bounds} />}
        </aside>
        <section>
          {state.data && all.length > 0 && (
            <div className="row between wrap mb-2">
              <button className="btn btn-outline btn-sm filter-open" onClick={() => setDrawer(true)}><Icon name="filter" size={15} /> Filters</button>
              <div className="row" style={{ gap: 8 }}>
                <label htmlFor="sort" className="small muted">Sort by</label>
                <select id="sort" className="select" style={{ minHeight: 38, width: 'auto', padding: '6px 12px' }} value={sort} onChange={(e) => setSort(e.target.value)}>
                  {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <span className="muted small">Showing {results.length} of {all.length}</span>
            </div>
          )}
          {state.loading && Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton mb-2" style={{ height: 150 }} />)}
          {state.error && <Alert>{state.error}</Alert>}
          {state.data && !state.data.route && <Empty icon="route" title="No buses on this route yet">{state.data.message} Try a nearby city or another route.</Empty>}
          {state.data && state.data.route && all.length === 0 && <Empty icon="clock" title="No buses left for this date" action={<button className="btn btn-primary" onClick={() => go(addDays(date, 1))}>Check next day</button>}>All departures for {dateLabel(date)} have left or none are scheduled.</Empty>}
          {state.data && all.length > 0 && results.length === 0 && <Empty icon="filter" title="No buses match your filters" action={<button className="btn" onClick={() => setF(EMPTY)}>Clear filters</button>}>Try removing a few filters.</Empty>}
          {results.map((b) => <BusCard key={b.scheduleId} bus={b} date={date} />)}
        </section>
      </div>

      {drawer && (
        <div className="drawer-backdrop" onClick={() => setDrawer(false)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}><Filters f={f} setF={setF} bounds={bounds} onClose={() => setDrawer(false)} /></div>
        </div>
      )}
    </div>
  );
}
