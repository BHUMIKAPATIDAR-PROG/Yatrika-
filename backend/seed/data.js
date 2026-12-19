/**
 * Pure data generators for the seed script (no database access, fully deterministic).
 * Run `node seed/data.js` to print dataset statistics.
 */

// ---------------------------------------------------------------- PRNG
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickOne = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const between = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
const shuffle = (rng, arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ---------------------------------------------------------------- cities  [name, state, lat, lng, popular, tagline]
const CITIES = [
  ['Indore', 'Madhya Pradesh', 22.7196, 75.8577, true, 'Poha, Sarafa & street food'],
  ['Bhopal', 'Madhya Pradesh', 23.2599, 77.4126, true, 'City of Lakes'],
  ['Ujjain', 'Madhya Pradesh', 23.1765, 75.7885, true, 'Mahakal & the Kumbh city'],
  ['Jabalpur', 'Madhya Pradesh', 23.1815, 79.9864, false, 'Marble Rocks & Narmada'],
  ['Gwalior', 'Madhya Pradesh', 26.2183, 78.1828, false, 'Fort city'],
  ['Khandwa', 'Madhya Pradesh', 21.8245, 76.3522, false, 'Gateway to Omkareshwar'],
  ['Raipur', 'Chhattisgarh', 21.2514, 81.6296, false, 'Capital of Chhattisgarh'],
  ['Mumbai', 'Maharashtra', 19.076, 72.8777, true, 'The city that never sleeps'],
  ['Pune', 'Maharashtra', 18.5204, 73.8567, true, 'Oxford of the East'],
  ['Nagpur', 'Maharashtra', 21.1458, 79.0882, false, 'Orange city'],
  ['Nashik', 'Maharashtra', 19.9975, 73.7898, false, 'Wine capital of India'],
  ['Aurangabad', 'Maharashtra', 19.8762, 75.3433, false, 'Gateway to Ajanta & Ellora'],
  ['Ahmedabad', 'Gujarat', 23.0225, 72.5714, true, 'Heritage city of Gujarat'],
  ['Surat', 'Gujarat', 21.1702, 72.8311, false, 'Diamond & textile hub'],
  ['Vadodara', 'Gujarat', 22.3072, 73.1812, false, 'Cultural capital of Gujarat'],
  ['Rajkot', 'Gujarat', 22.3039, 70.8022, false, 'Heart of Saurashtra'],
  ['Jaipur', 'Rajasthan', 26.9124, 75.7873, true, 'The Pink City'],
  ['Udaipur', 'Rajasthan', 24.5854, 73.7125, true, 'City of Lakes'],
  ['Jodhpur', 'Rajasthan', 26.2389, 73.0243, false, 'The Blue City'],
  ['Ajmer', 'Rajasthan', 26.4499, 74.6399, false, 'Home of Ajmer Sharif'],
  ['Kota', 'Rajasthan', 25.2138, 75.8648, false, 'Education hub'],
  ['Delhi', 'Delhi', 28.7041, 77.1025, true, 'The national capital'],
  ['Agra', 'Uttar Pradesh', 27.1767, 78.0081, false, 'Home of the Taj Mahal'],
  ['Lucknow', 'Uttar Pradesh', 26.8467, 80.9462, false, 'City of Nawabs'],
  ['Kanpur', 'Uttar Pradesh', 26.4499, 80.3319, false, 'Industrial hub of UP'],
  ['Varanasi', 'Uttar Pradesh', 25.3176, 82.9739, false, 'The spiritual capital'],
  ['Chandigarh', 'Chandigarh', 30.7333, 76.7794, false, 'The planned city'],
  ['Amritsar', 'Punjab', 31.634, 74.8723, false, 'Golden Temple city'],
  ['Dehradun', 'Uttarakhand', 30.3165, 78.0322, false, 'Doon valley'],
  ['Haridwar', 'Uttarakhand', 29.9457, 78.1642, false, 'Gateway to the Himalayas'],
  ['Bengaluru', 'Karnataka', 12.9716, 77.5946, true, 'Silicon Valley of India'],
  ['Mysuru', 'Karnataka', 12.2958, 76.6394, false, 'City of Palaces'],
  ['Hyderabad', 'Telangana', 17.385, 78.4867, true, 'City of Pearls'],
  ['Chennai', 'Tamil Nadu', 13.0827, 80.2707, false, 'Gateway to South India'],
  ['Coimbatore', 'Tamil Nadu', 11.0168, 76.9558, false, 'Manchester of South India'],
  ['Kochi', 'Kerala', 9.9312, 76.2673, false, 'Queen of the Arabian Sea'],
  ['Vijayawada', 'Andhra Pradesh', 16.5062, 80.648, false, 'City of Victory'],
  ['Panaji', 'Goa', 15.4909, 73.8278, true, 'Beaches & Portuguese charm'],
  ['Kolkata', 'West Bengal', 22.5726, 88.3639, false, 'City of Joy'],
  ['Patna', 'Bihar', 25.5941, 85.1376, false, 'Ancient Pataliputra'],
  ['Ranchi', 'Jharkhand', 23.3441, 85.3096, false, 'City of waterfalls'],
  ['Bhubaneswar', 'Odisha', 20.2961, 85.8245, false, 'Temple city of India'],
];

// ---------------------------------------------------------------- route pairs (each pair becomes two directed routes)
const PAIRS = `
Indore-Bhopal Indore-Ujjain Indore-Pune Indore-Mumbai Indore-Ahmedabad Indore-Jaipur Indore-Nagpur Indore-Kota
Indore-Khandwa Indore-Surat Indore-Vadodara Indore-Delhi Indore-Udaipur Indore-Nashik Indore-Gwalior
Bhopal-Jabalpur Bhopal-Gwalior Bhopal-Nagpur Bhopal-Ujjain Bhopal-Delhi Bhopal-Khandwa Bhopal-Kota Bhopal-Agra
Mumbai-Pune Mumbai-Nashik Mumbai-Surat Mumbai-Ahmedabad Mumbai-Panaji Mumbai-Aurangabad Mumbai-Vadodara Mumbai-Bengaluru
Pune-Nashik Pune-Aurangabad Pune-Panaji Pune-Bengaluru Pune-Hyderabad Pune-Nagpur Pune-Surat
Ahmedabad-Surat Ahmedabad-Vadodara Ahmedabad-Rajkot Ahmedabad-Udaipur Ahmedabad-Jaipur Ahmedabad-Jodhpur
Jaipur-Delhi Jaipur-Agra Jaipur-Udaipur Jaipur-Jodhpur Jaipur-Ajmer Jaipur-Kota Jaipur-Chandigarh
Delhi-Agra Delhi-Lucknow Delhi-Chandigarh Delhi-Amritsar Delhi-Dehradun Delhi-Haridwar Delhi-Kanpur Delhi-Varanasi
Lucknow-Kanpur Lucknow-Varanasi Lucknow-Agra Lucknow-Patna
Chandigarh-Amritsar Chandigarh-Dehradun Dehradun-Haridwar
Bengaluru-Mysuru Bengaluru-Chennai Bengaluru-Hyderabad Bengaluru-Kochi Bengaluru-Coimbatore Bengaluru-Panaji
Chennai-Coimbatore Chennai-Hyderabad Chennai-Vijayawada Coimbatore-Kochi Hyderabad-Vijayawada Hyderabad-Nagpur
Kolkata-Patna Kolkata-Ranchi Kolkata-Bhubaneswar Kolkata-Varanasi Patna-Ranchi Patna-Varanasi
Raipur-Nagpur Raipur-Jabalpur Raipur-Bhubaneswar Nagpur-Jabalpur
Surat-Nashik Udaipur-Ajmer Jodhpur-Ajmer Gwalior-Agra Ajmer-Kota
`
  .split(/\s+/)
  .filter(Boolean);

const POPULAR_ROUTE_KEYS = new Set([
  'Indore-Bhopal',
  'Indore-Ujjain',
  'Indore-Pune',
  'Indore-Mumbai',
  'Indore-Ahmedabad',
  'Mumbai-Pune',
  'Delhi-Jaipur',
  'Bengaluru-Hyderabad',
  'Delhi-Chandigarh',
  'Mumbai-Panaji',
]);

// ---------------------------------------------------------------- operators (fictional)
const OPERATORS = [
  ['Narmada Travels', 'Indore', 2004],
  ['Malwa Express', 'Indore', 2011],
  ['Rajdhani Voyager', 'Delhi', 1998],
  ['Sai Krupa Tours', 'Pune', 2006],
  ['Gujarat Gaurav Travels', 'Ahmedabad', 2002],
  ['Konkan Kanya Lines', 'Mumbai', 2009],
  ['Deccan Queen Coaches', 'Pune', 2001],
  ['Himalayan Highway', 'Chandigarh', 2012],
  ['Ganga Yamuna Travels', 'Lucknow', 1999],
  ['Maa Vaishno Tours', 'Jaipur', 2008],
  ['Sahyadri Sleeper Co.', 'Mumbai', 2015],
  ['Aravali Express', 'Jaipur', 2003],
  ['Thar Tourist Service', 'Jodhpur', 2000],
  ['Vindhya Travels', 'Bhopal', 2007],
  ['Heritage Coach Lines', 'Udaipur', 2010],
  ['Sunrise Intercity', 'Hyderabad', 2013],
  ['BlueLine Voyagers', 'Bengaluru', 2014],
  ['Royal Cruiser Travels', 'Surat', 2005],
  ['Kaveri Connect', 'Bengaluru', 2016],
  ['Nilgiri Luxe Coaches', 'Coimbatore', 2011],
  ['Coromandel Coaches', 'Chennai', 2004],
  ['Punjab Pride Tours', 'Amritsar', 1997],
  ['Taj Link Travels', 'Agra', 2009],
  ['Eastern Horizon', 'Kolkata', 2010],
  ['Yatrika Premium', 'Indore', 2020],
].map(([name, base, since], i) => ({
  name,
  base,
  since,
  phone: `+91 ${90000 + i * 137} ${String(10000 + i * 911).slice(0, 5)}`,
  email: `care@${name.toLowerCase().replace(/[^a-z]+/g, '')}.example`,
  about: `${name} has been connecting travellers across India since ${since}, with a focus on punctual departures, clean coaches and courteous crews.`,
}));

const BUS_TYPES = [
  { busType: 'Seater', isAC: false, layout: 'seater', rate: 0.95, label: 'Non-AC Seater' },
  { busType: 'Seater', isAC: true, layout: 'seater', rate: 1.25, label: 'AC Seater' },
  { busType: 'Semi-Sleeper', isAC: true, layout: 'seater', rate: 1.45, label: 'AC Semi-Sleeper' },
  { busType: 'Sleeper', isAC: false, layout: 'sleeper', rate: 1.35, label: 'Non-AC Sleeper' },
  { busType: 'Sleeper', isAC: true, layout: 'sleeper', rate: 1.75, label: 'AC Sleeper' },
];
const SERIES = ['Executive', 'Royal', 'Platinum', 'Superfast', 'Comfort', 'Classic', 'Elite', 'Signature', 'Prime', 'Skyline'];

const AMENITIES_ALL = [
  'Charging Point', 'Water Bottle', 'Reading Light', 'Emergency Exit', 'CCTV', 'GPS Tracking',
  'Live Bus Tracking', 'First Aid Kit', 'Fire Extinguisher', 'Snacks', 'Pillow', 'WiFi', 'Movie Screen', 'Blanket',
];

const STOP_SUFFIXES = [
  ['Central Bus Stand', 'Main gate, platform area'],
  ['Railway Station', 'Opposite main entrance'],
  ['Highway Bypass', 'Petrol pump circle'],
  ['Airport Circle', 'Near airport road'],
  ['City Mall Chowk', 'Beside the mall entrance'],
  ['Old Market Square', 'Near clock tower'],
  ['Tech Park Gate', 'Outside main gate'],
];

const STATE_CODE = {
  'Madhya Pradesh': 'MP09', Maharashtra: 'MH12', Gujarat: 'GJ01', Rajasthan: 'RJ14', Delhi: 'DL1P', 'Uttar Pradesh': 'UP32',
  Chandigarh: 'CH01', Punjab: 'PB02', Uttarakhand: 'UK07', Karnataka: 'KA01', Telangana: 'TS09', 'Tamil Nadu': 'TN09',
  Kerala: 'KL07', 'Andhra Pradesh': 'AP16', Goa: 'GA07', 'West Bengal': 'WB02', Bihar: 'BR01', Jharkhand: 'JH01',
  Odisha: 'OD02', Chhattisgarh: 'CG04',
};

// ---------------------------------------------------------------- helpers
const toRad = (d) => (d * Math.PI) / 180;
function roadDistance(a, b) {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.28);
}
const roundTo = (n, step) => Math.round(n / step) * step;
const hhmm = (mins) => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

function buildCities() {
  return CITIES.map(([name, state, lat, lng, popular, tagline]) => ({ name, state, lat, lng, popular, tagline, active: true }));
}

function buildRoutes() {
  const byName = new Map(buildCities().map((c) => [c.name, c]));
  const routes = [];
  const seen = new Set();
  PAIRS.forEach((p) => {
    const [a, b] = p.split('-');
    const key = [a, b].sort().join('-');
    if (seen.has(key)) return;
    seen.add(key);
    const ca = byName.get(a);
    const cb = byName.get(b);
    if (!ca || !cb) throw new Error(`Unknown city in pair ${p}`);
    const distanceKm = Math.max(25, roadDistance(ca, cb));
    const popular = POPULAR_ROUTE_KEYS.has(`${a}-${b}`) || POPULAR_ROUTE_KEYS.has(`${b}-${a}`);
    const typicalDurationMin = roundTo((distanceKm / 48) * 60 + 20, 5);
    [[a, b], [b, a]].forEach(([f, t]) => {
      routes.push({ fromName: f, toName: t, distanceKm, typicalDurationMin, popular, active: true });
    });
  });
  return routes;
}

/** Departure time pool depends on trip length. */
function departureMinutes(rng, distanceKm) {
  if (distanceKm < 220) return between(rng, 5 * 60 + 30, 21 * 60 + 30);
  if (distanceKm < 450) {
    return rng() < 0.45 ? between(rng, 6 * 60, 10 * 60) : between(rng, 17 * 60, 22 * 60 + 30);
  }
  return rng() < 0.2 ? between(rng, 6 * 60, 9 * 60) : between(rng, 16 * 60 + 30, 23 * 60 + 30);
}

function chooseType(rng, distanceKm) {
  const r = rng();
  if (distanceKm < 220) return BUS_TYPES[r < 0.3 ? 0 : r < 0.65 ? 1 : r < 0.9 ? 2 : 4];
  if (distanceKm < 450) return BUS_TYPES[r < 0.1 ? 0 : r < 0.3 ? 1 : r < 0.55 ? 2 : r < 0.7 ? 3 : 4];
  return BUS_TYPES[r < 0.08 ? 2 : r < 0.3 ? 3 : 4];
}

function buildPoints(rng, cityName, kind) {
  const chosen = shuffle(rng, STOP_SUFFIXES).slice(0, kind === 'boarding' ? 4 : 3);
  const offsets = kind === 'boarding' ? [-35, -20, -10, 0] : [-30, -15, 0];
  return chosen.map(([suffix, landmark], i) => ({
    name: `${cityName} ${suffix}`,
    landmark,
    offsetMin: offsets[i],
  }));
}

function buildBuses(routes, cities, seed = 20260101) {
  const rng = mulberry32(seed);
  const cityByName = new Map(cities.map((c) => [c.name, c]));
  const buses = [];
  let counter = 0;
  routes.forEach((route) => {
    const count = route.popular ? 5 : route.distanceKm < 250 ? 4 : 3;
    const usedMinutes = [];
    for (let i = 0; i < count; i += 1) {
      counter += 1;
      const type = chooseType(rng, route.distanceKm);
      const operator = OPERATORS[(counter * 7 + i * 3) % OPERATORS.length];
      let dep = roundTo(departureMinutes(rng, route.distanceKm), 5);
      for (let guard = 0; guard < 10 && usedMinutes.some((m) => Math.abs(m - dep) < 45); guard += 1) {
        dep = roundTo(departureMinutes(rng, route.distanceKm), 5);
      }
      usedMinutes.push(dep);

      const speed = type.layout === 'sleeper' ? 46 : 50;
      const durationMin = roundTo((route.distanceKm / speed) * 60 + between(rng, 15, 40), 5);
      const price = Math.max(120, roundTo(route.distanceKm * type.rate * (0.92 + rng() * 0.2), 10));
      const state = cityByName.get(route.fromName).state;
      const amenities = shuffle(rng, AMENITIES_ALL).slice(0, between(rng, 6, 9));
      ['CCTV', 'Emergency Exit', 'Charging Point'].forEach((a) => !amenities.includes(a) && amenities.push(a));
      if (type.isAC && !amenities.includes('Blanket') && type.layout === 'sleeper') amenities.push('Blanket');

      buses.push({
        name: `${operator.name.split(' ')[0]} ${pickOne(rng, SERIES)} ${type.label}`,
        busNumber: `${STATE_CODE[state] || 'IN01'}${String.fromCharCode(65 + (counter % 26))}${String.fromCharCode(65 + ((counter * 7) % 26))}${String(1000 + counter)}`,
        operator: { name: operator.name, phone: operator.phone, email: operator.email, about: operator.about, since: operator.since },
        routeKey: `${route.fromName}|${route.toName}`,
        busType: type.busType,
        isAC: type.isAC,
        layout: type.layout,
        departureTime: hhmm(dep),
        durationMin,
        basePrice: price,
        boardingPoints: buildPoints(rng, route.fromName, 'boarding'),
        droppingPoints: buildPoints(rng, route.toName, 'dropping'),
        amenities,
        active: true,
      });
    }
  });
  return buses;
}

// ---------------------------------------------------------------- reviews & people
const FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Ananya', 'Diya', 'Ishaan', 'Kavya', 'Rohan', 'Saanvi', 'Arjun', 'Meera', 'Nikhil', 'Priya', 'Rahul', 'Sneha', 'Tanvi', 'Karan', 'Pooja', 'Siddharth', 'Neha'];
const LAST = ['Sharma', 'Verma', 'Patel', 'Gupta', 'Joshi', 'Mehta', 'Iyer', 'Reddy', 'Nair', 'Singh', 'Khan', 'Das', 'Chauhan', 'Kulkarni', 'Pandey', 'Bansal'];
const REVIEW_TEXT = {
  5: [
    ['Smooth and punctual', 'Left right on time and reached before schedule. Seats were clean and the driver was very careful on the ghat sections.'],
    ['Best overnight journey', 'Slept like a baby in the lower berth. Blankets were fresh and the staff helped with luggage. Will book again.'],
    ['Value for money', 'Neat bus, working charging points and a proper rest stop. Booking and boarding on Yatrika was effortless.'],
    ['Highly recommended', 'Real-time tracking meant my family always knew where I was. Very courteous crew and a comfortable ride.'],
  ],
  4: [
    ['Good overall', 'Comfortable seats and on-time departure. AC was a bit cold but the crew gave us blankets.'],
    ['Pleasant trip', 'Clean bus and decent legroom. Reached about 20 minutes late because of highway traffic.'],
    ['Would travel again', 'Boarding was well organised. The reading light and charging port both worked well.'],
  ],
  3: [
    ['Average ride', 'Bus was okay but started 30 minutes late. Seats were comfortable enough for the distance.'],
    ['Decent for the price', 'Nothing special, nothing wrong. The rest stop was a little crowded.'],
  ],
  2: [['Needs improvement', 'Departure was delayed and the AC was not working properly for the first hour.']],
};

function buildPeople(count = 16, seed = 77) {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, (_, i) => {
    const first = FIRST[i % FIRST.length];
    const last = pickOne(rng, LAST);
    return {
      name: `${first} ${last}`,
      email: `${first}.${last}${i}@example.com`.toLowerCase(),
      mobile: `${pickOne(rng, ['98', '97', '96', '93', '88', '82', '70'])}${String(between(rng, 10000000, 99999999))}`,
      gender: i % 2 === 0 ? 'male' : 'female',
    };
  });
}

function reviewFor(rng, quality) {
  const r = rng();
  const rating = quality > 0.75 ? (r < 0.6 ? 5 : r < 0.9 ? 4 : 3) : quality > 0.4 ? (r < 0.3 ? 5 : r < 0.75 ? 4 : r < 0.95 ? 3 : 2) : r < 0.5 ? 3 : r < 0.8 ? 4 : 2;
  const [title, comment] = pickOne(rng, REVIEW_TEXT[rating]);
  return { rating, title, comment };
}

const COUPONS = (now = new Date()) => {
  const yearLater = new Date(now.getTime() + 365 * 86400000);
  return [
    { code: 'YATRIKA10', title: '10% off your first ride of the month', description: 'Get 10% off up to ₹150 on any bus.', type: 'percent', value: 10, maxDiscount: 150, minAmount: 400, perUserLimit: 0 },
    { code: 'WELCOME100', title: 'Flat ₹100 off for new travellers', description: 'New to Yatrika? Save ₹100 on your first booking.', type: 'flat', value: 100, minAmount: 500, perUserLimit: 1 },
    { code: 'WEEKEND15', title: 'Weekend getaway – 15% off', description: '15% off up to ₹200 on bookings above ₹800.', type: 'percent', value: 15, maxDiscount: 200, minAmount: 800, perUserLimit: 0 },
    { code: 'SLEEPER200', title: 'Flat ₹200 off on long journeys', description: 'Book a long-distance trip worth ₹1500+ and save ₹200.', type: 'flat', value: 200, minAmount: 1500, perUserLimit: 0 },
    { code: 'LONGTRIP12', title: '12% off on overnight trips', description: '12% off up to ₹300 on bookings above ₹1200.', type: 'percent', value: 12, maxDiscount: 300, minAmount: 1200, perUserLimit: 0 },
    { code: 'STUDENT50', title: 'Student special – ₹50 off', description: 'Flat ₹50 off every trip above ₹300.', type: 'flat', value: 50, minAmount: 300, perUserLimit: 0 },
  ].map((c) => ({ ...c, validFrom: new Date(now.getTime() - 86400000), validTo: yearLater, usageLimit: 0, showOnHome: true, active: true }));
};

module.exports = {
  mulberry32, pickOne, between, shuffle,
  CITIES, OPERATORS, REVIEW_TEXT,
  buildCities, buildRoutes, buildBuses, buildPeople, reviewFor, COUPONS,
};

if (require.main === module) {
  const cities = buildCities();
  const routes = buildRoutes();
  const buses = buildBuses(routes, cities);
  const perRoute = new Map();
  buses.forEach((b) => perRoute.set(b.routeKey, (perRoute.get(b.routeKey) || 0) + 1));
  const unique = new Set(buses.map((b) => b.busNumber)).size;
  console.log({
    cities: cities.length,
    routes: routes.length,
    operators: OPERATORS.length,
    buses: buses.length,
    uniqueBusNumbers: unique,
    minBusesPerRoute: Math.min(...perRoute.values()),
    sample: routes.filter((r) => r.fromName === 'Indore').map((r) => `${r.fromName}→${r.toName}`).join(', '),
  });
}
