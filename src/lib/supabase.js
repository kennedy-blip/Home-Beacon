import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);
export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

export function toHouse(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    url: row.url,
    type: row.project_type,
    icon: row.icon,
    color: row.color,
    tags: row.tags ?? [],
    status: row.health_status ?? 'unknown',
    checked: row.last_checked_at ? new Date(row.last_checked_at).toLocaleString() : 'Not checked yet',
    repo: '',
  };
}

export function toBroadcast(row) {
  const targetCount = row.project_ids?.length ?? 0;
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    audience: row.all_houses ? 'All houses' : `${targetCount} selected ${targetCount === 1 ? 'house' : 'houses'}`,
    kind: row.kind,
    time: new Date(row.created_at).toLocaleString(),
    status: row.is_active ? 'Live' : 'Ended',
    color: 'blue',
    project_ids: row.project_ids ?? [],
    all_houses: row.all_houses,
  };
}
