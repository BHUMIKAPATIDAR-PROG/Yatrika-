/**
 * Seat layout generators.
 *  - seater : 2 + 2 layout, 10 rows  -> 40 seats  (1A 1B | 1C 1D)
 *  - sleeper: 2 + 1 layout, 6 rows x 3 on 2 decks -> 36 berths (L1..L18 lower, U1..U18 upper)
 * Each seat: { seatNumber, deck, row, col, position, factor }
 *  position: 'window' | 'aisle'
 *  factor  : price multiplier relative to the bus base price
 */
const roundTo10 = (n) => Math.round(n / 10) * 10;

function seaterLayout() {
  const letters = ['A', 'B', 'C', 'D'];
  const seats = [];
  for (let row = 0; row < 10; row += 1) {
    letters.forEach((l, col) => {
      seats.push({
        seatNumber: `${row + 1}${l}`,
        deck: 'lower',
        row,
        col: col < 2 ? col : col + 1, // leave col 2 empty as the aisle
        position: l === 'A' || l === 'D' ? 'window' : 'aisle',
        factor: l === 'A' || l === 'D' ? 1.04 : 1,
      });
    });
  }
  return seats;
}

function sleeperLayout() {
  const seats = [];
  [
    { deck: 'lower', prefix: 'L', factor: 1 },
    { deck: 'upper', prefix: 'U', factor: 0.94 },
  ].forEach(({ deck, prefix, factor }) => {
    let n = 1;
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        seats.push({
          seatNumber: `${prefix}${n}`,
          deck,
          row,
          col: col < 2 ? col : 3, // 2 berths on the left, 1 on the right of the aisle
          position: col === 0 || col === 2 ? 'window' : 'aisle',
          factor: col === 2 ? factor * 1.06 : factor,
        });
        n += 1;
      }
    }
  });
  return seats;
}

function generateLayout(layout) {
  return layout === 'sleeper' ? sleeperLayout() : seaterLayout();
}

function seatPrice(basePrice, factor, multiplier = 1) {
  return Math.max(50, roundTo10(basePrice * factor * multiplier));
}

module.exports = { generateLayout, seatPrice, roundTo10 };
