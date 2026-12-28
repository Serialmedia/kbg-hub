// The preview: the same screens on made-up data, with a strip on top to look from either side.
import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { App } from './app.jsx';
import { makeApi, makeStore } from './sample.js';
import { PHOTOS } from './photos.js';

const SAMPLE = { email: 'maya@example.com', code: '482 915' };
const store = makeStore();

function Preview() {
  const [side, setSide] = useState('client');
  const [visits, setVisits] = useState(0);
  const api = useMemo(() => { const a = makeApi(store, side, PHOTOS); if (visits) a.enter(); return a; }, [side, visits]);
  useEffect(() => {
    // links out to the website lead nowhere in here
    const stay = (e) => { const link = e.target.closest?.('a[href^="/"]'); if (link) e.preventDefault(); };
    document.addEventListener('click', stay);
    return () => document.removeEventListener('click', stay);
  }, []);
  const look = (from) => {
    if (from === side) return;
    try { window.history.replaceState(null, '', '#/'); } catch { /* not allowed in some viewers */ }
    window.scrollTo(0, 0); setSide(from); setVisits(visits + 1);
  };
  return (
    <>
      <div class="p-ribbon" role="region" aria-label="Preview">
        <p><b>Preview.</b> Sample data, nothing is saved.</p>
        <div class="p-ribbon-sides" role="group" aria-label="Look from">
          {[['client', 'Client'], ['advisor', 'Advisor']].map(([key, text]) => <button key={key} type="button" aria-pressed={key === side} onClick={() => look(key)}>{text}</button>)}
        </div>
      </div>
      <App key={side + visits} api={api} sample={SAMPLE} />
    </>
  );
}
render(<Preview />, document.getElementById('portal'));
