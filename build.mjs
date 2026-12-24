// One check of every target, written to dist/ for GitHub Pages: the page and status.json. The wordmarks and the favicon
// sit in assets/ (publish.sh copies them from the repo's brand files).
import { appendFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { checkAll } from './checks.js';
import { render } from './page.js';

const here = (path) => new URL(path, import.meta.url);
const checkedAt = new Date();
const results = await checkAll();
mkdirSync(here('dist/'), { recursive: true });
if (existsSync(here('assets/'))) cpSync(here('assets/'), here('dist/'), { recursive: true });
writeFileSync(here('dist/index.html'), render(results, checkedAt));
writeFileSync(here('dist/status.json'), JSON.stringify({ checkedAt: checkedAt.toISOString(), checks: results }, null, 2) + '\n');
for (const r of results) console.log(`${r.up ? 'answering' : 'NOT answering'}  ${r.address}`);
// what the workflow's `outage` job asks again (outage.mjs)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `down=${results.filter((r) => !r.up).map((r) => r.id).join(',') || 'none'}\n`);
