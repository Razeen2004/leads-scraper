# Scrapier platform backend

Node 22+, Fastify, Zod, Prisma, PostgreSQL. Plain JavaScript.

```
docker compose up -d db          # from scrapier-platform/ (Postgres 16 on :5432)
cd backend
npm install
npx prisma migrate dev           # creates the tables
npm run db:seed                  # admin user + default 50,000 credit/month limit
npm run dev                      # API on http://localhost:3001
npm test                         # offline tests, spends no credits
```

`SCRAPIER_API_KEY` is read from the machine's environment, never from a file.

Every Scrapier call goes through `src/scrapier/client.js`: cache lookup, then the budget guard
(per-search cap, then global / per-user / per-module monthly limits), then the call. Failed calls cost
nothing and are logged; successful calls are cached and written to the `ApiCall` ledger.
