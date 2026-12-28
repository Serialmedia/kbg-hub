// Playwright: the project's own if it is installed, otherwise the one that comes with Claude's workspace.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const find = (from) => { try { return createRequire(from)('playwright'); } catch { return null; } };
const playwright = find(import.meta.url) || find('/opt/npm-tools/node_modules/');
if (!playwright) throw new Error('Playwright is missing: npm install --no-save playwright && npx playwright install chromium');
const chrome = '/usr/bin/google-chrome';
export const launch = () => playwright.chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined, args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--no-first-run', '--disable-sync', '--disable-default-apps'] });
