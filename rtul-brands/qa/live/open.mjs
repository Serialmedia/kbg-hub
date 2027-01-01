// The live build on this computer, to look at: http://127.0.0.1:8200. Applications go to a stand-in for Google, so nothing is sent.
import { serve } from './server.mjs';
const google = async (url, { body }) => { console.log('an application would have been filed:', Object.fromEntries(body)); return new Response('Your response has been recorded.'); };
const { url } = await serve('dist/live', { google, port: 8200 });
console.log(`Open ${url}. Stop with Ctrl+C.`);
