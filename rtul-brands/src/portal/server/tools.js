// Small things every part of the server uses.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { EMAIL } from '../rules.js';

/** Something to tell the person: an HTTP status, a short word for the page, and a sentence for them. */
export class Problem extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

/* ---- Secrets ---- */

export const newId = () => randomBytes(12).toString('base64url');
export const newSecret = () => randomBytes(32).toString('base64url');
export const newCode = () => String(randomInt(1e6)).padStart(6, '0');
export const fingerprint = (text) => createHash('sha256').update(text).digest('base64url');
export const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

/** Two keys made from one secret: one to mark sign-in codes, one to lock up the calendar tokens. */
export function keysFrom(secret) {
  const key = (use) => Buffer.from(hkdfSync('sha256', secret, 'rtul client portal', use, 32));
  const marking = key('codes'), locking = key('tokens');
  return {
    mark: (text) => createHmac('sha256', marking).update(text).digest('base64url'),
    lock(text) {
      const start = randomBytes(12), cipher = createCipheriv('aes-256-gcm', locking, start);
      const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([start, cipher.getAuthTag(), body]).toString('base64url');
    },
    unlock(text) {
      const all = Buffer.from(text, 'base64url'), cipher = createDecipheriv('aes-256-gcm', locking, all.subarray(0, 12), { authTagLength: 16 });
      cipher.setAuthTag(all.subarray(12, 28));
      return Buffer.concat([cipher.update(all.subarray(28)), cipher.final()]).toString('utf8');
    },
  };
}

/* ---- What people send ---- */

/** Text on one line, trimmed and cut to length. missing is what to say when it is empty. */
export function words(value, longest, missing) {
  const text = typeof value === 'string' ? value.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, longest).trim() : '';
  if (!text && missing) throw new Problem(400, 'missing', missing);
  return text;
}
export function emailFrom(value) {
  const email = words(value, 200).toLowerCase();
  if (!EMAIL.test(email)) throw new Problem(400, 'email', 'Enter an email address, like name@example.com.');
  return email;
}
export function zoneFrom(value) {
  try { return typeof value === 'string' && value.length < 60 ? new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone : null; } catch { return null; }
}

/* ---- Replies ---- */

export const reply = (data, status = 200, headers = {}) => new Response(JSON.stringify(data ?? {}), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});
export const goTo = (address, headers = {}) => new Response(null, { status: 302, headers: { location: address, 'cache-control': 'no-store', ...headers } });

/** Work that can finish after the reply has gone, like sending an email. Vercel keeps the server awake for it; elsewhere it is waited for. */
export function later(work) {
  const kept = Promise.resolve(work).catch((e) => console.error('Afterwards:', e));
  const context = globalThis[Symbol.for('@vercel/request-context')]?.get?.();
  if (!context?.waitUntil) return kept;
  context.waitUntil(kept);
}
export const pause = (ms) => new Promise((done) => setTimeout(done, ms));
export const iso = (at) => new Date(at).toISOString();
