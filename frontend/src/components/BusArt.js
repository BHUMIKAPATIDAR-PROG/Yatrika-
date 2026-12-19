import React from 'react';

const PALETTES = [
  ['#101a3a', '#ff9f1c', '#2a3d82'],
  ['#0f5132', '#ffd166', '#1f7a4b'],
  ['#5b21b6', '#ffb703', '#7c3aed'],
  ['#9a3412', '#fde68a', '#ea580c'],
  ['#0e4a6b', '#ffd6a5', '#1d7fb0'],
  ['#7f1d1d', '#fcd34d', '#c2410c'],
];
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Original vector illustration of a coach, coloured per operator. view: 'side' | 'front' | 'interior' */
export default function BusArt({ seed = 'yatrika', view = 'side', sleeper, ac }) {
  const [body, accent, glass] = PALETTES[hash(seed) % PALETTES.length];
  if (view === 'interior') {
    return (
      <svg viewBox="0 0 400 240" role="img" aria-label="Bus interior illustration">
        <rect width="400" height="240" fill="#efeae0" />
        <rect y="150" width="400" height="90" fill="#d9d2c0" />
        <path d="M0 150L60 40h280l60 110z" fill="#f7f4ee" />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${70 + i * 90} ${sleeper ? 78 : 100})`}>
            <rect width="62" height={sleeper ? 88 : 60} rx="12" fill={body} />
            <rect x="6" y="6" width="50" height={sleeper ? 30 : 26} rx="8" fill={glass} />
            <rect x="5" y={sleeper ? 44 : 36} width="52" height={sleeper ? 38 : 18} rx="6" fill={accent} opacity=".85" />
          </g>
        ))}
        <rect x="170" y="150" width="60" height="90" fill="#cfc7b2" opacity=".6" />
        <g stroke={accent} strokeWidth="3" strokeLinecap="round" opacity=".9"><path d="M40 52h320" /></g>
        <text x="200" y="228" textAnchor="middle" fontSize="12" fill="#6a7287" fontFamily="sans-serif">{ac ? 'Air-conditioned cabin' : 'Open-window cabin'}</text>
      </svg>
    );
  }
  if (view === 'front') {
    return (
      <svg viewBox="0 0 400 240" role="img" aria-label="Bus front illustration">
        <rect width="400" height="240" fill="#e8eef9" />
        <rect y="190" width="400" height="50" fill="#c9c3b3" />
        <rect x="95" y="28" width="210" height="170" rx="26" fill={body} />
        <rect x="112" y="46" width="176" height="72" rx="14" fill={glass} opacity=".95" />
        <path d="M200 46v72" stroke={body} strokeWidth="5" />
        <rect x="150" y="30" width="100" height="10" rx="5" fill={accent} />
        <circle cx="130" cy="160" r="14" fill="#fff6d8" /><circle cx="270" cy="160" r="14" fill="#fff6d8" />
        <rect x="165" y="140" width="70" height="34" rx="8" fill="#0b1226" opacity=".35" />
        <rect x="85" y="168" width="22" height="46" rx="6" fill="#1a1f33" /><rect x="293" y="168" width="22" height="46" rx="6" fill="#1a1f33" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 400 240" role="img" aria-label="Bus illustration">
      <rect width="400" height="240" fill="#e8eef9" />
      <circle cx="320" cy="50" r="22" fill="#ffe3a3" />
      <path d="M0 175c60-30 120-30 180-8s140 12 220-14v87H0z" fill="#cfd8ea" />
      <rect y="190" width="400" height="50" fill="#c9c3b3" />
      <rect x="30" y="68" width="340" height="112" rx="22" fill={body} />
      <rect x="30" y="132" width="340" height="14" fill={accent} />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={72 + i * 44} y="84" width="34" height="34" rx="7" fill={glass} opacity=".95" />)}
      <path d="M336 84h22a8 8 0 0 1 8 8v26h-30z" fill={glass} />
      <rect x="40" y="84" width="22" height="46" rx="5" fill="#0b1226" opacity=".35" />
      <circle cx="110" cy="182" r="22" fill="#1a1f33" /><circle cx="110" cy="182" r="9" fill="#cdd3e6" />
      <circle cx="290" cy="182" r="22" fill="#1a1f33" /><circle cx="290" cy="182" r="9" fill="#cdd3e6" />
      {ac && <g fill="#fff" opacity=".92"><rect x="150" y="150" width="100" height="18" rx="9" /><text x="200" y="163" textAnchor="middle" fontSize="11" fontWeight="800" fill={body} fontFamily="sans-serif">AC {sleeper ? 'SLEEPER' : 'COACH'}</text></g>}
    </svg>
  );
}
