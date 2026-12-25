<div align="center">

# Smart Mess

**Hostels waste food because the kitchen has to guess who's coming. Smart Mess asks.**

</div>

Students say whether they're eating each meal. When answers close, the kitchen sees how many people to cook for and how many kilos of each dish that means. Staff record what was served and wasted, and the forecast learns from it.

## What it does

**Students**

- Answer for any meal in the next seven days, change their mind until the deadline, or skip a whole day at once
- See the menu, serving times and how long is left to answer
- See how often they answer and roughly how much food their skips saved

**Mess staff**

- Live counts per meal: eating, skipping, no answer yet
- A cooking plan: expected headcount, and kilos per dish from the portion sizes in the menu
- Record people served, plate waste, leftovers and kitchen scraps
- Charts of waste per day and of forecast against actual headcount
- Weekly menu, serving times, answer deadlines, student accounts and staff access

## Try it with demo data

Needs Node.js 20.12 or newer.

```bash
git clone https://github.com/Elmozoop/MessOs.git
cd MessOs
npm install
npm run demo:seed
npm run demo
```

Open http://localhost:5173. The seed command prints a staff login and a student login. The demo hostel, its 120 students and its four weeks of history are invented, and they live in their own file, `data/demo.db`.

## Run it for a real mess

```bash
npm install
npm run build
npm start
```

1. Open http://localhost:3000 and enter the setup code printed in the terminal. This creates the first staff account.
2. Fill in **Weekly menu**. There's a sample week to start from.
3. Check serving times and deadlines in **Settings**.
4. Share the join code from **Settings** so students can create accounts.

Phones on the same Wi-Fi can use the network address printed at startup. To open it to the internet, put it behind HTTPS.

| Variable              | Default             | Purpose                                                       |
| :-------------------- | :------------------ | :------------------------------------------------------------ |
| `PORT`                | `3000`              | Port for `npm start`                                          |
| `DATABASE_URL`        | `file:data/mess.db` | SQLite file, or a hosted libSQL database such as `libsql://…` |
| `DATABASE_AUTH_TOKEN` |                     | Token for a hosted database                                   |
| `SETUP_CODE`          | generated           | Set your own first-run code instead of reading the log        |

Everything is stored in `data/mess.db`. Stop the server and copy the `data` folder to back it up.

## How the forecast works

It's arithmetic, not a trained model:

> expected = students who said yes + (students who didn't answer × the share of them who usually turn up)

That share comes from recorded headcounts of the same meal over the past eight weeks. Weekdays are compared with weekdays and weekends with weekends once there are three of them. Until three such meals are recorded, it assumes everyone who hasn't answered will come, so the kitchen never runs short because of missing data. The Kitchen page always states what a number is based on, and Insights shows how far off it has been.

## Development

```bash
npm run dev        # app and API on http://localhost:5173
npm run typecheck
npm run lint
npm test           # server rules and components
npm run test:e2e   # builds the app and runs the full flow in a browser
```

The browser test needs `npx playwright install chromium` once, or set `PW_CHANNEL=chrome` to use the Chrome you have.

```
server/          API (Hono), database (SQLite through libSQL), forecast, demo data
src/types/api.ts The contract shared by the server and the app
src/pages/       Student, staff and login screens (React, Tailwind CSS, Recharts)
e2e/             Browser test
```

## Not built yet

- One-off menu changes for a single date, such as a festival dinner
- Reminders before answers close
- Counting people served by QR code instead of by hand
- Password reset by email. Staff can reset a password from **People**.

## License

MIT
