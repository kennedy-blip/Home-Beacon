export function normalizeHouseUrl(value) {
  try {
    const raw = String(value || '').trim();
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) return '';
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

export function houseHref(value) {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}
