// What status.timeclerk.app watches, and what counts as an answer. Each target is asked with no identity, as anyone
// would: the page can say only that the address answered as expected, never that everything behind it works.
export const TARGETS = [
  { id: 'site', name: 'Website', address: 'timeclerk.app', url: 'https://timeclerk.app/', status: 200, body: 'Timeclerk' },
  // signed out, a browser gets the sign-in page
  { id: 'app', name: 'App', address: 'dash.timeclerk.app', url: 'https://dash.timeclerk.app/', status: 200, body: '<title>Sign in · Timeclerk</title>' },
  // and the MCP server 401 with the challenge an assistant signs in from
  { id: 'connector', name: 'Connector for AI assistants', address: 'dash.timeclerk.app/mcp', url: 'https://dash.timeclerk.app/mcp', accept: 'application/json', status: 401, header: ['www-authenticate', 'resource_metadata='] },
];

export const TRIES = 3;
export const TIMEOUT_MS = 10_000;

export async function answered(target, fetcher) {
  try {
    const res = await fetcher(target.url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'user-agent': 'timeclerk-status', accept: target.accept ?? 'text/html' } });
    if (res.status !== target.status) return false;
    if (target.header && !(res.headers.get(target.header[0]) ?? '').includes(target.header[1])) return false;
    return !target.body || (await res.text()).includes(target.body);
  } catch {
    return false;
  }
}

/** One lost request is not an outage: a target is not answering only when every try fails. */
export async function check(target, { fetcher = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let i = 0; i < TRIES; i++) {
    if (i) await wait(5_000);
    if (await answered(target, fetcher)) return true;
  }
  return false;
}

export async function checkAll(options) {
  const up = await Promise.all(TARGETS.map((t) => check(t, options)));
  return TARGETS.map(({ id, name, address }, i) => ({ id, name, address, up: up[i] }));
}
