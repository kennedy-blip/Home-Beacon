# Home Beacon

A creator's home for keeping independent web apps and APKs connected. The first milestone includes the responsive Home dashboard, private sign-in, a shared Supabase workspace, house registration, and a lightweight web-house announcement client.

## Run locally

1. Copy `.env.example` to `.env.local` and set the Supabase URL and publishable key.
2. Install and start the app:

```sh
npm install
npm run dev
```

The selected Supabase project has the `home_beacon_projects` and `home_beacon_announcements` tables, owner-scoped RLS policies, and Realtime publication entries from `supabase/migrations/20261212095554_home_beacon_core.sql`. A narrow public feed RPC for installed house clients is in `20261212100006_home_beacon_public_feed.sql`.

## Current features

- Sign in with GitHub through Supabase Auth; sample preview mode is available without signing in.
- Add web, website, Android, and other houses to the authenticated workspace.
- Create announcements for all houses or selected houses and choose Banner or Notice presentation.
- Persist workspace data in Supabase and refresh it across sessions; dashboard changes subscribe to Supabase Realtime.
- Copy a framework-agnostic script snippet for a connected web house. The client polls the narrow public announcement feed and displays dismissible notices.
- Run `npm test` to verify the public client sends publishable keys only via the `apikey` header.
- Search/filter houses; responsive desktop and mobile navigation.
- Optional sample preview using browser local storage. Sample records are not copied into the real workspace.

## Connect a web house

Sign in, add a real project to the shared workspace, then choose the connect action on its card. Add the snippet to the house’s root HTML or app shell. Once Home Beacon has a stable Vercel domain, use that domain for the script URL (the copy action in a development preview uses the preview origin). The client polls every 45 seconds and remains non-blocking if Home Beacon is unavailable.

Announcements shown in houses are **public to their visitors**. The frontend uses only the Supabase publishable key, and the public feed returns only active announcement content for the requested project. Never put a Supabase secret/service-role key in this frontend or in a house.

## Still to build

GitHub/Vercel deployment metadata, automated health checks, scheduled announcements, web push, Android push, and more complete announcement management are not implemented yet. Android apps will need a separate client/push integration.

## Database

The migration uses `home_beacon_`-prefixed table names so it can coexist with unrelated apps in the selected Supabase project. Authenticated owners can access only their rows, protected by RLS.
