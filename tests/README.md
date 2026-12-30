# Tests

They open `index.html` in a phone-sized Chrome with a fake clock and made-up training data, tap through it and check the result. They never touch your real log, your phone or Supabase.

```
cd tests
npm install
npx playwright install chromium
node run.js
```

`node run.js pause shoes` runs only the tests with those words in their name. Set `CHROME=/path/to/chrome` to use a browser you already have.

| File | Covers |
| --- | --- |
| `lifts.test.js` | adding lifts, reps and suggested weights, unfinished workouts |
| `runs.test.js` | pause, race mode, pain check, shoes |
| `plan.test.js` | swapping days, time off, week comparison, month view |
| `races.test.js` | your own runs, moving, skipping and adding races, goal times, every day of the season |
| `home.test.js` | the dashboard: samples and empty states, readiness, goals, supplements, calendar, run files, the set-up steps, four screen sizes |
| `health-fn.test.js` | the Supabase function against a pretend Google, WHOOP, Oura, Apple Health and database |
| `progress.test.js` | folding sections, weeks to goal, long-run count, lift history, the alert switch, suggested sets |
| `data.test.js` | saving, restoring, erasing, damaged data, protein |
| `layout.test.js` | small screens, the keyboard |
| `offline.test.js` | opening without a connection, picking up a new version |

Not covered: push alerts with the phone locked. Those need a Supabase project and a real phone; use Setup → Rest timer → Send a test alert.

When you change the app, raise the number in `CACHE` at the top of `sw.js` so phones pick up the new version, and run the tests before pushing.
