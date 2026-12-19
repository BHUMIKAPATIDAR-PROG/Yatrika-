// Strips MongoDB operator injection ($where, $ne ...) and dotted keys from user input.
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object' && !(value instanceof Date) && !Buffer.isBuffer(value)) {
    const out = {};
    Object.keys(value).forEach((k) => {
      if (k.startsWith('$') || k.includes('.')) return;
      out[k] = clean(value[k]);
    });
    return out;
  }
  return value;
}

module.exports = (req, res, next) => {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) req.body = clean(req.body);
  if (req.params) req.params = clean(req.params);
  if (req.query) {
    const q = clean(req.query);
    Object.keys(req.query).forEach((k) => delete req.query[k]);
    Object.assign(req.query, q);
  }
  next();
};
