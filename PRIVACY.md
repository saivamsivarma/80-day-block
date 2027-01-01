# Blocks privacy policy

Last updated: January 1, 2027

Blocks is a personal training and health dashboard. It has no company, no ads, no analytics and no shared server behind it. Each person who uses it connects their own accounts and stores their data in their own Supabase project.

## What Blocks reads

If you choose to connect a wearable, Blocks reads, and never changes, the following:

- **Google Health (Fitbit):** sleep, heart rate, resting heart rate, heart rate variability, steps, runs, and the GPS route of a run
- **WHOOP or Oura:** sleep, recovery or readiness, heart rate data, steps where available, and runs
- **Apple Health:** only what you set your iPhone to send

It also keeps what you type in yourself: workouts, runs, bodyweight, calories and protein, daily goals and supplements.

## What it's used for

Only to show you your own dashboard: your recovery, readiness score, runs and training. It is not used for advertising, sold, or used to train AI models.

## Where it's kept

- In the Supabase project you set up and control
- On the device you use Blocks on

Sign-in tokens are kept in a closed table in that Supabase project. They are never sent to the app page or to this repository.

## Who it's shared with

Nobody. Supabase stores the data for you as your hosting provider. No one else receives it.

## Google user data

Blocks' use of information received from Google APIs follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

## Deleting it

- In Blocks, open Setup → Wearables and choose **Disconnect**. This deletes the stored sign-in and that wearable's data from your Supabase project. For Google, it also ends Blocks' access.
- You can also remove access at any time in your [Google Account](https://myaccount.google.com/connections).
- Setup → Erase deletes your training log.

Data stays until you delete it.

## Questions

Open an issue at https://github.com/saivamsivarma/80-day-block/issues. Issues are public, so please don't include health details.
