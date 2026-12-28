// Signing in: an email address, then the code sent to it. The title sits behind the site's fogged glass.
import { useEffect, useRef, useState } from 'preact/hooks';
import { layFog } from '../glass.js';
import { Button, Field } from './ui.jsx';
import { EMAIL } from './rules.js';

const TITLE = '<div class="wrap"><h1 class="display"><span class="s"><span class="l">Client </span><span class="l">portal</span></span></h1></div>';

export function Gate({ api, onIn, sample }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(sample?.email || '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const first = useRef(true);
  const box = useRef();
  const whole = useRef();
  useEffect(() => { document.title = 'Sign in | RTUL BRANDS client portal'; layFog(whole.current); }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    box.current?.querySelector('input')?.focus();
  }, [step]);

  async function attempt(work) {
    if (busy) return;
    setBusy(true); setError(''); setNote('');
    try { await work(); } catch (e) { setError(e.message); }
    setBusy(false);
  }
  const send = (again) => attempt(async () => {
    await api.sendCode(email.trim());
    setCode(sample?.code || '');
    setStep('code');
    if (again) setNote('A new code is on its way.');
  });
  function askForCode(e) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError('Enter your email address, like name@example.com.');
    send(false);
  }
  function enter(e) {
    e.preventDefault();
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) return setError('Enter the 6 digits from the email.');
    attempt(async () => onIn(await api.signIn(email.trim(), digits)));
  }

  return (
    <div class="p-gate" ref={whole}>
      <header class="p-gate-head">
        <a class="lockup" href="/" aria-label="RTUL BRANDS home">
          <svg class="lockup-mark" viewBox="0 0 651 98" aria-hidden="true" focusable="false"><use href="#rtul-wordmark" width="651" height="98" /></svg>
          <span class="lockup-rule" aria-hidden="true" /><span class="lockup-word" aria-hidden="true">Brands</span>
        </a>
      </header>
      <main class="p-gate-main">
        <div class="zone" data-glass="gate" data-sweep="all" dangerouslySetInnerHTML={{ __html: TITLE }} />
        <div class="wrap">
          <div class="p-gate-form" ref={box}>
            {step === 'email' ? (
              <form onSubmit={askForCode} noValidate>
                <p class="lead">Enter your email and we’ll send you a <span class="p-keep">sign-in</span> code.</p>
                <Field label="Email" error={error}>{(a) => (
                  <input {...a} type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck={false} value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
                )}</Field>
                <Button type="submit" busy={busy}>{busy ? 'Sending' : 'Email me a code'}</Button>
              </form>
            ) : (
              <form onSubmit={enter} noValidate>
                <p class="lead">If {email.trim()} has access, a 6-digit code is on its way. It works for 10 minutes.</p>
                <Field label="6-digit code" error={error}>{(a) => (
                  <input {...a} class="control p-code" type="text" name="code" autocomplete="one-time-code" inputmode="numeric" maxLength={9} value={code} onInput={(e) => setCode(e.currentTarget.value)} />
                )}</Field>
                <Button type="submit" busy={busy}>{busy ? 'Checking' : 'Sign in'}</Button>
                <p class="p-gate-more" role="status">{note}</p>
                <div class="p-links">
                  <button class="p-link" type="button" onClick={() => send(true)}>Send a new code</button>
                  <button class="p-link" type="button" onClick={() => { setStep('email'); setError(''); setNote(''); }}>Use another email</button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
      <footer class="p-gate-foot"><p>Not a client yet? <a class="p-link" href="/#apply">Apply to pitch</a></p></footer>
    </div>
  );
}
