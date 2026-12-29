# Leads scraper

A self-hosted dashboard for finding local business leads with the [Scrapier](https://scrapier.io) API: lead search, website audits, SEO/GEO, job and ad intelligence, bulk "Harvest" runs for whole regions, tasks and schedules, collections, team roles and credit limits.

## Install (Docker)

You need Docker with Compose. Then:

```bash
git clone https://github.com/Razeen2004/leads-scraper.git
cd leads-scraper
cp .env.example .env        # optional: change the port or database password
docker compose up -d --build
```

Open `http://<your server>:8080`. The first time, the page asks you to **create the administrator account**. After signing in:

1. **Data Providers → Scrapier API key**: paste your key. It is checked, then stored encrypted in the database. It never goes in a file.
2. **Team Members**: add your colleagues and choose their roles.
3. Set a credit limit on **API Usage** (the default is 100,000 credits a day).

### Choosing the port

Only one port is exposed (the dashboard). Set `APP_PORT` in `.env` (default `8080`; use `80` if nothing else on the server does). Set `BIND_ADDRESS=127.0.0.1` if you put your own reverse proxy in front. The database and API are not published.

Behind HTTPS, also set `COOKIE_SECURE=true` and `PUBLIC_URL` to the public address.

### Everyday commands

```bash
docker compose logs -f backend     # watch the API
docker compose pull && docker compose up -d --build   # update after a git pull
docker compose down                # stop (data is kept in volumes)
```

Data lives in two Docker volumes: `scrapier_pgdata` (database) and `scrapier_data` (login signing key and harvest output). `docker compose down -v` deletes them.

## Harvest

The **Harvest** page runs `harvester/harvest.py` (standard-library Python, included in the image). Pick a place and business types; it runs many Google Maps searches across the areas you list, audits each website and adds the good leads to your workspace, live. Every run needs a credit cap, and the daily credit limit still applies.

## Development

```bash
docker compose -f docker-compose.dev.yml up -d db      # Postgres on :5432
cd backend && cp .env.example .env && npm install && npx prisma migrate deploy && npm run dev
cd frontend && npm install && npm run dev               # http://localhost:5173
cd backend && npm test
```

Windows users can run `.\start.ps1` / `.\stop.ps1` for the same thing.
