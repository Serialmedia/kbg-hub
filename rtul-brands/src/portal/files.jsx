// Documents and reports: the lists, and uploading.
import { useRef, useState } from 'preact/hooks';
import { Button, Choice, Confirm, Dialog, Field, Icon, Tick, usePortal } from './ui.jsx';
import { count, firstName, lastMonths, monthOf, onDay, size } from './format.js';
import { TYPES, extension, problemWith, titleFrom } from './rules.js';

/** Is it from the other side and not opened yet? */
export const isNew = (file, me) => !file.seenAt && (file.from === 'us') === (me.role === 'client');

function details(file, me, plain) {
  const added = onDay(file.addedAt, me.zone);
  const facts = [file.byId === me.id ? `You added this ${added}` : `From ${firstName(file.by)} ${added}`];
  if (plain) {
    if (file.month) { const { name, year } = monthOf(file.month); facts.unshift(`${name} ${year}`); }
    return facts;
  }
  facts.push(size(file.bytes));
  if (me.role === 'advisor' && file.from === 'us') facts.push(file.seenAt ? `Opened ${onDay(file.seenAt, me.zone)}` : 'Not opened yet');
  return facts;
}

export function FileRow({ file, onOpen, onRemove, plain }) {
  const { api, me } = usePortal();
  const address = api.address(file);
  const fresh = isNew(file, me);
  const open = (e) => { if (!address) e.preventDefault(); onOpen(file); };
  return (
    <li class="p-row">
      <span class="p-sheet" aria-hidden="true">{file.type}</span>
      <div class="p-row-text">
        <a class="p-row-title" href={address || '#file'} target={address ? '_blank' : undefined} rel="noopener" onClick={open}>{file.title}</a>
        <p class="p-facts"><span class="sr-only">{file.type}</span>{details(file, me, plain).map((fact) => <span key={fact}>{fact}</span>)}</p>
      </div>
      {fresh && <span class="p-new">New</span>}
      {!plain && (
        <div class="p-tools">
          <a class="p-tool" href={address ? address + '?save=1' : '#file'} aria-label={`Download ${file.title}`} onClick={(e) => { if (!address) { e.preventDefault(); onOpen(file); } }}><Icon name="download" /></a>
          {(me.role === 'advisor' || file.byId === me.id) && <button class="p-tool" type="button" aria-label={`Remove ${file.title}`} onClick={() => onRemove(file)}><Icon name="remove" /></button>}
        </div>
      )}
    </li>
  );
}

/** Opening and removing work the same wherever files are listed. */
export function useFileActions(reload) {
  const { api, say } = usePortal();
  const [showing, setShowing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const onOpen = async (file) => {
    if (api.sample) setShowing(file);
    await api.opened(file);
    reload();
  };
  const dialogs = (
    <>
      {showing && (
        <Dialog title={showing.title} onClose={() => setShowing(null)}>
          <div class="p-dialog-text"><p>This is a sample. In the live portal, the {showing.type} opens here.</p></div>
          <div class="p-actions"><Button onClick={() => setShowing(null)}>Done</Button></div>
        </Dialog>
      )}
      {removing && (
        <Confirm title="Remove this file?" yes="Remove it" onClose={() => setRemoving(null)}
          act={async () => { await api.removeFile(removing); await reload(); say(`${removing.title} was removed.`); }}>
          <p>{removing.title} will be deleted for everyone. This can’t be undone.</p>
        </Confirm>
      )}
    </>
  );
  return { onOpen, onRemove: setRemoving, dialogs };
}

/* ---- The two lists ---- */

export function Documents({ files, who, reload, uploadTo }) {
  const { me } = usePortal();
  const [show, setShow] = useState('all');
  const [uploading, setUploading] = useState(false);
  const { onOpen, onRemove, dialogs } = useFileActions(reload);
  const all = files.filter((f) => f.kind === 'document');
  const shown = all.filter((f) => show === 'all' || f.from === show);
  const others = me.role === 'client' ? [['us', 'From RTUL BRANDS'], ['client', 'From you']] : [['us', 'From us'], ['client', `From ${firstName(who)}`]];
  return (
    <>
      <div class="p-bar">
        <Button onClick={() => setUploading(true)}>Upload a document</Button>
        {all.length > 0 && <Choice label="Show" hideLabel options={[['all', 'All'], ...others]} value={show} onChange={setShow} />}
      </div>
      {shown.length > 0
        ? <ul class="p-rows" role="list">{shown.map((file) => <FileRow key={file.id} file={file} onOpen={onOpen} onRemove={onRemove} />)}</ul>
        : <p class="p-empty">{all.length ? 'Nothing here yet.' : me.role === 'client' ? 'No documents yet. Upload one, or check back when your advisor adds something.' : `No documents yet. What you upload here, ${firstName(who)} can open.`}</p>}
      {dialogs}
      {uploading && <Upload kind="document" clientId={uploadTo} who={who} onClose={() => setUploading(false)} reload={reload} />}
    </>
  );
}

export function Reports({ files, who, reload, uploadTo }) {
  const { me } = usePortal();
  const [uploading, setUploading] = useState(false);
  const { onOpen, onRemove, dialogs } = useFileActions(reload);
  const reports = files.filter((f) => f.kind === 'report');
  const months = [...new Set(reports.map((f) => f.month))].sort().reverse();
  return (
    <>
      {me.role === 'advisor' && <div class="p-bar"><Button onClick={() => setUploading(true)}>Upload a report</Button></div>}
      {months.length > 0 ? (
        <div class="p-months">
          {months.map((key) => {
            const { name, year } = monthOf(key);
            return (
              <section class="p-month" key={key} aria-label={`${name} ${year}`}>
                <h2><span>{name}</span> <small>{year}</small></h2>
                <ul class="p-rows" role="list">{reports.filter((f) => f.month === key).map((file) => <FileRow key={file.id} file={file} onOpen={onOpen} onRemove={onRemove} />)}</ul>
              </section>
            );
          })}
        </div>
      ) : <p class="p-empty">{me.role === 'client' ? 'No reports yet. Your advisor adds them here.' : `No reports yet. What you upload here, ${firstName(who)} can open.`}</p>}
      {dialogs}
      {uploading && <Upload kind="report" clientId={uploadTo} who={who} onClose={() => setUploading(false)} reload={reload} />}
    </>
  );
}

/* ---- Uploading ---- */

function Upload({ kind, clientId, who, onClose, reload }) {
  const { api, me, say } = usePortal();
  const months = lastMonths(24, me.zone);
  const [files, setFiles] = useState([]);
  const [title, setTitle] = useState('');
  const [month, setMonth] = useState(months[1].key);
  const [tell, setTell] = useState(true);
  const [error, setError] = useState({});
  const [progress, setProgress] = useState(null);      // null, or how far along, 0 to 1
  const [over, setOver] = useState(false);
  const input = useRef();

  function choose(list) {
    const picked = [...list];
    if (!picked.length) return;
    const wrong = picked.map((f) => [f, problemWith(f.name, f.size)]).find(([, problem]) => problem);
    setError(wrong ? { file: picked.length > 1 ? `${wrong[0].name}: ${wrong[1]}` : wrong[1] } : {});
    setFiles(wrong ? [] : picked);
    if (!wrong) setTitle(titleFrom(picked[0].name));
  }
  async function send(e) {
    e.preventDefault();
    if (progress !== null) return;
    if (!files.length) return setError({ file: 'Choose a file first.' });
    if (files.length === 1 && !title.trim()) return setError({ title: 'Give it a name.' });
    setError({}); setProgress(0);
    const total = files.reduce((sum, f) => sum + f.size, 0);
    let done = 0;
    try {
      for (const file of files) {
        await api.upload(file, {
          clientId, kind, month: kind === 'report' ? month : null,
          title: files.length === 1 ? title.trim() : titleFrom(file.name), tell, more: file !== files[files.length - 1],
        }, (sent) => setProgress((done + sent * file.size) / total));
        done += file.size;
      }
      await reload();
      onClose();
      say(files.length === 1 ? `${title.trim()} was uploaded.` : `${count(files.length, 'file')} uploaded.`);
    } catch (problem) {
      setError({ file: problem.message }); setProgress(null);
      if (done) reload();
    }
  }
  const accept = Object.keys(TYPES).map((t) => '.' + t).join(',');
  return (
    <Dialog title={kind === 'report' ? 'Upload a report' : 'Upload a document'} onClose={() => progress === null && onClose()}>
      <form onSubmit={send} noValidate class="p-form">
        <Field label="File" hint={kind === 'report' ? '' : 'You can choose more than one.'} error={error.file}>{(a) => (
          <div class={`p-drop ${over ? 'is-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); choose(kind === 'report' ? [...e.dataTransfer.files].slice(0, 1) : e.dataTransfer.files); }}>
            <input {...a} class="p-drop-input" ref={input} type="file" accept={accept} multiple={kind !== 'report'} onChange={(e) => choose(e.currentTarget.files)} />
            {files.length ? (
              <ul class="p-picked" role="list">{files.map((f) => <li key={f.name}><span class="p-sheet" aria-hidden="true">{extension(f.name)}</span><span>{f.name}<small>{size(f.size)}</small></span></li>)}</ul>
            ) : (
              <span class="p-drop-text"><Icon name="upload" /><span><b>Choose a file</b><small>PDF, Word, Excel, PowerPoint, CSV, text or images, up to 50 MB</small></span></span>
            )}
          </div>
        )}</Field>
        {files.length < 2 && <Field label="Name" error={error.title}>{(a) => <input {...a} type="text" maxLength={120} value={title} onInput={(e) => setTitle(e.currentTarget.value)} />}</Field>}
        {kind === 'report' && <Field label="Month it covers">{(a) => <select {...a} value={month} onChange={(e) => setMonth(e.currentTarget.value)}>{months.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select>}</Field>}
        {me.role === 'advisor' && <Tick checked={tell} onChange={setTell}>Email {firstName(who)} that it’s here</Tick>}
        {progress !== null && <div class="p-progress" role="progressbar" aria-label="Uploading" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress * 100)}><span style={{ transform: `scaleX(${progress})` }} /></div>}
        <div class="p-actions">
          <Button type="submit" busy={progress !== null}>{progress !== null ? 'Uploading' : 'Upload'}</Button>
          {progress === null && <Button kind="quiet" onClick={onClose}>Cancel</Button>}
        </div>
      </form>
    </Dialog>
  );
}
