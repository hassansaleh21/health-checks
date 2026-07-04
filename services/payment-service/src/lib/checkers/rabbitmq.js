'use strict';

const amqp = require('amqplib');

/**
 * Opens a short-lived AMQP connection to verify RabbitMQ is reachable.
 * @param {string} url e.g. amqp://user:pass@rabbitmq:5672
 */
function createRabbitMQChecker(url) {
  return async () => {
    if (!url) return { ok: true, skipped: true };
    let conn;
    try {
      conn = await amqp.connect(url, { timeout: 2000 });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      if (conn) {
        try {
          await conn.close();
        } catch (_) {
          /* ignore close errors */
        }
      }
    }
  };
}

module.exports = { createRabbitMQChecker };
