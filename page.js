// The page, drawn whole at each check: it reads without scripts. Its script shows the time in the reader's own zone,
// says when the check is old, since a page that stopped being rebuilt would otherwise read as good news, and brings in a
// newer check in place: a reload every two minutes would count as a visit each time. Visits and clicks are measured
// through timeclerk.app/measure.js, empty where nobody is (docs/ANALYTICS.md).
export const STALE_MINUTES = 60;

// the app's own tokens (apps/time/src/page.js), held to it by test/page.test.js
export const LIGHT = { page: '#f5f4f0', surface: '#ffffff', ink: '#151514', muted: '#6f6d67', line: '#e6e4de', 'ok-mark': '#2e8a3d', 'over-mark': '#d03b3b', 'warn-mark': '#b07400' };
export const DARK = { page: '#0f0f0e', surface: '#1a1a19', ink: '#f0efec', muted: '#9a988f', line: '#2c2c29', 'ok-mark': '#4db562', 'over-mark': '#e66767', 'warn-mark': '#f0b34a' };

const vars = (tokens) => Object.entries(tokens).map(([k, v]) => `--${k}: ${v};`).join(' ');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function summary(results) {
  const down = results.filter((r) => !r.up).length;
  if (!down) return { level: 'ok', text: 'All checks passed' };
  if (down === results.length) return { level: 'over', text: 'No check passed' };
  return { level: 'over', text: `${down} of ${results.length} checks failed` };
}

// the marks differ in shape as well as color
const MARK = {
  ok: '<svg class="mark ok" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10"/><path d="M5.5 10.5l3 3 6-6.5"/></svg>',
  over: '<svg class="mark over" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10"/><path d="M10 5v6M10 14.5v.5"/></svg>',
};

export function render(results, checkedAt) {
  const { level, text } = summary(results);
  const iso = checkedAt.toISOString();
  const utc = `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
  const rows = results.map((r) => `
      <li>
        ${MARK[r.up ? 'ok' : 'over']}
        <span class="what"><strong>${esc(r.name)}</strong><span>${esc(r.address).replace("/", "<wbr>/")}</span></span>
        <span class="state">${r.up ? 'Answering' : 'Not answering'}</span>
      </li>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<noscript><meta http-equiv="refresh" content="120"></noscript>
<title>Timeclerk status</title>
<meta name="description" content="Whether Timeclerk's website, app and connector answered at the last check.">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<style>
@font-face { font-family: "Satoshi"; src: url("Satoshi-Variable.woff2") format("woff2"); font-weight: 300 900; font-display: swap; }
:root { ${vars(LIGHT)} }
@media (prefers-color-scheme: dark) { :root { ${vars(DARK)} } }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: var(--page); color: var(--ink); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
.wrap { max-width: 640px; margin: 0 auto; padding: 32px 16px 48px; display: grid; gap: 24px; }
.brand { justify-self: start; border-radius: 8px; }
.brand img { display: block; width: 170px; height: 28px; }
h1 { font: 700 34px/1.1 "Satoshi", system-ui, sans-serif; letter-spacing: -0.025em; margin-top: 16px; text-wrap: balance; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
ul { list-style: none; }
li { display: flex; align-items: center; gap: 12px; padding: 16px; }
li + li { border-top: 1px solid var(--line); }
.mark { flex: none; width: 20px; height: 20px; }
.mark circle { fill: var(--ok-mark); }
.mark.over circle { fill: var(--over-mark); }
.mark path { fill: none; stroke: var(--surface); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.what { display: grid; flex: 1; min-width: 0; }
.what span, .state, .muted { color: var(--muted); font-size: 14px; overflow-wrap: anywhere; }
.state { flex: none; text-align: right; }
.stale { border-left: 4px solid var(--warn-mark); padding: 12px 16px; }
a { color: inherit; }
.help { white-space: nowrap; }
@media (max-width: 400px) { li { display: grid; grid-template-columns: 20px 1fr; column-gap: 12px; row-gap: 4px; } .state { grid-column: 2; text-align: left; } }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
</style>
<script async src="https://timeclerk.app/measure.js"></script>
</head>
<body>
<main class="wrap">
  <a class="brand" href="https://timeclerk.app/" data-track="cta_click" data-track-label="wordmark">
    <picture><source srcset="wordmark-dark.svg" media="(prefers-color-scheme: dark)"><img src="wordmark.svg" alt="Timeclerk" width="170" height="28"></picture>
  </a>
  <h1 id="summary" data-level="${level}">${text}</h1>
  <p class="card stale" id="stale" hidden>This may be out of date.</p>
  <ul class="card">${rows}
  </ul>
  <p class="muted">Last checked <time id="checked" datetime="${iso}">${utc}</time>. <a class="help" href="https://timeclerk.app/support" data-track="cta_click">Get help</a></p>
</main>
<script>
function show() {
  var t = document.getElementById('checked'), at = new Date(t.getAttribute('datetime'));
  t.textContent = at.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  document.getElementById('stale').hidden = Date.now() - at.getTime() <= ${STALE_MINUTES} * 60000;
}
show();
setInterval(function () {
  fetch(location.pathname, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : Promise.reject(); }).then(function (html) {
    var next = new DOMParser().parseFromString(html, 'text/html'), at = function (d) { return d.getElementById('checked').getAttribute('datetime'); };
    if (at(next) !== at(document)) document.querySelector('main').innerHTML = next.querySelector('main').innerHTML;
    show();
  }).catch(show);
}, 120000);
document.addEventListener('click', function (e) {
  var a = e.target.closest('[data-track]');
  if (!a) return;
  (window.dataLayer = window.dataLayer || []).push({ event: a.getAttribute('data-track'), label: a.getAttribute('data-track-label') || a.textContent.trim(), href: a.getAttribute('href'), page_path: location.pathname });
});
</script>
</body>
</html>
`;
}
