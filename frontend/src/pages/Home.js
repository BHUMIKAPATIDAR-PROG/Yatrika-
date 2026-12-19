import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SearchBox from '../components/SearchBox';
import Icon from '../components/Icons';
import { Stars, useDocTitle } from '../components/UI';
import { useToast } from '../context/ToastContext';
import { api } from '../api';
import { addDays, istDate, moneyRound, duration, fmtDate } from '../utils/format';

const GRADS = [
  ['#101a3a', '#2a3d82'], ['#7c2d12', '#ea580c'], ['#064e3b', '#10b981'], ['#4c1d95', '#8b5cf6'],
  ['#0c4a6e', '#0ea5e9'], ['#831843', '#ec4899'], ['#713f12', '#eab308'], ['#134e4a', '#14b8a6'],
];

const WHY = [
  { icon: 'shield', title: 'Safe & secure payments', text: 'Razorpay-powered UPI, cards and net banking with server-side verification.' },
  { icon: 'bolt', title: 'Instant e-ticket', text: 'Get a PDF ticket with QR code the moment your payment is confirmed.' },
  { icon: 'tag', title: 'Best prices & offers', text: 'Transparent fares, no hidden charges and coupons on every route.' },
  { icon: 'headset', title: 'Help when you need it', text: 'Raise a request any time and track replies right from your account.' },
];

export default function Home() {
  useDocTitle('');
  const toast = useToast();
  const [prefill, setPrefill] = useState({});
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const tomorrow = addDays(istDate(), 1);

  useEffect(() => {
    api.get('/buses/home').then(setData).catch((e) => setError(e.message));
  }, []);

  const copy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Coupon ${code} copied`);
    } catch (e) {
      toast.info(`Use code ${code} at checkout`);
    }
  };

  return (
    <>
      <section className="hero">
        <div className="hero-bg" aria-hidden="true">
          <svg viewBox="0 0 1200 420" preserveAspectRatio="none">
            <path d="M-20 330C200 250 300 360 520 300S860 190 1220 270" fill="none" stroke="rgba(255,159,28,.55)" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
            <circle cx="120" cy="300" r="7" fill="#ff9f1c" /><circle cx="1010" cy="238" r="7" fill="#fff" />
          </svg>
        </div>
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">India's friendlier way to travel by bus</span>
            <h1>Your seat is waiting.<br />Book it in <em>under a minute.</em></h1>
            <p>Compare buses from 25+ operators across 40+ cities. Choose your exact seat, pay securely and carry a QR e-ticket.</p>
          </div>
          <div className="hero-card"><SearchBox initial={prefill} /></div>
          {data && (
            <div className="hero-stats">
              <div><b>{data.stats.buses}+</b><span>Buses</span></div>
              <div><b>{data.stats.routes}+</b><span>Routes</span></div>
              <div><b>{data.stats.cities}+</b><span>Cities</span></div>
              <div><b>5 min</b><span>Seat hold</span></div>
            </div>
          )}
        </div>
      </section>

      {error && <div className="container mt-3"><div className="alert alert-error">Could not load the latest offers and routes: {error}. Is the backend running and seeded?</div></div>}

      <section className="section container">
        <div className="section-head"><h2>Popular destinations</h2><p className="muted">Tap a city to start planning.</p></div>
        <div className="dest-grid">
          {!data && Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton" style={{ height: 150 }} />)}
          {data && data.popularCities.map((c, i) => (
            <button key={c.name} className="dest" style={{ background: `linear-gradient(145deg, ${GRADS[i % GRADS.length][0]}, ${GRADS[i % GRADS.length][1]})` }} onClick={() => { setPrefill({ to: c.name }); window.scrollTo({ top: 0, behavior: 'smooth' }); toast.info(`Destination set to ${c.name} – choose where you are leaving from.`); }}>
              <span className="dest-letter" aria-hidden="true">{c.name.charAt(0)}</span>
              <b>{c.name}</b><small>{c.tagline || c.state}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="section-head"><h2>Popular routes</h2><p className="muted">Most booked by Yatrika travellers.</p></div>
        <div className="route-grid">
          {!data && Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" style={{ height: 84 }} />)}
          {data && data.popularRoutes.map((r) => (
            <Link key={`${r.fromName}${r.toName}`} className="route-card" to={`/search?from=${encodeURIComponent(r.fromName)}&to=${encodeURIComponent(r.toName)}&date=${tomorrow}`}>
              <div>
                <b>{r.fromName} <Icon name="arrow" size={15} style={{ display: 'inline', verticalAlign: '-2px' }} /> {r.toName}</b>
                <span className="muted small">{r.distanceKm} km · ~{duration(r.typicalDurationMin)}</span>
              </div>
              <div className="route-price">{r.startingPrice ? <><small>from</small> {moneyRound(r.startingPrice)}</> : 'View'}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section offers">
        <div className="container">
          <div className="section-head"><h2>Offers &amp; coupons</h2><p className="muted">Apply at checkout – savings are instant.</p></div>
          <div className="offer-grid">
            {data && data.coupons.length === 0 && <p className="muted">No active offers right now. Check back soon!</p>}
            {data && data.coupons.map((c) => (
              <div className="offer" key={c.code}>
                <div className="offer-top"><Icon name="tag" size={22} /><b>{c.type === 'percent' ? `${c.value}% OFF` : `₹${c.value} OFF`}</b></div>
                <h3>{c.title}</h3>
                <p className="muted small">{c.description}</p>
                <div className="offer-code">
                  <code>{c.code}</code>
                  <button className="btn btn-outline btn-sm" onClick={() => copy(c.code)}><Icon name="copy" size={15} /> Copy</button>
                </div>
                <span className="small muted">Valid till {fmtDate(c.validTo)}{c.minAmount ? ` · min ₹${c.minAmount}` : ''}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-head"><h2>Why choose Yatrika</h2></div>
        <div className="why-grid">
          {WHY.map((w) => (
            <div className="why card" key={w.title}>
              <div className="why-icon"><Icon name={w.icon} size={26} /></div>
              <h3>{w.title}</h3>
              <p className="muted">{w.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="section-head"><h2>Book in three steps</h2></div>
        <div className="steps">
          {[['1', 'Search', 'Choose your cities and travel date.'], ['2', 'Pick your seat', 'See the live seat map – we hold your seats for 5 minutes.'], ['3', 'Pay & travel', 'Pay with Razorpay and download your QR e-ticket.']].map(([n, t, d]) => (
            <div className="step" key={n}><span className="step-n">{n}</span><div><b>{t}</b><p className="muted small" style={{ margin: 0 }}>{d}</p></div></div>
          ))}
        </div>
      </section>

      <section className="section reviews">
        <div className="container">
          <div className="section-head"><h2>Loved by travellers</h2><p className="muted">Real reviews from completed journeys.</p></div>
          <div className="review-grid">
            {data && data.reviews.length === 0 && <p className="muted">Reviews will appear here after travellers rate their trips.</p>}
            {data && data.reviews.map((r) => (
              <figure className="review card" key={r._id}>
                <Stars value={r.rating} />
                <blockquote>{r.comment || r.title}</blockquote>
                <figcaption><b>{r.name}</b><span className="muted small">{r.trip}</span></figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="container section">
        <div className="cta">
          <div><h2>Ready for your next journey?</h2><p>Create a free account to save passenger details and manage every booking in one place.</p></div>
          <Link to="/register" className="btn btn-primary btn-lg">Create free account</Link>
        </div>
      </section>
    </>
  );
}
