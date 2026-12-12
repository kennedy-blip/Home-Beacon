import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const clientSource = await readFile(new URL('../public/home-beacon.js', import.meta.url), 'utf8');

function createElement(tagName) {
  return {
    tagName,
    children: [],
    dataset: {},
    attributes: {},
    listeners: {},
    className: '',
    textContent: '',
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    append(...nodes) { this.children.push(...nodes); },
    remove() { this.removed = true; },
  };
}

function setup(fetchImpl) {
  const appended = [];
  const script = {
    dataset: {
      projectId: 'cf1b8d6d-2085-468e-bca8-3a0d7e1b0239',
      supabaseUrl: 'https://sample.supabase.co',
      publishableKey: 'sb_publishable_test',
    },
  };
  const document = {
    currentScript: script,
    hidden: false,
    head: { appendChild: (node) => appended.push(node) },
    body: { appendChild: (node) => appended.push(node) },
    createElement,
    querySelector: () => null,
    addEventListener() {},
  };
  const window = { setInterval: () => 1, clearInterval() {}, addEventListener() {} };
  const context = {
    document,
    window,
    fetch: fetchImpl,
    sessionStorage: { getItem: () => null, setItem() {} },
    console,
    Set,
    JSON,
    Array,
  };
  vm.runInNewContext(clientSource, context);
  return { appended, script };
}

test('house client uses the publishable key only in the apikey header', async () => {
  let request;
  const { appended, script } = setup(async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      json: async () => [{ id: 'announcement-1', title: 'Hello', message: 'A house update', kind: 'Banner' }],
    };
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(request.url, 'https://sample.supabase.co/rest/v1/rpc/home_beacon_public_feed');
  assert.equal(request.options.headers.apikey, script.dataset.publishableKey);
  assert.equal(Object.hasOwn(request.options.headers, 'Authorization'), false);
  assert.deepEqual(JSON.parse(request.options.body), { p_project_id: script.dataset.projectId });
  assert.ok(appended.some((node) => node.className?.includes('hb-notice')));
});

test('house client stays quiet when its public feed is unavailable', async () => {
  const { appended } = setup(async () => ({ ok: false }));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(appended.some((node) => node.className?.includes('hb-notice')), false);
});
