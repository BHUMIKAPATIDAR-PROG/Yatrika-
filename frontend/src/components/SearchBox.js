import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CitySelect from './CitySelect';
import Icon from './Icons';
import { api } from '../api';
import { addDays, dateLabel, istDate } from '../utils/format';

let cityCache = null;
export function useCities() {
  const [cities, setCities] = useState(cityCache || []);
  useEffect(() => {
    if (cityCache) return;
    api.get('/buses/cities').then((r) => { cityCache = r.cities; setCities(r.cities); }).catch(() => {});
  }, []);
  return cities;
}

export default function SearchBox({ initial = {}, compact, onSearch }) {
  const nav = useNavigate();
  const cities = useCities();
  const today = istDate();
  const [from, setFrom] = useState(initial.from || '');
  const [to, setTo] = useState(initial.to || '');
  const [date, setDate] = useState(initial.date || addDays(today, 1));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (initial.from !== undefined) setFrom(initial.from);
    if (initial.to !== undefined) setTo(initial.to);
    if (initial.date) setDate(initial.date);
  }, [initial.from, initial.to, initial.date]);

  const submit = (e) => {
    e.preventDefault();
    const er = {};
    if (!from) er.from = 'Choose a city';
    if (!to) er.to = 'Choose a city';
    if (from && to && from === to) er.to = 'Must differ from source';
    if (!date || date < today) er.date = 'Pick a valid date';
    if (date > addDays(today, 90)) er.date = 'Max 90 days ahead';
    setErrors(er);
    if (Object.keys(er).length) return;
    const url = `/search?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${date}`;
    if (onSearch) onSearch({ from, to, date });
    nav(url);
  };
  const swap = () => { setFrom(to); setTo(from); };

  return (
    <form className={`searchbox${compact ? ' compact' : ''}`} onSubmit={submit} noValidate>
      <div className="sb-cities">
        <CitySelect id={`from-${compact ? 'c' : 'h'}`} label="From" placeholder="Leaving from" value={from} onChange={setFrom} cities={cities} error={errors.from} exclude={to} />
        <button type="button" className="swap-btn" onClick={swap} aria-label="Swap source and destination" title="Swap"><Icon name="swapH" size={20} /></button>
        <CitySelect id={`to-${compact ? 'c' : 'h'}`} label="To" placeholder="Going to" value={to} onChange={setTo} cities={cities} error={errors.to} exclude={from} />
      </div>
      <div className="field sb-date">
        <label htmlFor={`date-${compact ? 'c' : 'h'}`}>Journey date</label>
        <input id={`date-${compact ? 'c' : 'h'}`} type="date" className={`input${errors.date ? ' invalid' : ''}`} min={today} max={addDays(today, 90)} value={date} onChange={(e) => setDate(e.target.value)} />
        {errors.date && <span className="field-error">{errors.date}</span>}
        {!compact && (
          <div className="row" style={{ gap: 6, marginTop: 2 }}>
            <button type="button" className="chip" onClick={() => setDate(today)}>Today</button>
            <button type="button" className="chip" onClick={() => setDate(addDays(today, 1))}>Tomorrow</button>
            <span className="muted small">{date && dateLabel(date)}</span>
          </div>
        )}
      </div>
      <button className="btn btn-primary btn-lg sb-go" type="submit"><Icon name="search" size={20} /> Search buses</button>
    </form>
  );
}
