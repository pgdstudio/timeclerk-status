// Tells Pablo when something stops answering, through one GitHub issue in the public repository (workflows/check.yml, the
// `outage` job): what the first look found down is asked again five minutes later, and what fails both opens the issue,
// assigned to him, which GitHub notifies. While it lasts that issue is the only one, and it closes by itself. The issue
// is also the only memory between runs, in a comment its page does not show, so a run that breaks loses nothing.
// Anyone can read it: it says what status.timeclerk.app says and no more.
import { pathToFileURL } from 'node:url';
import { TARGETS, check } from './checks.js';

export const TELL = 'pablogday';
const BOT = 'github-actions[bot]';
const MARK = /<!-- outage (\{.*\}) -->/;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** How long everything has to answer before the issue closes: longer each time it had to be opened again, so something
 * that comes and goes all day sends a few messages, not one each time. */
export const calmFor = (times) => Math.min(30 * 2 ** (times - 1), 480) * MINUTE;

const names = (ids) => TARGETS.filter((t) => ids.includes(t.id)).map((t) => t.name).join(', ');
const utc = (at) => `${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const title = (down) => `Not answering: ${names(down)}`;
const body = (state, line) => `${line}\n\nWhat answers now: https://status.timeclerk.app\n\nThis closes by itself once everything has answered for a while.\n\n<!-- outage ${JSON.stringify(state)} -->`;

/** The issue's memory. A person may have edited it, so anything unreadable is read as a first outage. */
function stateOf(issue) {
  let s = {};
  try { s = JSON.parse(MARK.exec(issue.body)[1]); } catch { /* the defaults */ }
  return { down: Array.isArray(s.down) ? s.down : [], since: Number.isFinite(s.since) ? s.since : null, times: s.times >= 1 ? s.times : 1 };
}

/** The open outage, or one that closed in the last day and is opened again rather than followed by another. Anyone may
 * open an issue in a public repository, so only the workflow's own count. */
async function find(gh, now) {
  const all = await gh('GET', `issues?creator=${encodeURIComponent(BOT)}&state=all&sort=updated&direction=desc&per_page=30`);
  const ours = all.filter((i) => i.user?.login === BOT && !i.pull_request && MARK.test(i.body ?? ''));
  return ours.find((i) => i.state === 'open') ?? ours.find((i) => now - Date.parse(i.closed_at) < DAY) ?? null;
}

/** One run. `first`: the ids the first look found down; `look`: asks some of them again and gives those still down.
 * Throws when GitHub refuses, having changed as little as it could: the next run starts again from the issue. */
export async function run({ first, now, look, gh }) {
  const down = first.length ? await look(first) : [];
  const issue = await find(gh, now);
  if (!issue) {
    if (!down.length) return 'nothing to say';
    await gh('POST', 'issues', { title: title(down), assignees: [TELL],
      body: body({ down, since: null, times: 1 }, `${names(down)} did not answer in two checks, five minutes apart, the second at ${utc(now)}.`) });
    return 'opened';
  }
  const was = stateOf(issue);
  // the change first and its words after: words that fail are lost once, a change that fails would repeat its words each run
  const write = async (state, line, { change = {}, words } = {}) => {
    await gh('PATCH', `issues/${issue.number}`, { ...change, body: body(state, line) });
    if (words) await gh('POST', `issues/${issue.number}/comments`, { body: words });
  };
  if (issue.state !== 'open') {
    if (!down.length) return 'nothing to say';
    const words = `Not answering again: ${names(down)}, at ${utc(now)}.`;
    await write({ down, since: null, times: was.times + 1 }, words, { change: { state: 'open', title: title(down) }, words });
    return 'opened again';
  }
  if (down.length) {
    const more = down.filter((id) => !was.down.includes(id));
    if (!more.length && was.since === null) return 'still down, already said';
    const all = [...was.down, ...more];
    const words = more.length ? `Not answering either: ${names(more)}, at ${utc(now)}.` : null;
    await write({ ...was, down: all, since: null }, words ?? `Not answering: ${names(all)}, at ${utc(now)}.`, { change: { title: title(all) }, words });
    return words ? 'more is down' : 'down again before it closed';
  }
  if (first.length) {
    // one look failed and the next did not: not an outage, not a calm either
    if (was.since !== null) await write({ ...was, since: null }, `Coming and going, at ${utc(now)}.`);
    return 'one look failed';
  }
  if (was.since === null) {
    await write({ ...was, since: now }, `Answering again since ${utc(now)}.`);
    return 'answering again';
  }
  if (now - was.since < calmFor(was.times)) return 'answering, not closed yet';
  const words = `Answering again since ${utc(was.since)}.`;
  await write({ ...was, since: null }, words, { change: { state: 'closed', state_reason: 'completed' }, words });
  return 'closed';
}

/** GitHub's API for the repository this runs in, with the workflow's own token. */
export const github = ({ repo, token, fetcher = fetch }) => async (method, path, data) => {
  const res = await fetcher(`https://api.github.com/repos/${repo}/${path}`, { method, signal: AbortSignal.timeout(20_000),
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'timeclerk-status' },
    body: data && JSON.stringify(data) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} to ${method} ${path.split('?')[0]}`);
  return res.json();
};

/** What the first look said (build.mjs): `none`, or ids. Nothing at all is a check that did not finish, never good news. */
export function firstLook(value) {
  if (value === 'none') return [];
  const ids = String(value ?? '').split(',').filter((id) => TARGETS.some((t) => t.id === id));
  if (!ids.length) throw new Error('the first look said nothing');
  return ids;
}

/** Asks those targets again, all three tries each. */
export async function lookAgain(ids, options) {
  const targets = TARGETS.filter((t) => ids.includes(t.id));
  const up = await Promise.all(targets.map((t) => check(t, options)));
  return targets.filter((_, i) => !up[i]).map((t) => t.id);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { DOWN, GH_TOKEN, GITHUB_REPOSITORY } = process.env;
  console.log(await run({ first: firstLook(DOWN), now: Date.now(), look: lookAgain, gh: github({ repo: GITHUB_REPOSITORY, token: GH_TOKEN }) }));
}
