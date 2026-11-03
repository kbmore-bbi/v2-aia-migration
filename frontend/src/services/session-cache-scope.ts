/** Browser read caches are scoped to verified identity, never cookie presence. */
let identity: string | null = null;
let revision = 0;
const listeners = new Set<() => void>();
export const cacheScope = () => identity;
export const cacheRevision = () => revision;
export function onCacheIdentityChange(listener: () => void) { listeners.add(listener); }
export function setCacheIdentity(next: string | null) {
  if (identity === next && next !== null) return;
  identity = next; revision++;
  listeners.forEach(listener => { try { listener(); } catch { /* Storage is optional; identity fencing remains active. */ } });
}
export function scopedStorageKey(key: string) {
  return `${key}:identity:${encodeURIComponent(identity ?? 'unverified')}`;
}
