import React, { useState } from 'react';
import Icon from './Icons';
import { Modal, Spinner } from './UI';
import { money } from '../utils/format';

const BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'Punjab National Bank', 'Bank of Baroda', 'Yes Bank'];
const UPI_APPS = [['GPay', 'okhdfcbank'], ['PhonePe', 'ybl'], ['Paytm', 'paytm'], ['BHIM', 'upi']];

const luhn = (num) => {
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i -= 1) {
    let n = Number(num[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
};

/**
 * Demo payment screen shown when the server has no Razorpay keys (development only).
 * It looks like a real gateway so the whole booking flow can be tried, but nothing entered here
 * is sent to the server or stored: only the chosen method name is recorded with the booking.
 */
export default function DemoPay({ amount, busy, onPay, onClose }) {
  const [tab, setTab] = useState('upi');
  const [upi, setUpi] = useState('');
  const [card, setCard] = useState({ number: '', name: '', expiry: '', cvv: '' });
  const [bank, setBank] = useState('');
  const [err, setErr] = useState('');

  const submit = () => {
    setErr('');
    if (tab === 'upi') {
      if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upi.trim())) return setErr('Enter a valid UPI ID, for example name@okhdfcbank.');
    } else if (tab === 'card') {
      const n = card.number.replace(/\s/g, '');
      if (n.length < 13 || !luhn(n)) return setErr('Enter a valid card number. Test card: 4111 1111 1111 1111.');
      if (card.name.trim().length < 2) return setErr('Enter the name on the card.');
      const m = card.expiry.match(/^(\d{2})\/(\d{2})$/);
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return setErr('Enter the expiry as MM/YY.');
      const exp = new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59);
      if (exp < new Date()) return setErr('This card has expired.');
      if (!/^\d{3,4}$/.test(card.cvv)) return setErr('Enter the 3 or 4 digit CVV.');
    } else if (!bank) return setErr('Choose your bank.');
    return onPay(tab === 'card' ? 'card' : tab);
  };

  const fmtCard = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
  const fmtExp = (v) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };

  return (
    <Modal
      title="Complete your payment"
      onClose={busy ? undefined : onClose}
      footer={<button className="btn btn-primary btn-block btn-lg" onClick={submit} disabled={busy}>{busy ? <Spinner /> : <Icon name="lock" size={18} />} {busy ? 'Processing payment…' : `Pay ${money(amount)}`}</button>}
    >
      <div className="alert alert-info" style={{ marginBottom: 14 }}><b>Demo payment.</b> No real money is charged and nothing you type here is saved. Add Razorpay test keys to use the real payment window.</div>
      <div className="pay-tabs" role="tablist">
        {[['upi', 'UPI'], ['card', 'Card'], ['netbanking', 'Net banking']].map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setErr(''); }} disabled={busy}>{label}</button>
        ))}
      </div>

      {tab === 'upi' && (
        <div className="pay-body">
          <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
            {UPI_APPS.map(([n, h]) => <button key={n} type="button" className="chip" onClick={() => setUpi(`yourname@${h}`)}>{n}</button>)}
          </div>
          <div className="field"><label htmlFor="dp-upi">UPI ID</label><input id="dp-upi" className="input" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@okhdfcbank" autoComplete="off" /></div>
        </div>
      )}

      {tab === 'card' && (
        <div className="pay-body">
          <div className="field"><label htmlFor="dp-num">Card number</label><input id="dp-num" className="input" inputMode="numeric" value={card.number} onChange={(e) => setCard({ ...card, number: fmtCard(e.target.value) })} placeholder="4111 1111 1111 1111" autoComplete="off" /></div>
          <div className="field"><label htmlFor="dp-name">Name on card</label><input id="dp-name" className="input" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} autoComplete="off" /></div>
          <div className="grid-2">
            <div className="field"><label htmlFor="dp-exp">Expiry (MM/YY)</label><input id="dp-exp" className="input" inputMode="numeric" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: fmtExp(e.target.value) })} placeholder="12/30" autoComplete="off" /></div>
            <div className="field"><label htmlFor="dp-cvv">CVV</label><input id="dp-cvv" className="input" type="password" inputMode="numeric" maxLength={4} value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '') })} autoComplete="off" /></div>
          </div>
        </div>
      )}

      {tab === 'netbanking' && (
        <div className="pay-body bank-grid" role="radiogroup" aria-label="Choose your bank">
          {BANKS.map((b) => (
            <label key={b} className={`bank${bank === b ? ' on' : ''}`}><input type="radio" name="bank" value={b} checked={bank === b} onChange={() => setBank(b)} /> {b}</label>
          ))}
        </div>
      )}
      {err && <p className="text-red small" role="alert" style={{ margin: '10px 0 0' }}>{err}</p>}
    </Modal>
  );
}
