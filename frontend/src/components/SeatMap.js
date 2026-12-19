import React from 'react';
import Icon from './Icons';

/**
 * Renders the seat layout. Backend keeps `locked` (temporary) and `booked` (permanent) separate,
 * but customers see both as the same red, unselectable seat.
 */
function Seat({ seat, layout, selected, onToggle, disabledMore }) {
  const unavailable = seat.status === 'locked' && !seat.mine ? true : seat.status === 'booked';
  const isSel = selected.includes(seat.seatNumber);
  const blockedByLimit = !isSel && disabledMore;
  const title = `${seat.seatNumber} · ${seat.position === 'window' ? 'Window' : 'Aisle'} · ₹${seat.price}${unavailable ? ' · Not available' : ''}`;
  return (
    <button
      type="button"
      className={`seat${layout === 'sleeper' ? ' sleeper' : ''}${seat.position === 'window' ? ' window-seat' : ''}${isSel ? ' selected' : ''}${unavailable ? ' unavailable' : ''}`}
      style={{ gridColumn: seat.col + 1, gridRow: seat.row + 2 }}
      disabled={unavailable}
      aria-pressed={isSel}
      aria-label={title}
      title={title}
      onClick={() => (blockedByLimit ? onToggle(seat, true) : onToggle(seat))}
    >
      <span className="seat-num">{seat.seatNumber}</span>
    </button>
  );
}

export default function SeatMap({ seats, layout, selected, onToggle, maxSeats = 6 }) {
  const decks = layout === 'sleeper' ? ['lower', 'upper'] : ['lower'];
  return (
    <div>
      <div className="deck-wrap">
        {decks.map((deck) => {
          const list = seats.filter((s) => s.deck === deck);
          const rows = list.length ? Math.max(...list.map((s) => s.row)) + 1 : 0;
          return (
            <div className="deck" key={deck}>
              {layout === 'sleeper' && <div className="deck-title">{deck} deck</div>}
              <div className="deck-front">{deck === 'lower' ? <Icon name="wheel" /> : <span className="muted small" style={{ alignSelf: 'center' }}>FRONT</span>}</div>
              <div className="seat-grid" style={{ gridTemplateRows: `repeat(${rows + 1}, auto)` }}>
                {list.map((s) => (
                  <Seat key={s.seatNumber} seat={s} layout={layout} selected={selected} onToggle={onToggle} disabledMore={selected.length >= maxSeats} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="seat-legend" aria-hidden="true">
        <span><i /> Available</span>
        <span><i className="sel" /> Selected</span>
        <span><i className="red" /> Booked / on hold</span>
        <span><i style={{ borderLeftWidth: 5 }} /> Window</span>
      </div>
    </div>
  );
}
