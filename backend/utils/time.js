// All Yatrika schedules run on Indian Standard Time (UTC+05:30, no DST).
const IST_OFFSET_MIN = 330;

const pad = (n) => String(n).padStart(2, '0');

/** Date -> 'YYYY-MM-DD' in IST */
function istDateString(date = new Date()) {
  const d = new Date(new Date(date).getTime() + IST_OFFSET_MIN * 60000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Date -> hour (0-23) in IST */
function istHour(date) {
  return new Date(new Date(date).getTime() + IST_OFFSET_MIN * 60000).getUTCHours();
}

/** ('2026-12-10', '21:30') -> Date */
function istDateTime(dateStr, hhmm) {
  return new Date(`${dateStr}T${hhmm}:00+05:30`);
}

/** Add n days to 'YYYY-MM-DD' (calendar arithmetic) */
function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** 0 = Sunday ... 6 = Saturday for 'YYYY-MM-DD' */
function weekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const isValidDateString = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

module.exports = { istDateString, istHour, istDateTime, addDays, weekday, isValidDateString, IST_OFFSET_MIN };
