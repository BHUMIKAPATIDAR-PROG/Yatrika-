import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Confirm, Empty, Field, Spinner, useDocTitle } from '../components/UI';
import Icon from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api';

const TABS = [['profile', 'Profile'], ['passengers', 'Saved passengers'], ['password', 'Change password'], ['account', 'Account']];

function ProfileTab() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: user.name, mobile: user.mobile || '', gender: user.gender || '', dob: user.dob ? user.dob.slice(0, 10) : '' });
  const [er, setEr] = useState({});
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const x = {};
    if (f.name.trim().length < 2) x.name = 'Enter your name';
    if (!/^[6-9]\d{9}$/.test(f.mobile)) x.mobile = 'Enter a valid 10-digit mobile number';
    setEr(x); if (Object.keys(x).length) return;
    setBusy(true);
    try { const r = await api.put('/auth/profile', { ...f, name: f.name.trim(), dob: f.dob || null }); setUser(r.user); toast.success(r.message); } catch (e2) { toast.error(e2.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} noValidate>
      <div className="grid-2">
        <Field label="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={er.name} />
        <Field label="Email" value={user.email} disabled hint="Email cannot be changed." />
        <Field label="Mobile number" inputMode="numeric" maxLength={10} value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value.replace(/\D/g, '') })} error={er.mobile} />
        <Field label="Gender" as="select" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}><option value="">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></Field>
        <Field label="Date of birth" type="date" value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setF({ ...f, dob: e.target.value })} />
      </div>
      <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />} Save changes</button>
    </form>
  );
}

function PassengersTab() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ id: null, name: '', age: '', gender: '' });
  const [er, setEr] = useState({});
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(null);
  const reset = () => setF({ id: null, name: '', age: '', gender: '' });
  const save = async (e) => {
    e.preventDefault();
    const x = {};
    if (f.name.trim().length < 2) x.name = 'Enter a name';
    if (!(Number(f.age) >= 1 && Number(f.age) <= 120)) x.age = 'Valid age 1–120';
    if (!f.gender) x.gender = 'Select gender';
    setEr(x); if (Object.keys(x).length) return;
    setBusy(true);
    try {
      const body = { name: f.name.trim(), age: Number(f.age), gender: f.gender };
      const r = f.id ? await api.put(`/auth/passengers/${f.id}`, body) : await api.post('/auth/passengers', body);
      setUser({ ...user, savedPassengers: r.savedPassengers }); toast.success(r.message); reset();
    } catch (e2) { toast.error(e2.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { const r = await api.del(`/auth/passengers/${del._id}`); setUser({ ...user, savedPassengers: r.savedPassengers }); toast.success(r.message); setDel(null); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div>
      <p className="muted">Save frequent travellers to fill passenger details in one tap while booking.</p>
      {user.savedPassengers.length === 0 && <Empty icon="users" title="No saved passengers">Add family or friends below.</Empty>}
      <div className="saved-list">
        {user.savedPassengers.map((p) => (
          <div className="saved" key={p._id}><div><b>{p.name}</b><span className="muted small">{p.age} yrs · {p.gender}</span></div>
            <div className="row" style={{ gap: 4 }}><button className="btn btn-ghost btn-sm" onClick={() => setF({ id: p._id, name: p.name, age: String(p.age), gender: p.gender })} aria-label={`Edit ${p.name}`}><Icon name="edit" size={16} /></button><button className="btn btn-ghost btn-sm" onClick={() => setDel(p)} aria-label={`Delete ${p.name}`}><Icon name="trash" size={16} /></button></div></div>
        ))}
      </div>
      <form className="card card-pad mt-2" onSubmit={save} noValidate>
        <h3>{f.id ? 'Edit passenger' : 'Add a passenger'}</h3>
        <div className="grid-3">
          <Field label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={er.name} />
          <Field label="Age" type="number" min="1" max="120" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} error={er.age} />
          <Field label="Gender" as="select" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })} error={er.gender}><option value="">Select</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></Field>
        </div>
        <div className="row"><button className="btn btn-primary" disabled={busy}>{busy && <Spinner />} {f.id ? 'Update' : 'Save passenger'}</button>{f.id && <button type="button" className="btn btn-outline" onClick={reset}>Cancel</button>}</div>
      </form>
      {del && <Confirm title="Remove passenger?" danger confirmText="Remove" busy={busy} onClose={() => setDel(null)} onConfirm={remove} message={`Remove ${del.name} from your saved passengers?`} />}
    </div>
  );
}

function PasswordTab() {
  const { setSessionToken } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setErr('');
    if (f.newPassword.length < 8 || !/[A-Za-z]/.test(f.newPassword) || !/\d/.test(f.newPassword)) return setErr('New password needs 8+ characters with a letter and a number.');
    if (f.newPassword !== f.confirm) return setErr('New passwords do not match.');
    setBusy(true);
    try { const r = await api.put('/auth/change-password', { currentPassword: f.currentPassword, newPassword: f.newPassword }); setSessionToken(r.token); toast.success(r.message); setF({ currentPassword: '', newPassword: '', confirm: '' }); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} noValidate style={{ maxWidth: 420 }}>
      <Alert>{err}</Alert>
      <Field label="Current password" type="password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} autoComplete="current-password" />
      <Field label="New password" type="password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} autoComplete="new-password" />
      <Field label="Confirm new password" type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" />
      <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />} Change password</button>
    </form>
  );
}

function AccountTab() {
  const { logout, user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const del = async () => {
    setBusy(true); setErr('');
    try { await api.del('/auth/account', { password: pw }); logout(); toast.success('Your account has been deleted.'); nav('/'); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div style={{ maxWidth: 560 }}>
      <div className="card card-pad mb-2"><h3>Session</h3><p className="muted">Signed in as <b>{user.email}</b>.</p>
        <button className="btn btn-outline" onClick={() => { logout(); toast.info('You have been logged out.'); nav('/'); }}><Icon name="logout" size={18} /> Log out</button></div>
      {user.role !== 'admin' && (
        <div className="card card-pad" style={{ borderColor: '#f3c1c3' }}>
          <h3 style={{ color: 'var(--red)' }}>Delete account</h3>
          <p className="muted">This permanently removes your personal details and saved passengers. Past booking records are kept anonymously for accounting. You must cancel upcoming trips first.</p>
          <button className="btn btn-danger" onClick={() => setOpen(true)}>Delete my account</button>
        </div>
      )}
      {open && (
        <Confirm title="Delete your account?" danger confirmText="Delete permanently" busy={busy} onClose={() => setOpen(false)} onConfirm={del}
          message={<><p>Enter your password to confirm. This cannot be undone.</p><Alert>{err}</Alert><Field label="Password" type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></>} />
      )}
    </div>
  );
}

export default function Profile() {
  useDocTitle('My profile');
  const { user } = useAuth();
  const [tab, setTab] = useState('profile');
  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 860 }}>
        <div className="row" style={{ gap: 16, marginBottom: 20 }}>
          <span className="avatar big">{user.name.charAt(0).toUpperCase()}</span>
          <div><h1 style={{ marginBottom: 0 }}>{user.name}</h1><span className="muted">{user.email}{user.role === 'admin' ? ' · Admin' : ''}</span></div>
        </div>
        <div className="tabs mb-2">{TABS.map(([k, l]) => <button key={k} className={`tab${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
        <div className="card card-pad">
          {tab === 'profile' && <ProfileTab />}{tab === 'passengers' && <PassengersTab />}{tab === 'password' && <PasswordTab />}{tab === 'account' && <AccountTab />}
        </div>
      </div>
    </div>
  );
}
