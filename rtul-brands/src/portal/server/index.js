// What Vercel runs for /api/portal/… (vercel.json sends every address under it here).
import { makePortal } from './portal.js';

const answer = makePortal(process.env);
export default { fetch: (request) => answer(request) };
