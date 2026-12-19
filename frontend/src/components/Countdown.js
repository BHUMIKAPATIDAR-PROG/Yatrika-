import React, { useEffect, useState } from 'react';
import Icon from './Icons';

/** Counts down to `expiresAt`. `skewMs` = serverTime - clientTime, so wrong device clocks don't matter. */
export default function Countdown({ expiresAt, skewMs = 0, onExpire, label = 'Seats held for' }) {
  const calc = () => Math.max(0, Math.floor((new Date(expiresAt).getTime() - (Date.now() + skewMs)) / 1000));
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    const t = setInterval(() => {
      const s = calc();
      setLeft(s);
      if (s <= 0) { clearInterval(t); onExpire && onExpire(); }
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt, skewMs]);
  const m = String(Math.floor(left / 60)).padStart(2, '0');
  const s = String(left % 60).padStart(2, '0');
  return (
    <span className={`countdown${left <= 60 ? ' urgent' : ''}`} role="timer">
      <Icon name="clock" size={18} /> {label} {m}:{s}
    </span>
  );
}
