---
status: current
covers: [deploy/**, docker-compose.yml, .github/workflows/**]
---

# Operations

- **Live site:** tectonicdesk.org, behind Cloudflare (DNS proxied, SSL Full strict), on a DigitalOcean droplet. The host and SSH user are the `DEPLOY_HOST` / `DEPLOY_USER` repo secrets. The address and the key are not kept in this repo.
- **Releasing:** open a PR from main to `release`; `.github/workflows/deploy.yml` checks, builds the GHCR images and rolls out over SSH. Never build on the droplet, and never push to `release` directly.
- **On the box:** the stack lives in `/opt/tectonic-desk` (`docker-compose.prod.yml`, `Caddyfile`, `.env`). The database service is `postgres`: `docker compose -f docker-compose.prod.yml exec -T postgres sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB'`. One-off jobs run as detached `docker compose run` containers (`tectonic-desk-server-run-*`). Check them with `docker ps` and `docker logs`, not `compose ps`.
- **Build and CI:** `deploy/nginx.conf`, the two Dockerfiles and the compose `prod` profile. nginx serves `dist/` and proxies `/api` to the `server` container. The live site runs `deploy/docker-compose.prod.yml` with Caddy for TLS; `.github/workflows/deploy.yml` builds and pushes the images (`ghcr.io/tillmanjr/tectonic-desk-{server,web}`) to GHCR and rolls them out on every push to `release`, and `ci.yml` checks pull requests into `main` and `release` (no push trigger, so a merge is checked once). Keep `main` green. A plain `git push origin main:release` is rejected, because `release` has its own merge commits. Scheduled workflows fire from `main` only.
- **The droplet:** SFO3, 1 vCPU, 1 GB RAM plus 1 GB swap, 35 GB disk, Ubuntu 24.04, ufw open on 22, 80 and 443. The `.env` holds `POSTGRES_PASSWORD`, `DOMAIN`, `ACME_EMAIL` and `TAG`. Cloudflare Zero Trust Access is not enabled.
- **Ask before any SSH.** Prefer the public API, such as `/api/runs`, for checking ingest health.
- **After a deploy that adds space history:** run the `space:history` backfill once inside the server container. This was done on 2026-10-26 (1.01 M rows).
- **Weekly volcano report:** a Windows scheduled task on the dev PC, `tectonic-desk feeds mirror`, runs `pnpm feeds:mirror` every 6 hours (puppeteer-core plus local Chrome; D-002, D-027). It runs the script as checked out in the repo but never touches the working tree: it commits the feed with git plumbing (`scripts/feeds-branch.js`) and pushes it to `feeds`, recreating the branch when it is missing. Registered with:

  ```
  schtasks /Create /TN "tectonic-desk feeds mirror" /SC HOURLY /MO 6 /TR "cmd /c cd /d F:\Sync\Xenomorph9\code\tectonic-desk && pnpm feeds:mirror >> %LOCALAPPDATA%\tectonic-desk-mirror.log 2>&1"
  ```

  On a Mac, a launchd agent with `StartInterval` 21600 does the same; on Linux, a cron line `0 */6 * * * cd <repo> && pnpm feeds:mirror`. Set `CHROME_PATH` where Chrome is not in its default place. While the machine is off, the site keeps the last week and the volcano tile says it is out of date.
