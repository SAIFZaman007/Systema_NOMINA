# Deployment (Milestone 3)

How to run Systema Nomina in production with [Coolify](https://coolify.io) on a server provided by the client,
under the client's domain **fluetec.org**. The whole stack is one Docker Compose resource:

```
Internet ──HTTPS──▶ Coolify proxy (TLS, Let's Encrypt) ──▶ frontend (nginx: SPA + /api proxy) ──▶ backend (FastAPI) ──▶ db (PostgreSQL)
```

Only `frontend` is reachable from the proxy. `backend` and `db` have no published ports.

## Who does what

| Step | Needs | Owner |
| --- | --- | --- |
| Linux server with root/sudo SSH access | **Client** (server purchase) | Client gives us access |
| Coolify install, resource, variables, deploy | Server access | Us |
| DNS record for the app's sub-domain | **Client** (DNS access to fluetec.org) | Client, or us if given DNS access |
| First admin login and password change | Deployed app | Us, then client |

Everything in this repository is ready. The steps marked **[client]** cannot start until the client provides
the server and the DNS record.

## 1. Server **[client]**

- Linux (Ubuntu 24.04 LTS or Debian 12/13 recommended), amd64 or arm64.
- Coolify's minimum is 2 CPU cores, 2 GB RAM and 10 GB free disk. For this app (Postgres, API, builds on the
  same server) plan for **2 vCPU, 4 GB RAM, 40 GB SSD**.
- Firewall: allow 22 (SSH), 80 and 443 (web). Port 8000 (Coolify dashboard) only until a dashboard domain is set,
  ideally limited to our IPs.

Install Coolify as root (official command): `curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash`,
then open `http://<server-ip>:8000` and create the admin account.

## 2. DNS **[client]**

Choose the app's address, for example `nomina.fluetec.org` (to be confirmed by the client). In the DNS provider of
fluetec.org add:

| Type | Name | Value | TTL |
| --- | --- | --- | --- |
| A | `nomina` | server IPv4 | 300 |
| AAAA (only if the server has IPv6) | `nomina` | server IPv6 | 300 |

Optional: an `A` record such as `coolify.fluetec.org` for the Coolify dashboard.
If the DNS is on Cloudflare, keep the record **DNS only** (grey cloud) at least until the certificate is issued.
Check with `dig +short nomina.fluetec.org` before deploying, otherwise Let's Encrypt cannot issue the certificate.

## 3. Coolify resource

1. **Projects → New → Resource → Public/Private Repository** (GitHub App or deploy key for a private repo).
2. Branch `main`, **Build Pack: Docker Compose**, Base Directory `/`, Docker Compose Location `/docker-compose.yml`.
3. **Domains**: set the domain on the `frontend` service only, e.g. `https://nomina.fluetec.org`. Leave
   `backend` and `db` without a domain.
4. **Environment Variables**: see the table below. Mark secrets as such (they are not shown in build logs).
5. **Deploy.** Compose starts `db`, waits for it to be healthy, starts `backend` (runs `alembic upgrade head`),
   waits for the API healthcheck, then starts `frontend`.

### Environment variables

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `POSTGRES_PASSWORD` | yes | — | Letters, digits, `-`, `_` only (used inside the database URL). |
| `SECRET_KEY` | yes | — | ≥ 32 random characters: `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Changing it signs everyone out. |
| `FIRST_ADMIN_EMAIL` | first deploy | — | Admin created on startup if the e-mail does not exist. |
| `FIRST_ADMIN_PASSWORD` | first deploy | — | Strong password. Clear it after the first login. |
| `CLOUDINARY_URL` | no | empty | `cloudinary://<key>:<secret>@<cloud>`; empty disables avatar uploads. |
| `COOKIE_SECURE` | no | `true` | Keep `true` with HTTPS. `false` only for a temporary plain `http://` test domain. |
| `POSTGRES_DB` / `POSTGRES_USER` | no | `systema_nomina` / `nomina` | Do not change after the first deploy. |
| `WEB_CONCURRENCY` | no | `2` | API worker processes, about one per CPU core. |
| `CORS_ORIGINS` | no | empty | Only when the site is hosted apart from the API (section 7). |

The frontend needs no variables here. `.env.example` at the repository root lists the same names; the required ones
are empty on purpose so the stack refuses to start without real values.

## 4. First-deploy checklist

- [ ] `https://<domain>` loads with a valid certificate and `http://` redirects to HTTPS.
- [ ] `https://<domain>/api/health` returns `{"status":"ok"}`; `/api/docs` returns 404 (disabled in production).
- [ ] Sign in with `FIRST_ADMIN_EMAIL`, change the password, then clear `FIRST_ADMIN_PASSWORD` in Coolify and redeploy.
- [ ] Reload the page: the session survives (proves the `Secure` refresh cookie works on HTTPS).
- [ ] Six wrong passwords in a minute return "too many attempts" (login rate limit per client IP).
- [ ] Response headers include `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`
      (`curl -sI https://<domain>`).
- [ ] Backups configured and **one restore tested** (next section).
- [ ] Coolify notifications (e-mail or Telegram) enabled for failed deployments and backups.

## 5. Backups

The database lives in the `pgdata` volume. The `db` service also mounts a `pgbackups` volume at `/backups` for dumps.

Recommended: a Coolify **Scheduled Task** on this resource, container `db`, daily (e.g. `0 3 * * *`):

```sh
pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /backups/nomina-$(date +%F).dump && find /backups -name '*.dump' -mtime +14 -delete
```

This keeps 14 days on the server. Copies on the same server do not survive losing the server, so also copy them off
the server (S3-compatible storage or the provider's snapshots). If Coolify's own database backup screen is available
for this resource, it can do the scheduling and S3 upload instead.

Restore (into a running stack, after stopping `backend` and `frontend`):

```sh
pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists /backups/nomina-YYYY-MM-DD.dump
```

Test a restore once into a throwaway database before relying on the backups.

## 6. Updates and rollback

- **Update:** push to `main` and deploy (or enable Coolify's auto-deploy webhook). Migrations run automatically.
- **Rollback of code:** revert the faulty commit on `main` (`git revert <sha>`) and deploy, or deploy the previous
  commit from Coolify. The database is not rolled back by this.
- **Rollback of a migration:** only if the release added one and the old code cannot run on the new schema. Take a
  backup first, then run `alembic downgrade -1` in the `backend` container before deploying the old code. If in
  doubt, restore the backup taken before the release.
- Always take a backup (run the scheduled task manually) before deploying a release that contains a migration.

## 7. Alternative: static site on DigitalOcean

The front end can also run as an App Platform **Static Site**, with the API elsewhere.

| Static site setting | Value |
| --- | --- |
| Source directory | `/frontend` |
| Build strategy | Node.js buildpack (not the `Dockerfile`, which builds an nginx container) |
| Build command | `npm run build` |
| Output directory | `dist` |
| Catchall document | `index.html` (without it, reloading `/rol` or any inner page returns 404) |
| `VITE_API_BASE_URL` | The API's address, e.g. `https://api.fluetec.org`. Scope: build time. |

- Give the host only: the code adds `/api/v1`. The value is compiled into the JavaScript, so **rebuild after changing
  it**, and never put a secret in a `VITE_` variable. The previous name `VITE_API_URL` still works.
- On the API set `CORS_ORIGINS` to the site's exact origin (`https://nomina.fluetec.org`, no trailing slash) and keep
  `COOKIE_SECURE=true`.
- **Site and API must be sub-domains of one domain**, e.g. `nomina.fluetec.org` and `api.fluetec.org`. The access JWT
  travels in the `Authorization` header, but the session is renewed with a `SameSite=Strict` cookie. Two
  `*.ondigitalocean.app` addresses count as different sites, so users would be signed out on every page reload and
  whenever the 15-minute token expires.
- The security headers of `frontend/nginx.conf` (CSP, HSTS, `X-Frame-Options`) do not apply to a static site. Set
  them at the CDN or proxy in front of it, with the API's address in the CSP `connect-src`.
- Any other backend must offer the same contract: the endpoints under *API (v1)* in the README, a Bearer access token
  and the refresh cookie.

Without an API the login page loads but nobody can sign in.

## Security notes

- Secrets only come from Coolify's environment variables; none are in the images or the repository.
- Containers restart automatically (`unless-stopped`) and have healthchecks; logs are rotated (5 × 10 MB per service).
- The API runs as a non-root user. nginx runs its workers as the unprivileged `nginx` user (official image).
- nginx takes the client IP from `X-Forwarded-For` only when it comes from a private Docker network (Coolify's
  proxy) and uses the right-most untrusted address, so clients cannot spoof it to bypass the login rate limit.
  If Cloudflare's proxy (orange cloud) is enabled later, add Cloudflare's IP ranges to `set_real_ip_from` in
  `frontend/nginx.conf`, otherwise all users share Cloudflare's addresses for rate limiting.
- Base images are pinned to release lines (`postgres:19-alpine`, `nginx:1.30-alpine`, `node:26-alpine`,
  `python:3.15.2-slim-trixie`, `astral/uv:0.13.10`). Rebuild regularly to pick up security patches.
- Run only one `backend` replica: migrations run on container start.
