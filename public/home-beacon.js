/* Home Beacon's tiny, framework-agnostic house client. */
(() => {
  const script = document.currentScript;
  if (!script) return;

  const projectId = script.dataset.projectId;
  const supabaseUrl = (script.dataset.supabaseUrl || '').replace(/\/$/, '');
  const publishableKey = script.dataset.publishableKey;
  if (!projectId || !supabaseUrl || !publishableKey) {
    console.warn('[Home Beacon] Missing project ID or public connection settings.');
    return;
  }

  const storageKey = `home-beacon-dismissed:${projectId}`;
  let dismissed = new Set();
  let shownId = null;
  try { dismissed = new Set(JSON.parse(sessionStorage.getItem(storageKey) || '[]')); } catch { /* storage may be disabled */ }

  const style = document.createElement('style');
  style.textContent = `
    .hb-notice{position:fixed;z-index:2147483646;top:16px;left:50%;transform:translateX(-50%);width:min(560px,calc(100vw - 28px));box-sizing:border-box;padding:14px 44px 14px 16px;border:1px solid #e7e5f4;border-radius:12px;background:#fff;color:#25283c;box-shadow:0 12px 40px rgba(25,25,55,.17);font:14px/1.45 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;animation:hb-in .2s ease-out}
    .hb-notice.hb-banner{width:100%;top:0;left:0;transform:none;border-radius:0;border-left:0;border-right:0;border-top:0;background:#f7f6ff;border-color:#e6e3fb;padding:12px 50px 12px 18px}
    .hb-notice strong{display:block;margin:0 0 3px;font-size:14px;font-weight:700;letter-spacing:-.01em}
    .hb-notice p{margin:0;color:#65697b;font-size:13px;line-height:1.45}
    .hb-notice button{position:absolute;right:12px;top:50%;transform:translateY(-50%);width:28px;height:28px;border:0;border-radius:7px;background:transparent;color:#777b8c;font:20px/1 system-ui;cursor:pointer}
    .hb-notice button:hover{background:rgba(80,75,130,.08);color:#33364a}
    @keyframes hb-in{from{opacity:0;translate:0 -6px}to{opacity:1;translate:0 0}}
    @media(prefers-reduced-motion:reduce){.hb-notice{animation:none}}
  `;
  (document.head || document.documentElement).appendChild(style);

  const endpoint = `${supabaseUrl}/rest/v1/rpc/home_beacon_public_feed`;
  const rememberDismissal = (id) => {
    dismissed.add(id);
    try { sessionStorage.setItem(storageKey, JSON.stringify([...dismissed])); } catch { /* storage may be disabled */ }
  };

  function display(item) {
    if (!item?.id || dismissed.has(item.id) || shownId === item.id) return;
    document.querySelector('.hb-notice')?.remove();
    shownId = item.id;

    const notice = document.createElement('aside');
    notice.className = `hb-notice ${item.kind === 'Banner' ? 'hb-banner' : 'hb-popup'}`;
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    const title = document.createElement('strong');
    title.textContent = item.title || 'A note from Home';
    const message = document.createElement('p');
    message.textContent = item.message || '';
    const close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss announcement');
    close.textContent = '×';
    close.addEventListener('click', () => {
      rememberDismissal(item.id);
      notice.remove();
    });
    notice.append(title, message, close);
    document.body.appendChild(notice);
  }

  async function refresh() {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          // Publishable keys are opaque API keys, not JWTs. Keep them in apikey;
          // sending the same value as Authorization causes Supabase JWT validation to fail.
          apikey: publishableKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_project_id: projectId }),
        cache: 'no-store',
      });
      if (!response.ok) return;
      const announcements = await response.json();
      if (Array.isArray(announcements) && announcements.length) display(announcements[0]);
    } catch {
      // Keep the house usable if Home Beacon or the network is unavailable.
    }
  }

  refresh();
  const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 45_000);
  window.addEventListener('pagehide', () => window.clearInterval(timer), { once: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
