const GST_RATE = 0.05;

/**
 * Fare breakdown (all values in INR, rounded to 2 decimals).
 *  baseFare        = sum of seat prices
 *  discount        = coupon discount (applied on base fare)
 *  taxes           = 5% GST on (baseFare - discount)
 *  convenienceFee  = 2% of baseFare, min Rs 15, max Rs 60 (flat per booking)
 *  total           = baseFare - discount + taxes + convenienceFee
 */
function computeFare(baseFare, discount = 0) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const base = r2(baseFare);
  const disc = Math.min(r2(discount), base);
  const taxable = base - disc;
  const taxes = r2(taxable * GST_RATE);
  const convenienceFee = base > 0 ? Math.min(60, Math.max(15, Math.round(base * 0.02))) : 0;
  const total = r2(taxable + taxes + convenienceFee);
  return { baseFare: base, discount: disc, taxes, convenienceFee, total };
}

module.exports = { computeFare, GST_RATE };
