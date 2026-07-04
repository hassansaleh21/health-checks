'use strict';

/**
 * @param {import('ioredis').Redis} client
 */
function createRedisChecker(client) {
  return async () => {
    if (!client) return { ok: true, skipped: true };
    try {
      const pong = await client.ping();
      return { ok: pong === 'PONG' };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  };
}

module.exports = { createRedisChecker };
