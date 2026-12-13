/* Home Beacon house client: heartbeat, public feed, maintenance, neighborhood launcher and feedback. */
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

  const VERSION = '2.2.0';
  const rpc = (name) => `${supabaseUrl}/rest/v1/rpc/${name}`;
  const headers = { apikey: publishableKey, 'Content-Type': 'application/json' };
  let dismissed = new Set();
  let shownId = null;
  let lastFetchAt = null;
  let lastFetchOk = false;
  let activeAnnouncements = [];
  let publicConfig = null;
  let directory = [];
  try { dismissed = new Set(JSON.parse(sessionStorage.getItem(`home-beacon-dismissed:${projectId}`) || '[]')); } catch { /* storage may be disabled */ }

  const style = document.createElement('style');
  style.textContent = `
    .hb-notice{position:fixed;z-index:2147483646;top:16px;left:50%;transform:translateX(-50%);width:min(560px,calc(100vw - 28px));box-sizing:border-box;padding:14px 44px 14px 16px;border:1px solid #e7e5f4;border-radius:12px;background:#fff;color:#25283c;box-shadow:0 12px 40px rgba(25,25,55,.17);font:14px/1.45 system-ui,sans-serif;animation:hb-in .2s ease-out}
    .hb-notice.hb-banner{width:100%;top:0;left:0;transform:none;border-radius:0;border-left:0;border-right:0;border-top:0;background:#f7f6ff;border-color:#e6e3fb;padding:12px 50px 12px 18px}
    .hb-notice strong{display:block;margin:0 0 3px;font-size:14px}.hb-notice p{margin:0;color:#65697b;font-size:13px}.hb-notice button{position:absolute;right:12px;top:50%;transform:translateY(-50%);width:28px;height:28px;border:0;border-radius:7px;background:transparent;color:#777b8c;font:20px system-ui;cursor:pointer}
    .hb-launcher{position:fixed;z-index:2147483645;right:16px;bottom:16px;border:1px solid #dcd9fa;border-radius:999px;background:#fff;color:#45425e;padding:8px 12px;box-shadow:0 5px 22px #27223b24;font:12px system-ui;cursor:pointer}.hb-launcher i{display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:#c2c4ce}.hb-launcher[data-ok="true"] i{background:#43b58a}.hb-panel{position:fixed;z-index:2147483645;right:16px;bottom:62px;width:min(340px,calc(100vw - 32px));max-height:75vh;overflow:auto;background:#fff;color:#25283c;border:1px solid #e7e5f4;border-radius:14px;box-shadow:0 12px 40px #1919372b;font:13px/1.45 system-ui,sans-serif;padding:16px}.hb-panel h3{margin:0 0 10px;font-size:16px}.hb-panel p{color:#666b7c;margin:5px 0}.hb-panel button,.hb-panel select,.hb-panel textarea{font:inherit}.hb-panel .hb-close{float:right;border:0;background:none;font-size:20px;color:#7b7d8a;cursor:pointer}.hb-panel .hb-link{display:block;color:#6258c5;text-decoration:none;padding:7px 0;border-top:1px solid #f0eff4}.hb-panel .hb-field{display:block;margin-top:10px}.hb-panel .hb-feedback-label{display:block;margin:8px 0 4px;color:#53586b;font-size:12px}.hb-panel input[type="text"]{width:100%;box-sizing:border-box;border:1px solid #dedee8;border-radius:7px;padding:8px;background:#fff}.hb-panel textarea{width:100%;min-height:75px;resize:vertical;border:1px solid #dedee8;border-radius:7px;padding:8px;box-sizing:border-box}.hb-panel select{border:1px solid #dedee8;border-radius:7px;padding:7px;background:#fff}.hb-panel .hb-submit{background:#665cc8;color:#fff;border:0;border-radius:7px;padding:8px 12px;margin-top:8px;cursor:pointer}.hb-panel .hb-success{color:#26825e}.hb-maintenance{position:fixed;inset:0;z-index:2147483644;background:#f5f3ed;color:#333;padding:10vh 24px;text-align:center;display:grid;place-content:center;font:16px/1.6 system-ui,sans-serif}.hb-maintenance h1{font-size:clamp(25px,5vw,40px);margin:0 0 10px}.hb-maintenance p{max-width:520px;color:#68675f;margin:0 auto}.hb-status{font-size:11px;color:#888;margin:12px 0 0;border-top:1px solid #eee;padding-top:10px}
    @keyframes hb-in{from{opacity:0;translate:0 -6px}to{opacity:1;translate:0 0}}@media(prefers-reduced-motion:reduce){.hb-notice{animation:none}}
  `;
  (document.head || document.documentElement).appendChild(style);

  const rememberDismissal = (id) => { dismissed.add(id); try { sessionStorage.setItem(`home-beacon-dismissed:${projectId}`, JSON.stringify([...dismissed])); } catch { /* unavailable */ } };
  function display(item) {
    if (!item?.id || dismissed.has(item.id) || shownId === item.id) return;
    document.querySelector('.hb-notice')?.remove(); shownId = item.id;
    const notice = document.createElement('aside'); notice.className = `hb-notice ${item.kind === 'Banner' ? 'hb-banner' : 'hb-popup'}`; notice.setAttribute('role', 'status'); notice.setAttribute('aria-live', 'polite');
    const title = document.createElement('strong'); title.textContent = item.title || 'A note from Home';
    const message = document.createElement('p'); message.textContent = item.message || '';
    const close = document.createElement('button'); close.type = 'button'; close.setAttribute('aria-label', 'Dismiss announcement'); close.textContent = '×'; close.addEventListener('click', () => { rememberDismissal(item.id); notice.remove(); shownId = null; renderLauncher(); });
    notice.append(title, message, close); document.body.appendChild(notice);
  }

  async function post(name, body) {
    const response = await fetch(rpc(name), { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store' });
    if (!response.ok) throw new Error(`Home Beacon request failed (${response.status})`);
    return response.json();
  }
  async function refresh() {
    const [feedResult, configResult] = await Promise.allSettled([
      post('home_beacon_public_feed', { p_project_id: projectId }),
      post('home_beacon_public_config', { p_project_id: projectId }),
    ]);
    if (feedResult.status === 'fulfilled') {
      activeAnnouncements = Array.isArray(feedResult.value) ? feedResult.value : [];
      lastFetchAt = new Date();
      lastFetchOk = true;
      const nextAnnouncement = activeAnnouncements.find((item) => !dismissed.has(item.id));
      if (nextAnnouncement) display(nextAnnouncement);
      else if (activeAnnouncements.length === 0) { document.querySelector('.hb-notice')?.remove(); shownId = null; }
    } else lastFetchOk = false;
    const configLoaded = configResult.status === 'fulfilled';
    if (configLoaded) {
      const config = configResult.value;
      publicConfig = Array.isArray(config) ? config[0] : config;
      syncMaintenance();
    }
    renderLauncher();
    if (configLoaded) refreshOpenPanel();
  }
  function syncMaintenance() {
    let overlay = document.querySelector('.hb-maintenance');
    if (publicConfig?.maintenance_mode) {
      if (!overlay) { overlay = document.createElement('main'); overlay.className = 'hb-maintenance'; document.body.appendChild(overlay); }
      overlay.replaceChildren(); const title = document.createElement('h1'); title.textContent = 'A little housework is underway';
      const message = document.createElement('p'); message.textContent = publicConfig.maintenance_message || 'We’ll be back shortly.'; overlay.append(title, message);
      document.querySelector('.hb-notice')?.remove(); shownId = null;
    } else overlay?.remove();
  }
  async function sendHeartbeat() { try { await post('home_beacon_client_heartbeat', { p_project_id: projectId, p_client_version: VERSION }); } catch { /* heartbeat is best effort */ } }

  function renderPanel() {
    document.querySelector('.hb-panel')?.remove();
    const panel = document.createElement('section'); panel.className = 'hb-panel'; panel.setAttribute('aria-label', 'Home Beacon house panel');
    const close = document.createElement('button'); close.className = 'hb-close'; close.type = 'button'; close.setAttribute('aria-label', 'Close panel'); close.textContent = '×'; close.addEventListener('click', () => panel.remove());
    const title = document.createElement('h3'); title.textContent = 'Your neighborhood'; panel.append(close, title);
    const status = document.createElement('p'); status.textContent = `Feed fetch: ${lastFetchOk ? `succeeded ${lastFetchAt?.toLocaleTimeString() || ''}` : 'not yet confirmed'}.`; panel.append(status);
    const displayed = document.createElement('p'); displayed.textContent = shownId ? 'An announcement is currently displayed.' : 'No announcement is currently displayed.'; panel.append(displayed);
    const version = document.createElement('p'); version.textContent = `House client v${VERSION}`; panel.append(version);
    if (directory.length) { const heading = document.createElement('p'); heading.textContent = 'Around the neighborhood'; panel.append(heading); directory.forEach((house) => { const link = document.createElement('a'); link.className = 'hb-link'; link.href = /^https?:\/\//i.test(house.url) ? house.url : `https://${house.url}`; link.target = '_blank'; link.rel = 'noreferrer'; link.textContent = `${house.icon || '⌂'} ${house.name}`; panel.append(link); }); }
    if (publicConfig?.feedback_enabled) {
      const form = document.createElement('form'); form.className = 'hb-field';
      const heading = document.createElement('p'); heading.textContent = 'Send a note to the house keeper';
      const senderLabel = document.createElement('label'); senderLabel.className = 'hb-feedback-label'; senderLabel.textContent = 'Your name or project';
      const senderName = document.createElement('input'); senderName.type = 'text'; senderName.id = 'hb-sender-name'; senderName.className = 'hb-feedback-sender'; senderName.maxLength = 80; senderName.required = true; senderName.autocomplete = 'name'; senderName.placeholder = 'e.g. my project or house name'; senderLabel.htmlFor = senderName.id;
      const categoryLabel = document.createElement('label'); categoryLabel.className = 'hb-feedback-label'; categoryLabel.textContent = 'What is this about?';
      const category = document.createElement('select'); category.id = 'hb-feedback-category'; categoryLabel.htmlFor = category.id; [['idea','Idea'],['issue','Issue'],['other','Other']].forEach(([value,text]) => { const option = document.createElement('option'); option.value=value; option.textContent=text; category.append(option); });
      const messageLabel = document.createElement('label'); messageLabel.className = 'hb-feedback-label'; messageLabel.textContent = 'Your note';
      const message = document.createElement('textarea'); message.id = 'hb-feedback-message'; message.className = 'hb-feedback-message'; messageLabel.htmlFor = message.id; message.maxLength=1200; message.required=true; message.placeholder='What would you like them to know?';
      const honeypot = document.createElement('input'); honeypot.type='text'; honeypot.autocomplete='off'; honeypot.tabIndex=-1; honeypot.setAttribute('aria-hidden','true'); honeypot.style.cssText='position:absolute;left:-10000px';
      const submit = document.createElement('button'); submit.className='hb-submit'; submit.textContent='Send feedback';
      const result = document.createElement('p'); result.setAttribute('aria-live','polite');
      form.append(heading, senderLabel, senderName, categoryLabel, category, messageLabel, message, honeypot, submit, result);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!senderName.value.trim() || !message.value.trim()) return;
        submit.disabled = true;
        try {
          const ok = await post('home_beacon_submit_feedback', { p_project_id: projectId, p_category: category.value, p_message: message.value, p_sender_name: senderName.value.trim(), p_website: honeypot.value });
          result.textContent = ok ? 'Thanks — your note was sent.' : 'Could not send right now. Please try again later.';
          result.className = ok ? 'hb-success' : '';
          if (ok) { senderName.value = ''; message.value = ''; }
        } catch { result.textContent = 'Could not send right now. Please try again later.'; }
        finally { submit.disabled = false; }
      });
      panel.append(form);
    }
    document.body.appendChild(panel);
  }
  function refreshOpenPanel() {
    const panel = document.querySelector('.hb-panel');
    if (!panel) return;
    const senderName = panel.querySelector('.hb-feedback-sender');
    const message = panel.querySelector('.hb-feedback-message');
    if (senderName?.value || message?.value) return;
    renderPanel();
  }
  async function openNeighborhood() {
    try { const result = await post('home_beacon_public_directory', { p_project_id: projectId }); directory = Array.isArray(result) ? result : []; } catch { directory = []; }
    renderPanel();
  }
  let launcher;
  function renderLauncher() {
    if (!launcher || !launcher.isConnected) { launcher=document.createElement('button'); launcher.className='hb-launcher'; launcher.type='button'; launcher.addEventListener('click', openNeighborhood); document.body.appendChild(launcher); }
    launcher.dataset.ok=String(lastFetchOk); launcher.replaceChildren(); const dot=document.createElement('i'); const label=document.createElement('span');
    label.textContent = lastFetchAt ? `Home Beacon · ${lastFetchOk ? 'feed checked' : 'offline'}` : 'Home Beacon'; launcher.append(dot,label); launcher.title = `${lastFetchOk ? 'Last feed fetch' : 'Feed fetch not confirmed'}: ${lastFetchAt?.toLocaleString() || 'never'}; ${shownId ? 'announcement displayed' : 'no announcement displayed'}`;
  }
  renderLauncher(); refresh(); sendHeartbeat();
  const timer = window.setInterval(() => { if (!document.hidden) { refresh(); sendHeartbeat(); } }, 60_000);
  window.addEventListener('pagehide', () => window.clearInterval(timer), { once: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); sendHeartbeat(); } });
})();
