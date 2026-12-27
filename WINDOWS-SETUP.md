# Run this project on Windows

You need about 10 minutes the first time.

## 1. Install

- **Node.js** 22.12 or newer: https://nodejs.org (choose LTS)
- **PostgreSQL** 16 or newer: https://www.postgresql.org/download/windows/ . The installer also brings pgAdmin 4. Remember the password you choose there. pgAdmin alone is not enough.

## 2. Set up (only the first time)

Unzip the project and open the folder in VS Code. Choose **Terminal > New Terminal** and type:

```
npm install
npm run setup
```

`npm run setup` asks for your PostgreSQL password. Nothing appears while you type; press Enter at the end. It creates the database `vitv_db`, all 18 tables and some demo data.

## 3. Start (every time)

Type this in the first terminal, and leave it open:

```
npm run dev:backend
```

Open a second terminal with the **+** button and type:

```
npm run dev:web
```

Now open http://localhost:5173 in Chrome or Edge.

## 4. Redis and the load balancer (optional)

The website works without this step. JWT, the Bloom filter and the rate limiter are always on.

1. Install **Docker Desktop** from https://www.docker.com/products/docker-desktop/ and start it. Then type `npm run redis`. The first time it downloads Redis (about 16 MB).
2. Stop the backend with **Ctrl+C** and type this instead of `npm run dev:backend`:

```
npm run dev:balanced
```

It starts three copies of the backend and a load balancer in front of them.

3. Sign in on the website and open **Engine room** in the menu under your picture, or http://localhost:5173/engine. It shows every request going through these parts. **Play the tour** explains them one by one.
4. In another terminal, `npm run proof` checks all five parts and prints PASS or FAIL. It works with `npm run dev:backend` too. Afterwards sign-in is blocked for up to a minute on your computer: that is the rate limiter.

## 5. See the data in pgAdmin

1. Open pgAdmin and go to **Servers > PostgreSQL > Databases > vitv_db > Schemas > public > Tables**.
2. Not there? Right-click **Databases** and choose **Refresh**.
3. Right-click a table, for example `users`, and choose **View/Edit Data > All Rows**.

Create an account on the website, press the refresh button in pgAdmin, and you see it in `users`. A finished match of Red vs Blue appears in `battles`.

Did you use an older version of this project? Run `npm run db:init --prefix backend/server` once. It adds the new tables and keeps your data.

## If something does not work

| What you see | What to do |
|---|---|
| `running scripts is disabled on this system` | Use a Command Prompt: the arrow next to **+** in the terminal, then **Command Prompt** |
| `That password is not right` | Use the password from the PostgreSQL installation, and run `npm run setup` again |
| `PostgreSQL does not answer` | Open **Services** in Windows and start `postgresql-x64-...` |
| PostgreSQL uses another port, such as 5433 | In a Command Prompt: `set PGPORT=5433`, then `npm run setup` |
| `EADDRINUSE` | The program is already running in another terminal. Close that one first |

Everybody gets their own database on their own computer. Accounts from one computer do not appear on another.
