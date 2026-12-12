---
status: current
covers: [deploy/**, docker-compose.yml, .github/workflows/**]
---

# Operations

- **Live site:** tectonicdesk.org, behind Cloudflare (DNS proxied, SSL Full strict), on a DigitalOcean droplet. The host and SSH user are the `DEPLOY_HOST` / `DEPLOY_USER` repo secrets. The address and the key are not kept in this repo.
- **Releasing:** open a PR from main to `release`; `.github/workflows/deploy.yml` checks, builds the GHCR images and rolls out over SSH. Never build on the droplet, and never push to `release` directly.
- **On the box:** the stack lives in `/opt/tectonic-desk` (`docker-compose.prod.yml`, `Caddyfile`, `.env`). The database service is `postgres`: `docker compose -f docker-compose.prod.yml exec -T postgres sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB'`. One-off jobs run as detached `docker compose run` containers (`tectonic-desk-server-run-*`). Check them with `docker ps` and `docker logs`, not `compose ps`.
- **Ask before any SSH.** Prefer the public API, such as `/api/runs`, for checking ingest health.
- **After a deploy that adds space history:** run the `space:history` backfill once inside the server container. This was done on 2026-10-26 (1.01 M rows).
- **Weekly volcano report:** refresh the mirror with `pnpm feeds:mirror` from the dev PC (puppeteer-core plus local Chrome). See D-002.
