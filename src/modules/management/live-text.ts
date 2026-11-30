/**
 * Live values in Playbook wording (Mahmoud's brief: "wording that parents hear must not go
 * stale"). An entry's "what to say" may contain:
 *
 *   {{trainingNow}}        the training window in force and the next change (Training hours)
 *   {{nextTerm}}           the next term's name and first day (Seasons)
 *   {{cutoffs}}            seven days before each coming term's first day: the notice cut-offs
 *   {{saving23}}           what Terms 2 & 3 together save against Term 2 + Term 3 (Price list)
 *   {{price:U10:2:T1}}     one price-list price: category, sessions a week, term option
 *   {{policy:P2}}          a paragraph of the website's refund policy, word for word
 *
 * Unknown or unavailable values are left visible as "[… not available]" so nobody reads a
 * blank to a parent.
 */

export interface LiveValues {
  trainingNow?: string | null;
  nextTerm?: string | null;
  cutoffs?: string | null;
  saving23?: string | null;
  price?: (category: string, perWeek: number, pkg: string) => string | null;
  policy?: (key: string) => string | null;
}

export const LIVE_TOKEN = /\{\{\s*([a-zA-Z0-9]+)(?::([^}]*))?\s*\}\}/g;

export function renderLive(text: string | null | undefined, v: LiveValues): string {
  if (!text) return '';
  return text.replace(LIVE_TOKEN, (_m, name: string, arg?: string) => {
    let out: string | null | undefined = null;
    if (name === 'price' && v.price) {
      const [cat, n, pkg] = String(arg || '').split(':');
      out = v.price(cat, Number(n), pkg);
    } else if (name === 'policy' && v.policy) out = v.policy(String(arg || '').trim());
    else if (name === 'trainingNow' || name === 'nextTerm' || name === 'cutoffs' || name === 'saving23') out = v[name];
    return out ?? `[${name}${arg ? ' ' + arg : ''} not available]`;
  });
}

/** The live tokens a text uses (for the editor's preview and the tests). */
export function liveTokens(text?: string | null): string[] {
  return [...String(text || '').matchAll(LIVE_TOKEN)].map((m) => m[1] + (m[2] ? ':' + m[2] : ''));
}

/**
 * The hub's export writes a live answer as {"live": "trainingNow"} or as a small expression
 * such as "quote('P2') + ' ' + cutoffs()". Turn it into the token form above.
 */
export function hubLiveToText(say: unknown): string {
  if (typeof say === 'string') return say;
  const live = (say as any)?.live;
  if (typeof live !== 'string') return '';
  if (/^[a-zA-Z0-9]+$/.test(live)) return `{{${live}}}`;
  const parts: string[] = [];
  for (const m of live.matchAll(/quote\('([A-Za-z0-9]+)'\)|([a-zA-Z0-9]+)\(\)/g)) {
    parts.push(m[1] ? `{{policy:${m[1]}}}` : `{{${m[2]}}}`);
  }
  return parts.join(' ');
}

/** Seven days before each coming term's first day, in words. */
export function cutoffText(terms: Array<{ name: string; startDate?: string | null }>, today: string): string | null {
  const coming = terms.filter((t) => t.startDate && t.startDate > today);
  if (!coming.length) return null;
  return coming.map((t) => {
    const d = new Date(t.startDate! + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 7);
    return `For ${t.name} (starting ${longDate(t.startDate!)}), written notice by ${longDate(d.toISOString().slice(0, 10))}.`;
  }).join(' ');
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "Monday 4 January 2027" — written out by hand so it reads the same on every server's locale data. */
export function longDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Where today falls in the season: term, week number, weeks left. */
export function seasonPosition(terms: Array<{ name: string; startDate?: string | null; endDate?: string | null; weeks?: number | null }>, today: string) {
  const ts = terms.filter((t) => t.startDate && t.endDate).sort((a, b) => (a.startDate! < b.startDate! ? -1 : 1));
  const cur = ts.find((t) => t.startDate! <= today && t.endDate! >= today) || null;
  const next = ts.find((t) => t.startDate! > today) || null;
  const weekOf = (t: { startDate?: string | null }) => Math.floor((Date.parse(today) - Date.parse(t.startDate!)) / (7 * 86400000)) + 1;
  const weeksIn = (t: { startDate?: string | null; endDate?: string | null; weeks?: number | null }) =>
    t.weeks || Math.ceil((Date.parse(t.endDate!) - Date.parse(t.startDate!) + 86400000) / (7 * 86400000));
  return {
    term: cur ? { name: cur.name, startDate: cur.startDate, endDate: cur.endDate, week: weekOf(cur), weeks: weeksIn(cur), weeksLeft: Math.max(0, weeksIn(cur) - weekOf(cur)) } : null,
    next: next ? { name: next.name, startDate: next.startDate, daysAway: Math.round((Date.parse(next.startDate!) - Date.parse(today)) / 86400000) } : null,
  };
}
