import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Icon from '../../components/Icons';
import { Alert, Loader, StatusBadge, useDocTitle } from '../../components/UI';
import { api } from '../../api';
import { fmtDateTime, money, moneyRound } from '../../utils/format';

const COLORS = { confirmed: '#12a150', cancelled: '#e5484d', pending_payment: '#ff9f1c', expired: '#9aa1b5', failed: '#7c3aed', confirming: '#2f6fed' };
const short = (d) => { const [, m, day] = d.split('-'); return `${day}/${m}`; };

function Kpi({ icon, label, value, sub, tone }) {
  return <div className={`kpi card ${tone || ''}`}><span className="kpi-icon"><Icon name={icon} size={22} /></span><div><span className="muted small">{label}</span><b>{value}</b>{sub && <span className="small muted">{sub}</span>}</div></div>;
}

export default function Dashboard() {
  useDocTitle('Admin dashboard');
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/dashboard').then(setD).catch((e) => setError(e.message)); }, []);
  if (error) return <Alert>{error}</Alert>;
  if (!d) return <Loader text="Crunching the numbers…" />;
  const total30 = d.series.reduce((s, x) => s + x.revenue, 0);
  return (
    <div>
      <div className="row between wrap mb-2"><h1 className="admin-h">Dashboard</h1><span className="muted small">Last 30 days · IST</span></div>
      <div className="kpi-grid">
        <Kpi icon="rupee" label="Revenue today" value={moneyRound(d.today.revenue)} sub={`${d.today.count} bookings`} />
        <Kpi icon="trend" label="Revenue this month" value={moneyRound(d.month.revenue)} sub={`${d.month.count} bookings · ${d.month.seats} seats`} />
        <Kpi icon="calendar" label="Trips scheduled today" value={d.totals.schedulesToday} sub={`${d.totals.buses} active buses`} />
        <Kpi icon="users" label="Customers" value={d.totals.users} sub={`${d.totals.routes} routes`} />
        <Kpi icon="refund" label="Refunds needing action" value={d.totals.pendingRefunds} tone={d.totals.pendingRefunds ? 'warn' : ''} sub={<Link className="link" to="/admin/refunds">Review</Link>} />
        <Kpi icon="chat" label="Open support requests" value={d.totals.openSupport} tone={d.totals.openSupport ? 'warn' : ''} sub={<Link className="link" to="/admin/support">Open inbox</Link>} />
      </div>

      <div className="chart-grid mt-2">
        <div className="card card-pad span-2">
          <div className="row between"><h3>Revenue</h3><b>{moneyRound(total30)}</b></div>
          <div style={{ height: 270 }}>
            <ResponsiveContainer>
              <AreaChart data={d.series} margin={{ left: -10, right: 8, top: 8 }}>
                <defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff9f1c" stopOpacity={0.5} /><stop offset="100%" stopColor="#ff9f1c" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid stroke="#eee8da" vertical={false} />
                <XAxis dataKey="date" tickFormatter={short} tick={{ fontSize: 11 }} interval={4} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} />
                <Tooltip formatter={(v) => [money(v), 'Revenue']} labelFormatter={short} />
                <Area type="monotone" dataKey="revenue" stroke="#e58a00" strokeWidth={2.5} fill="url(#rev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card card-pad">
          <h3>Bookings by status</h3>
          <div style={{ height: 230 }}>
            <ResponsiveContainer>
              <PieChart><Pie data={d.statusBreakdown} dataKey="count" nameKey="status" innerRadius={55} outerRadius={85} paddingAngle={2}>{d.statusBreakdown.map((s) => <Cell key={s.status} fill={COLORS[s.status] || '#999'} />)}</Pie><Tooltip formatter={(v, n) => [v, String(n).replace(/_/g, ' ')]} /></PieChart>
            </ResponsiveContainer>
          </div>
          <div className="legend">{d.statusBreakdown.map((s) => <span key={s.status}><i style={{ background: COLORS[s.status] }} />{s.status.replace(/_/g, ' ')} ({s.count})</span>)}</div>
        </div>
        <div className="card card-pad">
          <h3>Daily bookings</h3>
          <div style={{ height: 230 }}>
            <ResponsiveContainer><BarChart data={d.series} margin={{ left: -24, right: 4 }}><CartesianGrid stroke="#eee8da" vertical={false} /><XAxis dataKey="date" tickFormatter={short} tick={{ fontSize: 10 }} interval={6} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip labelFormatter={short} formatter={(v) => [v, 'Bookings']} /><Bar dataKey="bookings" fill="#2a3d82" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
          </div>
        </div>
        <div className="card card-pad">
          <h3>Top routes</h3>
          <div style={{ height: 260 }}>
            <ResponsiveContainer><BarChart data={d.topRoutes} layout="vertical" margin={{ left: 30, right: 10 }}><CartesianGrid stroke="#eee8da" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} /><YAxis type="category" dataKey="route" width={130} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip formatter={(v, n) => [n === 'bookings' ? v : money(v), n]} /><Bar dataKey="bookings" fill="#ff9f1c" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer>
          </div>
        </div>
        <div className="card card-pad">
          <h3>Top operators by revenue</h3>
          <div className="table-wrap"><table className="table"><tbody>{d.topOperators.map((o) => <tr key={o.operator}><td><b>{o.operator}</b></td><td className="muted small">{o.bookings} bookings</td><td style={{ textAlign: 'right' }}><b>{moneyRound(o.revenue)}</b></td></tr>)}</tbody></table></div>
        </div>
      </div>

      <div className="card mt-2">
        <div className="row between card-pad" style={{ paddingBottom: 0 }}><h3>Recent bookings</h3><Link className="link" to="/admin/bookings">View all</Link></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>PNR</th><th>Customer</th><th>Route</th><th>Journey</th><th>Amount</th><th>Status</th></tr></thead><tbody>
          {d.recent.map((b) => <tr key={b._id}><td><b>{b.pnr}</b></td><td>{b.user ? b.user.name : '-'}</td><td>{b.fromName} → {b.toName}</td><td>{fmtDateTime(b.departureAt)}</td><td>{money(b.fare.total)}</td><td><StatusBadge status={b.status} /></td></tr>)}
          {d.recent.length === 0 && <tr><td colSpan="6" className="muted center">No bookings yet.</td></tr>}
        </tbody></table></div>
      </div>
    </div>
  );
}
