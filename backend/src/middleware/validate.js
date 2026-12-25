const { ApiError } = require('../utils/helpers');

/** validate(schema, 'body' | 'query' | 'params') – replaces the request part with the parsed (sanitised) value. */
const validate =
  (schema, source = 'body') =>
  (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      const first = details[0];
      return next(new ApiError(400, first ? `${first.field ? first.field + ': ' : ''}${first.message}` : 'Validation failed', details, 'VALIDATION_ERROR'));
    }
    req[source] = result.data;
    next();
  };

module.exports = validate;
