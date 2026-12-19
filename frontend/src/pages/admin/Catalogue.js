import React, { useEffect, useState } from 'react';
import { Alert, Confirm, Field, Modal, Spinner, StatusBadge, useDocTitle } from '../../components/UI';
import Icon from '../../components/Icons';
import { useToast } from '../../context/ToastContext';
import { api } from '../../api';
import { duration, moneyRound } from '../../utils/format';
import { useList } from './hooks';
import { DataTable, IconBtn, PageHead, SearchInput } from './Shared';

/* ------------------------------------------------------------------ Cities */
export function Cities() {
  useDocTitle('Cities – Admin');
  const toast = useToast();
  const list = useList('/admin/cities');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { name: edit.name.trim(), state: edit.state.trim(), lat: Number(edit.lat), lng: Number(edit.lng), popular: edit.popular, tagline: edit.tagline, active: edit.active };
      if (edit._id) await api.put(`/admin/cities/${edit._id}`, body); else await api.post('/admin/cities', body);
      toast.success('City saved.'); setEdit(null); list.reload();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { await api.del(`/admin/cities/${del._id}`); toast.success('City deleted.'); setDel(null); list.reload(); } catch (e) { toast.error(e.message); setDel(null); } finally { setBusy(false); } };

  return (
    <div>
      <PageHead title="Cities" sub={`${list.total} cities`}>
        <SearchInput value={list.query.q} onChange={(q) => list.setQuery({ q })} placeholder="Search cities" />
        <button className="btn btn-primary" onClick={() => setEdit({ name: '', state: '', lat: '', lng: '', popular: false, tagline: '', active: true })}><Icon name="plus" size={16} /> Add city</button>
      </PageHead>
      <DataTable list={list}
        columns={[
          { key: 'name', label: 'City', render: (c) => <b>{c.name}</b> }, { key: 'state', label: 'State' },
          { key: 'popular', label: 'Popular', render: (c) => (c.popular ? <span className="badge badge-amber">Popular</span> : '–') },
          { key: 'active', label: 'Status', render: (c) => <StatusBadge status={c.active ? 'confirmed' : 'cancelled'} /> },
        ]}
        actions={(c) => (<><IconBtn icon="edit" label="Edit" onClick={() => setEdit({ ...c, tagline: c.tagline || '' })} /><IconBtn icon="trash" label="Delete" danger onClick={() => setDel(c)} /></>)} />
      {edit && (
        <Modal title={edit._id ? 'Edit city' : 'Add city'} onClose={() => setEdit(null)} footer={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" form="cityform" disabled={busy}>{busy && <Spinner />} Save</button></>}>
          <form id="cityform" onSubmit={save}><Alert>{err}</Alert>
            <div className="grid-2"><Field label="City name" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><Field label="State" required value={edit.state} onChange={(e) => setEdit({ ...edit, state: e.target.value })} />
              <Field label="Latitude" type="number" step="any" required value={edit.lat} onChange={(e) => setEdit({ ...edit, lat: e.target.value })} /><Field label="Longitude" type="number" step="any" required value={edit.lng} onChange={(e) => setEdit({ ...edit, lng: e.target.value })} /></div>
            <Field label="Tagline (shown on home page)" value={edit.tagline} onChange={(e) => setEdit({ ...edit, tagline: e.target.value })} />
            <label className="check"><input type="checkbox" checked={edit.popular} onChange={(e) => setEdit({ ...edit, popular: e.target.checked })} /> Show in popular destinations</label>
            <label className="check mt-1"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
          </form>
        </Modal>
      )}
      {del && <Confirm title="Delete city?" danger confirmText="Delete" busy={busy} onClose={() => setDel(null)} onConfirm={remove} message={`Delete ${del.name}? Cities used by routes cannot be deleted.`} />}
    </div>
  );
}

/* ------------------------------------------------------------------ Routes */
export function Routes() {
  useDocTitle('Routes – Admin');
  const toast = useToast();
  const list = useList('/admin/routes');
  const [cities, setCities] = useState([]);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { api.get('/admin/cities', { limit: 100 }).then((r) => setCities(r.items)).catch(() => {}); }, []);

  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { from: edit.from, to: edit.to, distanceKm: Number(edit.distanceKm), typicalDurationMin: Number(edit.typicalDurationMin), popular: edit.popular, active: edit.active };
      if (edit._id) await api.put(`/admin/routes/${edit._id}`, body); else await api.post('/admin/routes', body);
      toast.success('Route saved.'); setEdit(null); list.reload();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { await api.del(`/admin/routes/${del._id}`); toast.success('Route deleted.'); setDel(null); list.reload(); } catch (e) { toast.error(e.message); setDel(null); } finally { setBusy(false); } };

  return (
    <div>
      <PageHead title="Routes" sub={`${list.total} routes`}>
        <SearchInput value={list.query.q} onChange={(q) => list.setQuery({ q })} placeholder="Search by city" />
        <button className="btn btn-primary" onClick={() => setEdit({ from: '', to: '', distanceKm: '', typicalDurationMin: '', popular: false, active: true })}><Icon name="plus" size={16} /> Add route</button>
      </PageHead>
      <DataTable list={list}
        columns={[
          { key: 'r', label: 'Route', render: (r) => <b>{r.fromName} → {r.toName}</b> }, { key: 'distanceKm', label: 'Distance', render: (r) => `${r.distanceKm} km` },
          { key: 'd', label: 'Typical duration', render: (r) => duration(r.typicalDurationMin) },
          { key: 'popular', label: 'Popular', render: (r) => (r.popular ? <span className="badge badge-amber">Popular</span> : '–') },
          { key: 'active', label: 'Status', render: (r) => <StatusBadge status={r.active ? 'confirmed' : 'cancelled'} /> },
        ]}
        actions={(r) => (<><IconBtn icon="edit" label="Edit" onClick={() => setEdit(r)} /><IconBtn icon="trash" label="Delete" danger onClick={() => setDel(r)} /></>)} />
      {edit && (
        <Modal title={edit._id ? `Edit ${edit.fromName} → ${edit.toName}` : 'Add route'} onClose={() => setEdit(null)} footer={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" form="routeform" disabled={busy}>{busy && <Spinner />} Save</button></>}>
          <form id="routeform" onSubmit={save}><Alert>{err}</Alert>
            {!edit._id && <div className="grid-2">
              <Field label="From" as="select" required value={edit.from} onChange={(e) => setEdit({ ...edit, from: e.target.value })}><option value="">Select city</option>{cities.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Field>
              <Field label="To" as="select" required value={edit.to} onChange={(e) => setEdit({ ...edit, to: e.target.value })}><option value="">Select city</option>{cities.filter((c) => c._id !== edit.from).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Field></div>}
            <div className="grid-2"><Field label="Distance (km)" type="number" min="1" required value={edit.distanceKm} onChange={(e) => setEdit({ ...edit, distanceKm: e.target.value })} /><Field label="Typical duration (minutes)" type="number" min="10" required value={edit.typicalDurationMin} onChange={(e) => setEdit({ ...edit, typicalDurationMin: e.target.value })} /></div>
            <label className="check"><input type="checkbox" checked={edit.popular} onChange={(e) => setEdit({ ...edit, popular: e.target.checked })} /> Popular route (home page)</label>
            <label className="check mt-1"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
          </form>
        </Modal>
      )}
      {del && <Confirm title="Delete route?" danger confirmText="Delete" busy={busy} onClose={() => setDel(null)} onConfirm={remove} message={`Delete ${del.fromName} → ${del.toName}? Routes with buses cannot be deleted – deactivate instead.`} />}
    </div>
  );
}

/* ------------------------------------------------------------------ Buses */
const AMEN = ['WiFi', 'Charging Point', 'Water Bottle', 'Blanket', 'Pillow', 'Reading Light', 'CCTV', 'GPS Tracking', 'Live Bus Tracking', 'Emergency Exit', 'First Aid Kit', 'Fire Extinguisher', 'Snacks', 'Movie Screen'];
const emptyBus = () => ({ name: '', busNumber: '', operator: { name: '', phone: '', email: '', about: '' }, route: '', busType: 'Sleeper', isAC: true, departureTime: '21:00', durationMin: 480, basePrice: 800, boardingPoints: [{ name: '', landmark: '', offsetMin: -15 }], droppingPoints: [{ name: '', landmark: '', offsetMin: 0 }], amenities: ['Charging Point', 'CCTV'], active: true, photos: [] });

function PointsEditor({ label, points, onChange }) {
  const set = (i, k, v) => onChange(points.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  return (
    <div className="mb-2">
      <div className="row between"><span className="label">{label}</span><button type="button" className="btn btn-sm btn-outline" onClick={() => onChange([...points, { name: '', landmark: '', offsetMin: 0 }])}><Icon name="plus" size={14} /> Add</button></div>
      {points.map((p, i) => (
        <div className="point-row" key={i}>
          <input className="input" placeholder="Point name" aria-label="Point name" required value={p.name} onChange={(e) => set(i, 'name', e.target.value)} />
          <input className="input" placeholder="Landmark" aria-label="Landmark" value={p.landmark} onChange={(e) => set(i, 'landmark', e.target.value)} />
          <input className="input" type="number" title="Minutes relative to departure/arrival" aria-label="Offset minutes" value={p.offsetMin} onChange={(e) => set(i, 'offsetMin', Number(e.target.value))} />
          <button type="button" className="btn btn-ghost btn-sm" disabled={points.length === 1} onClick={() => onChange(points.filter((_, j) => j !== i))} aria-label="Remove point"><Icon name="x" size={16} /></button>
        </div>
      ))}
      <span className="hint muted small">Offset = minutes before (−) or after (+) the bus departs / arrives.</span>
    </div>
  );
}

export function Buses() {
  useDocTitle('Buses – Admin');
  const toast = useToast();
  const list = useList('/admin/buses');
  const [routes, setRoutes] = useState([]);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  useEffect(() => { api.get('/admin/routes', { limit: 100 }).then(async (r) => {
    let all = r.items;
    for (let p = 2; p <= r.pages; p += 1) { const x = await api.get('/admin/routes', { limit: 100, page: p }); all = all.concat(x.items); }
    setRoutes(all.sort((a, b) => (a.fromName + a.toName).localeCompare(b.fromName + b.toName)));
  }).catch(() => {}); }, []);

  const openEdit = async (b) => {
    try { const r = await api.get(`/admin/buses/${b._id}`); setEdit({ ...r.item, route: r.item.route._id }); setErr(''); } catch (e) { toast.error(e.message); }
  };
  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { name: edit.name, busNumber: edit.busNumber, operator: edit.operator, route: edit.route, busType: edit.busType, isAC: edit.isAC, departureTime: edit.departureTime, durationMin: Number(edit.durationMin), basePrice: Number(edit.basePrice), boardingPoints: edit.boardingPoints.map(({ name, landmark, offsetMin }) => ({ name, landmark, offsetMin })), droppingPoints: edit.droppingPoints.map(({ name, landmark, offsetMin }) => ({ name, landmark, offsetMin })), amenities: edit.amenities, active: edit.active };
      const r = edit._id ? await api.put(`/admin/buses/${edit._id}`, body) : await api.post('/admin/buses', body);
      toast.success(r.message); setEdit(null); list.reload();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { const r = await api.del(`/admin/buses/${del._id}`); toast.success(r.message); setDel(null); list.reload(); } catch (e) { toast.error(e.message); setDel(null); } finally { setBusy(false); } };

  const upload = async (files) => {
    if (!files.length && !photoUrl) return;
    setBusy(true);
    try {
      const fd = new FormData();
      [...files].forEach((f) => fd.append('photos', f));
      if (photoUrl) fd.append('url', photoUrl);
      const r = await api.upload(`/admin/buses/${edit._id}/photos`, fd);
      setEdit({ ...edit, photos: r.item.photos }); setPhotoUrl(''); toast.success(r.message);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const removePhoto = async (id) => { try { const r = await api.del(`/admin/buses/${edit._id}/photos/${id}`); setEdit({ ...edit, photos: r.item.photos }); } catch (e) { toast.error(e.message); } };
  const setOp = (k, v) => setEdit({ ...edit, operator: { ...edit.operator, [k]: v } });

  return (
    <div>
      <PageHead title="Buses" sub={`${list.total} buses`}>
        <SearchInput value={list.query.q} onChange={(q) => list.setQuery({ q })} placeholder="Search bus, number, operator" />
        <button className="btn btn-primary" onClick={() => { setEdit(emptyBus()); setErr(''); }}><Icon name="plus" size={16} /> Add bus</button>
      </PageHead>
      <DataTable list={list}
        columns={[
          { key: 'name', label: 'Bus', render: (b) => <div><b>{b.name}</b><div className="muted small">{b.busNumber}</div></div> },
          { key: 'op', label: 'Operator', render: (b) => b.operator.name },
          { key: 'route', label: 'Route', render: (b) => (b.route ? `${b.route.fromName} → ${b.route.toName}` : '–') },
          { key: 'type', label: 'Type', render: (b) => `${b.busType} · ${b.isAC ? 'AC' : 'Non-AC'}` },
          { key: 'dep', label: 'Departs', render: (b) => `${b.departureTime} · ${duration(b.durationMin)}` },
          { key: 'price', label: 'Base fare', render: (b) => moneyRound(b.basePrice) },
          { key: 'rating', label: 'Rating', render: (b) => (b.ratingCount ? `${b.rating.toFixed(1)} (${b.ratingCount})` : '–') },
          { key: 'active', label: 'Status', render: (b) => <StatusBadge status={b.active ? 'confirmed' : 'cancelled'} /> },
        ]}
        actions={(b) => (<><IconBtn icon="edit" label="Edit" onClick={() => openEdit(b)} /><IconBtn icon="trash" label="Remove" danger onClick={() => setDel(b)} /></>)} />

      {edit && (
        <Modal wide title={edit._id ? `Edit ${edit.name}` : 'Add bus'} onClose={() => setEdit(null)} footer={<><button className="btn btn-outline" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" form="busform" disabled={busy}>{busy && <Spinner />} Save bus</button></>}>
          <form id="busform" onSubmit={save}><Alert>{err}</Alert>
            <div className="grid-2"><Field label="Bus name" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><Field label="Registration number" required value={edit.busNumber} onChange={(e) => setEdit({ ...edit, busNumber: e.target.value.toUpperCase() })} /></div>
            <div className="grid-2"><Field label="Operator name" required value={edit.operator.name} onChange={(e) => setOp('name', e.target.value)} /><Field label="Operator phone" value={edit.operator.phone} onChange={(e) => setOp('phone', e.target.value)} /><Field label="Operator email" type="email" value={edit.operator.email} onChange={(e) => setOp('email', e.target.value)} /><Field label="Route" as="select" required value={edit.route} onChange={(e) => setEdit({ ...edit, route: e.target.value })}><option value="">Select route</option>{routes.map((r) => <option key={r._id} value={r._id}>{r.fromName} → {r.toName}</option>)}</Field></div>
            <Field label="About operator" as="textarea" style={{ minHeight: 60 }} value={edit.operator.about} onChange={(e) => setOp('about', e.target.value)} />
            <div className="grid-3"><Field label="Bus type" as="select" value={edit.busType} onChange={(e) => setEdit({ ...edit, busType: e.target.value })}><option>Seater</option><option>Sleeper</option><option>Semi-Sleeper</option></Field>
              <Field label="Air conditioning" as="select" value={String(edit.isAC)} onChange={(e) => setEdit({ ...edit, isAC: e.target.value === 'true' })}><option value="true">AC</option><option value="false">Non-AC</option></Field>
              <Field label="Departure time (IST)" type="time" required value={edit.departureTime} onChange={(e) => setEdit({ ...edit, departureTime: e.target.value })} /></div>
            <div className="grid-3"><Field label="Duration (minutes)" type="number" min="10" required value={edit.durationMin} onChange={(e) => setEdit({ ...edit, durationMin: e.target.value })} /><Field label="Base fare (₹)" type="number" min="50" required value={edit.basePrice} onChange={(e) => setEdit({ ...edit, basePrice: e.target.value })} hint="Seat prices are derived from this." />
              <Field label="Status" as="select" value={String(edit.active)} onChange={(e) => setEdit({ ...edit, active: e.target.value === 'true' })}><option value="true">Active</option><option value="false">Inactive</option></Field></div>
            <PointsEditor label="Boarding points" points={edit.boardingPoints} onChange={(boardingPoints) => setEdit({ ...edit, boardingPoints })} />
            <PointsEditor label="Dropping points" points={edit.droppingPoints} onChange={(droppingPoints) => setEdit({ ...edit, droppingPoints })} />
            <span className="label">Facilities</span>
            <div className="row wrap" style={{ gap: '6px 14px', margin: '8px 0 14px' }}>{AMEN.map((a) => <label className="check small" key={a}><input type="checkbox" checked={edit.amenities.includes(a)} onChange={(e) => setEdit({ ...edit, amenities: e.target.checked ? [...edit.amenities, a] : edit.amenities.filter((x) => x !== a) })} />{a}</label>)}</div>
          </form>
          {edit._id && (
            <div className="photos-admin">
              <span className="label">Bus photos (Cloudinary)</span>
              <div className="row wrap" style={{ gap: 10, margin: '10px 0' }}>
                {edit.photos.map((p) => <div className="thumb" key={p._id}><img src={p.url} alt="" /><button type="button" onClick={() => removePhoto(p._id)} aria-label="Remove photo">×</button></div>)}
                {edit.photos.length === 0 && <span className="muted small">No photos yet – the website shows illustrations until you upload some.</span>}
              </div>
              <div className="row wrap" style={{ gap: 10 }}>
                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>Upload images<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} /></label>
                <input className="input" style={{ maxWidth: 280, minHeight: 36, padding: '6px 10px' }} placeholder="…or paste an https:// image URL" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} />
                <button type="button" className="btn btn-sm" disabled={!photoUrl || busy} onClick={() => upload([])}>Add URL</button>
              </div>
            </div>
          )}
        </Modal>
      )}
      {del && <Confirm title="Remove bus from sale?" danger confirmText="Remove bus" busy={busy} onClose={() => setDel(null)} onConfirm={remove} message={`${del.name} will be deactivated and its future trips cancelled. Buses with upcoming confirmed bookings cannot be removed.`} />}
    </div>
  );
}
