import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const clientSource = await readFile(new URL('../public/home-beacon.js', import.meta.url), 'utf8');

function createElement(tagName) {
  return {
    tagName, children: [], dataset: {}, attributes: {}, listeners: {}, className: '', textContent: '', style: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    querySelector(selector) { const className = selector.replace(/^\./, ''); return this.children.find((node) => node.className?.split(' ').includes(className)) || null; },
    remove() { this.removed = true; this.isConnected = false; },
  };
}

function setup(fetchImpl) {
  const appended = [];
  const script = { dataset: { projectId: 'cf1b8d6d-2085-468e-bca8-3a0d7e1b0239', supabaseUrl: 'https://sample.supabase.co', publishableKey: 'sb_publishable_test' } };
  const attach = (node) => { node.isConnected = true; appended.push(node); };
  const document = {
    currentScript: script, hidden: false,
    head: { appendChild: attach }, body: { appendChild: attach },
    createElement,
    querySelector(selector) {
      const className = selector.replace(/^\./, '');
      return [...appended].reverse().find((node) => !node.removed && node.className?.split(' ').includes(className)) || null;
    },
    addEventListener() {},
  };
  const window = { setInterval: () => 1, clearInterval() {}, addEventListener() {} };
  const context = { document, window, fetch: fetchImpl, sessionStorage: { getItem: () => null, setItem() {} }, console, Set, JSON, Array, Date };
  vm.runInNewContext(clientSource, context);
  return { appended, script };
}

const responseFor = (url) => ({
  ok: true,
  json: async () => url.includes('home_beacon_public_feed')
    ? [{ id: 'announcement-1', title: 'Hello', message: 'A house update', kind: 'Banner' }]
    : url.includes('home_beacon_public_config')
      ? [{ maintenance_mode: false, maintenance_message: '', feedback_enabled: false }]
      : true,
});

test('house client sends public API key only in apikey and distinguishes feed fetch from display', async () => {
  const requests = [];
  const { appended, script } = setup(async (url, options) => { requests.push({ url, options }); return responseFor(url); });
  await new Promise((resolve) => setImmediate(resolve));
  const feed = requests.find(({ url }) => url.endsWith('/home_beacon_public_feed'));
  assert.ok(feed);
  assert.equal(feed.options.headers.apikey, script.dataset.publishableKey);
  assert.equal(Object.hasOwn(feed.options.headers, 'Authorization'), false);
  assert.deepEqual(JSON.parse(feed.options.body), { p_project_id: script.dataset.projectId });
  assert.ok(requests.some(({ url }) => url.endsWith('/home_beacon_client_heartbeat')));
  assert.ok(appended.some((node) => node.className?.includes('hb-notice')));
  const launcher = appended.find((node) => node.className === 'hb-launcher');
  assert.match(launcher.title, /announcement displayed/);
});

test('house client does not display announcements when the public feed is unavailable', async () => {
  const { appended } = setup(async (url) => url.includes('home_beacon_public_feed') ? { ok: false } : responseFor(url));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(appended.some((node) => node.className?.includes('hb-notice')), false);
});

test('house client applies maintenance and submits feedback through the public RPC', async () => {
  const calls = [];
  const { appended } = setup(async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/home_beacon_public_feed')) return { ok: true, json: async () => [] };
    if (url.endsWith('/home_beacon_public_config')) return { ok: true, json: async () => [{ maintenance_mode: true, maintenance_message: 'Back soon', feedback_enabled: true }] };
    if (url.endsWith('/home_beacon_public_directory')) return { ok: true, json: async () => [{ id: 'peer', name: 'Neighbor', url: 'neighbor.example', icon: '⌂' }] };
    return { ok: true, json: async () => true };
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(appended.some((node) => node.className === 'hb-maintenance'));
  const launcher = appended.find((node) => node.className === 'hb-launcher');
  await launcher.listeners.click();
  const panel = appended.find((node) => node.className === 'hb-panel');
  assert.ok(panel);
  const form = panel.children.find((node) => node.tagName === 'form');
  assert.ok(form);
  const senderName = form.children.find((node) => node.tagName === 'input' && node.type === 'text' && node.tabIndex !== -1);
  const message = form.children.find((node) => node.tagName === 'textarea');
  assert.ok(senderName?.required);
  senderName.value = 'Neighbor Project';
  message.value = 'A helpful note';
  await form.listeners.submit({ preventDefault() {} });
  const feedbackCall = calls.find(({ url }) => url.endsWith('/home_beacon_submit_feedback'));
  assert.ok(feedbackCall);
  assert.equal(JSON.parse(feedbackCall.options.body).p_project_id, 'cf1b8d6d-2085-468e-bca8-3a0d7e1b0239');
  assert.equal(JSON.parse(feedbackCall.options.body).p_sender_name, 'Neighbor Project');
});

test('feedback panel adds its form when settings load after the visitor opens it', async () => {
  let resolveConfig;
  const configResponse = new Promise((resolve) => { resolveConfig = resolve; });
  const { appended } = setup(async (url) => {
    if (url.endsWith('/home_beacon_public_config')) return { ok: true, json: () => configResponse };
    if (url.endsWith('/home_beacon_public_feed')) return { ok: true, json: async () => [] };
    if (url.endsWith('/home_beacon_public_directory')) return { ok: true, json: async () => [] };
    return { ok: true, json: async () => true };
  });
  const launcher = appended.find((node) => node.className === 'hb-launcher');
  await launcher.listeners.click();
  const initialPanel = appended.find((node) => node.className === 'hb-panel' && !node.removed);
  assert.equal(initialPanel.children.some((node) => node.tagName === 'form'), false);
  resolveConfig([{ maintenance_mode: false, feedback_enabled: true }]);
  await new Promise((resolve) => setImmediate(resolve));
  const refreshedPanel = [...appended].reverse().find((node) => node.className === 'hb-panel' && !node.removed);
  assert.ok(refreshedPanel.children.some((node) => node.tagName === 'form'));
});

test('feedback inbox separates visitor identity from the receiving house and legacy RPC stays compatible', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const migration = await readFile(new URL('../supabase/migrations/20261212120000_home_beacon_feedback_sender.sql', import.meta.url), 'utf8');
  assert.match(app, /From \{item\.sender_name\?\.trim\(\) \|\| 'Anonymous visitor'\}/);
  assert.match(app, /Received by \{receivedHouse\?\.name \|\| 'Unknown house'\}/);
  assert.match(app, /toggleHouseFeedback/);
  assert.match(migration, /add column if not exists sender_name text/);
  assert.match(migration, /home_beacon_submit_feedback\(uuid, text, text, text\) to anon, authenticated/);
  assert.match(migration, /home_beacon_submit_feedback\(uuid, text, text, text, text\) to anon, authenticated/);
});

test('announcement states remain clear for drafts, schedules, pauses, expiry, and withdrawal', async () => {
  const { getAnnouncementStatus } = await import('../src/lib/announcement-status.js');
  const now = Date.parse('2026-12-12T12:00:00Z');
  assert.equal(getAnnouncementStatus({ state: 'draft', is_active: false }, now), 'Draft');
  assert.equal(getAnnouncementStatus({ state: 'scheduled', is_active: true, starts_at: '2026-12-12T13:00:00Z' }, now), 'Scheduled');
  assert.equal(getAnnouncementStatus({ state: 'scheduled', is_active: true, starts_at: '2026-12-12T11:00:00Z' }, now), 'Live');
  assert.equal(getAnnouncementStatus({ state: 'paused', is_active: false }, now), 'Paused');
  assert.equal(getAnnouncementStatus({ state: 'active', is_active: true, starts_at: '2026-12-12T10:00:00Z', ends_at: '2026-12-12T11:00:00Z' }, now), 'Ended');
  assert.equal(getAnnouncementStatus({ state: 'withdrawn', is_active: false }, now), 'Withdrawn');
  assert.equal(getAnnouncementStatus({ state: 'active', is_active: true, starts_at: '2026-12-12T10:00:00Z' }, now), 'Live');
});

test('house URLs accept generic web hosts and reject unsafe schemes or credentials', async () => {
  const { houseHref, normalizeHouseUrl } = await import('../src/lib/house-url.js');
  assert.equal(normalizeHouseUrl('my-project.onrender.com'), 'https://my-project.onrender.com');
  assert.equal(normalizeHouseUrl('https://my-project.onrender.com/docs/'), 'https://my-project.onrender.com/docs');
  assert.equal(normalizeHouseUrl('https://downloads.example/releases/my-app.apk'), 'https://downloads.example/releases/my-app.apk');
  assert.equal(normalizeHouseUrl('javascript:alert(1)'), '');
  assert.equal(normalizeHouseUrl('https://user:pass@example.com'), '');
  assert.equal(houseHref('render.example'), 'https://render.example');
});

test('Android houses use a public APK/store link and keep their manage action available', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(app, /APK download link or Play Store listing/);
  assert.match(app, /Android app\' \? `Manage \$\{house\.name\}`/);
  assert.match(app, /saveHouseLink/);
  assert.match(app, /Get app/);
  assert.match(app, /does not need a Vercel deployment or a live website/);
  assert.match(readme, /does not require a deployed website, Vercel/);
});

test('native integration exposes the public API configuration and cross-platform endpoint guide', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const guide = await readFile(new URL('../public/native-integration.md', import.meta.url), 'utf8');
  assert.match(app, /copyNativeIntegrationConfig/);
  assert.match(app, /supabase_url: supabaseUrl/);
  assert.match(app, /publishable_key: supabasePublishableKey/);
  assert.ok(app.includes('href="/native-integration.md"'));
  assert.match(guide, /home_beacon_public_feed/);
  assert.match(guide, /home_beacon_public_config/);
  assert.match(guide, /home_beacon_submit_feedback/);
  assert.match(guide, /Kotlin \/ Java/);
  assert.match(guide, /Flutter/);
  assert.match(guide, /React Native/);
  assert.match(guide, /service_role/);
});

test('desktop web app is installable with branded icons and offline shell', async () => {
  const manifest = JSON.parse(await readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const serviceWorker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.equal(manifest.name, 'Home Beacon — Your Project Home');
  assert.equal(manifest.short_name, 'Home Beacon');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'any'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'));
  assert.match(index, /rel="manifest" href="\/manifest\.webmanifest"/);
  for (const icon of manifest.icons) {
    const png = await readFile(new URL(`../public${icon.src}`, import.meta.url));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), Number(icon.sizes.split('x')[0]));
  }
  assert.match(serviceWorker, /request\.mode === 'navigate'/);
  assert.match(serviceWorker, /url\.origin !== self\.location\.origin/);
  assert.match(serviceWorker, /caches\.match\('\/'\)/);
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /beforeinstallprompt/);
  assert.match(app, /appinstalled/);
  assert.match(app, /Home Beacon on your desktop/);
  assert.match(app, /requestedTab/);
});

test('activity feed reads public GitHub commits and provider deployment statuses without provider credentials', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /api\.github\.com\/repos\/\$\{repo\}\/commits/);
  assert.match(app, /api\.github\.com\/repos\/\$\{repo\}\/deployments/);
  assert.match(app, /deployments\/\$\{deployment\.id\}\/statuses/);
  assert.match(app, /Render/);
  assert.match(app, /Netlify/);
  assert.match(app, /any web host/);
  assert.doesNotMatch(app, /vercel-oauth|VERCEL_OAUTH_CLIENT_SECRET/);
});

test('house deletion requires an exact-name confirmation and scopes the database delete to its owner', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../src/house-delete.css', import.meta.url), 'utf8');
  assert.match(app, /deleteConfirmationName\.trim\(\) !== house\.name/);
  assert.match(app, /\.delete\(\)[\s\S]*?\.eq\('id', house\.id\)\.eq\('owner_id', session\.user\.id\)/);
  assert.match(app, /visitor feedback/);
  assert.match(app, /Delete house permanently/);
  assert.match(app, /\.contains\('project_ids', \[house\.id\]\)/);
  assert.match(styles, /\.button-danger:disabled/);
});
