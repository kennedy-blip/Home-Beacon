# Home Beacon

Home Beacon is a dashboard and lightweight web client for connecting independent projects. It supports provider-neutral house links and browser-based sites hosted on Render, Netlify, Vercel, or custom domains.

## Run the dashboard locally

1. Copy `.env.example` to `.env.local` and set the Supabase URL and publishable key.
2. Install dependencies and start the app:

```sh
npm install
npm run dev
```

Run the checks with `npm test` and build the static dashboard with `npm run build`.

## Database setup

Apply the SQL files in `supabase/migrations/` to your Supabase project in filename order. The schema uses `home_beacon_`-prefixed tables so it can coexist with unrelated apps in the same database. Dashboard rows are owner-scoped with RLS. The installed house client only uses a publishable key and narrowly scoped public RPCs; never put a Supabase secret/service-role key in a browser app.

## Install the Home Beacon client in a web house

1. Sign into the dashboard, add the site under **Your houses**, and select **Connect** on that house.
2. Turn **Visitor feedback** on for that house if you want visitors to send notes. You can manage feedback separately for each house from its house card or the Connect panel.
3. Copy the generated install script. It includes that house's project ID and the public Supabase settings.
4. Add the snippet to the site's root HTML file. For plain HTML or Vite/React/Vue, put it in `index.html` before `</body>`. For Next.js, load the same script with `next/script` using `strategy="afterInteractive"` in the root layout.
5. Deploy the site to any web host. No hosting-provider login, plugin, or provider-specific URL is required.

The client checks for announcements and maintenance state, reports its heartbeat, and provides the neighborhood panel and (when enabled) a feedback form. Each feedback submission asks the visitor for their name or project name; the dashboard shows that sender separately from the house that received the note. Existing feedback entries remain available and display as anonymous because older client versions did not collect sender names. Older installed clients can still submit anonymous feedback.

The script URL is generated from the dashboard's current origin. Use the stable production dashboard when copying installation snippets, rather than a temporary preview URL. The `?v=2.2.0` query helps browsers pick up client updates after deployment.

For an Android project, choose **Android app** and enter a public HTTPS URL that downloads the APK or opens its Play Store listing. This can point directly to an `.apk` file and does not require a deployed website, Vercel, or a separate “live site” URL. The house card displays a **Get app** link, and its top-right manage button lets you edit the link or delete the record.

Home Beacon also exposes an open, language-neutral REST interface for adding announcements and feedback to native or cross-platform apps. Kotlin, Java, Flutter, React Native, and other apps can use the same public RPC endpoints; the house's **Manage** panel copies its project ID and public Supabase settings. Add the requests and your own UI to the app's source, then rebuild and publish a new APK/app release. The existing APK link only distributes your app and cannot inject native features. See [`public/native-integration.md`](public/native-integration.md) for endpoints, request shapes, security guidance, and examples.

To remove any house, open its top-right manage/Connect panel and choose **Delete house**. Home Beacon asks you to type the exact house name before permanently deleting it. This also removes feedback received for that house and clears it from selected-house announcement audiences. It does not delete or modify the hosted website or APK file. If you add the house again later, enter its app link again.

## Install Home Beacon on a desktop

Home Beacon is an installable Progressive Web App (PWA). On supported desktop browsers, choose **Install desktop app** in the dashboard or use the browser’s install control. Chrome and Edge can install it as a standalone window; Safari on macOS can add it to the Dock. Firefox desktop can still use the full site in a browser tab.

The installed app keeps the same signed-in workspace and project features. Its offline cache covers the app shell and static assets only; signing in, loading workspace data, submitting feedback, and other Supabase-backed actions require an internet connection.

## Features

- Installable desktop PWA with a custom Home Beacon icon, standalone window, desktop shortcuts, and an offline shell fallback.
- GitHub sign-in through Supabase Auth and a local demo preview.
- Beacon Harbor house map/list, health indicators, theme selection, and generic HTTP(S) project links.
- Signal Center drafts, scheduling, previews, targeting, pause/resume, publish, and withdraw controls.
- Provider-neutral web client plus cross-platform native REST API for announcements and feedback; supports Android APK/Play Store links.
- Per-house visitor feedback controls and an owner-only feedback inbox with sender/recipient labels.
- Optional neighborhood discovery and public house announcements, with no provider credentials in the house client.
- Public GitHub commits and deployment statuses where a configured repository exposes them.
