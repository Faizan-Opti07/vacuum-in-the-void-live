# Structure guide

The rule: **everything about one feature lives in one folder.** To change the cases, open `features/cases`. Code moves to `shared` only when two features need it.

## The website: `apps/web/src`

```
app/          Page addresses (App.tsx), names and descriptions of all pages (pages.ts), top bar and side menu (AppLayout.tsx)
styles/       Colours of the 17 themes and basic elements
shared/       Used by several features: logo, API calls
  logo/       The logo (logo.ts), and the opening splash: vite.config.ts puts it into index.html, public/boot.js turns it on, splash.ts ends it
  theme/      Theme list, menu, switch effects and moving backgrounds (scenes/, with the realistic views in shaders/)
  pet/        Hun-Tiandi, the dragon that follows the pointer: dragon.ts moves him, drawDragon.ts draws him
              Mano, the kitten: kittenWalk.ts moves him, kittenPose.ts places his joints, kitten3d.ts paints him in 3D, hearts.ts lets his love hearts rise, burst and fall. petChoice.ts: one pet at a time
  network/    The table with devices and cables, drawn for the LAN lab and for My networks
  motion/     Shared animations: burst, count-up, line reveal, hash bar
features/
  dashboard/    Home page
  learn/        Lessons with moving diagrams and a quiz
  labs/         The 25 lab rooms (see below)
  simulator/    Attack simulator
  battle/       Red vs Blue, the match of attack against defence (see below)
  engine/       Engine room: trip.ts asks the server and works out the way, EngineDrawing.tsx draws it, EngineInside.tsx explains each part
  search/       Quick search (Ctrl+K): entries.ts lists what it finds, match.ts forgives typing mistakes
  cases/        Investigation cases
  progress/     XP, awards, streak, saving and syncing
  experts/      Constellation: verified experts, their live sessions, the expert desk and the admin check (see below)
  leaderboard/  Opt-in ranking for the world, a country or a region
  networks/     My networks: build one, set firewall rules, attack it (network.ts holds services, attacks and the example)
  team/         Team rooms: two people in one lab, chat, calls, reports and blocking (see below)
  mission/      Daily mission and its quiz (dailyQuiz.ts picks the questions)
  wallet/       Tokens and the course catalogue
  certificates/ Own certificates, and the public page that checks one
  reko/         REKo the raccoon: Reko.tsx walks and chats, topics.ts holds what he knows, answers.ts picks the reply
  auth/         Sign in, register, password recovery
  account/      Account settings
  ethics/       Pledge and responsible-use page
```

Import with `@/`, which means `apps/web/src`: `import { sha256 } from '@/shared/sha256'`.

### Inside `features/labs`

| Folder | What it holds |
|---|---|
| `catalog/labs.ts` | Title, category, XP, objectives and final question of each lab |
| `catalog/labTasks.ts` | The three hands-on tasks of each lab |
| `scenarios/` | The fake evidence: logs, files, network traffic |
| `workspaces/` | The visual tools: log viewer, firewall designer, code fixer |
| `terminal/` | The simulated terminal; `packs/` has the commands of each lab |
| `guide/` | The guides: `guides.ts` holds the text, `play.ts` solves the lab and gives the pictures, `tried.ts` decides when an answer opens, `useGuideNotes.ts` saves the notes with the progress |

A task finishes when a workspace or the terminal calls `emit('some:event')` and that text matches the task's `event`.

### Constellation: `features/experts`

| File | What it does |
|---|---|
| `ConstellationPage.tsx`, `constellation.ts` | The page with the sky of experts, sessions and profiles; where every star stands |
| `ExpertDeskPage.tsx` | Apply, see the result, plan sessions |
| `ReviewPage.tsx` | For admins: look at the proof and decide |
| `StagePage.tsx`, `stage.ts` | The live room, and the calls behind it (no page code, one connection per learner) |
| `experts.ts`, `useSessions.ts` | Types, the list of fields (the same as in `backend/server/validators/expertSchemas.js`), dates; the sessions, asked again now and then |

### Team rooms: `features/team`

| File | What it does |
|---|---|
| `session.ts` | The connection of one browser: the shared list of steps, sending, catching up after a lost connection |
| `connect.ts`, `TeamProvider.tsx` | Opens the connection and keeps the room of a lab page |
| `useShared.ts` | `useSharedActions` and `useSharedReducer`: what a lab uses to be shared |
| `call.ts`, `safetyCode.ts`, `TeamCall.tsx` | The call, the code both people compare, and the buttons |
| `TeamPanel.tsx`, `JoinTeamPage.tsx`, `BlockedPeople.tsx` | The box beside a lab, the page of an invite link, the list on the account page |

A lab is shared by sending **actions**, not pictures or text on the screen. The server puts the actions of both people in one order, and each browser works out the result itself. So a shared lab needs:
1. A function that gives the same result for the same actions: no random numbers and no clock in it. Examples: `scenarios/dmz.ts`, `terminal/linux.ts`.
2. A `read...` function that checks every action and returns `null` for a wrong one, because it comes from somebody else's browser.
3. Its workspace name in `sharedScreens` in `LabRoomPage.tsx`.

Every terminal is shared already. The visual tools of the web, SOC, forensics, cloud, malware, phishing, cryptography and secure coding labs are not: each person has a copy there, and finished tasks count for both.

### Red vs Blue: `features/battle`

| File | What it does |
|---|---|
| `rules.ts` | All rules: the map, which moves are possible, what a round does. No randomness, so a match can be played again from its moves |
| `duel.ts` | A match between two people: lock a move, open it, judge the round |
| `computer.ts` | The computer player. It plays many short matches in its head and picks what works best |
| `words.ts` | Every sentence about a move, and its number at MITRE ATT&CK |
| `Board.tsx`, `BattleMap.tsx`, `MovePicker.tsx`, `Result.tsx` | What you see |
| `Solo.tsx`, `DuelRoom.tsx` | A match against the computer, and one in a team room |

After changing `rules.ts` or `duel.ts`, run `npm run rules` in `apps/web`. It writes the copies for the backend, `backend/server/services/battle/*.js`.

## The backend: `backend/server`

The team's own code, described in its [README](../backend/README.md). The website uses the files `accountController`, `authController`, `progressController` and `progressModel`, for My networks the controllers of networks, devices, connections, services, firewall, score and simulations, and for the mission, wallet and certificate pages `missionController`, `walletController` and `certificateController`. After changing `packages/shared/xp.json` or `regions.json`, copy them to `backend/server/services/labXp.json` and `regions.json`.

## The small local API: `apps/api/src`

Answers the account, progress and leaderboard routes without a database. It has no networks, wallet, missions, certificates, Engine room or saved matches; those pages then say that they are not available.

```
server.ts            Starts the server
app.ts               Routes and security settings
features/auth/       Accounts, passwords, recovery codes
features/progress/   Saved progress and the leaderboard
lib/                 Settings, storage and small helpers
```

XP is worked out on the server from `packages/shared/xp.json`, so a changed browser cannot send its own total. It can still claim tasks it did not do, so do not use the leaderboard for grades.

## Calling the server from a page

Read data with `useServerData('/path', token)` from `shared/useServerData.ts` and show `DataNotice` until it is ready; it covers loading, errors and servers without the route. `SignInFirst` is for visitors without an account. Both are in `features/auth/AccountNotice.tsx`.

Lab XP (`lab_progress`) and mission XP (`lifetime_xp`) are separate on purpose. Lab XP must never unlock tokens or tiers. The only thing lab progress earns is the course certificate (`courseCertificate.js`), which says that the course was completed online, not that an exam was passed.

The backend answers 200 requests in 15 minutes from one address. `NetworkPage` therefore changes its own copy after each saved change and does not load the network again. Keep it that way, and set `API_RATE_LIMIT` when a class shares one connection.

## Adding content

**A lab**
1. Add it to `catalog/labs.ts`, and its three tasks to `catalog/labTasks.ts`.
2. Add the same XP value to `packages/shared/xp.json`.
   A **live lab** (`TargetWorkspace.tsx`, `FirewallWorkspace.tsx`) is a board on top of a terminal. Both use one machine from `terminal/packs/`: every button on the board types a command, so a click, a typed command and a teammate's action are the same thing. Add its workspace name to `sharedScreens` in `LabRoomPage.tsx`.
3. Draw its card picture in `LabArt.tsx`. Real photos are listed in `labs/photos.ts` with their licence, and shown with credit on the ethics page. Use only CC0 or public domain photos, as WebP under 120 KB in `public/photos`. The colours and motions are explained at the top of the file. A new track also needs a group in `labOrder.ts`.
4. Reuse a workspace, or add one in `workspaces/` and connect it in `LabRoomPage.tsx`.
5. If it has a terminal, add its solution to `apps/web/test/terminals.test.ts`.
6. Write its guide in `labs/guide/guides.ts`, then run `npm run guides -- <slug>` in `apps/web`. That makes the PDF in `public/guides` and needs Chrome. Do this again after every change to a guide or its lab. The PDF pages are in `apps/web/scripts/guides`: `GuideSheet.tsx` and `sheet.css` for the look, `pdfFields.ts` for the notes, ticks and covers.

**A theme:** add it to the list in `shared/theme/theme.ts` and its colours to `styles/themes.css`. For a moving background, add a file in `shared/theme/scenes/` and connect it in `engine.ts`. The realistic views are drawn on the graphics card by `shaders/`; `shaders/layer.ts` lowers their detail on slow computers. A theme can also reuse a scene in its own two colours, as Crimson and Green do. The original designs are in the `frontend` folder.

**An answer for REKo:** add the words and the text to `features/reko/topics.ts`.

**Regions of a country:** add them to `packages/shared/regions.json`. The website and the API both read that file.

**A page:** add its route to `app/App.tsx` and its name, icon and description to `app/pages.ts`. The menus, the browser tab and the quick search read them there.

**A lesson:** add it to `features/learn/lessons.ts` and `xp.json`.

**A case:** add it to `features/cases/cases.ts` and `xp.json`.

Then run `npm test`. It fails if XP values differ, a lab has no picture, an answer is not accepted, or a terminal lab cannot be finished.

## Rules for content

- Use only reserved targets: `10.x`, `192.168.x`, `192.0.2.x`, `198.51.100.x`, `203.0.113.x`, and names ending in `.example`, `.test` or `.local`.
- Never include working malware or a real person's data.
- Every offensive task must also explain the defence.
- Animations should show something: a packet moving, a task finishing. Turn them off for people who prefer reduced motion.
