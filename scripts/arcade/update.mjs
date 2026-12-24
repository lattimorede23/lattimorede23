/*
 * Profile artwork updater for lattimorede23.
 * Uses only the public GitHub calendar, no personal token and no private repository data.
 * The original SVG renderer in vendor/ is from Dr-At0mic/README-Templates (GPL-3.0).
 * Replay timing is an adaptation of its existing animation, not a new game.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { heroSvg, pacNumbers } from './vendor/src/templates/pacman/art.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const LOGIN = 'lattimorede23';
const DAY = 86400000;
const dateISO = d => new Date(d).toISOString().slice(0, 10);
const knownRepos = [
  { name: 'entra-id-zero-trust-iam-lab', stars: 0 },
  { name: 'nist-rmf-authorization-package', stars: 1 },
  { name: 'SOC-2-Type-II-Readiness-Assessment-', stars: 0 },
  { name: 'windows11-stig-hardening-lab', stars: 0 }
];

function attr(tag, name) {
  return tag.match(new RegExp('(?:^|\\s)' + name + '=["\\\']([^"\\\']+)["\\\']', 'i'))?.[1];
}
function countFromText(text) {
  const normalized = text.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').trim();
  if (/\bno contributions?\b/i.test(normalized)) return 0;
  const m = normalized.match(/\b([\d,]+) contributions?\b/i);
  if (!m) return null;
  const value = Number(m[1].replace(/,/g, ''));
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function parsePublicCalendar(html, now = Date.now()) {
  const tooltips = new Map();
  for (const [, tag, inner] of html.matchAll(/(<tool-tip\b[^>]*>)([\s\S]*?)<\/tool-tip>/gi)) {
    const id = attr(tag, 'for');
    const count = countFromText(inner);
    if (id && count !== null) tooltips.set(id, count);
  }
  const counts = new Map();
  for (const [tag] of html.matchAll(/<(?:td|rect)\b[^>]*\bdata-date=["'][^"']+["'][^>]*>/gi)) {
    const date = attr(tag, 'data-date');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) continue;
    const data = attr(tag, 'data-count');
    const count = data !== undefined && /^\d+$/.test(data) ? Number(data) :
      (tooltips.get(attr(tag, 'id')) ?? countFromText(attr(tag, 'aria-label') ?? ''));
    if (count !== null && Number.isSafeInteger(count) && count >= 0) counts.set(date, count);
  }
  const latest = [...counts.keys()].filter(d => d <= dateISO(now)).sort().at(-1);
  if (!latest || Date.parse(latest) < Date.parse(dateISO(now)) - 2 * DAY)
    throw new Error('Public contribution calendar missing or stale; keeping the last verified artwork.');
  const days = Array.from({ length: 365 }, (_, i) => {
    const date = dateISO(Date.parse(latest) - (364 - i) * DAY);
    if (!counts.has(date)) throw new Error('Missing contribution count for ' + date + '; refusing to invent activity.');
    return { date, count: counts.get(date) };
  });
  return { total: days.reduce((sum, day) => sum + day.count, 0), days };
}

async function fetchCalendar() {
  const res = await fetch('https://github.com/users/' + LOGIN + '/contributions', {
    headers: { Accept: 'text/html', 'Accept-Language': 'en-US', 'User-Agent': 'GitHub-Profile-Arcade-Updater' },
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error('GitHub public calendar returned HTTP ' + res.status);
  return parsePublicCalendar(await res.text());
}

async function publicRepos() {
  // These are the four explicitly selected public projects. Refresh star counts if available.
  return Promise.all(knownRepos.map(async repo => {
    const url = 'https://github.com/' + LOGIN + '/' + repo.name;
    try {
      const res = await fetch('https://api.github.com/repos/' + LOGIN + '/' + repo.name, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'GitHub-Profile-Arcade-Updater' },
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const info = await res.json();
      if (info.private || info.owner?.login?.toLowerCase() !== LOGIN)
        throw new Error('Not an owned public repository');
      return { name: repo.name, url, stars: info.stargazers_count ?? 0 };
    } catch (err) {
      // Repo titles are already public in the portfolio. Preserve the known star snapshot, don't guess.
      console.warn('Using existing public star snapshot for ' + repo.name + ': ' + err.message);
      return { ...repo, url };
    }
  }));
}

// Re-time the original template's existing keyframes. Keep ~2.1s ready time,
// then run its chase at approximately half speed, replaying all events together.
export function loopArtwork(svg) {
  const base = Number(svg.match(/\.mv\{animation-duration:([\d.]+)s/)?.[1]);
  if (!Number.isFinite(base) || base <= 2.8) throw new Error('Unexpected upstream animation duration');
  const cycle = Math.max(8, Math.round(2.1 + 2 * (base - 2.8)));
  const first = 2.8 / base * 100;
  const map = p => p <= first ? p / first * 2.1 / cycle * 100 :
    (2.1 + (p - first) / (100 - first) * (cycle - 2.1)) / cycle * 100;
  const percent = t => Math.min(100, Math.max(0, 100 * t / base)).toFixed(3);
  let rules = '\n/* Continuous synchronized replay; reduced-motion rule remains active. */\n.mv,.st{animation-iteration-count:infinite}\n';
  let i = 0;
  svg = svg.replace(/class="held" style="animation-duration:([\d.]+)s"/g, (_, duration) => {
    const id = 'replayPellet' + i++;
    rules += '@keyframes ' + id + '{0%{opacity:1}' + percent(Number(duration)) + '%,100%{opacity:0}}\n';
    return 'class="held" style="animation:' + id + ' ' + cycle + 's step-end infinite"';
  });
  i = 0;
  svg = svg.replace(/class="win" style="animation-delay:([\d.]+)s;animation-duration:([\d.]+)s"/g, (_, delay, duration) => {
    const id = 'replayPopup' + i++;
    rules += '@keyframes ' + id + '{0%{opacity:0}' + percent(Number(delay)) + '%{opacity:1}' + percent(Number(delay) + Number(duration)) + '%,100%{opacity:0}}\n';
    return 'class="win" style="animation:' + id + ' ' + cycle + 's step-end infinite"';
  });
  svg = svg.replace(/(\.(?:mv|st)\{animation-duration:)[\d.]+s/g, '$1' + cycle + 's')
    .replace('animation:chomp .24s', 'animation:chomp .38s')
    .replace('</style>', rules + '</style>');
  return svg.replace(/(@keyframes (?:pm|pd|pv|g[0-3][a-z]|replayPellet\d+|replayPopup\d+)\{[^\n]*\})/g,
    rule => rule.replace(/(\d+(?:\.\d+)?)%/g, (_, value) => map(Number(value)).toFixed(3) + '%'));
}

function updateScoreboard(svg, n, snapshotDate) {
  const date = new Date(snapshotDate + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  }).toUpperCase();
  const values = [n.total, n.active, n.maxDay, n.streak];
  const alt = 'Public activity snapshot: ' + n.total + ' contributions, ' + n.active +
    ' active days, ' + n.maxDay + ' contributions on best day, ' + n.streak + ' day longest streak';
  let processed = 0;
  const result = svg.replace(/aria-label="[^"]+"/, 'aria-label="' + alt + '"')
    .replace(/PUBLIC ACTIVITY · [^<]+/, 'PUBLIC ACTIVITY · ' + date)
    .replace(/(<text x="(?:140|380|620|860)" y="98"[^>]*>)[^<]*(<\/text>)/g,
      (_, open, close) => open + values[processed++].toLocaleString('en-US') + close);
  if (processed !== 4) throw new Error('Scoreboard markup changed; no files written.');
  return result;
}

async function main() {
  const fixture = process.argv[2];
  const contributions = fixture
    ? parsePublicCalendar(readFileSync(fixture, 'utf8'), Date.parse(process.argv[3] ?? new Date().toISOString()))
    : await fetchCalendar();
  const repos = fixture ? knownRepos : await publicRepos();
  const p = {
    login: LOGIN, name: 'Derrick Lattimore', headline: '', location: '',
    joinedYear: 2026, repos, featured: knownRepos.map(r => r.name), contributions
  };
  const n = pacNumbers(p);
  const snapshotDate = contributions.days.at(-1).date;
  const svg = loopArtwork(heroSvg(p, 'dark', { role: '' }));
  const score = updateScoreboard(readFileSync(ROOT + 'assets/arcade-scoreboard.svg', 'utf8'), n, snapshotDate);
  const dateLabel = new Date(snapshotDate + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });
  const readme = readFileSync(ROOT + 'README.md', 'utf8')
    .replace(/alt="\d[\d,]* public contributions, \d+ active days, \d+ contributions on best day, \d+ day longest streak"/,
      'alt="' + n.total + ' public contributions, ' + n.active + ' active days, ' + n.maxDay + ' contributions on best day, ' + n.streak + ' day longest streak"')
    .replace(/using my public contribution activity as of [^.]+\. (?:Preview snapshot;|Updated daily;)/,
      'using my public contribution activity as of ' + dateLabel + '. Updated daily;');
  if (!svg.includes('animation-iteration-count:infinite') || !svg.endsWith('</svg>')) throw new Error('Invalid animated SVG');
  console.log(JSON.stringify({ date: snapshotDate, contributions: n.total, activeDays: n.active, bestDay: n.maxDay, streak: n.streak }));
  // Validate everything before writing any file. Fixture mode is a dry run.
  if (!fixture) {
    writeFileSync(ROOT + 'assets/pacman-hero-clean.svg', svg);
    writeFileSync(ROOT + 'assets/arcade-scoreboard.svg', score);
    writeFileSync(ROOT + 'README.md', readme);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(err => { console.error(err); process.exitCode = 1; });
}
