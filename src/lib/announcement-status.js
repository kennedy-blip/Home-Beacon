export function getAnnouncementStatus(row, now = Date.now()) {
  const state = row.state || (row.is_active ? 'active' : 'paused');
  const starts = row.starts_at ? new Date(row.starts_at).getTime() : 0;
  const ends = row.ends_at ? new Date(row.ends_at).getTime() : 0;
  if (state === 'withdrawn') return 'Withdrawn';
  if (state === 'draft') return 'Draft';
  if (state === 'paused' || !row.is_active) return 'Paused';
  if (starts > now) return 'Scheduled';
  if (ends && ends <= now) return 'Ended';
  return 'Live';
}
