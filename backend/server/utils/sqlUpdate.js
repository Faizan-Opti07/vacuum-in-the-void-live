// Builds a safe dynamic UPDATE. Column names come from a whitelist, values are parameterised.
function buildUpdate(table, idColumn, id, fields, allowed, returning = '*') {
  const keys = Object.keys(fields).filter((k) => allowed.includes(k) && fields[k] !== undefined);
  if (!keys.length) return null;
  const sets = keys.map((k, i) => `${k} = $${i + 1}`);
  const values = keys.map((k) => fields[k]);
  values.push(id);
  return {
    text: `UPDATE ${table} SET ${sets.join(', ')} WHERE ${idColumn} = $${values.length} RETURNING ${returning}`,
    values,
  };
}
module.exports = buildUpdate;
