const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const env = require('../config/env');
const { ticketSignature } = require('../utils/signature');

const NAVY = '#101a3a';
const AMBER = '#ff9f1c';
const GREY = '#6b7280';

const rs = (n) => `Rs. ${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
const fmtTime = (d) =>
  new Date(d).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });

function verifyUrl(pnr) {
  return `${env.primaryClientUrl}/verify/${pnr}?sig=${ticketSignature(pnr, env.jwtSecret)}`;
}

async function qrPng(pnr) {
  return QRCode.toBuffer(verifyUrl(pnr), { width: 360, margin: 1, errorCorrectionLevel: 'M' });
}

async function qrDataUrl(pnr) {
  return QRCode.toDataURL(verifyUrl(pnr), { width: 320, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#101a3a', light: '#ffffff' } });
}

/** Renders the e-ticket as a PDF Buffer. */
async function buildTicketPdf(booking) {
  const qr = await qrPng(booking.pnr);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `Yatrika E-Ticket ${booking.pnr}`, Author: 'Yatrika' } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const W = doc.page.width;
    const M = 40;

    // header band
    doc.rect(0, 0, W, 110).fill(NAVY);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(28).text('Yatrika', M, 34);
    doc.fillColor(AMBER).fontSize(28).text('.', M + 98, 34);
    doc.fillColor('#c7cde0').font('Helvetica').fontSize(10).text('E-TICKET  |  Travel made simple', M, 72);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(11).text('PNR', W - 220, 38, { width: 180, align: 'right' });
    doc.fillColor(AMBER).fontSize(22).text(booking.pnr, W - 260, 54, { width: 220, align: 'right' });

    // route
    let y = 140;
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(22).text(booking.fromName, M, y);
    doc.fillColor(AMBER).text('  >  ', M + doc.widthOfString(booking.fromName), y);
    doc.fillColor(NAVY).text(booking.toName, M + doc.widthOfString(booking.fromName) + 40, y);
    y += 34;
    doc.font('Helvetica').fontSize(11).fillColor(GREY).text(`${booking.busName}  |  ${booking.operatorName}  |  ${booking.busType} ${booking.isAC ? 'A/C' : 'Non-A/C'}`, M, y);

    // journey box
    y += 30;
    doc.roundedRect(M, y, W - 2 * M - 150, 110, 8).lineWidth(1).strokeColor('#e5e0d6').stroke();
    const col = (label, value, x, yy) => {
      doc.font('Helvetica').fontSize(8.5).fillColor(GREY).text(label.toUpperCase(), x, yy);
      doc.font('Helvetica-Bold').fontSize(12).fillColor(NAVY).text(value, x, yy + 12, { width: 150 });
    };
    col('Departure', `${fmtDate(booking.departureAt)}, ${fmtTime(booking.departureAt)}`, M + 14, y + 14);
    col('Arrival', `${fmtDate(booking.arrivalAt)}, ${fmtTime(booking.arrivalAt)}`, M + 14, y + 62);
    const bx = M + 190;
    col('Boarding point', booking.boarding ? booking.boarding.name : '-', bx, y + 14);
    col('Dropping point', booking.dropping ? booking.dropping.name : '-', bx, y + 62);
    doc.image(qr, W - M - 135, y - 6, { width: 135 });
    doc.font('Helvetica').fontSize(7.5).fillColor(GREY).text('Scan to verify ticket', W - M - 135, y + 131, { width: 135, align: 'center' });

    // passengers
    y += 150;
    doc.font('Helvetica-Bold').fontSize(12).fillColor(NAVY).text('Passengers', M, y);
    y += 20;
    doc.rect(M, y, W - 2 * M, 22).fill('#f4f1ec');
    doc.font('Helvetica-Bold').fontSize(9).fillColor(GREY);
    doc.text('NAME', M + 10, y + 7);
    doc.text('AGE', M + 250, y + 7);
    doc.text('GENDER', M + 310, y + 7);
    doc.text('SEAT', M + 400, y + 7);
    doc.text('FARE', M + 450, y + 7);
    y += 28;
    booking.seats.forEach((s) => {
      doc.font('Helvetica').fontSize(11).fillColor(NAVY);
      doc.text(s.passenger.name, M + 10, y, { width: 230 });
      doc.text(String(s.passenger.age), M + 250, y);
      doc.text(s.passenger.gender.charAt(0).toUpperCase() + s.passenger.gender.slice(1), M + 310, y);
      doc.font('Helvetica-Bold').text(s.seatNumber, M + 400, y);
      doc.font('Helvetica').text(rs(s.price), M + 450, y);
      y += 22;
    });

    // fare
    y += 14;
    doc.font('Helvetica-Bold').fontSize(12).fillColor(NAVY).text('Fare details', M, y);
    y += 20;
    const line = (label, value, bold) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10.5).fillColor(bold ? NAVY : GREY).text(label, M + 10, y);
      doc.fillColor(NAVY).text(value, W - M - 160, y, { width: 150, align: 'right' });
      y += bold ? 24 : 18;
    };
    line('Base fare', rs(booking.fare.baseFare));
    if (booking.fare.discount) line(`Coupon discount${booking.coupon && booking.coupon.code ? ` (${booking.coupon.code})` : ''}`, `- ${rs(booking.fare.discount)}`);
    line('Taxes (GST 5%)', rs(booking.fare.taxes));
    line('Convenience fee', rs(booking.fare.convenienceFee));
    doc.moveTo(M + 10, y).lineTo(W - M - 10, y).strokeColor('#e5e0d6').stroke();
    y += 8;
    line('Total paid', rs(booking.fare.total), true);

    // contact + notes
    y += 10;
    doc.font('Helvetica').fontSize(10).fillColor(GREY).text(`Contact: ${booking.contact.mobile}  |  ${booking.contact.email}`, M, y);
    y += 28;
    doc.roundedRect(M, y, W - 2 * M, 96, 8).fill('#fff7e8');
    doc.font('Helvetica-Bold').fontSize(10).fillColor(NAVY).text('Important information', M + 14, y + 12);
    doc.font('Helvetica').fontSize(9).fillColor('#4b5563').text(
      [
        '- Reach the boarding point at least 15 minutes before departure.',
        '- Carry a valid government photo ID. Show this e-ticket (print or mobile) at boarding.',
        '- Cancellation: 90% refund 24h+ before departure, 75% (12-24h), 50% (6-12h), 25% (2-6h), none within 2h. Convenience fee is non-refundable.',
      ].join('\n'),
      M + 14,
      y + 28,
      { width: W - 2 * M - 28, lineGap: 2 }
    );

    doc.fillColor(GREY).fontSize(8).text('Generated by Yatrika. This is a computer generated ticket.', 0, doc.page.height - 40, { width: W, align: 'center' });
    doc.end();
  });
}

module.exports = { buildTicketPdf, qrPng, qrDataUrl, verifyUrl };
