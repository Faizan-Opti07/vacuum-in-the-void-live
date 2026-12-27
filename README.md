# Vacuum in the Void

A browser-based cybersecurity academy: short lessons, 25 hands-on labs with a guide for each, 3 investigation cases, an attack simulator and **Red vs Blue**, a match of attack against defence. Everything in them is simulated in the browser, so no real system is ever touched.

## Run it

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev:web    # website: http://localhost:5173
npm run dev:api    # small local API, no database needed: http://localhost:4000 (second terminal)
```

The website also works on its own. Without the API, visitors learn as guests and their progress stays in the browser.

| Command | What it does |
|---|---|
| `npm test` | Runs all automated tests |
| `npm run typecheck` | Checks the TypeScript |
| `npm run build` | Builds both apps |

## Where things are

| Folder | What is inside |
|---|---|
| `apps/web` | The website (React, TypeScript, Vite) |
| `backend` | The team's backend from GitHub (Express, PostgreSQL), with the routes the website needs. This is the real one |
| `apps/api` | A small stand-in for it that needs no database, for working on the website |
| `packages/shared` | XP values and regions that the website and the backend both use |
| `scripts` | `export-to-team-repo.mjs` copies everything into a clone of the GitHub repository |
| `frontend` | The original theme and black hole designs. The website uses its own copy of them |
| `docs` | [Structure guide](docs/STRUCTURE.md), proposal, designs, reports, team deliveries |

To add a lab, lesson or case, follow the [structure guide](docs/STRUCTURE.md).

## Good places to start

| Page | What you see |
|---|---|
| `/battle` | **Red vs Blue.** One side steals data from a small company, the other side protects it. Against the computer, or against a friend with an invite link |
| `/engine` | **Engine room.** Sends real requests to the backend and draws their way through the load balancer, rate limiter, JWT check, Bloom filter, Redis and PostgreSQL. **Play the tour** explains it step by step, which is handy for a presentation |
| **Ctrl+K** on any page | **Quick search** for labs, pages, lessons, words and themes. It forgives typing mistakes and never shows the answer of a lab |

## Accounts

- The small local API saves to `apps/api/.data/auth.json`. Passwords are hashed and the file is never committed. This store is for development only: use a real database before going online.
- New accounts get a recovery code. It is the only way to reset a forgotten password, because the project sends no email.
- **Constellation** (`/experts`) shows security experts that an admin has checked, and their live calls. How checking works and how to make an admin: [backend guide](backend/README.md#constellation). The demo data adds 11 made-up experts to test with. They carry a "Sample" label and never the verified tick: [how to use or remove them](backend/README.md#sample-experts).
- The leaderboard only lists people who turn it on in their account. They can add a country and region there, which are never detected. To add regions for another country, edit `packages/shared/regions.json`.

## Using the real backend

You need PostgreSQL. On Windows, follow [WINDOWS-SETUP.md](WINDOWS-SETUP.md).

1. Run `npm run setup`. It asks for your PostgreSQL password, creates the database `vitv_db` with all tables and demo data, and writes `backend/server/.env`. It never deletes data, so you can run it again.
2. Run `npm run dev:backend`. It starts on http://localhost:3000.
   For three copies behind a load balancer run `npm run redis` and `npm run dev:balanced` instead. `npm run proof` checks JWT, Bloom filter, load balancer, Redis and rate limiter ([how it works](backend/README.md#load-balancer-and-redis)).
3. Run `npm run dev:web`. If you have an `apps/web/.env`, it must say `API_PROXY_TARGET=http://localhost:3000`.

Accounts made with the small local API do not move over. My networks, the daily mission, the token wallet, certificates, the Engine room and saved matches work only with this backend.

**Team rooms.** Two signed-in people can do one lab together or play Red vs Blue against each other, with chat and calls. They need this backend.
- On `localhost` everything works at once: open the site in two different browsers and sign in with two accounts.
- For two computers the site must run on **https**, because browsers allow the microphone and camera only there.
- For calls over the internet set `STUN_URLS` in `backend/server/.env`. Some networks also need a relay (`TURN_...`). The [backend guide](backend/README.md#team-rooms) explains both.

**Putting it on GitHub:** see [docs/team-delivery/MERGE.md](docs/team-delivery/MERGE.md).

## Ethics

- Every target uses an address or domain reserved for documentation or private networks. A test checks the addresses.
- Offensive rooms ask the learner to agree to the [ethics pledge](apps/web/src/features/ethics/EthicsPage.tsx) first.
- Labs teach the fix along with the flaw.
 npm run dev --workspace=@vacuum/web
npm notice run @vacuum/web@0.1.0 dev
npm notice run vite --host 0.0.0.0
 npm run dev --workspace=@vacuum/web
npm notice run @vacuum/web@0.1.0 dev
npm notice run vite --host 0.0.0.0
