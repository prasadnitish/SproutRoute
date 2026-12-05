export const SHARE_PRIVACY_NOTICE = 'Public link: anyone with the link can view this itinerary. The original prompt and imported profile are not shared.';
export const shareOwnerKey = token => `sproutroute_share_owner:${token}`;
export function forgetShareOwner(token) {
  try { localStorage.removeItem(shareOwnerKey(token)); } catch { /* Storage may be disabled. */ }
}
// Share links belong to this device, not to an account. When the account is deleted, stop the links
// made here too. A token is forgotten once its link is stopped or already gone; one that failed for another
// reason stays, so "Stop sharing" still works on the link's page. Returns how many links are still live.
export async function stopDeviceShares(revoke, storage = globalThis.localStorage) {
  const prefix = shareOwnerKey('');
  const keys = [];
  try {
    for (let i = 0; i < storage.length; i += 1) if (storage.key(i)?.startsWith(prefix)) keys.push(storage.key(i));
  } catch { return 0; }
  let stillShared = 0;
  for (const key of keys) {
    let ownerToken;
    try { ownerToken = JSON.parse(storage.getItem(key))?.value?.ownerToken; } catch { /* unreadable entry */ }
    try {
      if (ownerToken) await revoke(key.slice(prefix.length), ownerToken);
    } catch (err) {
      if (err?.status !== 404) {
        stillShared += 1;
        continue;
      }
    }
    storage.removeItem(key);
  }
  return stillShared;
}
export const formatShareExpiry = expiresAt => new Date(expiresAt).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
export const APP_STORE_URL = 'https://apps.apple.com/app/id6759532704';
// iPadOS 13+ reports a Mac user agent, so a touch-capable "Macintosh" counts as an iPad.
export const isAppleMobile = (nav = globalThis.navigator) =>
  /iPhone|iPad|iPod/.test(nav?.userAgent || '') || (/Macintosh/.test(nav?.userAgent || '') && nav?.maxTouchPoints > 1);
export const planYourOwnHref = nav => (isAppleMobile(nav) ? APP_STORE_URL : '/');
