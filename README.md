# Roomer

> Self-hosted workspace booking — desks, assets, and floor plans, fully under your control.

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL%20v3-blue)](LICENSE)
[![Docker](https://img.shields.io/badge/docker-c0dewhacker%2Froomer-2496ED?logo=docker&logoColor=white)](https://hub.docker.com/u/c0dewhacker)
![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/c0dewhacker/Roomer/release-please.yml)

---

## What is Roomer?

Roomer is a self-hosted platform for managing desk and asset reservations across offices, buildings, and floors. Upload floor plans, place bookable assets on a canvas, and let your team book space — without handing your occupancy data to a third-party SaaS.

---

## Features

| | |
|---|---|
| **Floor plan editor** | Upload image, PDF or DXF floor plans and place assets on an interactive canvas |
| **Desk & asset booking** | Book by date with live availability (available, booked, assigned, queued, restricted) |
| **Permanent assignments** | Assign desks to users with primary/secondary ownership; bulk-assign via CSV |
| **Zone management** | Group assets into colour-coded zones with optional conflict rules |
| **Building & floor management** | Building admins and floor managers for delegated admin without full super-admin access |
| **Queue & waitlist** | Users join a waitlist and are automatically promoted when a desk frees up |
| **Recurring bookings** | Daily/weekly/monthly recurring booking rules that materialise the whole series up front |
| **Availability windows** | Permanently-assigned desks can be opened for booking on specific date ranges |
| **Floor subscriptions** | Users subscribe to a floor and are notified when matching space frees up |
| **Analytics** | Utilisation and booking analytics for admins and building managers |
| **Building leases** | Track building lease terms and costs (admin) |
| **Departments & org chart** | Flat departments mapped from OIDC/SAML/LDAP/SCIM, plus an org hierarchy auto-inferred from each user's manager attribute — shown as a side-by-side people/department org chart |
| **Bulk CSV import** | Import buildings, floors, zones, and assets in a single pass |
| **Asset registry** | Track non-bookable inventory (laptops, monitors, etc.) alongside bookable space |
| **Role-based access** | Super admin, building admin, floor manager, and user roles |
| **Multi-provider login** | Local, LDAP, OIDC, and SAML — mix providers with a configurable default and URL overrides |
| **SCIM 2.0 provisioning** | Automated user and group sync from Okta, Azure AD / Entra ID, OneLogin, etc. |
| **Webhooks** | Outbound webhook endpoints with HMAC-SHA256 signed payloads, delivery log with retry, and 18 event types across booking, queue, asset, and user domains |
| **Email notifications** | Booking confirmations and queue promotions via SMTP |

---

![Roomer-demo](demo.gif)

---

## Quick Start (Docker)

The fastest way to run Roomer is with the pre-built Docker images.

**1. Create a `.env` file** in the project root:

```env
ROOMER_SESSION_SECRET=<run: openssl rand -hex 32>
ROOMER_ENCRYPTION_KEY=<run: openssl rand -hex 32>
POSTGRES_PASSWORD=<run: openssl rand -hex 32>
APP_ORIGIN=http://localhost
ROOMER_COOKIE_SECURE=false
WEB_PORT=80

# Admin account. A random password is generated and logged on first start.
ROOMER_SEED_ADMIN_EMAIL=admin@roomer.local
```

**2. Start everything:**

```bash
docker compose up -d
```

The web app will be at `http://localhost` (or `WEB_PORT` if changed). The API container automatically runs `prisma migrate deploy` on startup, then seeds the admin account on first run.

**Find the admin password:** the seed step prints it to the API logs:

```bash
docker compose logs api | grep "seed"
```

To choose the password yourself, set `ROOMER_SEED_ADMIN_PASSWORD` in your `.env` before the first start.

**Set up email:** Roomer sends nothing until it has a mail server. Set one under **Settings → Email**, or with the `ROOMER_SMTP_*` variables below.

**3. (Optional) Seed demo buildings and desks:**

Add `SEED_DEMO_DATA=true` to your `.env` (before first start, or re-run the seed manually):

```bash
docker compose exec api npx prisma db seed
```

This adds a sample building ("Acme HQ") with a floor, two zones, and six desks, plus a regular test user (`user@roomer.local`). Change all passwords after first login.

### Docker Compose environment variables

All API variables use the `ROOMER_` prefix in the root `.env`. Unprefixed names are still accepted by the API itself (for local dev), but Docker Compose and Kubernetes always inject the `ROOMER_` form.

| Variable | Default | Description |
|---|---|---|
| `ROOMER_SESSION_SECRET` | — | **Required.** 32+ character random string. Generate with `openssl rand -hex 32`. |
| `ROOMER_ENCRYPTION_KEY` | — | **Required.** 64 hex-char AES-256 key for encrypting auth provider secrets at rest. Generate with `openssl rand -hex 32`. |
| `POSTGRES_PASSWORD` | — | **Required.** Password for the bundled database. Use letters and digits only, for example from `openssl rand -hex 32`. Existing installs: see [Database password](#database-password). |
| `APP_ORIGIN` | `http://localhost:<WEB_PORT>` | Public URL used for `CORS_ORIGIN` and `APP_URL` on the API container. Include the port unless it is 80 or 443. |
| `ROOMER_COOKIE_SECURE` | `true` | Set to `false` only for plain HTTP testing. |
| `WEB_PORT` | `8999` | Host port for the web container. |
| `ROOMER_SMTP_HOST`, `ROOMER_SMTP_PORT`, `ROOMER_SMTP_SECURE`, `ROOMER_SMTP_USER`, `ROOMER_SMTP_PASS` | — | Your mail server. Each one that is set overrides, and locks, its field in **Settings → Email**. See [Email](#email). |
| `ROOMER_EMAIL_FROM` | — | Sender address for system emails. Same rule as above. |
| `ROOMER_SEED_ADMIN_EMAIL` | `admin@roomer.local` | Email for the super-admin account created on first seed. |
| `ROOMER_SEED_ADMIN_PASSWORD` | *(random)* | Password for the super-admin account. If unset, a random password is generated and printed to the API container logs. |
| `ROOMER_SEED_DEMO_DATA` | `false` | Set to `true` to seed demo buildings, floors, desks and a test user on first start. |
| `ROOMER_SEED_USER_PASSWORD` | *(random)* | Password for the demo test user (`user@roomer.local`). Only used when `ROOMER_SEED_DEMO_DATA=true`. |

### Database password

`POSTGRES_PASSWORD` used to default to `roomer`, and the database port was open to the network. Compose now requires the variable and publishes port 5435 on `127.0.0.1` only.

Postgres reads the variable only when it creates an empty database, so an existing install must change the password inside the database too. **Before upgrading**, while the old version is still running:

1. Generate a password with `openssl rand -hex 32`.
2. Set it in the database (use your own names if you changed `POSTGRES_USER` or `POSTGRES_DB`):

   ```bash
   docker compose exec postgres psql -U roomer -d roomer -c "ALTER USER roomer PASSWORD '<new password>'"
   ```

3. Put the same value in `.env` as `POSTGRES_PASSWORD`, then run `docker compose up -d` with the new compose file.

If you connect to the database from another machine, use an SSH tunnel to port 5435.

### Email

Compose used to send all email to a bundled [Mailpit](https://mailpit.axllent.org) test inbox, open to the network on port 8025 without a login. Mailpit is now for development only, and you choose the mail server.

When upgrading an existing install:

1. Remove the old container, because Compose leaves it running: `docker compose rm -sf mailpit`.
2. Set your mail server under **Settings → Email**, or with `ROOMER_SMTP_*` in `.env`.

To keep using Mailpit for testing, set `ROOMER_SMTP_HOST=mailpit` and `ROOMER_SMTP_PORT=1025` in `.env` and start with `docker compose --profile dev up -d`. Its ports are published on `127.0.0.1` only.

### Build from source

```bash
docker compose -f docker-compose.build.yaml up --build
```

### Docker images

| Image | Description |
|---|---|
| [`c0dewhacker/roomer-api`](https://hub.docker.com/r/c0dewhacker/roomer-api) | Multi-stage Node 24 Alpine. Runs migrations then starts Fastify. |
| [`c0dewhacker/roomer-web`](https://hub.docker.com/r/c0dewhacker/roomer-web) | Multi-stage Vite build served by nginx 1.27. Proxies `/api` to the API. |

Both images are built from the monorepo root so they can access `packages/shared`.

---

## Stack

| Layer | Technology |
|---|---|
| API | [Fastify](https://fastify.dev) + TypeScript |
| Database | PostgreSQL 18 + [Prisma](https://prisma.io) ORM |
| Frontend | React 18 + Vite + Tailwind CSS + shadcn/ui |
| Canvas | Konva (react-konva) |
| Job queue | pg-boss (PostgreSQL-backed) |
| Monorepo | pnpm workspaces + Turborepo |

---

## Development Setup

### Prerequisites

- [Node.js](https://nodejs.org) v24+ (required by Prisma 7)
- [pnpm](https://pnpm.io) v10+ — `npm install -g pnpm@10`
- [Docker](https://docs.docker.com/get-docker/) and Docker Compose

### 1. Clone and install

```bash
git clone https://github.com/c0dewhacker/Roomer.git roomer
cd roomer
pnpm install
```

### 2. Start infrastructure

```bash
docker compose up -d postgres mailpit
```

This starts PostgreSQL and [Mailpit](https://mailpit.axllent.org) (local SMTP catcher for dev email):

| Service | URL | Notes |
|---|---|---|
| PostgreSQL | `localhost:5435` | User and database `roomer`, password from `POSTGRES_PASSWORD` in the root `.env` |
| Mailpit SMTP | `localhost:1025` | Dev email relay |
| Mailpit Web | `http://localhost:8025` | View outbound email |

### 3. Configure the API

Create `apps/api/.env`:

```env
# Required
DATABASE_URL=postgresql://roomer:<POSTGRES_PASSWORD>@localhost:5435/roomer
SESSION_SECRET=<openssl rand -hex 32>
# AES-256-GCM key for encrypting auth provider secrets (OIDC/LDAP/SAML)
ROOMER_ENCRYPTION_KEY=<openssl rand -hex 32>

# Defaults — override as needed
NODE_ENV=development
PORT=3001
CORS_ORIGIN=http://localhost:5173

# Email (matches Mailpit defaults above)
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_SECURE=false
EMAIL_FROM=noreply@roomer.local
APP_URL=http://localhost:5173

# Seed credentials — set these before running db:seed so you know the password.
# If SEED_ADMIN_PASSWORD is omitted, a random password is generated and printed to stdout.
SEED_ADMIN_EMAIL=admin@roomer.local
SEED_ADMIN_PASSWORD=admin123
SEED_DEMO_DATA=true
```

> All variables also accept the `ROOMER_` prefix (e.g. `ROOMER_DATABASE_URL`). `ROOMER_<NAME>` takes precedence when both are set — Docker Compose and Kubernetes always use the prefixed form. For local dev the unprefixed names are fine.

### 4. Migrate and seed

```bash
pnpm --filter api db:migrate   # apply migrations
pnpm --filter api db:seed      # seed demo data
```

With the `.env` values above, the seed creates:

| Resource | Value |
|---|---|
| Admin login | `admin@roomer.local` / `admin123` (from your `.env`) |
| Organisation | Acme Corp (renamed when `SEED_DEMO_DATA=true`) |
| Building | Acme HQ with Ground Floor — 6 sample desks across two zones |
| Test user | `user@roomer.local` (password from `SEED_USER_PASSWORD`, or logged if unset) |

Without `SEED_DEMO_DATA=true`, only the admin account and a blank organisation ("My Organisation") are created.

### 5. Start dev servers

```bash
pnpm dev                      # both apps via Turborepo
# or individually:
pnpm --filter api dev          # API  → http://localhost:3001
pnpm --filter web dev          # Web  → http://localhost:5173
```

Open `http://localhost:5173` and sign in with `admin@roomer.local` / `admin123`.

---

## Production Deployment

The Docker images are production-ready as-is. Key checklist:

- Set `COOKIE_SECURE=true` and serve over HTTPS
- Set `APP_ORIGIN` to your public domain (e.g. `https://roomer.example.com`)
- Set `API_PUBLIC_URL` to your public API URL if different from `APP_ORIGIN` (used for SCIM endpoint links)
- Use a managed PostgreSQL instance by overriding `DATABASE_URL` in the API environment
- Mount a persistent volume at `/app/uploads` for floor plan storage (already in `docker-compose.yml`)
- For horizontal API scaling, point `FILE_STORAGE_PATH` at shared network storage rather than a local volume

See the [Backup and Recovery](https://github.com/c0dewhacker/Roomer/wiki/Backup-and-Recovery) wiki page for backing up the database and uploads volume, and a restore runbook.

### Kubernetes (Helm)

A Helm chart is included at `charts/roomer/`. It bundles PostgreSQL 18 (the official `postgres:18` image) by default; for production, point it at a managed database instead:

```bash
helm install roomer ./charts/roomer \
  --namespace roomer --create-namespace \
  --set ingress.host=roomer.example.com \
  --set secrets.sessionSecret=$(openssl rand -hex 32) \
  --set secrets.encryptionKey=$(openssl rand -hex 32) \
  --set postgresql.enabled=false \
  --set secrets.databaseUrl="postgresql://user:pass@host:5432/roomer"
```

`postgresql.enabled=false` is needed: while the bundled database is on, the chart ignores `secrets.databaseUrl`. To use the bundled database, replace the last two lines with `--set postgresql.auth.password=$(openssl rand -hex 32)`.
The chart pins API and web images to `Chart.appVersion` by default. Its public URLs and secure-cookie setting follow `ingress.host` and `ingress.tls.enabled` unless overridden. Enable TLS (with cert-manager or an existing certificate Secret) for an internet-facing install.

**TLS with cert-manager (Let's Encrypt):**

```bash
helm install roomer ./charts/roomer \
  --namespace roomer --create-namespace \
  --set ingress.host=roomer.example.com \
  --set ingress.tls.enabled=true \
  --set ingress.tls.certManager.enabled=true \
  --set ingress.tls.certManager.issuerName=letsencrypt-prod \
  --set secrets.sessionSecret=$(openssl rand -hex 32) \
  --set secrets.encryptionKey=$(openssl rand -hex 32) \
  --set postgresql.enabled=false \
  --set secrets.databaseUrl="postgresql://user:pass@host:5432/roomer"
```

**Upgrading to chart 0.2.0 (bundled PostgreSQL moves off Bitnami):**

Chart 0.1.x bundled PostgreSQL through the Bitnami sub-chart, which now only publishes a floating `latest` tag. Chart 0.2.0 runs the official `postgres:18` image instead and migrates the data during `helm upgrade`:

1. A pre-upgrade job makes the old database read-only, closes its connections and `pg_dump`s it.
2. The Bitnami StatefulSet is replaced by `<release>-postgres`, which restores the dump on its first start.
3. The API reconnects to the new server (same service name, same credentials).

Writes are refused for roughly 15–30 seconds during the switch; no committed data is lost. Nothing to do if you use an external database (`postgresql.enabled: false`).

```bash
helm upgrade roomer ./charts/roomer -n roomer --reset-then-reuse-values --wait --timeout 15m
```

- Large databases: raise `--timeout` (the dump runs inside it) and `postgresql.migration.timeoutSeconds`.
- The old volume `data-<release>-postgresql-0` is kept, untouched and read-only, so you can roll back. The upgrade's notes print the exact rollback commands. Delete the volume once you're happy with the migration.
- To migrate by hand instead, set `postgresql.migration.enabled=false`.

**Upgrading to chart 0.4.0:**

- `postgresql.auth.password` no longer defaults to `roomer`; a new install must set it. `helm upgrade` reuses the password already stored in the cluster, so it needs no change. Tools that render the chart without cluster access, such as Argo CD, can't read it: set the value explicitly (`roomer` if you never chose one) before upgrading.
- If your password is still `roomer`, change it in the database and in the chart together:

  ```bash
  kubectl -n roomer exec roomer-postgres-0 -- psql -U roomer -d roomer -c "ALTER USER roomer PASSWORD '<new password>'"
  helm upgrade roomer ./charts/roomer -n roomer --reset-then-reuse-values --set postgresql.auth.password='<new password>'
  ```

- Only the API pods can now reach the bundled database, if your cluster's network plugin enforces NetworkPolicy. Allow anything else that needs it, such as a backup job, with `postgresql.networkPolicy.extraIngress`.
- The web pod no longer runs as root, and nginx listens on 8080 inside it. The Service still uses port 80. This needs the web image released with this chart or a later one, so remove any older `web.image.tag`.

See the [Kubernetes Deployment](https://github.com/c0dewhacker/Roomer/wiki/Kubernetes-Deployment) wiki page for the full values reference and upgrade instructions.

---

## API Reference

The REST API runs on port `3001` by default.

- **Swagger UI:** `http://localhost:3001/docs` (enabled in development; set `SWAGGER_ENABLED=true` to enable in production)
- All routes are prefixed `/api/v1`

| Prefix | Description |
|---|---|
| `/api/v1/auth` | Login, logout, session, enterprise SSO (OIDC/SAML/LDAP) |
| `/api/v1/buildings` | Buildings CRUD, managers, access groups |
| `/api/v1/floors` | Floors, zones, floor plan upload, availability |
| `/api/v1/assets` | Asset registry, bookable desks, user assignments, bulk assignment CSV |
| `/api/v1/bookings` | Booking lifecycle |
| `/api/v1/queue` | Waitlist management |
| `/api/v1/import/bulk` | Global CSV bulk import |
| `/api/v1/users` | User management |
| `/api/v1/groups` | Group management |
| `/api/v1/settings` | Organisation settings, auth provider config, SCIM provisioning |
| `/api/v1/webhooks` | Webhook endpoint management, delivery log |
| `/scim/v2` | SCIM 2.0 provisioning (separate prefix, bearer token auth) |
| `/health/live` | Liveness probe — always 200 while the process is running |
| `/health/ready` | Readiness probe — 200 when the DB is reachable, 503 otherwise |
| `/metrics` | Prometheus metrics (enabled via `ROOMER_METRICS_ENABLED=true`) |

### Programmatic / BI tool access

There's no separate API-key subsystem — the existing session auth already covers headless/automated access:

1. Create a dedicated **local** user for the integration (Settings → Users), not a real person's account, with a strong generated password.
2. `POST /api/v1/auth/login` with that user's email/password. The response sets the session JWT as an `httpOnly` cookie — any HTTP client library (Power BI's Web connector, Python `requests`, Postman, etc.) can still read it off the raw `Set-Cookie` response header even though browser JavaScript can't.
3. Reuse that cookie on subsequent requests (most HTTP client libraries handle cookie jars automatically), or extract the JWT from it and send `Authorization: Bearer <token>` instead if the tool doesn't manage cookies — set `ALLOW_BEARER_AUTH=true` for this (defaults to `true` in development, must be explicitly enabled in production).
4. The token expires after a fixed session ceiling — a scheduled BI refresh just re-runs step 2 each run rather than needing a long-lived credential, which is how most scheduled BI refreshes already work.

Scope the service-account user's role/resource-roles the same way you would for a real admin — there's no separate read-only surface, so grant the least privilege the integration actually needs (e.g. a `BUILDING_ADMIN` resource role scoped to one building for a single-building reporting dashboard, rather than `SUPER_ADMIN`).

---

## Configuration Reference

All API environment variables. Every variable accepts a `ROOMER_` prefix (e.g. `ROOMER_DATABASE_URL`); the prefixed form takes precedence when both are set. Docker Compose and Kubernetes always inject the `ROOMER_` form.

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL connection string (required) |
| `SESSION_SECRET` | — | Cookie signing secret, min 32 chars (required) |
| `ROOMER_ENCRYPTION_KEY` | — | 64-char hex AES-256 key for encrypting auth provider secrets at rest (required). Generate with `openssl rand -hex 32`. |
| `PORT` | `3001` | API listen port |
| `HOST` | `0.0.0.0` | API bind address |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin |
| `COOKIE_SECURE` | `false` in dev | Require HTTPS for session cookies |
| `TRUST_PROXY` | `loopback,uniquelocal` in prod, `false` in dev | Peers trusted to set `X-Forwarded-For`, which resolves `request.ip` (rate-limit keying, audit-log IPs). `false` = trust nothing; otherwise a comma-separated list of proxy IPs/CIDRs, or the presets `loopback` / `linklocal` / `uniquelocal`. `true` and hop counts are rejected — `true` trusts the whole chain (clients could spoof their own IP), and fastify ≥5.12.1 no longer supports hop counts |
| `ALLOW_BEARER_AUTH` | `true` in dev | Accept `Authorization: Bearer` tokens |
| `SWAGGER_ENABLED` | `true` in dev | Expose Swagger UI at `/docs` |
| `ROOMER_METRICS_ENABLED` | `false` | Set to `true` to expose a Prometheus `/metrics` endpoint. Unauthenticated unless `METRICS_TOKEN` is set — protect at the network/ingress level. |
| `METRICS_TOKEN` | — | Optional bearer token for `/metrics`. When set, scrapers must send `Authorization: Bearer <token>`. |
| `WEBHOOK_ALLOW_PRIVATE` | `false` | Allow webhook delivery to private/RFC1918 addresses (internal integrations). Loopback and link-local (incl. cloud metadata) remain blocked regardless. |
| `FILE_STORAGE_PATH` | `./uploads` | Directory for uploaded files (floor plans, branding, category icons, lease documents) when `STORAGE_BACKEND=local` |
| `STORAGE_BACKEND` | `local` | `local` (files under `FILE_STORAGE_PATH`) or `s3` (an S3-compatible bucket) — see [File storage](#file-storage) |
| `S3_BUCKET` | — | Bucket name (required when `STORAGE_BACKEND=s3`) |
| `S3_REGION` | `us-east-1` | Bucket region |
| `S3_ENDPOINT` | — | Endpoint for S3-compatible services (MinIO, Ceph RGW, Garage, Cloudflare R2, ...). Leave unset for AWS S3 |
| `S3_FORCE_PATH_STYLE` | `false` | Put the bucket in the URL path rather than the hostname — needed by most self-hosted services |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | — | Static credentials. Leave both unset to use the AWS default credential chain (`AWS_*` env vars, IRSA / EKS Pod Identity, instance profile) |
| `S3_PREFIX` | — | Optional key prefix, so one bucket can hold several installs |
| `MAX_FILE_SIZE_MB` | `20` | Maximum upload size |
| `API_PUBLIC_URL` | `http://localhost:3001` | Public URL of the API — shown in the SCIM settings panel as the endpoint base URL |
| `SMTP_HOST` | `localhost` | Outbound email relay host |
| `SMTP_PORT` | `1025` | Outbound email relay port |
| `SMTP_SECURE` | `false` | Use TLS for SMTP |
| `SMTP_USER` | — | SMTP username (if required) |
| `SMTP_PASS` | — | SMTP password (if required) |
| `EMAIL_FROM` | `noreply@roomer.local` | Sender address for system emails |

> Email/SMTP can also be configured in the admin UI (**Settings → Email**). Any of the `SMTP_*` / `EMAIL_FROM` variables above, when set, **override** the UI value at runtime (captured at startup) and appear locked in the form.
| `APP_URL` | `http://localhost:5173` | Public URL used in email links |

### File storage

Uploaded files — floor plans and their thumbnails, branding images, asset category icons and lease documents — are stored on local disk by default (`FILE_STORAGE_PATH`, the `uploads_data` volume in Docker Compose, the uploads PVC in Helm). Set `STORAGE_BACKEND=s3` to keep them in an S3-compatible bucket instead. This lets the API run as several replicas without a shared ReadWriteMany volume, and leaves durability and backups to the bucket.

Files are still served through the API, so access checks and URLs are unchanged and the bucket can stay private. The API needs `s3:GetObject`, `s3:PutObject` and `s3:DeleteObject` on the bucket (plus `s3:ListBucket` so the startup check can tell a missing bucket from a permissions problem). It checks the bucket at startup and refuses to start if the bucket can't be used.

```bash
# Docker Compose (.env)
ROOMER_STORAGE_BACKEND=s3
ROOMER_S3_BUCKET=roomer-uploads
ROOMER_S3_ENDPOINT=http://minio:9000     # omit for AWS S3
ROOMER_S3_FORCE_PATH_STYLE=true          # most self-hosted services
ROOMER_S3_ACCESS_KEY_ID=...
ROOMER_S3_SECRET_ACCESS_KEY=...
```

```yaml
# Helm values
storage:
  backend: s3
  s3:
    bucket: roomer-uploads
    endpoint: http://minio.minio:9000    # omit for AWS S3
    forcePathStyle: true
secrets:
  s3AccessKeyId: "..."
  s3SecretAccessKey: "..."
```

The Helm chart takes S3 credentials in one of three ways:

- `secrets.s3AccessKeyId` / `secrets.s3SecretAccessKey`, as above, stored in the chart's Secret.
- `storage.s3.existingSecret`: the name of a Secret you manage, such as one from a Rook/Ceph ObjectBucketClaim, a MinIO tenant, External Secrets or Sealed Secrets. The keys default to `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`; change them with `storage.s3.accessKeyIdKey` and `storage.s3.secretAccessKeyKey`.
- Neither, so the API uses the pod's own identity. For IRSA, add the `eks.amazonaws.com/role-arn` annotation under `serviceAccount.annotations`. EKS Pod Identity and EC2 instance roles need nothing in the chart.

**Moving an existing install to S3.** Object keys are the same relative paths the database already stores, so nothing in the database changes — the files just need copying. The API image includes a copy command that skips anything already in the bucket at the same size, so it's safe to run more than once:

1. Copy while still on local storage, passing the S3 settings for this one run:
   ```bash
   docker compose exec -e ROOMER_S3_BUCKET=roomer-uploads -e ROOMER_S3_ENDPOINT=http://minio:9000 \
     -e ROOMER_S3_FORCE_PATH_STYLE=true -e ROOMER_S3_ACCESS_KEY_ID=... -e ROOMER_S3_SECRET_ACCESS_KEY=... \
     api node dist/scripts/copy-uploads-to-s3.js          # add --dry-run to preview
   ```
   On Kubernetes, `kubectl exec` can't set environment variables, so prefix the command with `env`:
   `kubectl -n roomer exec deploy/roomer-api -- env ROOMER_S3_BUCKET=roomer-uploads ROOMER_S3_ENDPOINT=... ROOMER_S3_FORCE_PATH_STYLE=true ROOMER_S3_ACCESS_KEY_ID=... ROOMER_S3_SECRET_ACCESS_KEY=... node dist/scripts/copy-uploads-to-s3.js` (the Deployment is `<release>-api` when the release name contains "roomer", otherwise `<release>-roomer-api`).
2. Switch to `STORAGE_BACKEND=s3` and restart (Helm: set `storage.backend: s3`, keeping `persistence.enabled: true` for now).
3. Run the copy once more to pick up anything uploaded in between — the S3 settings are now in the environment:
   `docker compose exec api node dist/scripts/copy-uploads-to-s3.js`. With Helm, the upgrade's notes print the exact `kubectl exec` command.
4. Check floor plans and branding still load, then drop the local volume (Helm: `persistence.enabled: false`).

### Upgrading to 1.1.0 — `TRUST_PROXY=true` is no longer accepted

If your deployment sets `TRUST_PROXY=true`, change it before upgrading — the API now refuses to start with that value.

Use the peers you actually trust to set `X-Forwarded-For`. Behind the bundled nginx (Docker Compose or the Helm chart), that is:

```env
ROOMER_TRUST_PROXY=loopback,uniquelocal
```

The shipped `docker-compose.yml`, `docker-compose.build.yaml` and Helm chart are already updated, so stock deployments need no action — this only affects a hand-written `.env` or custom manifests.

**Why it's a hard failure rather than a silent default.** `true` told the server to trust the *entire* `X-Forwarded-For` chain, which made `request.ip` the left-most entry — a value the client sends. Since nginx appends the real peer to whatever the client supplied, anyone could set their own `request.ip`, mint a fresh rate-limit bucket per request, and forge the IP recorded on every audit-log row. The correct replacement depends on your own topology, and guessing it wrong fails *quietly*: everyone collapses onto a single bucket keyed by the proxy's address, so the global 300 req/min limit throttles the whole deployment at once. Refusing to boot is the louder, safer failure.

Hop counts (`TRUST_PROXY=1`) are rejected for the same reason — fastify removed numeric hop-count trust in 5.12.1, where a number now means "trust nothing".

---

## Roles

| Role | Scope | Permissions |
|---|---|---|
| `SUPER_ADMIN` | Global | Full access to all resources and settings |
| `BUILDING_ADMIN` | Per building | Superset of floor manager for every floor in the building |
| `FLOOR_MANAGER` | Per floor | Manage zones, assets, and bookings on assigned floors |
| `USER` | Global | Book available assets, manage own bookings |

---

## Available Scripts

Run from the monorepo root:

| Command | Description |
|---|---|
| `pnpm dev` | Start all apps in development mode |
| `pnpm build` | Build all apps for production |
| `pnpm lint` | Lint all packages |
| `pnpm --filter api db:migrate` | Run pending Prisma migrations |
| `pnpm --filter api db:seed` | Seed demo data |
| `pnpm --filter api db:studio` | Open Prisma Studio (database browser) |

---

## Project Structure

```
roomer/
├── apps/
│   ├── api/              # Fastify REST API
│   │   ├── prisma/       # Schema, migrations, seed
│   │   └── src/
│   │       ├── routes/
│   │       ├── middleware/
│   │       └── lib/
│   └── web/              # React SPA
│       └── src/
│           ├── components/
│           ├── pages/
│           ├── hooks/
│           └── stores/
├── packages/
│   └── shared/           # Shared types and Zod schemas
├── docker-compose.yml        # Pull pre-built images
├── docker-compose.build.yaml # Build from source
└── turbo.json
```

---

## License

Roomer is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).

**In short:** you can use, modify, self-host, and distribute Roomer freely, including commercially. If you modify Roomer and make it available to others over a network (e.g. as a hosted service), you must release your modified source under the same license.

See the [LICENSE](LICENSE) file for the full terms.
