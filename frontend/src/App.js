import React, { Suspense, lazy } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import { Loader } from './components/UI';
import Home from './pages/Home';
import SearchResults from './pages/SearchResults';
import TripPage from './pages/TripPage';
import Checkout from './pages/Checkout';
import BookingDetail from './pages/BookingDetail';
import MyBookings from './pages/MyBookings';
import { ForgotPassword, Login, Register, ResetPassword } from './pages/Auth';
import Profile from './pages/Profile';
import Support from './pages/Support';
import { About, CancellationPolicy, Contact, NotFound, Offers, Privacy, Terms, VerifyTicket } from './pages/Static';

const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Catalogue = lazy(() => import('./pages/admin/Catalogue'));
const Operations = lazy(() => import('./pages/admin/Operations'));
const Engagement = lazy(() => import('./pages/admin/Engagement'));
const pick = (L, name) => lazy(() => L.then((m) => ({ default: m[name] })));

const Cities = pick(import('./pages/admin/Catalogue'), 'Cities');
const AdminRoutes = pick(import('./pages/admin/Catalogue'), 'Routes');
const Buses = pick(import('./pages/admin/Catalogue'), 'Buses');
const Schedules = pick(import('./pages/admin/Operations'), 'Schedules');
const Bookings = pick(import('./pages/admin/Operations'), 'Bookings');
const Payments = pick(import('./pages/admin/Operations'), 'Payments');
const Refunds = pick(import('./pages/admin/Operations'), 'Refunds');
const Coupons = pick(import('./pages/admin/Engagement'), 'Coupons');
const Reviews = pick(import('./pages/admin/Engagement'), 'Reviews');
const SupportInbox = pick(import('./pages/admin/Engagement'), 'SupportInbox');
const Users = pick(import('./pages/admin/Engagement'), 'Users');
const Reports = pick(import('./pages/admin/Engagement'), 'Reports');
void Catalogue; void Operations; void Engagement;

export default function App() {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');
  React.useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      {!isAdmin && <Navbar />}
      <main id="main">
        <Suspense fallback={<Loader />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<SearchResults />} />
            <Route path="/trip/:scheduleId" element={<TripPage />} />
            <Route path="/checkout/:scheduleId" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
            <Route path="/bookings" element={<ProtectedRoute><MyBookings /></ProtectedRoute>} />
            <Route path="/bookings/:id" element={<ProtectedRoute><BookingDetail /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
            <Route path="/support" element={<Support />} />
            <Route path="/offers" element={<Offers />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/cancellation-policy" element={<CancellationPolicy />} />
            <Route path="/verify/:pnr" element={<VerifyTicket />} />

            <Route path="/admin" element={<ProtectedRoute admin><AdminLayout /></ProtectedRoute>}>
              <Route index element={<Dashboard />} />
              <Route path="bookings" element={<Bookings />} />
              <Route path="payments" element={<Payments />} />
              <Route path="refunds" element={<Refunds />} />
              <Route path="buses" element={<Buses />} />
              <Route path="routes" element={<AdminRoutes />} />
              <Route path="cities" element={<Cities />} />
              <Route path="schedules" element={<Schedules />} />
              <Route path="coupons" element={<Coupons />} />
              <Route path="reviews" element={<Reviews />} />
              <Route path="support" element={<SupportInbox />} />
              <Route path="users" element={<Users />} />
              <Route path="reports" element={<Reports />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!isAdmin && <Footer />}
    </>
  );
}
