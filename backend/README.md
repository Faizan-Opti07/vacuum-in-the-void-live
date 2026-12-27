# Vacuum in the Void

**Learn Security Dynamically & Swiftly.** A browser-native cyber range: students build a virtual network, set firewall rules and CVEs on its devices, simulate multi-hop attacks, and earn XP, tokens and cryptographically signed certificates.

> Course project for **CS-301L Full Stack Web Development Lab**, Air University Islamabad, Fall 2026 (5th semester).
> **Safe by design:** it is a pure software simulation. No real packets are sent, no real exploits run, and no real machines are scanned.

This repository holds two parts:

- **`server/`**: REST API (Node.js + Express), PostgreSQL 16 database, Redis, and an Nginx load-balancer setup. This page describes it.
- **`frontend/`**: the website (React + TypeScript). See [frontend/README.md](frontend/README.md).

To run both, start the server as described under *Getting started*. Then, in a second terminal, run `npm install` and `npm run dev` in `frontend/` and open http://localhost:5173.

---

## Team

| Roll no. | Name | Main areas |
|---|---|---|
| 241941 | Muhammad Faizan Arif | Database schema, networks and devices, graph engine (BFS/Dijkstra), Redis cache, simulations and What-If, Nginx and cluster scripts, seed data |
| 243519 | Munawar Abbas | Middleware, connections and services, CVE catalog and attack scenarios, token wallet, daily missions, Bloom filter, Redis rate-limit store, Postman collection |
| 241806 | Abdullah Hayat | Authentication, firewall rules and evaluator, security scorer and recommender, certificates and public verification, documentation |

Work was planned and tracked as Jira tickets `VITV-1` to `VITV-16`. Each task was delivered on its own Git branch (`feature/VITV-n-...`) and merged through a pull request.

## Features

| Area | What it does |
|---|---|
| **Topology builder** | Networks, devices (PC, router, firewall, server, database), duplex links, listening ports, service versions and CVEs |
| **Stateful firewall** | Ordered 5-tuple rules, first-match, default-deny, reordering, shadowed-rule warnings, standalone packet tester |
| **3-stage attack model** | Stage 1 reachability (BFS/Dijkstra, firewalls on every hop) → Stage 2 version applicability → Stage 3 exploit preconditions. A device is `COMPROMISED` only if all three pass |
| **Attacks** | Port scan, brute force, exploit, lateral movement (Strategy pattern); CVE catalog with affected versions and requirements (for example Log4Shell needs egress) |
| **Scoring** | Balanced 0-100 score: penalises exposed vulnerabilities **and** firewalls so strict that legitimate HTTP/HTTPS/DNS traffic is dropped; prescriptive recommendations |
| **Simulations** | Saved runs, step-by-step timeline, history with pagination, device state machine, **What-If** comparison (virtual changes, nothing is saved) |
| **Gamification** | Dual currency: lifetime XP and spendable tokens (append-only ledger, no double-spend), 20-module catalog, daily mission with streak, quiz cooldown |
| **Certificates** | RSA-2048 signature over a SHA-256 hash, public verification endpoint (VALID / REVOKED / TAMPERED), QR code, revocation |
| **Scalability** | Several server copies behind Nginx; JWT login (one primary-key lookup per request, so sessions can be ended); Redis shares the rate limiter, Bloom filter and cooldowns |

## Tech stack

Node.js 20+ and Express 5 · PostgreSQL 16 (`pg`) · Redis (`redis`) · JWT + bcrypt · zod validation · helmet, cors, express-rate-limit · Nginx.

## Architecture

```
                         ┌───────────────┐
 Client / Postman ─────► │ Nginx :8080   │   round robin, passive health checks
                         └──────┬────────┘
              ┌─────────────────┼─────────────────┐
              ▼                 ▼                 ▼
        Node :3001        Node :3002        Node :3003     (npm run cluster)
              └──────────┬──────┴──────────┬──────┘
                         ▼                 ▼
                 PostgreSQL 16          Redis
          (users, networks, devices,   (rate-limit counters, Bloom filter bitmap,
           simulations, ledger, certs)  quiz cooldown, cached simulation results)
```

Inside each server: `routes → controllers → services / models → engine`. The `engine/` folder is pure logic (graph, firewall, attacks, scoring) with no database or HTTP code, so it is easy to test.

## Project structure

```
server/
├── app.js, server.js          Express app and start-up
├── config/db.js               PostgreSQL pool
├── db/                        schema.sql, init.js, seed.js
├── engine/                    graphEngine, firewallEvaluator, attackScenarios, cveCatalog, scorer, recommender
├── services/                  cache (Redis), bloomFilter, wallet, missions, simulations, whatIf, certificates, rate-limit store
├── live/                      team rooms: rooms, message checks, speed limits, call set-up, the referee of Red vs Blue
├── controllers/  routes/  models/  validators/  middleware/  utils/
├── scripts/                   cluster (several copies), balancer (load balancer), proof (checks that all of it works)
├── deploy/nginx.conf          load balancer config
└── postman/                   ready-made API collection (62 requests with tests)
```

## Getting started

**Prerequisites:** Node.js 20+, Git, PostgreSQL 16. Redis is optional (see below).

```bash
git clone <repo-url>
cd vacuum-in-the-void/server
npm install
copy .env.example .env        # Mac/Linux: cp .env.example .env   then edit .env
```

**The short way:** `npm run db:setup` asks for your PostgreSQL password and does steps 1 to 3 below, except starting the server. It is safe to run again.

1. Create an empty database named `vitv_db` (pgAdmin → Create → Database).
2. Open `.env` and set `DATABASE_URL` (your Postgres password) and `JWT_SECRET` (any long random text).
3. Create the tables, add demo data, start the server:

```bash
npm run db:init     # creates / updates all 18 tables (safe to re-run, keeps your data)
npm run db:seed     # demo accounts + the NovaTech network + 3 saved simulations (optional)
npm run dev         # http://localhost:3000
```

Check `http://localhost:3000/api/health`. It should report `"database":"connected"`.

### Demo accounts (after `npm run db:seed`)

| Role | Email | Password |
|---|---|---|
| student | `student@vitv.test` | `Demo@12345` |
| instructor | `instructor@vitv.test` | `Demo@12345` |
| admin | `admin@vitv.test` | `Demo@12345` |

The student already owns the *NovaTech (demo)* network (security score 86) with 3 saved simulations, so it is eligible for a certificate right away. These accounts are for demos only; never seed them on a public server.

### Environment variables (`server/.env`)

| Variable | Meaning |
|---|---|
| `PORT` | Server port (default 3000) |
| `DATABASE_URL` | `postgresql://postgres:YOUR_PASSWORD@localhost:5432/vitv_db` |
| `JWT_SECRET` | Secret used to sign login tokens |
| `JWT_EXPIRES_IN` | Token lifetime (default `24h`) |
| `REDIS_URL` | Optional. `redis://localhost:6379` or an Upstash `rediss://...` URL. Empty = in-memory fallback |
| `PUBLIC_BASE_URL` | Base address printed in certificate QR codes |
| `WEBSITE_URL` | Address of the website (default `http://localhost:5173`). The QR code on a certificate opens its page there. To scan it with a phone, use an address the phone can reach, such as `http://192.168.1.20:5173` |
| `API_RATE_LIMIT` | Optional. Requests per 15 minutes from one address (default 200). Raise it when a class shares one connection |
| `LIVE_ORIGINS` | Optional. More website addresses that may open team rooms, separated by commas |
| `STUN_URLS`, `TURN_...`, `CLOUDFLARE_TURN_...` | Optional. For calls over the internet, see [Team rooms](#team-rooms) |

Real secrets go only in `.env`, which is git-ignored. Never put them in `.env.example`.

### npm scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start with auto-restart |
| `npm start` | Start normally |
| `npm run db:setup` | First setup: create the database, write `.env`, add tables and demo data (keeps data) |
| `npm run db:init` | Create or update tables (keeps data) |
| `npm run db:reset` | **Delete everything** and recreate the tables |
| `npm run db:seed` | Demo data (`-- --force` recreates it) |
| `npm test` | Check the account, progress and leaderboard routes (needs the database) |
| `npm run cluster` | Start 3 server copies and the load balancer |
| `npm run proof` | Check JWT, Bloom filter, load balancer, Redis and rate limiter on the running server |

## Load balancer and Redis

From the main project folder:

```bash
npm run redis           # Redis in Docker. Skip it without Docker: everything still works, but each copy counts for itself
npm run dev:balanced    # three copies of the server and a load balancer in front of them
npm run proof           # second terminal: checks JWT, Bloom filter, load balancer, Redis and rate limiter on the running server
```

`npm run dev:balanced` takes the place of `npm run dev:backend`. The balancer (`scripts/balancer.js`) listens on `PORT`, so the website needs no change; the copies use the three ports after it. Requests go round, a copy that stops is skipped for 10 seconds and started again, and team rooms always reach the first copy.

The response header **`X-Served-By`** shows which copy answered.

**See it at work:** the page `/engine` on the website sends requests to `GET /api/engine/trip` and draws what the server measured at each step. `services/copies.js` knows which copies are running. The page can also switch a copy off as if it had crashed. That needs a signed-in person and `npm run dev:balanced`, and is refused when `NODE_ENV=production`.

**With Nginx** (for a real server) the config is `deploy/nginx.conf`. To try it with Docker, stop the other servers and run:

```bash
npm run cluster --prefix backend/server -- 3 --no-balancer          # copies on 3001, 3002, 3003
docker compose -f backend/docker-compose.yml --profile nginx up -d  # Nginx on http://localhost:8080
npm run proof -- http://localhost:8080
```

Without Docker on Windows: download the zip from nginx.org, extract it to `C:\nginx`, copy `server/deploy/nginx.conf` over `C:\nginx\conf\nginx.conf`, then run `start nginx` in that folder. Stop with `nginx -s stop`.

**Why Redis is used here (and where it is not):**
- Rate-limit counters live in Redis, so the limit is **shared** by all copies. Tested: with Redis the 9th bad login is blocked (429); without it, 12 attempts all passed because each copy counted alone.
- The Bloom filter is a Redis bitmap, so every copy knows about users registered on another copy.
- Messages between the copies (`services/bus.js`; on one computer they also work without Redis): when somebody changes their password on one copy, their open team room on another copy closes at once.
- The quiz cooldown is shared. Deterministic simulation results are cached by a hash of the whole topology (identical network + attack = identical result).
- We **do not** cache plain database reads: network data changes on almost every edit, so a read cache would add stale-data risk for no real speed gain (an attack run takes a few milliseconds).

Free hosted Redis: upstash.com (use the `rediss://` URL). Local alternatives: Memurai or Docker. If Redis is unreachable the server still starts and uses memory (`/api/health` shows `"cache":"memory"`).

## Team rooms

Two people do one website lab together, with chat and calls. The code is in `live/` and uses Socket.IO.

- **Rooms** live in the memory of one server copy. They close when both people have left, 10 minutes after the last connection is lost, or after 4 hours. A restart of the server closes them too. `deploy/nginx.conf` therefore sends `/api/live` always to the same copy.
- **Getting in:** the host makes an invite link with a random code. It works for one person and for 30 minutes. Both people must be signed in.
- **Checks:** the server checks the website's address, the login token, the shape, size and speed of every message, and sets the sender itself. A new password or a deleted account ends open connections.
- **Chat** is kept in memory only and is gone when the room closes. It is encrypted on the way (with https), but the server can read it. Only a report saves something: the last 30 messages, which an admin reads with `GET /api/reports`.
- **Calls** go directly from browser to browser (WebRTC) and are always encrypted. The server only passes on the set-up messages. Both people see a number to compare; if it is the same, nobody sits in between. Nothing is recorded.

**Calls over the internet** need two things:
1. The website on **https**.
2. `STUN_URLS`, so that the two browsers find each other. On strict networks this is not enough: they need a relay (TURN), either your own coturn (`TURN_URLS`, `TURN_SECRET`) or Cloudflare (`CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_TOKEN`). With a relay, all calls go through it, so the two people cannot see each other's internet address. `CALL_HIDE_ADDRESS=false` turns that off and uses the relay only when needed.

## Red vs Blue

A match of ten rounds on the website page `/battle`. Red tries to take 15 GB out of a small simulated company, Blue protects it. Against a friend it runs in a team room.

- **Nobody can peek.** Both sides choose at the same time. Each browser first sends only a SHA-256 hash of its move and a random number. The move itself follows when both hashes are there. A move that does not fit its hash counts as waiting.
- **The server is the referee** (`live/battles.js`). It plays every step with the same rules as the browsers, so nobody can claim a wrong result. Whoever leaves a running match loses it.
- **The rules** are written once, in `apps/web/src/features/battle/rules.ts` and `duel.ts`. `npm run rules --workspace=@vacuum/web` turns them into `services/battle/*.js`. Do not edit those copies; a website test fails when they are old.
- **Saved** in `battles`: who played, who won, and every move, so a match can be watched again. A match against the computer is played again on the server before it is saved. Matches give no XP and no tokens, because the browser plays the computer's side.

## Constellation

Verified security experts, and live calls with a small group of learners. Routes in `expertController`, live part in `live/stages.js` (rules) and `live/stageActions.js` (connections).

- **Verified means checked.** A person applies and gets a code (`VITV-…`). They put it on their public profile page, for example LinkedIn. An admin opens that page, looks for the code, compares the details and decides on `/experts/review`. Nobody else can give the badge, and admins cannot check themselves. A new name, job, company, number of years or profile link needs a new check.
- **Making an admin:** there is no page for it. Run `UPDATE users SET role = 'admin' WHERE email = '…';` in pgAdmin, then sign in again.
- **Sessions:** up to 12 seats. The expert can start 15 minutes early and has 5 minutes to come back after a lost connection. A session closes at the latest 30 minutes after its planned length.
- **Sound and picture** go from the expert's browser directly to every learner (WebRTC, always encrypted, not recorded). The server only sets the calls up. The expert's browser sends the picture once for each learner, so many learners need a good upload; the quality goes down by itself. For large groups you would need a media server.
- **Learners** are silent. They raise a hand, the expert gives the word, and the learner turns the microphone on. That voice goes to the expert's browser, which passes it on.
- **Questions** are in memory only and gone after the session. A report saves the last 30 for an admin (`GET /api/reports`).
- For calls between different networks the same rules as for team rooms apply: https, `STUN_URLS` and often a relay.

### Sample experts

`db/sampleExperts.js` holds 11 made-up experts with skills, profiles and 10 planned sessions: one is full, one has a single seat left, one expert has nothing planned, and one person still waits for the admin check. Nobody is a real person, the companies are called "Example …", and the website shows "Sample" instead of the tick (`experts.is_sample`).

```bash
npm run experts              # in the main folder: adds them, and plans new sessions when the old ones are over
npm run experts -- --remove  # before real people use the site
```

- **As an expert:** sign in as `sample_sana@experts.vitv.test` with the password of the demo accounts, open Experts and start the session. As the student account, in another browser, you can enter it.
- **As an admin:** sign in as the demo admin and open `/experts/review`. Lena Harkvist is waiting.
- They have a public password, so the script refuses to run with `NODE_ENV=production`.

## API overview

All routes are under `/api`. Everything except those marked *public* needs `Authorization: Bearer <token>`. Full examples are in the Postman collection.

| Group | Endpoints |
|---|---|
| Auth | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` · `GET /auth/check-availability` *(public, Bloom filter)* |
| Account | `PATCH /auth/me` (leaderboard choice, country, region) · `DELETE /auth/me` · `POST /auth/password` · `POST /auth/recovery-code` · `POST /auth/recover` · `POST /auth/logout` |
| Website labs | `PUT /progress` (merges what the device has with what is stored) · `GET /leaderboard`, optionally `?country=PK&region=PK-PB` *(public, opt-in only)* · `GET /leaderboard/areas` *(public)* |
| Team rooms | Live connection on `/api/live` (see [Team rooms](#team-rooms)) · `GET /blocks` · `DELETE /blocks/:userId` · `GET /reports` *(admin)* |
| Red vs Blue | `GET /battles` (own matches) · `POST /battles` (a match against the computer; matches between two people are saved by the server itself) |
| Engine room | `GET /engine/status` · `GET /engine/token` · `GET /engine/trip?name=` *(public, own request limit)* · `POST /engine/stop-copy` *(signed in, not in production)* |
| Constellation | `GET /experts` · `GET /experts/sessions` *(both public)* · `GET/PUT/DELETE /experts/me` · `POST /experts/sessions` *(verified experts)* · `DELETE /experts/sessions/:id` · `PUT/DELETE /experts/sessions/:id/seat` · `GET /experts/requests` · `POST /experts/:id/review/:version` *(admin)* |
| Networks | `POST/GET /networks` · `GET/PUT/DELETE /networks/:id` · `GET /networks/:id/topology` |
| Devices | `POST/GET /networks/:id/devices` · `GET/PUT/DELETE /devices/:id` |
| Links | `POST/GET /networks/:id/connections` · `PUT/DELETE /connections/:id` |
| Ports / CVEs | `POST/GET /devices/:id/services` · `PUT/DELETE /services/:id` |
| Firewall | `POST/GET /devices/:id/rules` · `PUT /devices/:id/rules/reorder` · `POST /devices/:id/rules/test` · `PUT/DELETE /rules/:id` |
| Analysis | `GET /networks/:id/paths` · `POST /networks/:id/reachability` · `POST /networks/:id/attacks/dry-run` · `POST /networks/:id/security-score` · `GET /networks/:id/recommendations` |
| Simulations | `POST /networks/:id/simulations` · `GET /simulations` · `GET/DELETE /simulations/:id` · `POST /simulations/:id/what-if` · `POST /networks/:id/reset-devices` |
| Wallet | `GET /wallet` · `GET /courses` · `GET /courses/:module` · `POST /courses/:module/unlock` |
| Missions | `GET /missions/daily` · `POST /missions/daily/tasks/:task/complete` |
| Certificates | `GET /certificates/eligibility` · `POST/GET /certificates` · `POST /certificates/course` *(whole website course finished; body `name`)* · `POST /certificates/:id/revoke` *(instructor/admin)* · `GET /certificates/:id/qr.png` and `qr.svg` *(public; the SVG opens the website)* · `GET /verify/:id` *(public)* · `GET /verify/public-key` *(public)* |
| Health | `GET /health` *(public)* |

### Postman

Import `server/postman/VITV.postman_collection.json`, start the server, and run the collection (Runner → Run). It registers a fresh user, builds the NovaTech network, runs attacks, simulations, missions and certificates, and **saves every id automatically**. 62 requests and 94 test assertions, all passing on the verified build.

## Security

- Passwords hashed with **bcrypt** (work factor 12); login tokens are **JWT** (HS256, 24 h).
- All input validated with **zod**; all SQL uses **parameterised queries**; **helmet** headers.
- **Rate limiting**: 200 requests / 15 min per IP, and 10 login/register attempts per minute.
- Every resource is checked for **ownership**: other users' data returns 404.
- Token purchases run in a transaction that locks the user row, so tokens cannot be double-spent.
- Certificates: canonical JSON → SHA-256 → **RSA-2048** signature. The public verification page recomputes the hash, verifies the signature with the public key and checks revocation, so edited or revoked certificates are detected. Keys are generated into `server/keys/` (git-ignored). **Do not delete that folder**, or old certificates can no longer be verified.

## How the simulation works

1. **Reachability.** Only routers and firewalls forward traffic; PCs, servers and databases are end hosts. The cheapest route is tried first (Dijkstra, or BFS for fewest hops), then every alternative loop-free route, because an attacker will use a backdoor. Every firewall on a route applies its rules with first-match, default-deny.
2. **Applicability.** The target must run a vulnerable service whose version is affected by the CVE (catalog lookup).
3. **Preconditions.** For example Log4Shell needs the server to call back out (egress), and some exploits need valid credentials.
4. **Outcome:** `BLOCKED`, `REACHABLE_BUT_SECURE`, `EXPLOIT_FAILED` or `COMPROMISED`, with a timeline of every hop. Device states follow `SECURE → PROBED / BLOCKED → COMPROMISED → PIVOT` and are reset with the remediation endpoint.

## Testing

- 62-request, 94-assertion Postman collection (run with Postman or `newman`).
- During development each day's features were checked with automated end-to-end tests against a real PostgreSQL and Redis, covering ownership, validation, firewall logic, attack stages, ledger concurrency, certificate tampering, load balancing, shared rate limiting and failover.

## Scope and honest limits

Implemented in this backend phase: everything listed above. Quiz scoring is trusted from the client until quiz content exists.

The schema has **18 tables**: 10 from the design document plus `daily_progress` (daily mission tracking), `lab_progress` (website labs), `user_blocks` and `team_reports` (team rooms), `experts`, `expert_sessions` and `session_seats` (Constellation), `battles` (Red vs Blue), and a few added columns (`simulations.attack_params`, `simulations.security_score`, `users.last_mission_date`, `users.recovery_hash`, `users.show_on_leaderboard`, `users.token_version`, `users.country`, `users.region`).
