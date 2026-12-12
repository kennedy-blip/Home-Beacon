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
    remove() { this.removed = true; },
  };
}

function setup(fetchImpl) {
  const appended = [];
  const script = { dataset: { projectId: 'cf1b8d6d-2085-468e-bca8-3a0d7e1b0239', supabaseUrl: 'https://sample.supabase.co', publishableKey: 'sb_publishable_test' } };
  const document = {
    currentScript: script, hidden: false,
    head: { appendChild: (node) => appended.push(node) }, body: { appendChild: (node) => appended.push(node) },
    createElement, querySelector: () => null, addEventListener() {},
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
  await form.listeners.submit({ preventDefault() {} });
  const feedbackCall = calls.find(({ url }) => url.endsWith('/home_beacon_submit_feedback'));
  assert.ok(feedbackCall);
  assert.equal(JSON.parse(feedbackCall.options.body).p_project_id, 'cf1b8d6d-2085-468e-bca8-3a0d7e1b0239');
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
  assert.equal(normalizeHouseUrl('javascript:alert(1)'), '');
  assert.equal(normalizeHouseUrl('https://user:pass@example.com'), '');
  assert.equal(houseHref('render.example'), 'https://render.example');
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
