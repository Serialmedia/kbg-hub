const out = document.querySelector('pre'), log = (name, value) => { out.textContent += `${name}: ${typeof value === 'string' ? value : JSON.stringify(value)}\n`; };
const ask = async (step, more = '') => { const r = await fetch(`/api/filecheck?step=${step}${more}`); return r.json(); };
const put = (address, body) => new Promise((done) => { const send = new XMLHttpRequest(); let seen = 0; send.open('PUT', address); send.upload.onprogress = () => seen++; send.onload = () => done(`${send.status} ${send.status < 300 ? '' : send.responseText.slice(0, 300)} (progress events: ${seen})`); send.onerror = () => done('blocked or dropped'); send.send(body); });
async function run() {
  log('settings', await ask('settings'));
  for (const [name, type, bytes] of [['check.pdf', 'application/pdf', 6e6], ['check.xlsx', '', 40000], ['check.txt', 'text/plain', 12]]) {
    const data = new Uint8Array(bytes); for (let i = 0; i < bytes; i++) data[i] = (i * 7 + 3) % 251; const file = new File([data], name, { type }); const n = `&name=${name}`;
    log(`${name} before`, await ask('size', n));
    const { address, error } = await ask('address', `${n}&bytes=${bytes}`); if (error) { log(`${name} address`, error); continue; }
    log(`${name} address host`, new URL(address).host); log(`${name} upload`, await put(address, file));
    log(`${name} size`, await ask('size', n)); const back = await fetch(`/api/filecheck?step=read${n}`); const got = new Uint8Array(await back.arrayBuffer()); log(`${name} read back`, `${back.status}, ${got.length} bytes, same: ${got.length === data.length && got.every((b, i) => b === data[i])}`);
    log(`${name} second upload to the same address`, await put(address, file)); const big = (await ask('address', `&name=big-${name}&bytes=5`)).address; log(`${name} larger than promised`, await put(big, file));
    log(`${name} remove`, await ask('remove', n)); log(`${name} after`, await ask('size', n)); log(`big-${name} left behind`, await ask('size', `&name=big-${name}`));
  }
  log('finished', 'yes');
}
run().catch((e) => log('stopped', String(e)));
