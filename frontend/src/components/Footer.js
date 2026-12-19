import React from 'react';
import { Link } from 'react-router-dom';
import { LogoMark } from './Icons';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="logo" style={{ color: '#fff', marginBottom: 12 }}><LogoMark />Yatrika<span className="dot">.</span></div>
            <p style={{ maxWidth: 320, fontSize: '0.92rem' }}>Search, compare and book intercity bus tickets across India. Pick your seat, pay securely and travel with a QR e-ticket.</p>
          </div>
          <div>
            <h4>Company</h4>
            <Link to="/about">About us</Link>
            <Link to="/contact">Contact</Link>
            <Link to="/support">Help &amp; support</Link>
          </div>
          <div>
            <h4>Travel</h4>
            <Link to="/">Book bus tickets</Link>
            <Link to="/offers">Offers &amp; coupons</Link>
            <Link to="/bookings">Manage booking</Link>
          </div>
          <div>
            <h4>Legal</h4>
            <Link to="/privacy">Privacy policy</Link>
            <Link to="/terms">Terms &amp; conditions</Link>
            <Link to="/cancellation-policy">Cancellation policy</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Yatrika. All rights reserved.</span>
          <span>Made with care for Indian travellers 🇮🇳</span>
        </div>
      </div>
    </footer>
  );
}
