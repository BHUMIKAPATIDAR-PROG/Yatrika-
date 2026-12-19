import React, { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import Icon, { LogoMark } from '../../components/Icons';
import { useAuth } from '../../context/AuthContext';

const NAV = [
  ['/admin', 'Dashboard', 'grid', true],
  ['/admin/bookings', 'Bookings', 'ticket'],
  ['/admin/payments', 'Payments', 'card'],
  ['/admin/refunds', 'Refunds', 'refund'],
  ['/admin/buses', 'Buses', 'bus'],
  ['/admin/routes', 'Routes', 'route'],
  ['/admin/cities', 'Cities', 'pin'],
  ['/admin/schedules', 'Schedules', 'calendar'],
  ['/admin/coupons', 'Coupons', 'tag'],
  ['/admin/reviews', 'Reviews', 'star'],
  ['/admin/support', 'Support', 'chat'],
  ['/admin/users', 'Customers', 'users'],
  ['/admin/reports', 'Reports', 'chart'],
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <div className="admin">
      <aside className={`admin-side${open ? ' open' : ''}`}>
        <Link to="/admin" className="logo"><LogoMark />Yatrika<span className="dot">.</span></Link>
        <span className="admin-tag">Admin console</span>
        <nav onClick={() => setOpen(false)}>
          {NAV.map(([to, label, icon, end]) => <NavLink key={to} to={to} end={end}><Icon name={icon} size={18} />{label}</NavLink>)}
        </nav>
        <div className="admin-user">
          <Link to="/" className="btn btn-sm btn-outline" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>← View website</Link>
          <button className="btn btn-sm btn-ghost" style={{ color: '#c3c9e2' }} onClick={logout}><Icon name="logout" size={16} /> Log out</button>
          <span className="small" style={{ color: '#8f98bd' }}>{user.email}</span>
        </div>
      </aside>
      {open && <div className="admin-scrim" onClick={() => setOpen(false)} />}
      <div className="admin-main">
        <header className="admin-top"><button className="btn btn-ghost btn-sm admin-burger" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" /></button><b>Yatrika Admin</b></header>
        <div className="admin-content"><Outlet /></div>
      </div>
    </div>
  );
}
