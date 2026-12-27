# Vacuum in the Void: website

The learner's side of the cyber range: lessons, 25 hands-on labs with a guide for each, investigation cases, an attack simulator and Red vs Blue. Everything is simulated in the browser, so no real system is ever touched.

React 19 · TypeScript · Vite · React Router · plain CSS

## Run it

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev      # http://localhost:5173
```

Accounts, saved progress and the leaderboard need the backend on `http://localhost:3000`. For another address, copy `.env.example` to `.env` and change it there. Without the backend, visitors learn as guests and their progress stays in the browser.

| Command | What it does |
|---|---|
| `npm test` | Checks the content, the lab terminals and the helpers |
| `npm run typecheck` | Checks the TypeScript |
| `npm run build` | Makes the production files in `dist/` |
| `npm run rules` | Copies the Red vs Blue rules to the backend after a change |

## Where things are

Everything about one feature lives in one folder.

| Folder | What is inside |
|---|---|
| `src/app` | Page addresses, top bar and side menu |
| `src/features` | One folder per feature: `labs`, `learn`, `cases`, `simulator`, `battle`, `engine`, `search`, `auth`, `account`, `progress`, `leaderboard`, `networks`, `mission`, `wallet`, `certificates`, `reko`, `ethics` |
| `src/shared` | Used by several features: API calls, themes, the dragon, animations |
| `src/styles` | Colours of the 17 themes and basic elements |

## Backend routes it uses

| Route | For |
|---|---|
| `POST /api/auth/register`, `/login`, `/logout`, `/recover` | Sign in and password recovery |
| `GET`, `PATCH`, `DELETE /api/auth/me` | Account page |
| `POST /api/auth/password`, `/recovery-code` | Account page |
| `PUT /api/progress` | Saves finished labs, lessons and cases |
| `GET /api/leaderboard`, `/leaderboard/areas` | World, country and region ranking |
| `/api/networks`, `/devices`, `/connections`, `/services`, `/rules`, `/simulations` | My networks |
| `/api/missions/daily`, `/wallet`, `/courses` | Daily mission and token wallet |
| `/api/certificates`, `/verify` | Certificates and the public check |
| `/api/battles` | Saved Red vs Blue matches |
| `/api/engine` | Engine room |

XP values and regions are in the `@vacuum/shared` package (`shared/` in the team repository). The backend has its own copy in `server/services/labXp.json` and `regions.json`; change both together.
