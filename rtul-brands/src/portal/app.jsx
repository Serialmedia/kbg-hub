// The portal: who is signed in, which screen is showing, and the frame around it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { wipeAway } from '../glass.js';
import { Icon, Link, Portal } from './ui.jsx';
import { Account } from './account.jsx';
import { Gate } from './gate.jsx';
import { CLIENT_PLACES, Client } from './client.jsx';
import { ADVISOR_PLACES, Advisor } from './advisor.jsx';

const inAddress = () => { const place = window.location.hash.slice(1); return place.startsWith('/') ? decodeURI(place) : '/'; };

/** The screen showing is kept in the address after the #, so back, forward and reload all work. */
function useRoute() {
  const [path, setPath] = useState(inAddress);
  const go = useMemo(() => (to) => {
    try { if (to !== inAddress()) window.history.pushState(null, '', '#' + to); } catch { /* a preview that may not change its address */ }
    setPath(to); window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const follow = () => setPath(inAddress());
    const click = (e) => {
      const link = e.target.closest?.('a[href^="#/"]');
      if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); go(link.getAttribute('href').slice(1));
    };
    window.addEventListener('popstate', follow); window.addEventListener('hashchange', follow); document.addEventListener('click', click);
    return () => { window.removeEventListener('popstate', follow); window.removeEventListener('hashchange', follow); document.removeEventListener('click', click); };
  }, []);
  return [path, go];
}

// What to say when an advisor comes back from Google. The server puts one of these words in the address.
const FROM_GOOGLE = {
  connected: 'Google Calendar is connected.',
  partial: 'Google Calendar isn’t connected yet. Try again, and tick both boxes when Google asks.',
  refused: 'Google Calendar wasn’t connected.',
  again: 'That didn’t work. Try connecting Google Calendar again.',
};
function fromGoogle() {
  const how = new URLSearchParams(window.location.search).get('google');
  if (!how) return null;
  try { window.history.replaceState(null, '', window.location.pathname + window.location.hash); } catch { /* stays in the address, which does no harm */ }
  return FROM_GOOGLE[how] ? { text: FROM_GOOGLE[how] } : null;
}

export function App({ api, sample }) {
  const [me, setMe] = useState();               // undefined while we ask, null when signed out
  const [gate, setGate] = useState('none');     // none, closed, or wiping while the fog is wiped off the screen
  const [path, go] = useRoute();
  const [message, setMessage] = useState(fromGoogle);
  const known = useRef(new Map()).current;
  const arrived = useRef(null);

  const out = () => { known.clear(); arrived.current = null; setMe(null); setGate('closed'); };
  useEffect(() => {
    api.onSignedOut = out;
    api.me().then((person) => { setMe(person); if (!person) setGate('closed'); }, () => { setMe(null); setGate('closed'); });
  }, []);
  useEffect(() => {
    if (!message) return;
    const done = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(done);
  }, [message]);

  const reach = useMemo(() => ({ api, me, setMe, path, go, known, arrived, say: (text) => setMessage({ text }) }), [api, me, path]);
  if (me === undefined) return <p class="p-waiting p-waiting--page" role="status">Loading</p>;
  return (
    <>
      {me && <Portal.Provider value={reach}><Frame onOut={async () => { try { await api.signOut(); } catch { /* signed out here either way */ } go('/'); out(); }} /></Portal.Provider>}
      {gate === 'closed' && <Gate api={api} sample={sample} onIn={(person) => { arrived.current = null; setMe(person); setGate('wiping'); }} />}
      {gate === 'wiping' && <Fog done={() => setGate('none')} />}
      <div class="p-messages" role="status">{message && <p class="p-message" key={message.text}>{message.text}</p>}</div>
    </>
  );
}

/** A screen full of fog, wiped away to show the portal behind it. */
function Fog({ done }) {
  const ref = useRef();
  const [clear, setClear] = useState(false);
  useLayoutEffect(() => { wipeAway(ref.current, () => setClear(true)); }, []);
  useEffect(() => { if (!clear) return; const gone = setTimeout(done, 320); return () => clearTimeout(gone); }, [clear]);
  return <div class={`p-fog ${clear ? 'is-clear' : ''}`} ref={ref} data-glass="portal" data-photo aria-hidden="true" />;
}

function Frame({ onOut }) {
  return (
    <div class="p-app">
      <a class="skip-link" href="#p-main" onClick={(e) => { e.preventDefault(); document.getElementById('p-main').focus(); }}>Skip to content</a>
      <header class="p-head">
        <Link class="lockup" to="/" aria-label="RTUL BRANDS portal home">
          <svg class="lockup-mark" viewBox="0 0 651 98" aria-hidden="true" focusable="false"><use href="#rtul-wordmark" width="651" height="98" /></svg>
          <span class="lockup-rule" aria-hidden="true" /><span class="lockup-word" aria-hidden="true">Brands</span>
        </Link>
        <Account onOut={onOut} />
      </header>
      <Places />
      <main class="p-main" id="p-main" tabindex="-1"><Portal.Consumer>{({ me }) => (me.role === 'advisor' ? <Advisor /> : <Client />)}</Portal.Consumer></main>
    </div>
  );
}

function Places() {
  return (
    <Portal.Consumer>{({ me, path }) => {
      const places = me.role === 'advisor' ? ADVISOR_PLACES : CLIENT_PLACES;
      const at = Math.max(0, places.findIndex(([to]) => to !== '/' && path.startsWith(to)));
      return (
        <nav class="p-nav" aria-label="Portal" style={{ '--n': places.length, '--i': at }}>
          <span class="p-nav-mark" aria-hidden="true" />
          {places.map(([to, name, icon], i) => <Link key={to} to={to} aria-current={i === at ? 'page' : undefined}><Icon name={icon} /><span>{name}</span></Link>)}
        </nav>
      );
    }}</Portal.Consumer>
  );
}
