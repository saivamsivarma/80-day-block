# Connect your wearables

Blocks has no server of its own. Sign-ins and health data live in the Supabase project it already syncs with, so you are the only one who holds them. Steps 1 to 3 are done once for every wearable. Setup → Wearables in the app shows which step is next.

| Wearable | How it connects | What you need |
| --- | --- | --- |
| **Fitbit** | Google sign-in (Google Health API) | A free Google Cloud project |
| **WHOOP** | WHOOP sign-in | A WHOOP membership and a free developer app |
| **Oura** | Oura sign-in | An Oura account and a free API application |
| **Apple Health** | Your iPhone sends it | The Health Auto Export app (automatic sending is a paid feature) or a Shortcut |
| **Garmin** | Import GPX or TCX | Nothing |
| **COROS** | Import GPX or TCX | Nothing |

The connectors are written from each company's published API and tested against pretend versions of them. They have not been run against a real account yet, so your first sign-in is the first real test. If a part doesn't come in, Setup → Wearables says which one and why.

## Set up the connector once

1. **Cloud sync.** In Blocks, Setup → Cloud sync must be on.
2. **Tables.** In Setup → Wearables tap **Copy script**. In Supabase open **SQL Editor**, paste it and press **Run**. (Same file: `supabase/health.sql`.)
3. **Function.** In Setup → Wearables tap **Copy function code**. In Supabase open **Edge Functions**, choose to deploy a new function in the editor, name it exactly `health`, replace the example with the copied code and deploy.
   Then open the function's details and switch **off** "Verify JWT". The function checks your sync code on every call instead. Without this, Google can't send you back after signing in.

Go back to Blocks and tap **Check again**.

## Fitbit

The old Fitbit Web API was switched off in November 2026, so Fitbit data now comes through Google Health.

1. **Your Fitbit account.** Open the Google Health app on your phone and make sure you're signed in with a personal Google account and your Fitbit is syncing. Google Workspace accounts don't work.
2. **Google Cloud project.** Go to [console.cloud.google.com](https://console.cloud.google.com) with that Google account and create a project, for example "Blocks".
3. **Turn on the API.** APIs & Services → Library → search **Google Health API** → **Enable**.
4. **Consent screen.** Open **Google Auth Platform** and get started: any app name, your email, user type **External**.
   - **Branding** → under App domain, fill in the links below and save. Google won't let you publish without them. Add `github.com` under Authorized domains.
     - Home page: `https://github.com/saivamsivarma/80-day-block`
     - Privacy policy: `https://github.com/saivamsivarma/80-day-block/blob/main/PRIVACY.md`
   - **Audience** → **Test users** → add your own Google email.
   - **Data Access** → **Add or remove scopes** → search Google Health API and tick these four, read-only: `sleep`, `health_metrics_and_measurements`, `activity_and_fitness`, `location`. Save.
5. **Key.** Clients → **Create client** → **Web application**. Under **Authorized redirect URIs** add the return address that Setup → Wearables shows. It looks like
   `https://YOUR-PROJECT.supabase.co/functions/v1/health/callback`
6. **Save the key in Supabase.** Edge Functions → Secrets → add
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`

   Never put these in this repo or in a chat.
7. **Stop the weekly sign-out.** In Google Auth Platform → **Audience**, press **Publish app**. While the app is in testing, Google ends the sign-in every 7 days. Sign in after publishing, because a sign-in made during testing still ends after 7 days. Publishing keeps it private to you: it only means "not a test". You don't need Google's review for personal use, but Google limits unreviewed apps to 100 people and shows a warning when you sign in.
8. **Connect.** In Blocks tap **Connect Fitbit**. Google says it hasn't verified the app. That is expected, because it's yours: tap **Advanced**, then continue. Tick every box, including location if you want route maps.

The first read brings in 60 days. After that Blocks reads new data each time you open it. Readiness appears after 5 nights.

## WHOOP

1. Go to [developer-dashboard.whoop.com](https://developer-dashboard.whoop.com), sign in with your WHOOP account and create an app.
2. Redirect URL: the same return address as above.
3. Scopes: `read:recovery`, `read:sleep`, `read:workout`, `read:cycles` and `offline`.
4. In Supabase → Edge Functions → Secrets add `WHOOP_CLIENT_ID` and `WHOOP_CLIENT_SECRET`.
5. In Blocks tap **Connect WHOOP**.

WHOOP doesn't share steps or a heart-rate curve for the day.

## Oura

1. Go to [cloud.ouraring.com/oauth/applications](https://cloud.ouraring.com/oauth/applications) and create an application.
2. Redirect URI: the same return address as above.
3. In Supabase → Edge Functions → Secrets add `OURA_CLIENT_ID` and `OURA_CLIENT_SECRET`.
4. In Blocks tap **Connect Oura**.

## Apple Health

Apple doesn't let any website read Health, so the iPhone has to send it. Copy the address under Setup → Wearables → Apple Health. It contains a private key, so don't share it.

- **Health Auto Export app:** make an automation of type REST API, paste the address, format JSON, and choose Sleep Analysis, Heart Rate Variability, Resting Heart Rate, Step Count, Heart Rate and workouts.
- **A Shortcut:** use "Get Contents of URL" with method POST and this JSON:
  `{"days":[{"d":"2026-12-30","sleep":476,"hrv":58,"rhr":52,"steps":8000}]}` (sleep in minutes)

## Garmin and COROS

Export a run as GPX or TCX from Garmin Connect or the COROS app, then tap **Import file** on the Latest run card. You get the route, splits, climb and heart-rate zones. These runs stay on that device.

- **Garmin** added a personal API key in October 2026, but I couldn't confirm how it works from its public pages, so there is no sign-in here yet.
- **COROS** keeps its full API for companies that apply. It also has a connection made for AI assistants, which isn't built for a web app like this.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The health function isn't in your project yet | Check that it's named exactly `health` |
| Switch off "Verify JWT" | Function details in Supabase, step 3 above |
| `redirect_uri_mismatch` from Google | The return address in Google must match the one in Blocks exactly |
| **Publish app** is greyed out | Fill in the home page and privacy links on the Branding page, Fitbit step 4 |
| `access_denied` from Google | Add your email under Audience → Test users |
| Fitbit asks you to sign in every week | Publish the app, Fitbit step 7 |
| "not allowed" next to a data type | Disconnect, connect again and tick every box |
| A run from your watch is missing | Blocks skips anything slower than 30 minutes a mile, because the distance is usually wrong. Log it in Today, or import its file |
| Connected, but no sleep today | Open the Google Health app so your Fitbit syncs, then tap Sync now |

To remove everything: Setup → Wearables → Disconnect. That deletes the sign-in and its stored days, and for Fitbit tells Google to end the access.
