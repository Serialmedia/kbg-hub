// Talks to the portal's server at /api/portal.
export class ApiError extends Error { constructor(code, message) { super(message); this.code = code; } }

const here = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'; } catch { return 'America/New_York'; } };

export function makeApi(photos) {
  const api = {};
  const call = async (method, path, body) => {
    let reply;
    try {
      reply = await fetch('/api/portal/' + path, { method, credentials: 'same-origin', headers: { 'x-zone': here(), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    } catch { throw new ApiError('offline', 'There’s no connection right now. Check it and try again.'); }
    const data = await reply.json().catch(() => null);
    if (reply.ok) return data;
    if (reply.status === 401 && path !== 'session') api.onSignedOut?.();
    throw new ApiError(data?.code || 'error', data?.message || 'Something went wrong on our side. Try again in a minute.');
  };
  const photo = (person) => person && { ...person, photo: photos[person.photo] || null };
  /** Clients see times on their own clock, wherever they are. Advisors see them in the time zone their hours are in. */
  const self = (me) => me && { ...photo(me), zone: me.role === 'client' ? here() : me.zone };
  const faces = (data, ...lists) => { for (const list of lists) if (data[list]) data[list] = data[list].map(photo); return data; };
  const enc = encodeURIComponent;

  return Object.assign(api, {
    onSignedOut: null,
    googleAddress: '/api/portal/google/start',
    async me() { return self((await call('GET', 'me')).me); },
    sendCode: (email) => call('POST', 'code', { email }),
    async signIn(email, code) { return self((await call('POST', 'session', { email, code })).me); },
    signOut: () => call('DELETE', 'session'),
    askNewEmail: (email) => call('POST', 'email', { email }),
    async changeEmail(email, code) { return self((await call('PATCH', 'email', { email, code })).me); },
    address: (file) => `/api/portal/files/${enc(file.id)}`,
    opened: () => new Promise((done) => setTimeout(done, 1500)),        // the server notes it when the file is fetched

    space: async (client) => faces(await call('GET', 'space' + (client ? `?client=${enc(client)}` : '')), 'advisors'),
    /** The file goes straight to storage, at an address the server gives out for this one file. */
    async upload(file, { tell, more, ...details }, onSent) {
      const { id, address } = await call('POST', 'files', { ...details, name: file.name, bytes: file.size });
      await new Promise((done, fail) => {
        const send = new XMLHttpRequest();
        send.open('PUT', address);
        send.upload.onprogress = (e) => e.lengthComputable && onSent(e.loaded / e.total);
        send.onload = () => (send.status < 300 ? done() : fail(new ApiError('upload', 'The file didn’t go through. Try again.')));
        send.onerror = () => fail(new ApiError('upload', 'The connection dropped while uploading. Try again.'));
        send.send(file);
      });
      await call('POST', `files/${enc(id)}/ready`, { tell, more });
    },
    removeFile: (file) => call('DELETE', `files/${enc(file.id)}`),

    times: async (advisor, except) => (await call('GET', `times?advisor=${enc(advisor)}${except ? `&except=${enc(except)}` : ''}`)).times,
    book: (what) => call('POST', 'meetings', what),
    move: (id, startsAt) => call('PATCH', `meetings/${enc(id)}`, { startsAt }),
    cancel: (id) => call('DELETE', `meetings/${enc(id)}`),

    clients: async () => faces(await call('GET', 'clients'), 'advisors'),
    addClient: (what) => call('POST', 'clients', what),
    changeClient: (id, what) => call('PATCH', `clients/${enc(id)}`, what),
    removeClient: (id) => call('DELETE', `clients/${enc(id)}`),
    addPerson: (client, what) => call('POST', `clients/${enc(client)}/people`, what),
    removePerson: (id) => call('DELETE', `people/${enc(id)}`),
    invite: (id) => call('POST', `people/${enc(id)}/invite`),

    agenda: async () => faces(await call('GET', 'agenda'), 'advisors'),
    settings: async () => faces(await call('GET', 'settings'), 'team'),
    saveSettings: (what) => call('PATCH', 'settings', what),
    disconnectGoogle: () => call('DELETE', 'google'),
    addAdvisor: (what) => call('POST', 'advisors', what),
    removeAdvisor: (id) => call('DELETE', `advisors/${enc(id)}`),
  });
}
