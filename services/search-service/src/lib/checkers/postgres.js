'use strict';

/**
 * @param {import('pg').Pool} pool
 */
function createPostgresChecker(pool) {
  return async () => {
    if (!pool) return { ok: true, skipped: true };
    try {
      await pool.query('SELECT 1');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  };
}

module.exports = { createPostgresChecker };
