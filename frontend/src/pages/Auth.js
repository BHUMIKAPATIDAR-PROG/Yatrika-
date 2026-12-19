import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Field, Spinner, useDocTitle } from '../components/UI';
import { LogoMark } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api';

function Shell({ title, subtitle, children, footer }) {
  return (
    <div className="auth-wrap">
      <div className="auth-side" aria-hidden="true"><LogoMark /><h2>Travel made simple.</h2><p>Real-time seats, secure payments and QR e-tickets – all in one place.</p></div>
      <div className="auth-card card">
        <h1>{title}</h1><p className="muted">{subtitle}</p>
        {children}
        <div className="center small mt-2">{footer}</div>
      </div>
    </div>
  );
}

export function Login() {
  useDocTitle('Log in');
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!f.email || !f.password) return setErr('Enter your email and password.');
    setBusy(true);
    try { const u = await login(f.email.trim(), f.password); toast.success(`Welcome back, ${u.name.split(' ')[0]}!`); nav((loc.state && loc.state.from) || (u.role === 'admin' ? '/admin' : '/'), { replace: true }); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Welcome back" subtitle="Log in to manage your trips." footer={<>New to Yatrika? <Link className="link" to="/register" state={loc.state}>Create an account</Link></>}>
      <form onSubmit={submit} noValidate>
        <Alert>{err}</Alert>
        <Field label="Email" type="email" name="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Field label="Password" type="password" name="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <div className="right small" style={{ textAlign: 'right', marginTop: -6, marginBottom: 14 }}><Link className="link" to="/forgot-password">Forgot password?</Link></div>
        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy && <Spinner />} Log in</button>
      </form>
    </Shell>
  );
}

export function Register() {
  useDocTitle('Create account');
  const { register } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ name: '', email: '', mobile: '', password: '', confirm: '' });
  const [er, setEr] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: k === 'mobile' ? e.target.value.replace(/\D/g, '') : e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const x = {};
    if (f.name.trim().length < 2) x.name = 'Enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) x.email = 'Enter a valid email';
    if (!/^[6-9]\d{9}$/.test(f.mobile)) x.mobile = 'Enter a valid 10-digit mobile number';
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) x.password = 'Min 8 characters with a letter and a number';
    if (f.confirm !== f.password) x.confirm = 'Passwords do not match';
    setEr(x);
    if (Object.keys(x).length) return;
    setBusy(true);
    try { const u = await register({ name: f.name.trim(), email: f.email.trim(), mobile: f.mobile, password: f.password }); toast.success(`Account created. Welcome, ${u.name.split(' ')[0]}!`); nav((loc.state && loc.state.from) || '/', { replace: true }); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Create your account" subtitle="Takes less than a minute." footer={<>Already registered? <Link className="link" to="/login" state={loc.state}>Log in</Link></>}>
      <form onSubmit={submit} noValidate>
        <Alert>{err}</Alert>
        <Field label="Full name" value={f.name} onChange={set('name')} error={er.name} autoComplete="name" />
        <Field label="Email" type="email" value={f.email} onChange={set('email')} error={er.email} autoComplete="email" />
        <Field label="Mobile number" inputMode="numeric" maxLength={10} value={f.mobile} onChange={set('mobile')} error={er.mobile} autoComplete="tel" />
        <div className="grid-2">
          <Field label="Password" type="password" value={f.password} onChange={set('password')} error={er.password} autoComplete="new-password" />
          <Field label="Confirm password" type="password" value={f.confirm} onChange={set('confirm')} error={er.confirm} autoComplete="new-password" />
        </div>
        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy && <Spinner />} Create account</button>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  useDocTitle('Forgot password');
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address.');
    setBusy(true);
    try { await api.post('/auth/forgot-password', { email: email.trim() }); setDone(true); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Forgot password?" subtitle="We'll email you a link to reset it." footer={<Link className="link" to="/login">← Back to log in</Link>}>
      {done ? <Alert type="success">If an account exists for <b>{email}</b>, a reset link is on its way. It is valid for 30 minutes.</Alert> : (
        <form onSubmit={submit} noValidate><Alert>{err}</Alert>
          <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy && <Spinner />} Send reset link</button></form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  useDocTitle('Reset password');
  const { token } = useParams();
  const { resetPassword } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState({ password: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return setErr('Password needs 8+ characters with a letter and a number.');
    if (f.password !== f.confirm) return setErr('Passwords do not match.');
    setBusy(true);
    try { await resetPassword(token, f.password); toast.success('Password updated.'); nav('/', { replace: true }); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Set a new password" subtitle="Choose something strong you haven't used before." footer={<Link className="link" to="/forgot-password">Request a new link</Link>}>
      <form onSubmit={submit} noValidate><Alert>{err}</Alert>
        <Field label="New password" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" />
        <Field label="Confirm password" type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" />
        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy && <Spinner />} Update password</button></form>
    </Shell>
  );
}
