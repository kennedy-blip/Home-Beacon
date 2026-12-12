import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Check, CheckCheck,
  ChevronDown, CircleHelp, Clock3, Command, ExternalLink, Github, Globe2, House,
  LayoutGrid, Link2, ListFilter, LoaderCircle, LogOut, Megaphone, Menu, MoreHorizontal, Plus, Radio,
  Search, Send, Settings2, ShieldCheck, Smartphone, Sparkles, X, Zap,
} from 'lucide-react';
import { supabase, supabaseConfigured, supabasePublishableKey, supabaseUrl, toBroadcast, toHouse } from './lib/supabase.js';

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
  { id: 'broadcasts', label: 'Broadcasts', icon: Megaphone, countKey: 'broadcasts' },
];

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
  const [activeTab, setActiveTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [showAddHouse, setShowAddHouse] = useState(false);
  const [integrationHouse, setIntegrationHouse] = useState(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState('');
  const [filters, setFilters] = useState('All houses');
  const [form, setForm] = useState({ title: '', message: '', audience: 'all', kind: 'Banner' });
  const [houseForm, setHouseForm] = useState({ name: '', url: '', type: 'Web app', description: '' });
  const [broadcastSelected, setBroadcastSelected] = useState({});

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
    setForm({ title: '', message: '', audience: 'all', kind: 'Banner' });
    setBroadcastSelected({});
    setShowBroadcast(true);
  };

  const integrationSnippet = integrationHouse ? `<script defer src="${window.location.origin}/home-beacon.js" data-project-id="${integrationHouse.id}" data-supabase-url="${supabaseUrl}" data-publishable-key="${supabasePublishableKey}"></script>` : '';
  const copyIntegrationSnippet = async () => {
    try {
      await navigator.clipboard.writeText(integrationSnippet);
      setToast('House integration snippet copied.');
    } catch {
      setToast('Copy was blocked. Select the snippet and copy it manually.');
    }
  };
  const openHouseIntegration = (house) => {
    if (isDemo) { setToast('Sign in and add this project to your shared workspace before connecting it.'); return; }
    if (house.type === 'Android app') { setToast('Android needs its own native client; the web snippet is not for APKs.'); return; }
    setIntegrationHouse(house);
  };

  const publishBroadcast = async (event) => {
    event.preventDefault();
    if (!form.message.trim()) return;
    const projectIds = Object.entries(broadcastSelected).filter(([, selected]) => selected).map(([id]) => id);
    const targetHouses = form.audience === 'all' ? houses.length : projectIds.length;
    if (form.audience === 'selected' && targetHouses === 0) { setToast('Choose at least one house first.'); return; }
    const audience = form.audience === 'all' ? 'All houses' : `${targetHouses} selected ${targetHouses === 1 ? 'house' : 'houses'}`;
    if (isDemo) {
      const next = [{
        id: crypto.randomUUID(), title: form.title.trim() || 'A note from Home', message: form.message.trim(), audience,
        kind: form.kind, time: 'Just now', status: 'Live', color: 'blue',
      }, ...broadcasts];
      setBroadcasts(next);
      setToast(`Saved only in this browser for ${audience.toLowerCase()}.`);
    } else {
      const { data, error } = await supabase.from('home_beacon_announcements').insert({
        owner_id: session.user.id,
        title: form.title.trim() || 'A note from Home',
        message: form.message.trim(),
        kind: form.kind,
        all_houses: form.audience === 'all',
        project_ids: form.audience === 'all' ? [] : projectIds,
      }).select().single();
      if (error) { setToast(`Could not save announcement: ${error.message}`); return; }
      setBroadcasts((current) => [toBroadcast(data), ...current.filter((item) => item.id !== data.id)]);
      setToast('Announcement saved to your shared Home Beacon workspace.');
    }
    setShowBroadcast(false);
    setActiveTab('broadcasts');
  };

  const addHouse = async (event) => {
    event.preventDefault();
    if (!houseForm.name.trim() || !houseForm.url.trim()) return;
    const rawUrl = houseForm.url.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
    const project = {
      name: houseForm.name.trim(), description: houseForm.description.trim() || 'A new house in your neighborhood.',
      url: rawUrl, project_type: houseForm.type, icon: houseForm.type === 'Android app' ? '📱' : '⌂',
      color: ['mint', 'peach', 'yellow', 'lilac'][houses.length % 4],
      tags: [houseForm.type === 'Android app' ? 'Android' : 'Web'],
    };
    let next;
    if (isDemo) {
      next = { ...project, id: crypto.randomUUID(), type: project.project_type, status: 'unknown', checked: 'Not checked yet', repo: '' };
      setHouses((current) => [next, ...current]);
    } else {
      const { data, error } = await supabase.from('home_beacon_projects').insert({ ...project, owner_id: session.user.id }).select().single();
      if (error) { setToast(`Could not add house: ${error.message}`); return; }
      next = toHouse(data);
      setHouses((current) => [next, ...current.filter((item) => item.id !== next.id)]);
    }
    setHouseForm({ name: '', url: '', type: 'Web app', description: '' });
    setShowAddHouse(false);
    setActiveTab('houses');
    setToast(isDemo ? `${next.name} was added to this browser preview.` : `${next.name} is now in your shared neighborhood.`);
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

  if (supabaseConfigured && authLoading && !isPreview) return <div className="auth-loading"><LoaderCircle size={26} /><span>Opening your Home Beacon…</span></div>;
  if (supabaseConfigured && !session && !isPreview) return <div className="auth-page"><div className="auth-brand"><span className="brand-symbol"><Radio size={22} /></span><span className="brand-copy"><strong>home beacon</strong><small>YOUR PROJECT HOME</small></span></div><section className="auth-card"><div className="auth-illustration"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><span className="auth-house">⌂</span><span className="auth-star star-one">✳</span><span className="auth-star star-two">✦</span></div><div className="eyebrow">WELCOME BACK, HOME KEEPER</div><h1>Your projects,<br />all under one roof.</h1><p>Sign in to manage your houses and send announcements from one calm place.</p>{authError && <div className="auth-error">{authError}</div>}<button className="button button-primary auth-signin" onClick={signInWithGitHub}><Github size={17} /> Continue with GitHub</button><div className="auth-security"><ShieldCheck size={14} /> Your workspace is private to your account.</div><button className="auth-preview-link" onClick={enterPreview}>Just exploring? Open the sample preview</button></section><div className="auth-bottom">A home for the things you make <span>·</span> Home Beacon</div></div>;

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <button className="brand" onClick={() => { setActiveTab('overview'); setMobileNav(false); }}>
        <span className="brand-symbol"><Radio size={22} strokeWidth={2.2} /></span>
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
        <button className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => { setActiveTab('settings'); setMobileNav(false); }}><Settings2 size={18} /><span>Settings</span></button>
        <div className="profile-row"><div className="profile-avatar">{session?.user?.email?.[0]?.toUpperCase() || 'K'}</div><div className="profile-copy"><strong>{session?.user?.email || 'Home Keeper'}</strong><small>{isDemo ? 'Local preview' : 'Signed in'}</small></div>{!isDemo && <button className="icon-button" aria-label="Sign out" onClick={signOut}><LogOut size={16} /></button>}</div>
      </div>
    </aside>
    {mobileNav && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileNav(false)} />}

    <main className="main-content">
      <header className="topbar">
        <button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={20} /></button>
        <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{activeTab === 'overview' ? 'Overview' : activeTab === 'houses' ? 'Your houses' : activeTab === 'broadcasts' ? 'Broadcasts' : 'Settings'}</strong></div>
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
          <div className="filter-row"><div className="filter-pills">{['All houses', 'Live', 'Needs setup'].map((filter) => <button key={filter} onClick={() => setFilters(filter)} className={`filter-pill ${filters === filter ? 'selected' : ''}`}>{filter}{filter === 'All houses' && <span>{houses.length}</span>}</button>)}</div><button className="sort-button" onClick={() => setToast('Houses are sorted by recently added.')}><ListFilter size={15} /> Recently added <ChevronDown size={14} /></button></div>
          {filteredHouses.length > 0 ? <div className="house-grid">{filteredHouses.slice(0, 4).map((house) => <article key={house.id} className="house-card">
            <div className="house-card-top"><HouseMark house={house} /><button className="icon-button card-more" aria-label={`Connect ${house.name} to Home Beacon`} onClick={() => openHouseIntegration(house)}><MoreHorizontal size={19} /></button></div>
            <div className="house-name-row"><h3>{house.name}</h3><span className={`house-status ${house.status}`}><i />{house.status === 'live' ? 'Live' : 'Connect'}</span></div>
            <p className="house-description">{house.description}</p>
            <div className="house-tags">{house.tags.slice(0, 2).map((tag) => <span key={tag} className="tag">{tag}</span>)}<span className="tag type-tag">{house.type}</span></div>
            <div className="house-card-bottom"><span className="house-url"><Globe2 size={13} />{house.url}</span><a href={house.url.startsWith('http') ? house.url : `https://${house.url}`} target="_blank" rel="noreferrer" className="external-link" aria-label={`Open ${house.name}`}><ExternalLink size={15} /></a></div>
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

      {activeTab === 'houses' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">YOUR LITTLE CORNER OF THE INTERNET</div><h1>Your houses</h1><p className="page-subtitle">Every project, right where you left it.</p></div><button className="button button-primary" onClick={() => setShowAddHouse(true)}><Plus size={16} /> Add a house</button></div><div className="filter-row house-page-filter"><div className="filter-pills">{['All houses', 'Live', 'Needs setup'].map((filter) => <button key={filter} onClick={() => setFilters(filter)} className={`filter-pill ${filters === filter ? 'selected' : ''}`}>{filter}</button>)}</div><button className="sort-button"><ListFilter size={15} /> Recently added <ChevronDown size={14} /></button></div>{filteredHouses.length ? <div className="house-grid full-house-grid">{filteredHouses.map((house) => <article key={house.id} className="house-card"><div className="house-card-top"><HouseMark house={house} /><button className="icon-button card-more" aria-label={`Connect ${house.name} to Home Beacon`} onClick={() => openHouseIntegration(house)}><MoreHorizontal size={19} /></button></div><div className="house-name-row"><h3>{house.name}</h3><span className={`house-status ${house.status}`}><i />{house.status === 'live' ? 'Live' : 'Connect'}</span></div><p className="house-description">{house.description}</p><div className="house-tags">{house.tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}<span className="tag type-tag">{house.type}</span></div><div className="house-card-bottom"><span className="house-url"><Globe2 size={13} />{house.url}</span><a href={house.url.startsWith('http') ? house.url : `https://${house.url}`} target="_blank" rel="noreferrer" className="external-link"><ExternalLink size={15} /></a></div><div className="health-line"><span><Activity size={13} /> {house.status === 'live' ? `Reachable · checked ${house.checked}` : 'Health checks not connected'}</span></div></article>)}</div> : <div className="empty-state"><div className="empty-icon"><House size={23} /></div><h3>No houses found</h3><p>Try a different search or add your first house.</p><button className="button button-primary" onClick={() => setShowAddHouse(true)}><Plus size={16} /> Add a house</button></div>}</div>}

      {activeTab === 'broadcasts' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">ONE NOTE, EVERYWHERE IT NEEDS TO BE</div><h1>Broadcasts</h1><p className="page-subtitle">A simple way to keep your houses in sync.</p></div><button className="button button-primary" onClick={openBroadcast}><Megaphone size={16} /> New announcement</button></div><div className="broadcast-info"><div className="broadcast-info-icon"><Zap size={17} /></div><div><strong>A note from Home reaches connected houses.</strong><p>{isDemo ? 'This sample preview saves notes in your browser only. Live delivery needs the Home Beacon client in each house.' : 'Announcements are saved in your shared workspace. A house must install the Home Beacon client to display them.'}</p></div><button onClick={() => setToast('The shared announcement inbox is ready; project-side delivery adapters are the next step.')} aria-label="More about broadcasts"><ArrowRight size={16} /></button></div><div className="broadcast-list-heading"><div><h2>All announcements</h2><span>{broadcasts.length} total</span></div><button className="sort-button"><ListFilter size={15} /> All status <ChevronDown size={14} /></button></div><div className="broadcast-list">{broadcasts.map((item) => <article className="broadcast-card" key={item.id}><div className={`broadcast-card-icon ${item.color}`}><Megaphone size={17} /></div><div className="broadcast-main"><div className="broadcast-title-line"><h3>{item.title}</h3><span className={`activity-status ${item.status.toLowerCase()}`}><i />{item.status}</span></div><p>{item.message}</p><div className="activity-meta"><span><Globe2 size={12} />{item.audience}</span><span>·</span><span>{item.kind}</span><span>·</span><span>{item.time}</span></div></div><button className="icon-button" onClick={() => setToast('Announcement actions will be available with the connected database.')} aria-label="More announcement options"><MoreHorizontal size={20} /></button></article>)}{broadcasts.length === 0 && <div className="empty-state"><div className="empty-icon"><Megaphone size={23} /></div><h3>Your first note is waiting</h3><p>Send an announcement to the houses in your neighborhood.</p><button className="button button-primary" onClick={openBroadcast}><Megaphone size={16} /> Write an announcement</button></div>}</div></div>}

      {activeTab === 'settings' && <div className="page-wrap subpage-wrap"><div className="subpage-heading"><div><div className="eyebrow">MAKE YOURSELF AT HOME</div><h1>Settings</h1><p className="page-subtitle">A few details about your Home Beacon.</p></div></div><div className="settings-card"><div className="settings-card-head"><div className="settings-icon"><ShieldCheck size={18} /></div><div><h2>Workspace setup</h2><p>{isDemo ? 'Preview data lives in this browser.' : `Signed in as ${session?.user?.email || 'your account'}.`}</p></div><span className="setup-badge">{isDemo ? 'LOCAL PREVIEW' : 'SYNCED'}</span></div><div className="settings-row"><div><strong>Shared database</strong><p>{isDemo ? 'Sign in to sync your houses and announcements across devices.' : 'Your houses and announcements sync through the selected Supabase workspace.'}</p></div><span className="coming-badge">{isDemo ? 'Not syncing' : 'Connected'}</span></div><div className="settings-row"><div><strong>House integrations</strong><p>Copy the optional web client snippet from a house card to receive public announcements.</p></div><span className="coming-badge">Web client ready</span></div><div className="settings-row"><div><strong>GitHub & Vercel</strong><p>Connect your project accounts to show deployment activity here.</p></div><span className="coming-badge">Later</span></div><div className="settings-note"><CircleHelp size={15} /><span>{isDemo ? 'Nothing is synced or sent to your projects in preview mode.' : 'Announcements are stored centrally, but houses still need the Home Beacon client to display them.'}</span></div>{isDemo && supabaseConfigured ? <div className="settings-actions"><button className="button button-primary" onClick={() => setIsPreview(false)}><Github size={15} /> Sign in to sync</button></div> : !isDemo && <div className="settings-actions"><button className="button button-secondary" onClick={signOut}><LogOut size={15} /> Sign out</button></div>}</div></div>}
    </main>

    {showBroadcast && <Modal title="Send a little note" eyebrow="BROADCAST TO YOUR NEIGHBORHOOD" onClose={() => setShowBroadcast(false)} wide><form onSubmit={publishBroadcast} className="modal-form"><p className="modal-intro">Keep your houses in the loop. Your announcement will appear anywhere the Home Beacon integration is installed.</p><label className="field-label">Give it a title <span>OPTIONAL</span><input maxLength="70" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="A little heads up..." /></label><label className="field-label">Your message<textarea required maxLength="320" rows="4" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} placeholder="What's happening in your neighborhood?" /><span className="char-count">{form.message.length}/320</span></label><div className="field-label">Who should see it?</div><div className="audience-options"><label className={`audience-option ${form.audience === 'all' ? 'chosen' : ''}`}><input type="radio" name="audience" value="all" checked={form.audience === 'all'} onChange={() => setForm({ ...form, audience: 'all' })} /><span className="audience-radio" /><span><strong>All houses</strong><small>Send to all {houses.length} houses</small></span><Globe2 size={17} /></label><label className={`audience-option ${form.audience === 'selected' ? 'chosen' : ''}`}><input type="radio" name="audience" value="selected" checked={form.audience === 'selected'} onChange={() => setForm({ ...form, audience: 'selected' })} /><span className="audience-radio" /><span><strong>Choose houses</strong><small>Pick specific projects</small></span><House size={17} /></label></div>{form.audience === 'selected' && <div className="house-picker">{houses.map((house) => <label key={house.id} className="house-picker-row"><input type="checkbox" checked={Boolean(broadcastSelected[house.id])} onChange={(event) => setBroadcastSelected({ ...broadcastSelected, [house.id]: event.target.checked })} /><HouseMark house={house} size="small" /><span>{house.name}</span><span className={`house-status ${house.status}`}><i />{house.status === 'live' ? 'Live' : 'Connect'}</span></label>)}</div>}<div className="field-label">How should it appear?</div><div className="delivery-options">{[{ name: 'Banner', icon: Radio, hint: 'At the top of the app' }, { name: 'Notice', icon: Bell, hint: 'A more visible note' }].map(({ name, icon: Icon, hint }) => <button type="button" key={name} onClick={() => setForm({ ...form, kind: name })} className={`delivery-option ${form.kind === name ? 'chosen' : ''}`}><Icon size={17} /><span><strong>{name}</strong><small>{hint}</small></span>{form.kind === name && <Check size={15} className="delivery-check" />}</button>)}</div><div className="modal-footnote"><ShieldCheck size={14} /> Announcements are public to visitors on connected houses. Don’t include private information.</div><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setShowBroadcast(false)}>Not now</button><button type="submit" className="button button-primary"><Send size={15} /> Send announcement</button></div></form></Modal>}

    {showAddHouse && <Modal title="Welcome a new house" eyebrow="GROW YOUR NEIGHBORHOOD" onClose={() => setShowAddHouse(false)}><form onSubmit={addHouse} className="modal-form"><p className="modal-intro">Add a project you’ve made. You can link its code and connect it to Home Beacon later.</p><label className="field-label">House name<input required maxLength="48" value={houseForm.name} onChange={(event) => setHouseForm({ ...houseForm, name: event.target.value })} placeholder="e.g. My brilliant little app" /></label><label className="field-label">Live link<input required value={houseForm.url} onChange={(event) => setHouseForm({ ...houseForm, url: event.target.value })} placeholder="my-app.vercel.app" /></label><label className="field-label">What kind of house is it?<select value={houseForm.type} onChange={(event) => setHouseForm({ ...houseForm, type: event.target.value })}><option>Web app</option><option>Website</option><option>Android app</option><option>Other</option></select></label><label className="field-label">A short description <span>OPTIONAL</span><input maxLength="90" value={houseForm.description} onChange={(event) => setHouseForm({ ...houseForm, description: event.target.value })} placeholder="What does this project do?" /></label><div className="modal-footnote"><Link2 size={14} /> {isDemo ? 'This house will be saved in your current browser only.' : 'This house will be added to your shared Home Beacon workspace.'}</div><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setShowAddHouse(false)}>Cancel</button><button type="submit" className="button button-primary"><Plus size={15} /> Add to my houses</button></div></form></Modal>}
    {integrationHouse && <Modal title={`Connect ${integrationHouse.name}`} eyebrow="ADD THIS HOUSE CLIENT" onClose={() => setIntegrationHouse(null)} wide><div className="integration-content"><p className="modal-intro">Add this small script to the app’s HTML shell. It checks for active announcements and shows a dismissible in-app banner or notice.</p><div className="integration-code"><code>{integrationSnippet}</code></div><button className="button button-primary copy-integration" onClick={copyIntegrationSnippet}><Link2 size={15} /> Copy script</button><div className="integration-warning"><ShieldCheck size={16} /><span>This uses a publishable Supabase key and exposes only public announcements—not your account data or service credentials.</span></div><ol className="integration-steps"><li>Deploy Home Beacon to its stable Vercel domain.</li><li>Replace the script’s preview URL with that domain, then paste the snippet into your house’s root HTML or app shell.</li><li>Keep the project ID and Supabase settings intact; announcements will refresh about once a minute.</li></ol></div></Modal>}
    {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><X size={14} /></button></div>}
  </div>;
}

export default App;
