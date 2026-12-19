// Cancellation policy: percentage of (fare + taxes) refunded, based on hours before departure.
// The convenience fee is never refunded.
const POLICY = [
  { minHours: 24, percent: 90, label: '24 hours or more before departure' },
  { minHours: 12, percent: 75, label: '12 to 24 hours before departure' },
  { minHours: 6, percent: 50, label: '6 to 12 hours before departure' },
  { minHours: 2, percent: 25, label: '2 to 6 hours before departure' },
  { minHours: 0, percent: 0, label: 'Less than 2 hours before departure' },
];

function refundPercent(departureAt, now = new Date()) {
  const hours = (new Date(departureAt).getTime() - now.getTime()) / 36e5;
  if (hours <= 0) return 0;
  const tier = POLICY.find((p) => hours >= p.minHours);
  return tier ? tier.percent : 0;
}

function refundAmount(fare, percent) {
  const refundable = Math.max(0, fare.total - fare.convenienceFee);
  return Math.round(((refundable * percent) / 100) * 100) / 100;
}

module.exports = { POLICY, refundPercent, refundAmount };
