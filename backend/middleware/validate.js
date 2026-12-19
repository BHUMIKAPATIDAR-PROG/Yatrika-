const ApiError = require('../utils/ApiError');

/** validate(zodSchema, 'body' | 'query' | 'params') – replaces the input with the parsed value. */
const validate =
  (schema, source = 'body') =>
  (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const errors = {};
      result.error.issues.forEach((i) => {
        const key = i.path.join('.') || 'value';
        if (!errors[key]) errors[key] = i.message;
      });
      const first = Object.values(errors)[0];
      return next(new ApiError(400, first || 'Invalid input', errors));
    }
    if (source === 'query') {
      req.validatedQuery = result.data;
    } else {
      req[source] = result.data;
    }
    return next();
  };

module.exports = validate;
