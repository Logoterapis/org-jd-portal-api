function toMysqlDateTime(date) {
  const value = date instanceof Date ? date : new Date(date);
  return value.toISOString().slice(0, 19).replace('T', ' ');
}

module.exports = { toMysqlDateTime };
