'use strict';

const express = require('express');

/**
 * Builds an Express router exposing:
 *   GET /health  -> liveness probe. Always 200 if the process is alive/event-loop responsive.
 *   GET /ready   -> readiness probe. Checks DB + Redis + RabbitMQ. 200 if all pass, 503 otherwise.
 *
 * @param {Object} opts
 * @param {string} opts.serviceName
 * @param {() => Promise<{ok: boolean, error?: string}>} [opts.checkDb]
 * @param {() => Promise<{ok: boolean, error?: string}>} [opts.checkRedis]
 * @param {() => Promise<{ok: boolean, error?: string}>} [opts.checkRabbitMQ]
 * @param {number} [opts.checkTimeoutMs]
 */
function createHealthRouter(opts) {
  const {
    serviceName = 'service',
    checkDb,
    checkRedis,
    checkRabbitMQ,
    checkTimeoutMs = 3000,
  } = opts || {};

  const router = express.Router();

  // Liveness: process is up and can handle HTTP. No dependency checks here on
  // purpose -- Kubernetes will kill/restart the pod on liveness failure, and a
  // downstream outage (DB/Redis/MQ) should not cause a restart loop.
  router.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: serviceName });
  });

  // Readiness: safe to receive traffic only if all critical dependencies are up.
  router.get('/ready', async (_req, res) => {
    const withTimeout = (fn, label) => {
      if (typeof fn !== 'function') {
        return Promise.resolve({ ok: true, skipped: true });
      }
      return Promise.race([
        fn(),
        new Promise((resolve) =>
          setTimeout(
            () => resolve({ ok: false, error: `${label} check timed out after ${checkTimeoutMs}ms` }),
            checkTimeoutMs
          )
        ),
      ]).catch((err) => ({ ok: false, error: err && err.message ? err.message : String(err) }));
    };

    const [db, redis, rabbitmq] = await Promise.all([
      withTimeout(checkDb, 'db'),
      withTimeout(checkRedis, 'redis'),
      withTimeout(checkRabbitMQ, 'rabbitmq'),
    ]);

    const checks = { db, redis, rabbitmq };
    const allOk = Object.values(checks).every((c) => c.ok);

    res.status(allOk ? 200 : 503).json({
      status: allOk ? 'ok' : 'unavailable',
      service: serviceName,
      checks,
    });
  });

  return router;
}

module.exports = { createHealthRouter };
