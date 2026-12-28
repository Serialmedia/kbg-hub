// Stand-ins for the services behind the portal, so the real server code can run here: a real Postgres in memory (PGlite) that
// answers the way Neon does over HTTPS, a private file store like Vercel Blob, a mailbox instead of Resend, and Google Calendar.
import { PGlite } from '@electric-sql/pglite'; import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { createHash, createHmac, randomUUID } from 'node:crypto';

export const ENV = {
  DATABASE_URL: 'postgresql://portal:secret-password@ep-test-123.us-east-1.aws.neon.tech/neondb?sslmode=require', BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_teststore_secret', RESEND_API_KEY: 're_test',
  PORTAL_OWNER_EMAIL: 'Stavros@Example.com', GOOGLE_CLIENT_ID: 'google-id', GOOGLE_CLIENT_SECRET: 'google-secret',
};
const json = (data, status = 200) => new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const RAW = Object.fromEntries([16, 17, 20, 21, 23, 25, 114, 700, 701, 1005, 1007, 1009, 1043, 1082, 1114, 1184, 1700, 3802].map((type) => [type, (v) => v]));

export async function standIns() {
  const pg = await PGlite.create({ extensions: { btree_gist } }), mailbox = [], store = new Map(), calls = [], down = new Set();
  const google = { grants: new Map(), events: [], busy: [], codes: new Map(), revoked: [], refreshes: 0, meet: true };

  /* Neon: POST /sql with { query, params }, or { queries } to run as one transaction */
  async function neon(options) {
    const headers = new Headers(options.headers), asked = JSON.parse(options.body), run = async (db, { query, params }) => {
      const r = await db.query(query, (params || []).map((v) => (v === null || typeof v === 'string' ? v : String(v))), { rowMode: 'array', parsers: RAW });
      return { fields: r.fields.map(({ name, dataTypeID }) => ({ name, dataTypeID })), command: '', rowCount: r.affectedRows ?? r.rows.length, rows: r.rows, rowAsArray: true };
    };
    if (!headers.get('neon-connection-string')?.includes('secret-password')) return json({ message: 'password authentication failed' }, 400);
    try { return json(asked.queries ? { results: await pg.transaction(async (tx) => { const all = []; for (const q of asked.queries) all.push(await run(tx, q)); return all; }) } : await run(pg, asked)); }
    catch (e) { return json({ message: e.message, code: e.code, constraint: e.constraint, severity: 'ERROR' }, 400); }
  }

  /* Vercel Blob */
  const signature = (key, operation, path, params) => createHmac('sha256', key).update([`operation=${operation}`, `pathname=${path}`, ...[...params].filter(([k]) => k.startsWith('vercel-blob-') && !['vercel-blob-delegation', 'vercel-blob-signature'].includes(k)).map(([k, v]) => `${k}=${v}`)].sort().join('\n')).digest('base64url');
  async function blob(url, options) {
    const headers = new Headers(options.headers), allowed = headers.get('authorization') === `Bearer ${ENV.BLOB_READ_WRITE_TOKEN}`, error = (code, status, message = code) => json({ error: { code, message } }, status);
    if (url.hostname.endsWith('.private.blob.vercel-storage.com')) {
      if (!allowed || url.hostname.split('.')[0] !== 'teststore') return new Response('forbidden', { status: 403 });
      const file = store.get(decodeURIComponent(url.pathname.slice(1))); if (!file) return new Response('no', { status: 404 });
      return new Response(file.data, { headers: { 'content-type': file.type, 'content-length': String(file.data.length) } });
    }
    const path = url.pathname.replace('/api/blob', '');
    if (options.method === 'PUT' && url.searchParams.has('vercel-blob-delegation')) {                 // from the browser, at a signed address
      const [body] = url.searchParams.get('vercel-blob-delegation').split('.'), scope = JSON.parse(Buffer.from(body, 'base64url')), name = url.searchParams.get('pathname'), data = Buffer.from(await new Response(options.body).arrayBuffer());
      if (url.searchParams.get('vercel-blob-signature') !== signature('signing-' + body, 'put', name, url.searchParams) || scope.pathname !== name || !scope.operations.includes('put')) return error('forbidden', 403);
      if (Date.now() > scope.validUntil) return error('forbidden', 403, 'expired'); if (data.length > Math.min(scope.maximumSizeInBytes, Number(url.searchParams.get('vercel-blob-maximum-size-in-bytes')) || Infinity)) return error('file_too_large', 400, 'the file length cannot be greater than');
      if (store.has(name)) return error('bad_request', 400, 'This blob already exists'); store.set(name, { data, type: headers.get('content-type') || 'application/octet-stream' }); return json({ url: `https://teststore.private.blob.vercel-storage.com/${name}`, pathname: name });
    }
    if (!allowed) return error('forbidden', 403);
    if (path === '/signed-token') { const body = Buffer.from(JSON.stringify({ storeId: 'store_teststore', ...JSON.parse(options.body) })).toString('base64url'); return json({ delegationToken: body + '.signed', clientSigningToken: 'signing-' + body, validUntil: JSON.parse(options.body).validUntil }); }
    if (path === '/delete') { for (const name of JSON.parse(options.body).urls) store.delete(name); return json({}); }
    if (url.searchParams.has('url')) { const name = url.searchParams.get('url'), file = store.get(name); return file ? json({ url: name, downloadUrl: name, pathname: name, size: file.data.length, contentType: file.type, contentDisposition: '', cacheControl: '', uploadedAt: new Date().toISOString(), etag: 'x' }) : error('not_found', 404); }
    return error('bad_request', 400);
  }

  /* Google: consent, tokens, and one calendar for each account */
  const SCOPE = 'openid email https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.events.owned';
  /** What Google does when someone presses Allow: back to the portal with a code. */
  google.allow = (address, email, scope = SCOPE) => {
    const asked = new URL(address).searchParams, code = randomUUID(); google.codes.set(code, { email, scope, challenge: asked.get('code_challenge') });
    return `${asked.get('redirect_uri')}?${new URLSearchParams({ state: asked.get('state'), code, scope })}`;
  };
  const tokenFor = (grant) => { const access = 'access-' + randomUUID(); grant.access = access; return access; };
  async function googleAnswers(url, options) {
    if (url.hostname === 'oauth2.googleapis.com') {
      const form = new URLSearchParams(options.body?.toString());
      if (url.pathname === '/revoke') { google.revoked.push(form.get('token')); google.grants.delete(form.get('token')); return json({}); }
      if (form.get('client_id') !== 'google-id' || form.get('client_secret') !== 'google-secret') return json({ error: 'invalid_client' }, 401);
      if (form.get('grant_type') === 'refresh_token') { const grant = google.grants.get(form.get('refresh_token')); google.refreshes++; return grant ? json({ access_token: tokenFor(grant), expires_in: 3600, scope: grant.scope }) : json({ error: 'invalid_grant' }, 400); }
      const waiting = google.codes.get(form.get('code')); google.codes.delete(form.get('code'));
      if (!waiting || createHash('sha256').update(form.get('code_verifier') || '').digest('base64url') !== waiting.challenge) return json({ error: 'invalid_grant' }, 400);
      const refresh = 'refresh-' + randomUUID(), grant = { email: waiting.email, scope: waiting.scope }; google.grants.set(refresh, grant);
      return json({ access_token: tokenFor(grant), expires_in: 3600, refresh_token: refresh, scope: waiting.scope, id_token: `x.${Buffer.from(JSON.stringify({ email: waiting.email })).toString('base64url')}.x` });
    }
    const grant = [...google.grants.values()].find((g) => new Headers(options.headers).get('authorization') === `Bearer ${g.access}`); if (!grant) return json({ error: { code: 401 } }, 401);
    const mine = google.events.filter((e) => e.owner === grant.email), body = options.body && JSON.parse(options.body), found = mine.find((e) => url.pathname.endsWith('/events/' + e.id));
    if (url.pathname.endsWith('/freeBusy')) {
      const spans = [...google.busy.filter((b) => b.owner === grant.email), ...mine.filter((e) => e.status !== 'cancelled').map((e) => ({ start: e.start.dateTime, end: e.end.dateTime }))].filter((b) => Date.parse(b.end) > Date.parse(body.timeMin) && Date.parse(b.start) < Date.parse(body.timeMax));
      return json({ calendars: { primary: { busy: spans.map(({ start, end }) => ({ start, end })) } } });
    }
    if (options.method === 'POST') { const event = { ...body, id: 'event' + (google.events.length + 1), status: 'confirmed', owner: grant.email, told: [`invited, updates ${url.searchParams.get('sendUpdates')}`], ...(google.meet && body.conferenceData ? { hangoutLink: 'https://meet.google.com/abc-defg-hij' } : {}) }; google.events.push(event); return json(event); }
    if (options.method === 'GET' && !found && url.pathname.endsWith('/events')) return json({ items: mine });
    if (!found || (options.method !== 'GET' && found.status === 'cancelled')) return json({ error: { code: 404 } }, found ? 410 : 404);
    if (options.method === 'PATCH') { Object.assign(found, body); found.told.push(`moved, updates ${url.searchParams.get('sendUpdates')}`); }
    if (options.method === 'DELETE') { found.status = 'cancelled'; found.told.push(`cancelled, updates ${url.searchParams.get('sendUpdates')}`); return json(null, 204); }
    return json(found);
  }

  const realFetch = globalThis.fetch;
  const answer = async (address, options = {}) => {
    const url = new URL(String(address)); calls.push(`${options.method || 'GET'} ${url.hostname}${url.pathname}`);
    if (url.hostname.endsWith('neon.tech')) { if (down.has('database')) return json({ message: 'down' }, 500); return neon(options); }
    if (url.hostname === 'vercel.com' || url.hostname.endsWith('.blob.vercel-storage.com')) { if (down.has('files')) throw new TypeError('fetch failed'); return blob(url, options); }
    if (url.hostname === 'api.resend.com') { if (down.has('mail')) return json({ message: 'no' }, 500); if (new Headers(options.headers).get('authorization') !== 'Bearer re_test') return json({}, 401); mailbox.push(JSON.parse(options.body)); return json({ id: randomUUID() }); }
    if (url.hostname.endsWith('googleapis.com')) { if (down.has('google')) return json({ error: 'backend' }, 503); return googleAnswers(url, options); }
    return realFetch(address, options);
  };
  globalThis.fetch = answer;
  return { pg, mailbox, store, google, calls, down, fetch: answer, close: async () => { globalThis.fetch = realFetch; await pg.close(); } };
}
