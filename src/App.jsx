import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Check, CheckCheck,
  ChevronDown, CircleHelp, Clock3, Command, ExternalLink, Github, Globe2, House,
  LayoutGrid, Link2, ListFilter, LoaderCircle, LogOut, Megaphone, Menu, MoreHorizontal, Plus, Radio,
  Search, Send, Settings2, ShieldCheck, Smartphone, Sparkles, X, Zap, CalendarDays, Map, List, MessageSquare, Pause, Play, Undo2, Pencil, Download, Trash2,
} from 'lucide-react';
import { supabase, supabaseConfigured, supabasePublishableKey, supabaseUrl, toBroadcast, toHouse } from './lib/supabase.js';
import { houseHref, normalizeHouseUrl } from './lib/house-url.js';
import { getAnnouncementStatus } from './lib/announcement-status.js';
import './feedback.css';
import './pwa.css';
import './house-delete.css';

const SEED_HOUSES = [
  { id: 'h1', name: 'Pocket Pantry', description: 'A little home for your recipes.', url: 'pocket-pantry.vercel.app', type: 'Web app', icon: '🥑', color: 'mint', tags: ['Food', 'Personal'], status: 'live', checked: '2 min ago', repo: 'pocket-pantry' },
  { id: 'h2', name: 'Mtaa Market', description: 'Find good things nearby.', url: 'mtaa-market.vercel.app', type: 'Web app', icon: '🧺', color: 'peach', tags: ['Community'], status: 'live', checked: '4 min ago', repo: 'mtaa-market' },
  { id: 'h3', name: 'Daylight', description: 'A softer way to plan your day.', url: 'daylight-planner.vercel.app', type: 'Web app', icon: '☀️', color: 'yellow', tags: ['Productivity'], status: 'live', checked: '5 min ago', repo: 'daylight-planner' },
  { id: 'h4', name: 'Kioo Budget', description: 'Keep your money in view.', url: 'kioo-budget.vercel.app', type: 'Web app', icon: '◒', color: 'lilac', tags: ['Finance'], status: 'unknown', checked: 'Not checked yet', repo: 'kioo-budget' },
];
const SEED_BROADCASTS = [
  { id: 'b1', title: 'A little heads up', message: 'Pocket Pantry has a fresh new look. Come have a peek!', audience: 'Pocket Pantry', kind: 'Banner', time: 'Today, 10:42 AM', status: 'Live', color: 'blue' },
  { id: 'b2', title: 'Welcome to the neighborhood', message: 'A new house just joined the block. Say hello to Daylight.', audience: 'All houses', kind: 'Notice', time: 'Yesterday, 4:18 PM', status: 'Ended', color: 'peach' },
];
const NAV = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'houses', label: 'Your houses', icon: House, countKey: 'houses' },
  { id: 'broadcasts', label: 'Signal Center', icon: Megaphone, countKey: 'broadcasts' },
  { id: 'feedback', label: 'Feedback inbox', icon: MessageSquare },
  { id: 'activity', label: 'Activity feed', icon: Activity },
];

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function load(key, fallback) {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}

function Modal({ title, eyebrow, onClose, children, wide = false }) {
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <button className="icon-button modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h2>{title}</h2>
      {children}
    </section>
  </div>;
}

function InstallGuide({ onClose }) {
  return <Modal title="Home Beacon on your desktop" eyebrow="A DESKTOP-READY PROJECT HOME" onClose={onClose}>
    <div className="install-guide">
      <p className="modal-intro">Install Home Beacon as its own app window and launch it from your desktop, dock, or app menu. Your same sign-in, houses, announcements, and inbox stay available.</p>
      <div className="install-guide-card"><strong>Chrome or Microsoft Edge</strong><span>Use the install icon in the address bar, or open the browser menu and choose “Install Home Beacon”.</span></div>
      <div className="install-guide-card"><strong>Safari on macOS</strong><span>Choose <b>File → Add to Dock</b> to keep Home Beacon in your Dock and open it as an app.</span></div>
      <div className="install-guide-card"><strong>Firefox on desktop</strong><span>Open Home Beacon in a browser tab; Firefox desktop does not offer manifest-based PWA installation.</span></div>
      <div className="modal-footnote"><ShieldCheck size={14} /> The installed app uses the same secure website and account. Internet is still required to sync your workspace and contact Supabase.</div>
    </div>
  </Modal>;
}

function HouseMark({ house, size = 'large' }) {
  return <div className={`house-mark ${house.color || 'mint'} ${size}`} aria-hidden="true">{house.icon || '⌂'}</div>;
}

function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(supabaseConfigured);
  const [authError, setAuthError] = useState('');
  const [isPreview, setIsPreview] = useState(!supabaseConfigured);
  const isDemo = isPreview || !supabaseConfigured;
  const [houses, setHouses] = useState(() => supabaseConfigured ? [] : load('beacon-houses', SEED_HOUSES));
  const [broadcasts, setBroadcasts] = useState(() => supabaseConfigured ? [] : load('beacon-broadcasts', SEED_BROADCASTS));
  const [activeTab, setActiveTab] = useState(() => {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    return NAV.some((item) => item.id === requestedTab) ? requestedTab : 'overview';
  });
  const [search, setSearch] = useState('');
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [showAddHouse, setShowAddHouse] = useState(false);
  const [integrationHouse, setIntegrationHouse] = useState(null);
  const [houseLinkForm, setHouseLinkForm] = useState('');
  const [housePendingDeletion, setHousePendingDeletion] = useState(null);
  const [deleteConfirmationName, setDeleteConfirmationName] = useState('');
  const [deletingHouse, setDeletingHouse] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [isAppInstalled, setIsAppInstalled] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
  const [toast, setToast] = useState('');
  const [filters, setFilters] = useState('All houses');
  const [form, setForm] = useState({ title: '', message: '', audience: 'all', kind: 'Banner' });
  const [houseForm, setHouseForm] = useState({ name: '', url: '', type: 'Web app', description: '', repo: '' });
  const [broadcastSelected, setBroadcastSelected] = useState({});
  const [theme, setTheme] = useState(() => localStorage.getItem('beacon-theme') || 'sunlit');
  const [houseLayout, setHouseLayout] = useState(() => localStorage.getItem('beacon-layout') || 'map');
  const [feedback, setFeedback] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [activityItems, setActivityItems] = useState([]);
  const [integrationForm, setIntegrationForm] = useState({ repo: '' });
  const [editingBroadcastId, setEditingBroadcastId] = useState(null);
  const [announcementState, setAnnouncementState] = useState('active');
  const [announcementStarts, setAnnouncementStarts] = useState('');
  const [announcementEnds, setAnnouncementEnds] = useState('');

  useEffect(() => {
    if (!supabaseConfigured) { setAuthLoading(false); return undefined; }
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) setAuthError(error.message);
      setSession(data?.session ?? null);
      setAuthLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) setIsPreview(false);
      setAuthLoading(false);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    const onBeforeInstall = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => { setIsAppInstalled(true); setInstallPrompt(null); setToast('Home Beacon is installed and ready in your app menu.'); };
    const displayMode = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = () => setIsAppInstalled(Boolean(displayMode?.matches) || navigator.standalone === true);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    displayMode?.addEventListener?.('change', onDisplayModeChange);
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* optional offline shell */ });
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      displayMode?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  useEffect(() => {
    if (!isDemo) return;
    localStorage.setItem('beacon-houses', JSON.stringify(houses));
  }, [houses, isDemo]);
  useEffect(() => {
    if (!isDemo) return;
    localStorage.setItem('beacon-broadcasts', JSON.stringify(broadcasts));
  }, [broadcasts, isDemo]);

  useEffect(() => {
    if (isDemo || !session?.user?.id) return undefined;
    let alive = true;
    const refreshCloudData = async () => {
      const [projectResult, announcementResult] = await Promise.all([
        supabase.from('home_beacon_projects').select('*').order('created_at', { ascending: false }),
        supabase.from('home_beacon_announcements').select('*').order('created_at', { ascending: false }),
      ]);
      if (!alive) return;
      if (projectResult.error || announcementResult.error) {
        setToast(projectResult.error?.message || announcementResult.error?.message || 'Could not load workspace data.');
        return;
      }
      setHouses((projectResult.data ?? []).map(toHouse));
      setBroadcasts((announcementResult.data ?? []).map(toBroadcast));
    };
    refreshCloudData();
    const channel = supabase.channel(`home-beacon:${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'home_beacon_projects', filter: `owner_id=eq.${session.user.id}` }, refreshCloudData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'home_beacon_announcements', filter: `owner_id=eq.${session.user.id}` }, refreshCloudData)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [isDemo, session?.user?.id]);

  useEffect(() => {
    if (activeTab === 'feedback' && !isDemo) loadFeedback();
    if (activeTab === 'activity') loadGithubActivity();
  }, [activeTab, isDemo, houses.length]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const filteredHouses = useMemo(() => houses.filter((house) => {
    const matchesSearch = `${house.name} ${house.description} ${house.tags.join(' ')}`.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filters === 'All houses' || (filters === 'Live' && house.status === 'live') || (filters === 'Needs setup' && house.status === 'unknown');
    return matchesSearch && matchesFilter;
  }), [houses, search, filters]);

  const openBroadcast = () => {
    setEditingBroadcastId(null);
    setForm({ title: '', message: '', audience: 'all', kind: 'Banner' });
    setAnnouncementState('active'); setAnnouncementStarts(''); setAnnouncementEnds('');
    setBroadcastSelected({});
    setShowBroadcast(true);
  };

  const editBroadcast = (item) => {
    setEditingBroadcastId(item.id);
    setForm({ title: item.title, message: item.message, audience: item.all_houses ? 'all' : 'selected', kind: item.kind });
    setAnnouncementState(item.state || 'draft');
    setAnnouncementStarts(toLocalDateTime(item.starts_at));
    setAnnouncementEnds(toLocalDateTime(item.ends_at));
    setBroadcastSelected(Object.fromEntries((item.project_ids || []).map((id) => [id, true])));
    setShowBroadcast(true);
  };

  const integrationSnippet = integrationHouse ? `<script defer src="${window.location.origin}/home-beacon.js?v=2.2.0" data-project-id="${integrationHouse.id}" data-supabase-url="${supabaseUrl}" data-publishable-key="${supabasePublishableKey}"></script>` : '';
  const copyIntegrationSnippet = async () => {
    try {
      await navigator.clipboard.writeText(integrationSnippet);
      setToast('House integration snippet copied.');
    } catch {
      setToast('Copy was blocked. Select the snippet and copy it manually.');
    }
  };
  const copyNativeIntegrationConfig = async () => {
    if (isDemo || !integrationHouse) { setToast('Sign in to a shared workspace to copy live app settings.'); return; }
    const config = { project_id: integrationHouse.id, supabase_url: supabaseUrl, publishable_key: supabasePublishableKey };
    try {
      await navigator.clipboard.writeText(JSON.stringify(config, null, 2));
      setToast('Public Home Beacon app settings copied.');
    } catch {
      setToast('Copy was blocked. You can select the settings shown here and copy them manually.');
    }
  };
  const toggleManagedHouseFeedback = async () => {
    if (!integrationHouse) return;
    const enabled = !integrationHouse.feedbackEnabled;
    const saved = await updateHouse(integrationHouse, { feedback_enabled: enabled, feedbackEnabled: enabled });
    if (saved) {
      setIntegrationHouse({ ...integrationHouse, feedbackEnabled: enabled });
      setToast(`Visitor feedback ${enabled ? 'enabled' : 'disabled'} for ${integrationHouse.name}.`);
    }
  };
  const openHouseIntegration = (house) => {
    setIntegrationForm({ repo: house.repo || '' });
    setHouseLinkForm(house.url || '');
    setIntegrationHouse(house);
  };

  const saveHouseLink = async (event) => {
    event.preventDefault();
    if (!integrationHouse) return;
    const url = normalizeHouseUrl(houseLinkForm);
    if (!url) { setToast('Enter a valid public HTTP(S) link, such as a direct .apk download or Play Store listing.'); return; }
    const saved = await updateHouse(integrationHouse, { url });
    if (!saved) return;
    setIntegrationHouse({ ...integrationHouse, url });
    setHouseLinkForm(url);
    setToast('Android app link saved.');
  };

  const deleteHouse = async (event) => {
    event.preventDefault();
    const house = housePendingDeletion;
    if (!house || deletingHouse || deleteConfirmationName.trim() !== house.name) return;
    setDeletingHouse(true);

    if (!isDemo) {
      const { data, error } = await supabase.from('home_beacon_projects').delete()
        .eq('id', house.id).eq('owner_id', session.user.id).select('id').maybeSingle();
      if (error || !data) {
        setDeletingHouse(false);
        setToast(`Could not delete ${house.name}: ${error?.message || 'House not found or you do not have permission.'}`);
        return;
      }
    }

    setHouses((items) => items.filter((item) => item.id !== house.id));
    setFeedback((items) => items.filter((item) => item.project_id !== house.id));
    setBroadcasts((items) => items.map((item) => {
      const projectIds = item.project_ids || [];
      if (!projectIds.includes(house.id)) return item;
      const remainingIds = projectIds.filter((id) => id !== house.id);
      const allHouses = item.all_houses === true || item.audience === 'All houses';
      return {
        ...item,
        project_ids: remainingIds,
        audience: allHouses ? item.audience : `${remainingIds.length} selected ${remainingIds.length === 1 ? 'house' : 'houses'}`,
      };
    }));

    let cleanupFailed = false;
    if (!isDemo) {
      const { data: targetedAnnouncements, error } = await supabase.from('home_beacon_announcements')
        .select('id, project_ids').eq('owner_id', session.user.id).eq('all_houses', false)
        .contains('project_ids', [house.id]);
      if (error) cleanupFailed = true;
      else if (targetedAnnouncements?.length) {
        const results = await Promise.all(targetedAnnouncements.map((announcement) => supabase
          .from('home_beacon_announcements')
          .update({ project_ids: announcement.project_ids.filter((id) => id !== house.id), updated_at: new Date().toISOString() })
          .eq('id', announcement.id).eq('owner_id', session.user.id)));
        cleanupFailed = results.some((result) => result.error);
      }
    }

    setIntegrationHouse(null);
    setHousePendingDeletion(null);
    setDeleteConfirmationName('');
    setDeletingHouse(false);
    setToast(cleanupFailed
      ? `${house.name} was deleted. Some announcement targeting could not be cleaned up; those signals will no longer reach this house.`
      : `${house.name} was deleted. Its Home Beacon feedback was removed too.`);
  };

  const publishBroadcast = async (event) => {
    event.preventDefault();
    if (!form.message.trim()) return;
    const startsAt = announcementStarts ? new Date(announcementStarts) : new Date();
    const endsAt = announcementEnds ? new Date(announcementEnds) : null;
    if (announcementState === 'scheduled' && (!announcementStarts || startsAt <= new Date())) { setToast('Choose a future start time for a scheduled signal.'); return; }
    if (endsAt && endsAt <= startsAt) { setToast('The end time must be after the start time.'); return; }
    const projectIds = Object.entries(broadcastSelected).filter(([, selected]) => selected).map(([id]) => id);
    const targetHouses = form.audience === 'all' ? houses.length : projectIds.length;
    if (form.audience === 'selected' && targetHouses === 0) { setToast('Choose at least one house first.'); return; }
    const audience = form.audience === 'all' ? 'All houses' : `${targetHouses} selected ${targetHouses === 1 ? 'house' : 'houses'}`;
    const payload = {
      title: form.title.trim() || 'A note from Home', message: form.message.trim(), kind: form.kind,
      all_houses: form.audience === 'all', project_ids: form.audience === 'all' ? [] : projectIds,
      state: announcementState, is_active: announcementState !== 'draft',
      starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() || null,
    };
    const status = getAnnouncementStatus({ state: announcementState, is_active: announcementState !== 'draft' && announcementState !== 'paused', starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() || null });
    if (isDemo) {
      if (editingBroadcastId) {
        setBroadcasts((items) => items.map((item) => item.id === editingBroadcastId ? { ...item, ...payload, audience, status, time: item.time } : item));
      } else {
        setBroadcasts((items) => [{ id: crypto.randomUUID(), ...payload, audience, time: 'Just now', status, color: 'blue' }, ...items]);
      }
      setToast(`Saved only in this browser for ${audience.toLowerCase()}.`);
    } else if (editingBroadcastId) {
      const { data, error } = await supabase.from('home_beacon_announcements').update(payload).eq('id', editingBroadcastId).select().single();
      if (error) { setToast(`Could not update announcement: ${error.message}`); return; }
      setBroadcasts((items) => items.map((item) => item.id === editingBroadcastId ? toBroadcast(data) : item));
      setToast(announcementState === 'draft' ? 'Draft updated.' : status === 'Scheduled' ? 'Announcement scheduled.' : 'Announcement published.');
    } else {
      const { data, error } = await supabase.from('home_beacon_announcements').insert({ ...payload, owner_id: session.user.id }).select().single();
      if (error) { setToast(`Could not save announcement: ${error.message}`); return; }
      setBroadcasts((items) => [toBroadcast(data), ...items.filter((item) => item.id !== data.id)]);
      setToast(announcementState === 'draft' ? 'Draft saved.' : status === 'Scheduled' ? 'Announcement scheduled.' : 'Announcement published.');
    }
    setEditingBroadcastId(null);
    setShowBroadcast(false);
    setActiveTab('broadcasts');
  };

  const addHouse = async (event) => {
    event.preventDefault();
    if (!houseForm.name.trim() || !houseForm.url.trim()) return;
    const rawUrl = normalizeHouseUrl(houseForm.url);
    if (!rawUrl) { setToast('Enter a valid public website URL, such as my-app.onrender.com.'); return; }
    const project = {
      name: houseForm.name.trim(), description: houseForm.description.trim() || 'A new house in your neighborhood.',
      url: rawUrl, project_type: houseForm.type, icon: houseForm.type === 'Android app' ? '📱' : '⌂',
      color: ['mint', 'peach', 'yellow', 'lilac'][houses.length % 4],
      tags: [houseForm.type === 'Android app' ? 'Android' : 'Web'],
      github_repo: houseForm.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, ''),
      discoverable: false, feedback_enabled: false, maintenance_mode: false,
    };
    let next;
    if (isDemo) {
      next = { ...project, id: crypto.randomUUID(), type: project.project_type, status: 'unknown', checked: 'Not checked yet', repo: project.github_repo };
      setHouses((current) => [next, ...current]);
    } else {
      const { data, error } = await supabase.from('home_beacon_projects').insert({ ...project, owner_id: session.user.id }).select().single();
      if (error) { setToast(`Could not add house: ${error.message}`); return; }
      next = toHouse(data);
      setHouses((current) => [next, ...current.filter((item) => item.id !== next.id)]);
    }
    setHouseForm({ name: '', url: '', type: 'Web app', description: '', repo: '' });
    setShowAddHouse(false);
    setActiveTab('houses');
    setToast(isDemo ? `${next.name} was added to this browser preview.` : `${next.name} is now in your shared neighborhood.`);
  };

  const updateHouse = async (house, updates) => {
    const updated = { ...house, ...updates, ...(updates.github_repo !== undefined ? { repo: updates.github_repo } : {}) };
    if (!isDemo) {
      const allowed = ['discoverable','feedback_enabled','maintenance_mode','maintenance_message','maintenance_until','github_repo','url'];
      const dbUpdates = Object.fromEntries(Object.entries(updates).filter(([key]) => allowed.includes(key)));
      const { error } = await supabase.from('home_beacon_projects').update(dbUpdates).eq('id', house.id);
      if (error) { setToast(`Could not update ${house.name}: ${error.message}`); return false; }
    }
    setHouses((current) => current.map((item) => item.id === house.id ? updated : item));
    return true;
  };

  const setMaintenance = async (house, enabled) => {
    let updates;
    if (enabled) {
      const message = window.prompt('Maintenance message shown to visitors:', house.maintenanceMessage || 'We’ll be back shortly.');
      if (message === null) return;
      const untilText = window.prompt('Auto-expire in hours (1–168). Leave blank for no automatic expiry:', '2');
      if (untilText === null) return;
      const hours = untilText.trim() ? Number(untilText) : null;
      if (hours !== null && (!Number.isFinite(hours) || hours < 1 || hours > 168)) { setToast('Choose an expiry between 1 and 168 hours, or leave it blank.'); return; }
      updates = { maintenance_mode: true, maintenance_message: message.trim() || 'We’ll be back shortly.', maintenance_until: hours ? new Date(Date.now() + hours * 3600000).toISOString() : null };
    } else updates = { maintenance_mode: false, maintenance_until: null };
    const saved = await updateHouse(house, { maintenance: enabled, maintenanceMessage: updates.maintenance_message || house.maintenanceMessage, maintenanceUntil: updates.maintenance_until || '', ...updates });
    if (!saved) return;
    setToast(enabled ? `Maintenance enabled for ${house.name}. Undo is available on its card.` : `Maintenance ended for ${house.name}.`);
  };

  const toggleDiscoverability = async () => {
    const enabled = !houses.every((house) => house.discoverable);
    for (const house of houses) await updateHouse(house, { discoverable: enabled });
    setToast(enabled ? 'Houses opted into their shared neighborhood directory.' : 'Neighborhood directory visibility turned off.');
  };
  const toggleHouseFeedback = async (house) => {
    const enabled = !house.feedbackEnabled;
    const saved = await updateHouse(house, { feedback_enabled: enabled, feedbackEnabled: enabled });
    if (saved) setToast(`Visitor feedback ${enabled ? 'enabled' : 'disabled'} for ${house.name}.`);
  };
  const toggleFeedback = async () => {
    const enabled = !houses.every((house) => house.feedbackEnabled);
    const results = await Promise.all(houses.map((house) => updateHouse(house, { feedback_enabled: enabled, feedbackEnabled: enabled })));
    const succeeded = results.filter(Boolean).length;
    setToast(succeeded === houses.length
      ? `Visitor feedback ${enabled ? 'enabled' : 'disabled'} for all houses.`
      : `Updated ${succeeded} of ${houses.length} houses. Check any error notices and retry the remaining houses.`);
  };
  const loadFeedback = async () => {
    if (isDemo) { setToast('Feedback inbox requires a signed-in shared workspace.'); return; }
    setFeedbackLoading(true);
    const { data, error } = await supabase.from('home_beacon_feedback').select('*').order('created_at', { ascending: false });
    if (error) setToast(`Could not load feedback: ${error.message}`);
    else setFeedback(data || []);
    setFeedbackLoading(false);
  };
  const updateFeedback = async (id, status) => {
    const { error } = await supabase.from('home_beacon_feedback').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { setToast(`Could not update feedback: ${error.message}`); return; }
    setFeedback((items) => items.map((item) => item.id === id ? { ...item, status } : item));
  };
  const setBroadcastStatus = async (item, state) => {
    const patch = { state, is_active: state === 'active' || state === 'scheduled', updated_at: new Date().toISOString() };
    const startsAt = item.starts_at ? item.starts_at : new Date().toISOString();
    const status = getAnnouncementStatus({ ...item, ...patch, starts_at: startsAt });
    if (isDemo) setBroadcasts((items) => items.map((row) => row.id === item.id ? { ...row, ...patch, status } : row));
    else {
      const { error } = await supabase.from('home_beacon_announcements').update(patch).eq('id', item.id);
      if (error) { setToast(`Could not update announcement: ${error.message}`); return; }
      setBroadcasts((items) => items.map((row) => row.id === item.id ? { ...row, ...patch, status } : row));
    }
    setToast(state === 'paused' ? 'Announcement paused.' : state === 'withdrawn' ? 'Announcement withdrawn.' : 'Announcement resumed.');
  };
  const saveIntegrationSettings = async () => {
    if (!integrationHouse) return;
    const repo = integrationForm.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/$/, '');
    const saved = await updateHouse(integrationHouse, { github_repo: repo });
    if (!saved) return;
    setIntegrationHouse(null);
    setToast('Project connections saved.');
  };

  const loadGithubActivity = async () => {
    const repos = houses.map((house) => ({ house, repo: house.repo?.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/$/, '') })).filter(({ repo }) => /^[\w.-]+\/[\w.-]+$/.test(repo));
    if (!repos.length) { setActivityItems([]); setToast('Add a public GitHub repository to a house to load commit and deployment activity.'); return; }
    const results = await Promise.all(repos.slice(0, 4).map(async ({ house, repo }) => {
      try {
        const [commitResponse, deploymentResponse] = await Promise.all([
          fetch(`https://api.github.com/repos/${repo}/commits?per_page=5`, { headers: { Accept: 'application/vnd.github+json' } }),
          fetch(`https://api.github.com/repos/${repo}/deployments?per_page=3`, { headers: { Accept: 'application/vnd.github+json' } }),
        ]);
        if ((commitResponse.status === 403 && commitResponse.headers.get('x-ratelimit-remaining') === '0') || (deploymentResponse.status === 403 && deploymentResponse.headers.get('x-ratelimit-remaining') === '0')) setToast('GitHub’s public API rate limit was reached. Try refreshing later.');
        const commits = commitResponse.ok ? await commitResponse.json() : [];
        const deployments = deploymentResponse.ok ? await deploymentResponse.json() : [];
        const commitItems = commits.map((commit) => ({
          id: `${house.id}:${commit.sha}`, source: 'GitHub', title: `${house.name} · ${commit.commit.message.split('\n')[0]}`,
          description: `${commit.commit.author?.name || commit.author?.login || 'A contributor'} · ${commit.sha.slice(0, 7)}`,
          time: new Date(commit.commit.author?.date || commit.commit.committer?.date).toLocaleString(),
          sortAt: commit.commit.author?.date || commit.commit.committer?.date, url: commit.html_url,
        }));
        const deploymentItems = await Promise.all(deployments.slice(0, 3).map(async (deployment) => {
          let status = null;
          if (Number.isInteger(deployment.id)) {
            try {
              const statusResponse = await fetch(`https://api.github.com/repos/${repo}/deployments/${deployment.id}/statuses?per_page=1`, { headers: { Accept: 'application/vnd.github+json' } });
              if (statusResponse.ok) status = (await statusResponse.json())[0] || null;
            } catch { /* deployment record is still useful without a status */ }
          }
          const deploymentUrl = [status?.environment_url, status?.target_url].find((url) => typeof url === 'string' && /^https?:\/\//i.test(url));
          return {
            id: `${house.id}:deployment:${deployment.id}`, source: 'Deployment',
            title: `${house.name} · ${status?.state || 'Deployment created'}`,
            description: [deployment.environment, deployment.ref, status?.description].filter(Boolean).join(' · '),
            time: new Date(status?.created_at || deployment.created_at).toLocaleString(),
            sortAt: status?.created_at || deployment.created_at,
            url: deploymentUrl || `https://github.com/${repo}/deployments`,
          };
        }));
        return [...commitItems, ...deploymentItems];
      } catch { return []; }
    }));
    setActivityItems(results.flat().sort((a, b) => new Date(b.sortAt) - new Date(a.sortAt)));
  };

  const signInWithGitHub = async () => {
    setAuthError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: window.location.origin },
    });
    if (error) setAuthError(error.message);
  };

  const enterPreview = () => {
    setHouses(load('beacon-houses', SEED_HOUSES));
    setBroadcasts(load('beacon-broadcasts', SEED_BROADCASTS));
    setIsPreview(true);
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) setToast(`Could not sign out: ${error.message}`);
    else { setSession(null); setIsPreview(false); setHouses([]); setBroadcasts([]); }
  };

  const markAllRead = () => { setShowNotifications(false); setToast('You’re all caught up.'); };
  const installApp = async () => {
    if (isAppInstalled) { setToast('Home Beacon is already installed on this device.'); return; }
    if (!installPrompt) { setShowInstallGuide(true); return; }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') setToast('Home Beacon is installing. Find it in your apps or dock.');
    } catch { setShowInstallGuide(true); }
    setInstallPrompt(null);
  };

  if (supabaseConfigured && authLoading && !isPreview) return <div className="auth-loading"><LoaderCircle size={26} /><span>Opening your Home Beacon…</span></div>;
  if (supabaseConfigured && !session && !isPreview) return <div className="auth-page"><div className="auth-brand"><span className="brand-symbol"><img className="brand-mark-img" src="/favicon.svg" alt="" /></span><span className="brand-copy"><strong>home beacon</strong><small>YOUR PROJECT HOME</small></span></div><section className="auth-card"><div className="auth-illustration"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><span className="auth-house">⌂</span><span className="auth-star star-one">✳</span><span className="auth-star star-two">✦</span></div><div className="eyebrow">WELCOME BACK, HOME KEEPER</div><h1>Your projects,<br />all under one roof.</h1><p>Sign in to manage your houses and send announcements from one calm place.</p>{authError && <div className="auth-error">{authError}</div>}<button className="button button-primary auth-signin" onClick={signInWithGitHub}><Github size={17} /> Continue with GitHub</button><button className="button button-secondary auth-install" onClick={installApp}><Download size={15} /> {isAppInstalled ? 'Installed on this device' : 'Install Home Beacon'}</button><div className="auth-security"><ShieldCheck size={14} /> Your workspace is private to your account.</div><button className="auth-preview-link" onClick={enterPreview}>Just exploring? Open the sample preview</button></section><div className="auth-bottom">A home for the things you make <span>·</span> Home Beacon</div>{showInstallGuide && <InstallGuide onClose={() => setShowInstallGuide(false)} />}</div>;

  return <div className={`app-shell theme-${theme}`}>
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <button className="brand" onClick={() => { setActiveTab('overview'); setMobileNav(false); }}>
        <span className="brand-symbol"><img className="brand-mark-img" src="/favicon.svg" alt="" /></span>
        <span className="brand-copy"><strong>home beacon</strong><small>YOUR PROJECT HOME</small></span>
      </button>
      <div className="workspace-card">
        <div className="workspace-avatar">K</div><div className="workspace-copy"><strong>My neighborhood</strong><small>Personal workspace</small></div><ChevronDown size={15} className="muted-icon" />
      </div>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        {NAV.map(({ id, label, icon: Icon, countKey }) => <button key={id} className={`nav-item ${activeTab === id ? 'active' : ''}`} onClick={() => { setActiveTab(id); setMobileNav(false); }}>
          <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
          {countKey && <span className="nav-count">{countKey === 'houses' ? houses.length : broadcasts.length}</span>}
        </button>)}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-tip"><span className="tip-spark"><Sparkles size={15} /></span><strong>Your neighborhood, at a glance.</strong><p>Bring your projects together, one house at a time.</p><button onClick={() => setToast(isDemo ? 'Preview changes stay in this browser. Sign in to sync your workspace.' : 'Your workspace is protected by your Supabase sign-in.')}>How it works <ArrowRight size={13} /></button></div>
      <div className="sidebar-bottom">
        <button className="sidebar-install-button" onClick={installApp} aria-label={isAppInstalled ? 'Home Beacon is installed' : 'Install Home Beacon on this device'}><Download size={16} /><span>{isAppInstalled ? 'Installed app' : 'Install desktop app'}</span></button>
        <button className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => { setActiveTab('settings'); setMobileNav(false); }}><Settings2 size={18} /><span>Settings</span></button>
        <div className="profile-row"><div className="profile-avatar">{session?.user?.email?.[0]?.toUpperCase() || 'K'}</div><div className="profile-copy"><strong>{session?.user?.email || 'Home Keeper'}</strong><small>{isDemo ? 'Local preview' : 'Signed in'}</small></div>{!isDemo && <button className="icon-button" aria-label="Sign out" onClick={signOut}><LogOut size={16} /></button>}</div>
      </div>
    </aside>
    {mobileNav && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileNav(false)} />}

    <main className="main-content">
      <header className="topbar">
        <button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={20} /></button>
        <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{activeTab === 'overview' ? 'Overview' : activeTab === 'houses' ? 'Your houses' : activeTab === 'broadcasts' ? 'Signal Center' : activeTab === 'feedback' ? 'Feedback inbox' : activeTab === 'activity' ? 'Activity feed' : 'Settings'}</strong></div>
        <div className="topbar-right">
          <span className={`preview-chip ${isDemo ? '' : 'connected'}`}><span />{isDemo ? 'LOCAL PREVIEW' : 'SYNCED'}</span>{isDemo && supabaseConfigured && <button className="button button-secondary sign-in-small" onClick={() => setIsPreview(false)}>Sign in to sync</button>}
          <div className="search-box"><Search size={16} /><input aria-label="Search houses" placeholder="Search houses..." value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></div>
          <div className="notification-wrap"><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setShowNotifications(!showNotifications)}><Bell size={18} /><span className="notification-dot" /></button>
            {showNotifications && <div className="notification-popover"><div className="popover-title"><strong>Notifications</strong><button onClick={markAllRead}>Mark all read</button></div><div className="popover-item"><span className="popover-icon mint"><CheckCheck size={16} /></span><div><strong>You’re all caught up</strong><p>New Home Beacon updates will show up here.</p><small>Dashboard inbox</small></div></div><div className="popover-footer">You’re all caught up <Check size={14} /></div></div>}
          </div>
          <button className="help-button" onClick={() => setToast('Home Beacon brings your projects into one calm, central view.')} aria-label="Help"><CircleHelp size={18} /></button>
        </div>
      </header>

      {activeTab === 'overview' && <div className="page-wrap">
        <div className="welcome-row"><div><div className="eyebrow welcome-eyebrow"><span className="status-pulse" /> YOUR CREATOR HOME {isDemo && <span className="sample-label">SAMPLE DATA</span>}</div><h1>Good things grow <span>together.</span></h1><p className="page-subtitle">A little home for all the things you’ve made.</p></div><button className="button button-primary" onClick={openBroadcast}><Megaphone size={16} /> Make an announcement</button></div>
        <section className="stats-grid" aria-label="Your neighborhood at a glance">
          <div className="stat-card"><div className="stat-top"><span className="stat-icon indigo"><House size={17} /></span><span className="stat-caption">YOUR NEIGHBORHOOD</span><MoreHorizontal size={18} className="stat-more" /></div><div className="stat-value">{houses.length}<span className="stat-unit"> houses</span></div><div className="stat-foot"><span className="stat-trend"><ArrowUpRight size={13} /> projects</span><span>all your projects, in one place</span></div><div className="stat-art art-houses"><span>⌂</span><span>⌂</span><span>⌂</span></div></div>
          <div className="stat-card"><div className="stat-top"><span className="stat-icon green"><Activity size={17} /></span><span className="stat-caption">REACHABILITY</span><span className="live-indicator neutral-status"><i /> NOT CHECKED</span></div><div className="stat-value">{houses.filter((house) => house.status === 'live').length}<span className="stat-unit"> / {houses.length}</span></div><div className="stat-foot"><span className="stat-trend neutral-trend"><Clock3 size={13} /> Checks off</span><span>health checks are not active yet</span></div><div className="mini-bars"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></div>
          <div className="stat-card"><div className="stat-top"><span className="stat-icon peach-icon"><Megaphone size={17} /></span><span className="stat-caption">LITTLE NOTES SENT</span><MoreHorizontal size={18} className="stat-more" /></div><div className="stat-value">{broadcasts.length}<span className="stat-unit"> notes</span></div><div className="stat-foot"><span className="stat-trend purple-trend"><ArrowUpRight size={13} /> making things happen</span><span>across your neighborhood</span></div><div className="bubble-art"><span>✳</span><span>✳</span><span>✳</span></div></div>
        </section>

        <section className="houses-section">
          <div className="section-heading"><div><div className="eyebrow">THE NEIGHBORHOOD</div><h2>Your houses <span className="heading-count">{houses.length}</span></h2><p>All the projects you’ve brought to life.</p></div><button className="button button-secondary" onClick={() => setShowAddHouse(true)}><Plus size={16} /> Add a house</button></div>
          <div className="filter-row"><div className="filter-pills">{['All houses', 'Live', 'Needs setup'].map((filter) => <button key={filter} onClick={() => setFilters(filter)} className={`filter-pill ${filters === filter ? 'selected' : ''}`}>{filter}{filter === 'All houses' && <span>{houses.length}</span>}</button>)}</div><div className="layout-switch"><button className={houseLayout === 'map' ? 'selected' : ''} onClick={() => { setHouseLayout('map'); localStorage.setItem('beacon-layout', 'map'); }} aria-label="Neighborhood map view"><Map size={14}/></button><button className={houseLayout === 'list' ? 'selected' : ''} onClick={() => { setHouseLayout('list'); localStorage.setItem('beacon-layout', 'list'); }} aria-label="House list view"><List size={14}/></button></div></div>
          {filteredHouses.length > 0 ? <div className={`house-grid ${houseLayout === 'map' ? 'neighborhood-map' : 'neighborhood-list'}`}>{filteredHouses.slice(0, 4).map((house) => <article key={house.id} className="house-card">
            <div className="house-card-top"><HouseMark house={house} /><button className="icon-button card-more" aria-label={house.type === 'Android app' ? `Manage ${house.name}` : `Connect ${house.name} to Home Beacon`} onClick={() => openHouseIntegration(house)}><MoreHorizontal size={19} /></button></div>
            <div className="house-name-row"><h3>{house.name}</h3><span className={`house-status ${house.status}`}><i />{house.status === 'live' ? 'Live' : 'Connect'}</span></div>
            <p className="house-description">{house.description}</p>
            <div className="house-tags">{house.tags.slice(0, 2).map((tag) => <span key={tag} className="tag">{tag}</span>)}<span className="tag type-tag">{house.type}</span></div>
            <div className="house-card-bottom"><span className="house-url"><Globe2 size={13} />{house.url}</span><a href={houseHref(house.url)} target="_blank" rel="noreferrer" className={`external-link ${house.type === 'Android app' ? 'app-download-link' : ''}`} aria-label={house.type === 'Android app' ? `Get ${house.name} app` : `Open ${house.name}`} title={house.type === 'Android app' ? 'Open APK download or app listing' : `Open ${house.name}`}>{house.type === 'Android app' ? <Download size={14} /> : <ExternalLink size={15} />}{house.type === 'Android app' && <span>Get app</span>}</a></div>
          </article>)}</div> : <div className="empty-state"><div className="empty-icon"><House size={23} /></div><h3>No houses found</h3><p>Try another search or filter to find a project.</p><button className="button button-secondary" onClick={() => { setSearch(''); setFilters('All houses'); }}>Clear filters</button></div>}
          {houses.length > 4 && <button className="view-all" onClick={() => setActiveTab('houses')}>See all {houses.length} houses <ArrowRight size={15} /></button>}
        </section>

        <section className="bottom-grid">
          <div className="activity-panel"><div className="panel-heading"><div><div className="eyebrow">THE LATEST</div><h2>Little notes <span className="heading-count">{broadcasts.length}</span></h2></div><button className="text-button" onClick={() => setActiveTab('broadcasts')}>See all <ArrowRight size={14} /></button></div>
            {broadcasts.slice(0, 2).map((item) => <div className="activity-item" key={item.id}><div className={`activity-icon ${item.color}`}><Megaphone size={16} /></div><div className="activity-copy"><div className="activity-title-row"><strong>{item.title}</strong><span className={`activity-status ${item.status.toLowerCase()}`}><i />{item.status}</span></div><p>{item.message}</p><div className="activity-meta"><span><Globe2 size={12} />{item.audience}</span><span>·</span><span>{item.time}</span></div></div><button className="activity-open" onClick={() => setActiveTab('broadcasts')} aria-label="View broadcast"><ArrowRight size={15} /></button></div>)}
          </div>
          <div className="quick-panel"><div className="eyebrow">A GOOD PLACE TO START</div><h2>Make it feel like home.</h2><p>Add a project or send a note to your neighborhood. You’re the keeper of this little corner of the internet.</p><div className="quick-actions"><button onClick={() => setShowAddHouse(true)}><span className="quick-icon lavender"><Plus size={16} /></span><span><strong>Add your first house</strong><small>Bring a project into the fold</small></span><ArrowRight size={15} className="quick-arrow" /></button><button onClick={openBroadcast}><span className="quick-icon peach"><Send size={15} /></span><span><strong>Send a little note</strong><small>Share an update with your houses</small></span><ArrowRight size={15} className="quick-arrow" /></button></div></div>
        </section>
        <footer className="page-footer"><span>Made with care, for all the things you make.</span><span><span className="footer-dot" /> All systems cozy</span></footer>
      </div>}

      {activeTab === 'houses' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">YOUR LITTLE CORNER OF THE INTERNET</div><h1>Your houses</h1><p className="page-subtitle">Every project, right where you left it.</p></div><button className="button button-primary" onClick={() => setShowAddHouse(true)}><Plus size={16} /> Add a house</button></div><div className="filter-row house-page-filter"><div className="filter-pills">{['All houses', 'Live', 'Needs setup'].map((filter) => <button key={filter} onClick={() => setFilters(filter)} className={`filter-pill ${filters === filter ? 'selected' : ''}`}>{filter}</button>)}</div><button className="sort-button"><ListFilter size={15} /> Recently added <ChevronDown size={14} /></button></div>{filteredHouses.length ? <div className="house-grid full-house-grid">{filteredHouses.map((house) => <article key={house.id} className="house-card"><div className="house-card-top"><HouseMark house={house} /><button className="icon-button card-more" aria-label={house.type === 'Android app' ? `Manage ${house.name}` : `Connect ${house.name} to Home Beacon`} onClick={() => openHouseIntegration(house)}><MoreHorizontal size={19} /></button></div><div className="house-name-row"><h3>{house.name}</h3><span className={`house-status ${house.status}`}><i />{house.status === 'live' ? 'Live' : 'Connect'}</span></div><p className="house-description">{house.description}</p><div className="house-tags">{house.tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}<span className="tag type-tag">{house.type}</span></div><div className="house-card-bottom"><span className="house-url"><Globe2 size={13} />{house.url}</span><a href={houseHref(house.url)} target="_blank" rel="noreferrer" className={`external-link ${house.type === 'Android app' ? 'app-download-link' : ''}`} aria-label={house.type === 'Android app' ? `Get ${house.name} app` : `Open ${house.name}`} title={house.type === 'Android app' ? 'Open APK download or app listing' : `Open ${house.name}`}>{house.type === 'Android app' ? <Download size={14} /> : <ExternalLink size={15} />}{house.type === 'Android app' && <span>Get app</span>}</a></div><div className="health-line"><span><Activity size={13} /> Client heartbeat · {house.heartbeatAt} · feed fetch · {house.lastFeedFetchAt}</span><span className="client-version">{house.clientVersion}</span></div><div className="maintenance-controls">{house.maintenance ? <><span className="maintenance-pill">Maintenance {house.maintenanceUntil ? `until ${new Date(house.maintenanceUntil).toLocaleString()}` : 'on'}</span><button onClick={() => setMaintenance(house, false)}><Undo2 size={13}/> Undo</button></> : house.maintenanceExpired ? <><span className="maintenance-pill">Maintenance expired {new Date(house.maintenanceUntil).toLocaleString()}</span><button onClick={() => setMaintenance(house, false)}>Clear</button></> : <button onClick={() => setMaintenance(house, true)}><Settings2 size={13}/> Maintenance</button>}</div><div className="house-feedback-control"><span>Visitor feedback <strong>{house.feedbackEnabled ? 'On' : 'Off'}</strong></span><button type="button" onClick={() => toggleHouseFeedback(house)} aria-label={`${house.feedbackEnabled ? 'Disable' : 'Enable'} visitor feedback for ${house.name}`}>{house.feedbackEnabled ? 'Turn off' : 'Turn on'}</button></div></article>)}</div> : <div className="empty-state"><div className="empty-icon"><House size={23} /></div><h3>No houses found</h3><p>Try a different search or add your first house.</p><button className="button button-primary" onClick={() => setShowAddHouse(true)}><Plus size={16} /> Add a house</button></div>}</div>}

      {activeTab === 'broadcasts' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">THE NEIGHBORHOOD SIGNAL DESK</div><h1>Signal Center</h1><p className="page-subtitle">A simple way to keep your houses in sync.</p></div><button className="button button-primary" onClick={openBroadcast}><Megaphone size={16} /> New announcement</button></div><div className="broadcast-info"><div className="broadcast-info-icon"><Zap size={17} /></div><div><strong>A note from Home reaches connected houses.</strong><p>{isDemo ? 'This sample preview saves notes in your browser only. Live delivery needs the Home Beacon client in each house.' : 'Announcements are saved in your shared workspace. A web house on any hosting provider can install the Home Beacon client to display them.'}</p></div><button onClick={() => setToast('The shared announcement inbox is ready; project-side delivery adapters are the next step.')} aria-label="More about broadcasts"><ArrowRight size={16} /></button></div><div className="broadcast-list-heading"><div><h2>All signals</h2><span>{broadcasts.length} total</span></div><button className="sort-button"><ListFilter size={15} /> All status <ChevronDown size={14} /></button></div><div className="broadcast-list">{broadcasts.map((item) => <article className="broadcast-card" key={item.id}><div className={`broadcast-card-icon ${item.color}`}><Megaphone size={17} /></div><div className="broadcast-main"><div className="broadcast-title-line"><h3>{item.title}</h3><span className={`activity-status ${item.status.toLowerCase()}`}><i />{item.status}</span></div><p>{item.message}</p><div className="activity-meta"><span><Globe2 size={12} />{item.audience}</span><span>·</span><span>{item.kind}</span><span>·</span><span>{item.time}</span></div></div><div className="broadcast-actions">{item.status === 'Draft' && <><button className="icon-button" onClick={() => editBroadcast(item)} aria-label="Edit draft"><Pencil size={15}/></button><button className="icon-button" onClick={() => setBroadcastStatus(item, 'active')} aria-label="Publish draft"><Play size={16}/></button></>}{item.status === 'Live' || item.status === 'Scheduled' ? <button className="icon-button" onClick={() => setBroadcastStatus(item, 'paused')} aria-label="Pause announcement"><Pause size={16}/></button> : item.status === 'Paused' ? <button className="icon-button" onClick={() => setBroadcastStatus(item, 'active')} aria-label="Resume announcement"><Play size={16}/></button> : null}{item.status !== 'Withdrawn' && <button className="icon-button" onClick={() => setBroadcastStatus(item, 'withdrawn')} aria-label="Withdraw announcement"><Undo2 size={16}/></button>}</div></article>)}{broadcasts.length === 0 && <div className="empty-state"><div className="empty-icon"><Megaphone size={23} /></div><h3>Your first note is waiting</h3><p>Send an announcement to the houses in your neighborhood.</p><button className="button button-primary" onClick={openBroadcast}><Megaphone size={16} /> Write an announcement</button></div>}</div></div>}


      {activeTab === 'feedback' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">WHAT YOUR VISITORS ARE TELLING YOU</div><h1>Feedback inbox</h1><p className="page-subtitle">See who sent each note and which house received it.</p></div><button className="button button-secondary" onClick={loadFeedback}><Activity size={15}/> Refresh inbox</button></div><div className="feedback-list">{feedbackLoading ? <p className="page-subtitle">Loading feedback…</p> : feedback.map((item) => { const receivedHouse = houses.find((house) => house.id === item.project_id); return <article className="feedback-card" key={item.id}><span className="feedback-type">{item.category}</span><div><strong>From {item.sender_name?.trim() || 'Anonymous visitor'}</strong><p className="feedback-recipient">Received by {receivedHouse?.name || 'Unknown house'}</p><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString()}</small></div><select aria-label="Feedback status" value={item.status} onChange={(e) => updateFeedback(item.id, e.target.value)}><option value="new">New</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select></article>; })}{!feedbackLoading && feedback.length === 0 && <div className="empty-state"><div className="empty-icon"><MessageSquare size={23}/></div><h3>Your inbox is quiet</h3><p>Enable House feedback in Settings or on an individual house card to receive visitor messages.</p><button className="button button-secondary" onClick={() => setActiveTab('settings')}>Open settings</button></div>}</div></div>}
      {activeTab === 'activity' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">PROJECT PULSE</div><h1>Activity feed</h1><p className="page-subtitle">Public GitHub commits and deployment statuses from your houses.</p></div><button className="button button-secondary" onClick={loadGithubActivity}><Github size={15}/> Refresh activity</button></div><div className="activity-feed">{activityItems.map((item) => <article className="feedback-card" key={item.id}><span className="feedback-type">{item.source}</span><div><strong>{item.title}</strong><p>{item.description}</p><small>{item.time}</small></div><a className="text-button" href={item.url} target="_blank" rel="noreferrer">Open <ExternalLink size={13}/></a></article>)}{activityItems.length === 0 && <div className="empty-state"><div className="empty-icon"><Activity size={23}/></div><h3>No connected activity yet</h3><p>Add a public GitHub repository to a house to see commits and provider deployment statuses reported to GitHub.</p></div>}</div></div>}

      {activeTab === 'settings' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">MAKE YOURSELF AT HOME</div><h1>Settings</h1><p className="page-subtitle">A few details about your Home Beacon.</p></div></div><div className="settings-card"><div className="settings-card-head"><div className="settings-icon"><ShieldCheck size={18} /></div><div><h2>Workspace setup</h2><p>{isDemo ? 'Preview data lives in this browser.' : `Signed in as ${session?.user?.email || 'your account'}.`}</p></div><span className="setup-badge">{isDemo ? 'LOCAL PREVIEW' : 'SYNCED'}</span></div><div className="settings-row"><div><strong>Shared database</strong><p>{isDemo ? 'Sign in to sync your houses and announcements across devices.' : 'Your houses and announcements sync through the selected Supabase workspace.'}</p></div><span className="coming-badge">{isDemo ? 'Not syncing' : 'Connected'}</span></div><div className="settings-row"><div><strong>House integrations</strong><p>Copy the optional web client snippet from a house card to receive public announcements.</p></div><span className="coming-badge">Web client ready</span></div><div className="settings-row"><div><strong>Neighborhood theme</strong><p>Choose your Beacon Harbor atmosphere.</p></div><select className="theme-select" value={theme} onChange={(event) => { setTheme(event.target.value); localStorage.setItem('beacon-theme', event.target.value); }}><option value="sunlit">Sunlit Harbor</option><option value="night">Night Signal</option></select></div><div className="settings-row"><div><strong>Neighborhood directory</strong><p>Let your connected houses discover other opted-in houses.</p></div><button disabled={!houses.length} className={`toggle ${houses.some((h) => h.discoverable) ? 'on' : ''}`} onClick={toggleDiscoverability} aria-label="Toggle neighborhood discoverability"><i/></button></div><div className="settings-row"><div><strong>House feedback</strong><p>Turn on feedback for all houses here, or manage each house separately from its card.</p></div><button disabled={!houses.length} className={`toggle ${houses.some((h) => h.feedbackEnabled) ? 'on' : ''}`} onClick={toggleFeedback} aria-label="Toggle house feedback"><i/></button></div><div className="settings-row"><div><strong>Project activity & deployments</strong><p>Connect a public GitHub repository to show commits and deployment statuses from any provider that reports deployments to GitHub. House links and the Home Beacon client work with Vercel, Render, Netlify, and other web hosts.</p></div><span className="coming-badge">No provider login</span></div><div className="settings-note"><CircleHelp size={15} /><span>{isDemo ? 'Nothing is synced or sent to your projects in preview mode.' : 'Announcements are stored centrally, but houses still need the Home Beacon client to display them.'}</span></div>{isDemo && supabaseConfigured ? <div className="settings-actions"><button className="button button-primary" onClick={() => setIsPreview(false)}><Github size={15} /> Sign in to sync</button></div> : !isDemo && <div className="settings-actions"><button className="button button-secondary" onClick={signOut}><LogOut size={15} /> Sign out</button></div>}</div></div>}
    </main>

    {showBroadcast && <Modal title={editingBroadcastId ? 'Edit announcement' : 'Send a little note'} eyebrow={editingBroadcastId ? 'UPDATE YOUR SIGNAL' : 'BROADCAST TO YOUR NEIGHBORHOOD'} onClose={() => { setShowBroadcast(false); setEditingBroadcastId(null); }} wide><form onSubmit={publishBroadcast} className="modal-form"><p className="modal-intro">Keep your houses in the loop. Your announcement will appear anywhere the Home Beacon integration is installed.</p><label className="field-label">Give it a title <span>OPTIONAL</span><input maxLength="70" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="A little heads up..." /></label><label className="field-label">Your message<textarea required maxLength="320" rows="4" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} placeholder="What's happening in your neighborhood?" /><span className="char-count">{form.message.length}/320</span></label><div className="field-label">Who should see it?</div><div className="audience-options"><label className={`audience-option ${form.audience === 'all' ? 'chosen' : ''}`}><input type="radio" name="audience" value="all" checked={form.audience === 'all'} onChange={() => setForm({ ...form, audience: 'all' })} /><span className="audience-radio" /><span><strong>All houses</strong><small>Send to all {houses.length} houses</small></span><Globe2 size={17} /></label><label className={`audience-option ${form.audience === 'selected' ? 'chosen' : ''}`}><input type="radio" name="audience" value="selected" checked={form.audience === 'selected'} onChange={() => setForm({ ...form, audience: 'selected' })} /><span className="audience-radio" /><span><strong>Choose houses</strong><small>Pick specific projects</small></span><House size={17} /></label></div>{form.audience === 'selected' && <div className="house-picker">{houses.map((house) => <label key={house.id} className="house-picker-row"><input type="checkbox" checked={Boolean(broadcastSelected[house.id])} onChange={(event) => setBroadcastSelected({ ...broadcastSelected, [house.id]: event.target.checked })} /><HouseMark house={house} size="small" /><span>{house.name}</span><span className={`house-status ${house.status}`}><i />{house.status === 'live' ? 'Live' : 'Connect'}</span></label>)}</div>}<div className="schedule-fields"><label className="field-label">Starts<input type="datetime-local" value={announcementStarts} onChange={(e) => { setAnnouncementStarts(e.target.value); if (e.target.value) setAnnouncementState('scheduled'); }}/></label><label className="field-label">Ends (optional)<input type="datetime-local" value={announcementEnds} onChange={(e) => setAnnouncementEnds(e.target.value)}/></label></div><label className="field-label">Publish state<select value={announcementState} onChange={(e) => setAnnouncementState(e.target.value)}><option value="active">Publish now</option><option value="scheduled">Schedule</option><option value="draft">Save draft</option></select></label><div className="announcement-preview"><small>PREVIEW</small><strong>{form.title || 'A note from Home'}</strong><span>{form.message || 'Your announcement preview appears here.'}</span></div><div className="field-label">How should it appear?</div><div className="delivery-options">{[{ name: 'Banner', icon: Radio, hint: 'At the top of the app' }, { name: 'Notice', icon: Bell, hint: 'A more visible note' }].map(({ name, icon: Icon, hint }) => <button type="button" key={name} onClick={() => setForm({ ...form, kind: name })} className={`delivery-option ${form.kind === name ? 'chosen' : ''}`}><Icon size={17} /><span><strong>{name}</strong><small>{hint}</small></span>{form.kind === name && <Check size={15} className="delivery-check" />}</button>)}</div><div className="modal-footnote"><ShieldCheck size={14} /> Announcements are public to visitors on connected houses. Don’t include private information.</div><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setShowBroadcast(false)}>Not now</button><button type="submit" className="button button-primary"><Send size={15} /> {editingBroadcastId ? 'Save changes' : announcementState === 'draft' ? 'Save draft' : announcementState === 'scheduled' || announcementStarts ? 'Schedule announcement' : 'Publish announcement'}</button></div></form></Modal>}

    {showAddHouse && <Modal title="Welcome a new house" eyebrow="GROW YOUR NEIGHBORHOOD" onClose={() => setShowAddHouse(false)}><form onSubmit={addHouse} className="modal-form"><p className="modal-intro">Add a project you’ve made. You can link its code and connect it to Home Beacon later.</p><label className="field-label">House name<input required maxLength="48" value={houseForm.name} onChange={(event) => setHouseForm({ ...houseForm, name: event.target.value })} placeholder="e.g. My brilliant little app" /></label><label className="field-label">{houseForm.type === 'Android app' ? 'APK download link or Play Store listing' : 'Live website link'}<input required value={houseForm.url} onChange={(event) => setHouseForm({ ...houseForm, url: event.target.value })} placeholder={houseForm.type === 'Android app' ? 'https://downloads.example/app.apk or Play Store link' : 'my-app.onrender.com'} /><small className="field-help">{houseForm.type === 'Android app' ? 'A public HTTPS link is enough; your APK does not need to be hosted on Vercel or have a deployed website.' : 'Use the public URL where visitors can open your project.'}</small></label><label className="field-label">Public GitHub repository <span>OPTIONAL</span><input value={houseForm.repo} onChange={(event) => setHouseForm({ ...houseForm, repo: event.target.value })} placeholder="owner/repository" /></label><label className="field-label">What kind of house is it?<select value={houseForm.type} onChange={(event) => setHouseForm({ ...houseForm, type: event.target.value })}><option>Web app</option><option>Website</option><option>Android app</option><option>Other</option></select></label><label className="field-label">A short description <span>OPTIONAL</span><input maxLength="90" value={houseForm.description} onChange={(event) => setHouseForm({ ...houseForm, description: event.target.value })} placeholder="What does this project do?" /></label><div className="modal-footnote"><Link2 size={14} /> {isDemo ? 'This house will be saved in your current browser only.' : 'This house will be added to your shared Home Beacon workspace.'}</div><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setShowAddHouse(false)}>Cancel</button><button type="submit" className="button button-primary"><Plus size={15} /> Add to my houses</button></div></form></Modal>}
    {integrationHouse && <Modal title={integrationHouse.type === 'Android app' ? `Manage ${integrationHouse.name}` : `Connect ${integrationHouse.name}`} eyebrow={integrationHouse.type === 'Android app' ? 'ANDROID APP LINK' : 'ADD THIS HOUSE CLIENT'} onClose={() => setIntegrationHouse(null)} wide>
      <div className="integration-content">
        {integrationHouse.type === 'Android app' ? <>
          <p className="modal-intro">Android projects use a public APK download link or Play Store listing instead of the Home Beacon web snippet. Your APK can be hosted anywhere; it does not need a Vercel deployment or a live website.</p>
          <form className="android-link-form" onSubmit={saveHouseLink}>
            <label className="field-label">APK download URL or Play Store listing<input required type="text" inputMode="url" value={houseLinkForm} onChange={(event) => setHouseLinkForm(event.target.value)} placeholder="https://downloads.example/my-app.apk" /></label>
            <small className="field-help">Use a public HTTPS link. A direct .apk URL downloads the installer; a Play Store link opens your store listing.</small>
            <div className="modal-actions"><button className="button button-primary" type="submit"><Link2 size={15} /> Save app link</button></div>
          </form>
          <a className="button button-secondary android-test-link" href={houseHref(integrationHouse.url)} target="_blank" rel="noreferrer"><Download size={15} /> Test app link</a>
          <div className="integration-warning"><ShieldCheck size={16} /><span>This link opens your APK or store listing. Use the open API settings below to add announcements and feedback to the app source code, then rebuild the app.</span></div>
        </> : isDemo ? <p className="modal-intro">This is sample data in a local preview. You can manage or delete the preview house here; a live Home Beacon script is available after signing into a shared workspace.</p> : <>
          <p className="modal-intro">Install the Home Beacon client in this web house using the script below. It works on any browser-based host, including Render, Netlify, Vercel, and custom domains.</p>
          <div className="integration-code"><code>{integrationSnippet}</code></div>
          <button className="button button-primary copy-integration" onClick={copyIntegrationSnippet}><Link2 size={15} /> Copy install script</button>
          <div className="integration-project-settings"><label className="field-label">Public GitHub repository <span>OPTIONAL</span><input placeholder="owner/repository" value={integrationForm.repo} onChange={(event) => setIntegrationForm({ ...integrationForm, repo: event.target.value })} /></label><button className="button button-secondary" onClick={saveIntegrationSettings}>Save repository link</button></div>
          <div className="integration-warning"><ShieldCheck size={16} /><span>This uses a publishable Supabase key and exposes only public announcements—not your account data or service credentials.</span></div>
          <ol className="integration-steps"><li>Plain HTML or Vite/React/Vue: paste the copied script into the root HTML file, usually <code>index.html</code>, before <code>&lt;/body&gt;</code>.</li><li>Next.js: load the same script with <code>next/script</code> and <code>strategy=&quot;afterInteractive&quot;</code> in your root layout.</li><li>Use the production Home Beacon dashboard URL, and keep the project ID and public Supabase settings intact. Turn feedback on above for a feedback form to appear in this house.</li><li>Deploy the site on any web host. The client checks in about once a minute; no hosting-provider login or plugin is required.</li></ol>
        </>}
        <section className="native-integration-card" aria-label="Cross-platform Home Beacon API integration">
          <div className="eyebrow">OPEN HTTP API · ANY APP STACK</div>
          <h3>Connect announcements and feedback in your app</h3>
          <p>Use the same HTTPS endpoints from Kotlin, Java, Flutter, React Native, or any language with an HTTP client. Add the calls and your own UI to the app source, then rebuild it.</p>
          <pre><code>{JSON.stringify({ project_id: integrationHouse.id, supabase_url: supabaseUrl || 'Set Supabase URL', publishable_key: supabasePublishableKey || 'Set publishable key' }, null, 2)}</code></pre>
          <div className="native-integration-actions"><button type="button" className="button button-secondary" onClick={copyNativeIntegrationConfig} disabled={isDemo}><Link2 size={14} /> Copy app settings</button><a className="button button-secondary" href="/native-integration.md" target="_blank" rel="noreferrer">Open API guide <ExternalLink size={14} /></a></div>
          {!integrationHouse.feedbackEnabled && <p className="native-integration-hint">Visitor feedback is off. Enable it below before testing feedback submissions.</p>}
          <div className="feedback-install-setting"><span>Visitor feedback: <strong>{integrationHouse.feedbackEnabled ? 'On' : 'Off'}</strong></span><button type="button" className="button button-secondary" onClick={toggleManagedHouseFeedback}>{integrationHouse.feedbackEnabled ? 'Turn off' : 'Turn on'}</button></div>
        </section>
        <div className="delete-house-section"><div><strong>Remove this house</strong><p>Delete it from your Home Beacon workspace.</p></div><button type="button" className="button button-danger" onClick={() => { setHousePendingDeletion(integrationHouse); setDeleteConfirmationName(''); setIntegrationHouse(null); }}><Trash2 size={14} /> Delete house</button></div>
      </div>
    </Modal>}
    {housePendingDeletion && <Modal title={`Delete ${housePendingDeletion.name}?`} eyebrow="PERMANENT WORKSPACE CHANGE" onClose={() => { if (!deletingHouse) { setHousePendingDeletion(null); setDeleteConfirmationName(''); } }}><form className="modal-form" onSubmit={deleteHouse}><p className="modal-intro">This permanently removes <strong>{housePendingDeletion.name}</strong> from your Home Beacon workspace and deletes its visitor feedback. Any announcements targeting selected houses will stop targeting this one. This does not delete or modify your deployed website or remove its Home Beacon client script.</p><label className="field-label">Type <strong>{housePendingDeletion.name}</strong> to confirm<input autoComplete="off" required value={deleteConfirmationName} onChange={(event) => setDeleteConfirmationName(event.target.value)} placeholder={housePendingDeletion.name} /></label><div className="modal-actions"><button type="button" className="button button-secondary" disabled={deletingHouse} onClick={() => { setHousePendingDeletion(null); setDeleteConfirmationName(''); }}>Cancel</button><button type="submit" className="button button-danger" disabled={deletingHouse || deleteConfirmationName.trim() !== housePendingDeletion.name}><Trash2 size={15} /> {deletingHouse ? 'Deleting…' : 'Delete house permanently'}</button></div></form></Modal>}
    {showInstallGuide && <InstallGuide onClose={() => setShowInstallGuide(false)} />}
    {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><X size={14} /></button></div>}
  </div>;
}

export default App;
