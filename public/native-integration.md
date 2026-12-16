# Home Beacon integration for native and cross-platform apps

Home Beacon's native integration is a small, public HTTPS/REST contract. It can be called from Kotlin, Java, Flutter, React Native, or any other platform with an HTTP client; there is no framework-specific SDK requirement.

This connects an app to Home Beacon announcements and (when enabled by the workspace owner) the feedback inbox. It does **not** add Home Beacon UI automatically: your app needs to build its own announcement and feedback screens and make these requests from its own code.

## Values to configure

Copy these from the house's **Manage** panel in Home Beacon:

- `project_id`: the UUID for this house.
- `supabase_url`: the Supabase project URL.
- `publishable_key`: the Supabase publishable/anon key. This is designed to be included in client apps.

Never put a Supabase `service_role` key or any other server secret in an Android APK or client application.

## Request format

All methods are `POST` requests to:

```text
{supabase_url}/rest/v1/rpc/{function_name}
```

Send these headers:

```text
apikey: {publishable_key}
Content-Type: application/json
```

No user access token is needed for these public house functions.

### Fetch current announcements

Call `home_beacon_public_feed` with:

```json
{"p_project_id":"YOUR_PROJECT_UUID"}
```

The response is an array of up to 20 active announcements, each with `id`, `title`, `message`, `kind`, `starts_at`, and `ends_at`. An empty array means there is nothing to show right now. Fetch on app launch and refresh periodically while the relevant screen is active.

### Fetch house settings

Call `home_beacon_public_config` with:

```json
{"p_project_id":"YOUR_PROJECT_UUID"}
```

It returns `maintenance_mode`, `maintenance_message`, `feedback_enabled`, and `discoverable_count`. Only show a feedback form if `feedback_enabled` is true. If `maintenance_mode` is true, show the configured maintenance message.

### Send visitor feedback

When feedback is enabled, call `home_beacon_submit_feedback` with:

```json
{
  "p_project_id":"YOUR_PROJECT_UUID",
  "p_category":"idea",
  "p_message":"Your feedback text",
  "p_sender_name":"Visitor name or project",
  "p_website":""
}
```

`p_category` must be `idea`, `issue`, or `other`. Sender names are limited to 80 characters and messages to 1,200 characters. The response is `true` if accepted and `false` otherwise. To preserve inbox attribution, collect the sender name. A hidden honeypot field can be passed as `p_website`; leave it empty for real submissions. The server limits feedback to five submissions per house per minute.

## Minimal HTTP examples

### cURL (works from any language's HTTP client)

```sh
curl -X POST "$SUPABASE_URL/rest/v1/rpc/home_beacon_public_feed" \
  -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"p_project_id":"YOUR_PROJECT_UUID"}'
```

For configuration, replace the function name with `home_beacon_public_config`. To submit feedback, use `home_beacon_submit_feedback` and the JSON body above.

### Kotlin / Java

Use any HTTP client available to your app (for example, OkHttp). Run requests off the Android main thread. The request body and headers are the same as the cURL example; Kotlin/Java do not need a Home Beacon-specific dependency.

```kotlin
val request = Request.Builder()
    .url("$supabaseUrl/rest/v1/rpc/home_beacon_public_feed")
    .addHeader("apikey", publishableKey)
    .addHeader("Content-Type", "application/json")
    .post("""{"p_project_id":"$projectId"}""".toRequestBody("application/json".toMediaType()))
    .build()

// Execute with OkHttp's async API or from a coroutine on Dispatchers.IO.
client.newCall(request).enqueue(callback)
```

In Java, build the same JSON string and `RequestBody` with OkHttp, then use `enqueue()` or a background executor. Do not call synchronous network operations on the UI thread.

### Flutter

Add the `http` package to the Flutter app, then POST the same JSON and headers:

```dart
final response = await http.post(
  Uri.parse('$supabaseUrl/rest/v1/rpc/home_beacon_public_feed'),
  headers: {
    'apikey': publishableKey,
    'Content-Type': 'application/json',
  },
  body: jsonEncode({'p_project_id': projectId}),
);
```

Decode the JSON response and render the announcements in your app's own UI. Use the same request structure for the settings and feedback functions.

### React Native or another JavaScript app

```js
const response = await fetch(
  `${supabaseUrl}/rest/v1/rpc/home_beacon_public_feed`,
  {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_project_id: projectId }),
  },
);
const announcements = await response.json();
```

## Important behavior

- House owners control visitor feedback in the Home Beacon dashboard. Enable it in the house's **Manage** panel before testing feedback submissions.
- Announcements must be published, within their schedule, and targeted to all houses or this house.
- These public functions expose only the configured house feed/settings and feedback submission. They do not provide access to private workspace rows.
- If you remove and re-add a house, it gets a new project ID. Update the app's configured `project_id` and rebuild/release the client.
- A saved APK download URL only distributes the APK; native integration code must be added to the app source and included in a newly built APK.
