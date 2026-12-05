import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_STORE_URL, planYourOwnHref } from '../../src/frontend/src/utils/tripShare.js';

test('"Plan your own trip" goes to the App Store on iPhone and iPad, and to the web planner elsewhere', () => {
  assert.equal(APP_STORE_URL, 'https://apps.apple.com/app/id6759532704');
  const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 };
  const ipadDesktopMode = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 };
  const mac = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 };
  const android = { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', maxTouchPoints: 5 };
  assert.equal(planYourOwnHref(iphone), APP_STORE_URL);
  assert.equal(planYourOwnHref(ipadDesktopMode), APP_STORE_URL);
  assert.equal(planYourOwnHref(mac), '/');
  assert.equal(planYourOwnHref(android), '/');
  assert.equal(planYourOwnHref(undefined), '/');
});

test('account deletion stops every share link this device owns and forgets its owner tokens', async () => {
  const { stopDeviceShares, shareOwnerKey } = await import('../../src/frontend/src/utils/tripShare.js');
  const data = new Map([
    [shareOwnerKey('a'.repeat(43)), JSON.stringify({ value: { ownerToken: 'owner-a' }, __expiresAt: Date.now() + 60000 })],
    [shareOwnerKey('b'.repeat(43)), JSON.stringify({ value: { ownerToken: 'owner-b' }, __expiresAt: Date.now() + 60000 })],
    ['sprout:profile', '{}'],
  ]);
  const storage = {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    removeItem: (k) => data.delete(k),
  };
  const revoked = [];
  const stillShared = await stopDeviceShares(async (token, owner) => {
    revoked.push([token[0], owner]);
    if (token[0] === 'b') throw Object.assign(new Error('gone'), { status: 404 });
  }, storage);
  assert.deepEqual(revoked, [['a', 'owner-a'], ['b', 'owner-b']]);
  assert.deepEqual([...data.keys()], ['sprout:profile']);
  assert.equal(stillShared, 0);
});

test('a link that could not be stopped is counted and keeps its owner token', async () => {
  const { stopDeviceShares, shareOwnerKey } = await import('../../src/frontend/src/utils/tripShare.js');
  const key = shareOwnerKey('c'.repeat(43));
  const data = new Map([[key, JSON.stringify({ value: { ownerToken: 'owner-c' }, __expiresAt: Date.now() + 60000 })]]);
  const storage = {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    removeItem: (k) => data.delete(k),
  };
  const stillShared = await stopDeviceShares(async () => { throw Object.assign(new Error('offline'), { status: 0 }); }, storage);
  assert.equal(stillShared, 1);
  assert.ok(data.has(key));
});
