import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Icon, { LogoMark } from './Icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getToken, SOCKET_URL } from '../api';
import { fmtDateTime } from '../utils/format';

function useOutside(ref, fn) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && fn();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, fn]);
}

function Bell() {
  const toast = useToast();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));

  const load = useCallback(() => {
    api.get('/notifications').then((r) => { setItems(r.notifications); setUnread(r.unread); }).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const socket = io(SOCKET_URL || undefined, { auth: { token: getToken() }, transports: ['websocket', 'polling'] });
    socket.on('notification:new', (n) => {
      setItems((x) => [n, ...x].slice(0, 50));
      setUnread((u) => u + 1);
      toast.info(n.title);
    });
    return () => socket.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user && user._id]);

  const markAll = async () => {
    await api.put('/notifications/all/read').catch(() => {});
    setItems((x) => x.map((n) => ({ ...n, read: true })));
    setUnread(0);
  };

  return (
    <div className="menu" ref={ref}>
      <button className="bell" onClick={() => setOpen((o) => !o)} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
        <Icon name="bell" />
        {unread > 0 && <span className="bell-count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="dropdown notif-panel">
          <div className="notif-head"><span>Notifications</span>{unread > 0 && <button className="link small" onClick={markAll}>Mark all read</button>}</div>
          <div className="notif-list">
            {items.length === 0 && <p className="muted center" style={{ padding: 24, margin: 0 }}>You're all caught up.</p>}
            {items.map((n) => (
              <Link key={n._id} to={n.link || '/bookings'} className={`notif-item${n.read ? '' : ' unread'}`} onClick={() => setOpen(false)}>
                <b>{n.title}</b>
                <span>{n.message}</span>
                <span style={{ display: 'block', fontSize: '0.74rem', marginTop: 2 }}>{fmtDateTime(n.createdAt)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const { user, logout, isAdmin } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setMenu(false));
  useEffect(() => { setOpen(false); setMenu(false); }, [loc.pathname]);

  return (
    <header className="nav">
      <div className="container nav-inner">
        <Link to="/" className="logo" aria-label="Yatrika home"><LogoMark />Yatrika<span className="dot">.</span></Link>
        <nav className={`nav-links${open ? ' open' : ''}`} aria-label="Main">
          <NavLink to="/" end>Book Bus</NavLink>
          <NavLink to="/offers">Offers</NavLink>
          <NavLink to="/bookings">My Trips</NavLink>
          <NavLink to="/support">Help</NavLink>
          <NavLink to="/about">About</NavLink>
          {!user && <NavLink to="/login" className="show-sm-only">Log in</NavLink>}
        </nav>
        <div className="nav-actions">
          {user && <Bell />}
          {user ? (
            <div className="menu" ref={ref}>
              <button className="menu-btn" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}>
                <span className="avatar">{user.name.charAt(0).toUpperCase()}</span>
                <span className="hide-sm">{user.name.split(' ')[0]}</span>
              </button>
              {menu && (
                <div className="dropdown" role="menu">
                  <div className="who">{user.email}</div>
                  <Link to="/profile">My profile</Link>
                  <Link to="/bookings">My bookings</Link>
                  <Link to="/support">Help &amp; support</Link>
                  {isAdmin && (<><hr /><Link to="/admin">Admin dashboard</Link></>)}
                  <hr />
                  <button onClick={() => { logout(); toast.info('You have been logged out.'); nav('/'); }}>Log out</button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm hide-sm" style={{ color: '#fff' }}>Log in</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Sign up</Link>
            </>
          )}
          <button className="nav-toggle" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu" aria-expanded={open}>
            <Icon name={open ? 'x' : 'menu'} />
          </button>
        </div>
      </div>
    </header>
  );
}
