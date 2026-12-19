import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icons';

/** Accessible autocomplete for city names. `cities` = [{ name, state }] */
export default function CitySelect({ label, value, onChange, cities, placeholder, id, error, exclude }) {
  const [q, setQ] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [hl, setHl] = useState(0);
  const ref = useRef(null);

  useEffect(() => setQ(value || ''), [value]);
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return cities
      .filter((c) => c.name !== exclude && (!t || c.name.toLowerCase().includes(t) || c.state.toLowerCase().includes(t)))
      .sort((a, b) => {
        const as = a.name.toLowerCase().startsWith(t) ? 0 : 1;
        const bs = b.name.toLowerCase().startsWith(t) ? 0 : 1;
        return as - bs || a.name.localeCompare(b.name);
      })
      .slice(0, 30);
  }, [q, cities, exclude]);

  const pick = (c) => {
    onChange(c.name);
    setQ(c.name);
    setOpen(false);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHl((h) => Math.min(h + 1, list.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHl((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter' && open && list[hl]) { e.preventDefault(); pick(list[hl]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="field cs" ref={ref}>
      <label htmlFor={id}>{label}</label>
      <div style={{ position: 'relative' }}>
        <Icon name="pin" size={18} style={{ position: 'absolute', left: 13, top: 14, color: 'var(--navy-3)' }} />
        <input
          id={id}
          className={`input${error ? ' invalid' : ''}`}
          style={{ paddingLeft: 40 }}
          value={q}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          onFocus={() => { setOpen(true); setHl(0); }}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setHl(0); if (!e.target.value) onChange(''); }}
          onBlur={() => {
            const exact = cities.find((c) => c.name.toLowerCase() === q.trim().toLowerCase());
            if (exact) onChange(exact.name); else if (q && value !== q) { setQ(value || ''); }
          }}
          onKeyDown={onKey}
        />
      </div>
      {error && <span className="field-error">{error}</span>}
      {open && (
        <div className="cs-list" role="listbox" id={`${id}-list`}>
          {list.length === 0 && <div className="muted small" style={{ padding: 12 }}>No matching city</div>}
          {list.map((c, i) => (
            <button type="button" key={c.name} role="option" aria-selected={i === hl} className={`cs-item${i === hl ? ' hl' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}>
              <span>{c.name}</span><small>{c.state}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
