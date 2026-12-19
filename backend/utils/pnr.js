const crypto = require('crypto');

// No 0/O/1/I to keep PNRs readable over the phone.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generatePNR() {
  const bytes = crypto.randomBytes(8);
  let out = 'YTR';
  for (let i = 0; i < 8; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

module.exports = { generatePNR };
