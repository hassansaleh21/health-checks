# Health & Readiness Probes — All 11 Microservices (No Docker)

Implements `GET /health` (liveness) and `GET /ready` (readiness) across every
microservice, backed by a shared `HealthService` that checks **Postgres +
Redis + RabbitMQ**, and wires both endpoints into Kubernetes liveness/readiness
probes. This version runs with **plain Node.js only** — no Docker, no
Docker Compose.

## Requirements

- Node.js 18+ and npm
- Bash (for the helper scripts)
- *(Optional)* Postgres, Redis, and RabbitMQ installed natively, only if you
  want to see `/ready` return `200`. Without them, `/ready` returns `503`
  out of the box — which is actually the first acceptance criterion.

## Services (11/11 implemented)

| Service               | Port |
|------------------------|------|
| auth-service            | 4001 |
| user-service            | 4002 |
| order-service           | 4003 |
| payment-service         | 4004 |
| inventory-service       | 4005 |
| notification-service    | 4006 |
| shipping-service        | 4007 |
| catalog-service         | 4008 |
| cart-service            | 4009 |
| review-service          | 4010 |
| search-service          | 4011 |

Each service is an independent Node.js/Express app with its own
`package.json`. There's no cross-service dependency — you can `cd` into any
one of them and run it standalone.

## Quick start

```bash
cd health-checks-no-docker
./install-all.sh   # npm install in each of the 11 services
./start-all.sh      # starts all 11 as background `node` processes
```

Then:

```bash
curl -i http://localhost:4001/health
curl -i http://localhost:4001/ready

# or check all 11 at once
./scripts/smoke-test.sh
```

Stop everything:

```bash
./stop-all.sh
```

Logs for each service land in `logs/<service>.log`; PIDs are tracked in
`.pids/<service>.pid` so `stop-all.sh` knows what to kill.

### What you'll see with no infra running

Since Postgres/Redis/RabbitMQ aren't installed by default, `/ready` on any
service will return:

```json
503 {
  "status": "unavailable",
  "service": "order-service",
  "checks": {
    "db": { "ok": false, "error": "connect ECONNREFUSED 127.0.0.1:5432" },
    "redis": { "ok": false, "error": "connect ECONNREFUSED 127.0.0.1:6379" },
    "rabbitmq": { "ok": false, "error": "connect ECONNREFUSED 127.0.0.1:5672" }
  }
}
```

while `/health` still returns:

```json
200 { "status": "ok", "service": "order-service" }
```

That's the acceptance criteria demonstrated with zero setup.

### Getting `/ready` to 200 (optional, still no Docker)

Install Postgres, Redis, and RabbitMQ natively and start them on their
default ports:

**macOS (Homebrew):**
```bash
brew install postgresql@16 redis rabbitmq
brew services start postgresql@16
brew services start redis
brew services start rabbitmq
```

**Ubuntu/Debian:**
```bash
sudo apt-get update
sudo apt-get install -y postgresql redis-server rabbitmq-server
sudo systemctl start postgresql redis-server rabbitmq-server
```

Once they're running on `localhost:5432` / `localhost:6379` / `localhost:5672`
(the defaults baked into each service), restart the services:

```bash
./stop-all.sh && ./start-all.sh
curl -i http://localhost:4003/ready   # -> 200, all checks ok
```

To point a service at different hosts/credentials, set env vars before
starting it (see `.env.example`), e.g.:

```bash
DATABASE_URL=postgres://user:pass@myhost:5432/mydb \
REDIS_URL=redis://myhost:6379 \
RABBITMQ_URL=amqp://user:pass@myhost:5672 \
PORT=4003 SERVICE_NAME=order-service \
node services/order-service/src/index.js
```

### Demoing the 503-on-DB-down case explicitly

If you do have Postgres running and want to show `/ready` flipping back to
`503` when just the DB goes down (Redis/RabbitMQ still up):

```bash
# macOS
brew services stop postgresql@16
# Ubuntu
sudo systemctl stop postgresql

curl -i http://localhost:4003/ready
# -> 503, checks.db.ok = false, checks.redis/rabbitmq still ok
```

## How it works

### `GET /health` — liveness (A0-01)
Always returns:
```json
200 { "status": "ok", "service": "<name>" }
```
No dependency checks on purpose — Kubernetes restarts the pod on liveness
failure, and a downstream DB/Redis/MQ blip should not cause a restart loop.

### `GET /ready` — readiness (A6-04)
Checks Postgres, Redis, and RabbitMQ in parallel (1.5–3s timeout each). `200`
if all pass, `503` if any fail, with a per-dependency breakdown in the body.

### Shared HealthService

The logic lives in `shared/healthRouter.js` + `shared/checkers/{postgres,redis,rabbitmq}.js`
and is copied into each service under `services/<name>/src/lib/`. It's a
plain Express router factory:

```js
const { createHealthRouter } = require('./lib/healthRouter');
const { createPostgresChecker } = require('./lib/checkers/postgres');
const { createRedisChecker } = require('./lib/checkers/redis');
const { createRabbitMQChecker } = require('./lib/checkers/rabbitmq');

app.use(createHealthRouter({
  serviceName: 'order-service',
  checkDb: createPostgresChecker(pgPool),
  checkRedis: createRedisChecker(redisClient),
  checkRabbitMQ: createRabbitMQChecker(process.env.RABBITMQ_URL),
}));
```

## Kubernetes wiring

Manifests are in `k8s/` (Namespace, ConfigMap, and one Deployment+Service per
microservice). These assume you'll eventually build a container image for
each service (any Dockerfile that does `npm install && node src/index.js`
works) — but that's only needed when you actually deploy to a cluster, not
for running things locally.

Each Deployment wires the probes like this:

```yaml
livenessProbe:
  httpGet:
    path: /health
    port: 4003
  initialDelaySeconds: 5
  periodSeconds: 10
  timeoutSeconds: 2
  failureThreshold: 3
readinessProbe:
  httpGet:
    path: /ready
    port: 4003
  initialDelaySeconds: 5
  periodSeconds: 10
  timeoutSeconds: 3
  failureThreshold: 3
```

Apply with:
```bash
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-configmap.yaml
kubectl apply -f k8s/
```

## Repo layout

```
health-checks-no-docker/
├── install-all.sh                 # npm install every service
├── start-all.sh                   # start all 11 as background node processes
├── stop-all.sh                    # stop them
├── .env.example
├── k8s/
│   ├── 00-namespace.yaml
│   ├── 01-configmap.yaml
│   └── 02-...-12-<service>.yaml   # Deployment + Service per microservice
├── shared/                        # source of truth for the health lib (copied into each service)
│   ├── healthRouter.js
│   ├── checkers/{postgres,redis,rabbitmq}.js
│   └── templates/                 # generator templates (package.json/index.js/k8s)
├── services/
│   ├── auth-service/
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.js
│   │       └── lib/                # copy of shared/ health lib
│   ├── user-service/  ...
│   └── ... (11 total)
└── scripts/smoke-test.sh
```

## Dependencies (per service)

- `express` — HTTP server
- `pg` — Postgres client (health check via `SELECT 1`)
- `ioredis` — Redis client (health check via `PING`)
- `amqplib` — RabbitMQ client (health check via short-lived AMQP connection)
