# Blocks

Gym and run tracker for a 2027 race season with a "Dorito" (V-taper) lifting block: three lifting days back to back (push, legs & abs, pull) and three runs (a short easy run, a midweek long run and a short hard run) with target times that get faster each week built week by week toward Santa Cruz Westside Half, Wicked Wine Run 5K, Yosemite Half, Bay to Breakers 12K, Ventura (half or full marathon) and Spartan Trail Half, with lighter leg days around races and a recovery checklist.

- Today: a week of day blocks that fill as you log, weight/protein/legs check-ins, then the day's session: exercise cards with every set next to last time's, -/+ for weight and reps, warm-up and superset sets, stalled-lift suggestions, a focus screen that runs the whole workout (rest timer plus the next set), weights that follow your "reps left in the tank" answers, a big run screen for run/walk and intervals with pause, spoken cues and a touch lock, race mode with goal times at each checkpoint and gel reminders (race days and the 5K test), run logging with pace, and a recovery checklist
- Week: what is planned or logged each day, weekly totals against the same days last week, tap two days to swap them, time off that moves what fits and eases you back in, a week recap, a month calendar and a season map of every race with a race plan for each
- Progress: a six-number summary, then one line per section that opens when you tap it: readiness for the next key race (long runs and easy pace against the plan, finish estimate), weekly running distance, a muscle map with sets per muscle against your plan, lift records with trends and recent sessions, two weeks of protein, and miles on each pair of shoes
- Setup: edit the program (follow the race plan or set your own runs), move, skip or add races and set goal times, units, rest timer and alerts, appearance, cloud sync and backup

Open it on your phone at https://saivamsivarma.github.io/80-day-block/ and use Add to Home Screen. It works offline after the first visit.

Blocks reminds you to save a backup when the last one is more than two weeks old. Data stays in your browser unless you turn on Cloud sync (Setup → Cloud sync), which stores it in your own free Supabase project. With sync on, Setup → Rest timer can also reach you while the phone is locked: when a rest ends, and for every jog/walk change, interval recovery, halfway point and planned finish on a run, and every checkpoint and gel in a race. Alerts are encrypted on your phone and sent by that same project, using a script you copy from Setup and run once (run it again when Setup says it has been updated).

`tests/` holds checks for whoever changes the app. They are not needed to run it; see [tests/README.md](tests/README.md).
