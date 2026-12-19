/** Generic pagination helper for admin lists. */
async function paginate(query, req, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(req.query.limit, 10) || defaultLimit));
  const model = query.model;
  const filter = query.getFilter();
  const [items, total] = await Promise.all([
    query.skip((page - 1) * limit).limit(limit),
    model.countDocuments(filter),
  ]);
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { paginate, escapeRegex };
