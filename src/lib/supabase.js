import { createClient } from '@supabase/supabase-js';
import { getAnnouncementStatus } from './announcement-status.js';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);
export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

export function toHouse(row) {
  const heartbeatAt = row.last_client_seen_at ? new Date(row.last_client_seen_at) : null;
  const online = heartbeatAt && Date.now() - heartbeatAt.getTime() < 3 * 60_000;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    url: row.url,
    type: row.project_type,
    icon: row.icon,
    color: row.color,
    tags: row.tags ?? [],
    status: online ? 'live' : row.health_status ?? 'unknown',
    checked: row.last_checked_at ? new Date(row.last_checked_at).toLocaleString() : 'Not checked yet',
    heartbeatAt: heartbeatAt?.toLocaleString() || 'Never connected',
    lastFeedFetchAt: row.last_feed_fetch_at ? new Date(row.last_feed_fetch_at).toLocaleString() : 'Never fetched',
    clientVersion: row.client_version || 'Not installed',
    maintenance: Boolean(row.maintenance_mode && (!row.maintenance_until || new Date(row.maintenance_until) > new Date())),
    maintenanceExpired: Boolean(row.maintenance_mode && row.maintenance_until && new Date(row.maintenance_until) <= new Date()),
    maintenanceMessage: row.maintenance_message || 'We’ll be back shortly.',
    maintenanceUntil: row.maintenance_until || '',
    discoverable: Boolean(row.discoverable),
    feedbackEnabled: Boolean(row.feedback_enabled),
    repo: row.github_repo || '',
  };
}

export function toBroadcast(row) {
  const targetCount = row.project_ids?.length ?? 0;
  const state = row.state || (row.is_active ? 'active' : 'paused');
  const status = getAnnouncementStatus({ ...row, state });
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    audience: row.all_houses ? 'All houses' : `${targetCount} selected ${targetCount === 1 ? 'house' : 'houses'}`,
    kind: row.kind,
    time: new Date(row.created_at).toLocaleString(),
    status,
    color: 'blue',
    project_ids: row.project_ids ?? [],
    all_houses: row.all_houses,
    state,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
  };
}
