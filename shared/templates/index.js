'use strict';

const express = require('express');
const { Pool } = require('pg');
const Redis = require('ioredis');

const { createHealthRouter } = require('./lib/healthRouter');
const { createPostgresChecker } = require('./lib/checkers/postgres');
const { createRedisChecker } = require('./lib/checkers/redis');
const { createRabbitMQChecker } = require('./lib/checkers/rabbitmq');

const SERVICE_NAME = process.env.SERVICE_NAME || '__SERVICE_NAME__';
const PORT = process.env.PORT || __PORT__;

const app = express();
app.use(express.json());

// --- Dependency clients -----------------------------------------------
// Each client is created eagerly but never blocks startup: connection
// failures surface only through the /ready check, not as crashes.

// No Docker required: these default to localhost, the ports Postgres/Redis/
// RabbitMQ use when installed natively (brew/apt/etc). If nothing is running
// there, the checks below simply fail with "connection refused" and /ready
// correctly reports 503 -- which is exactly the acceptance criteria.
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/postgres';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';

const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 1500 });

const redis = new Redis(REDIS_URL, {
  lazyConnect: true,
  retryStrategy: () => null, // don't retry forever; let /ready report failure
  maxRetriesPerRequest: 1,
  connectTimeout: 1500,
});

redis.on('error', () => {
  /* swallowed: connection errors are surfaced via /ready, not the logs */
});

redis.connect().catch(() => {
  /* expected if Redis isn't running locally -- /ready will report it */
});

const rabbitmqUrl = RABBITMQ_URL;

// --- Health & readiness -------------------------------------------------

app.use(
  createHealthRouter({
    serviceName: SERVICE_NAME,
    checkDb: createPostgresChecker(pool),
    checkRedis: createRedisChecker(redis),
    checkRabbitMQ: createRabbitMQChecker(rabbitmqUrl),
  })
);

// --- Example business route --------------------------------------------

app.get('/', (_req, res) => {
  res.json({ service: SERVICE_NAME, message: 'up and running' });
});

app.listen(PORT, () => {
  console.log(`[${SERVICE_NAME}] listening on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log(`[${SERVICE_NAME}] SIGTERM received, shutting down`);
  try {
    if (redis) redis.disconnect();
    if (pool) await pool.end();
  } finally {
    process.exit(0);
  }
});
