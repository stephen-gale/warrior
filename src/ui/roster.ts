// Characters. The one being played lives in the usual browser keys (`warrior-character`, `warrior-stats`,
// `warrior-run`); the others wait in `warrior-roster` as `{ active, chars: { id: { character, stats, run, created } } }`.
// New, select and delete swap saves between them; the caller reloads the game afterwards so everything starts from the
// character now in play.
import { markSaved } from './cloud';

export const ROSTER_KEY = 'warrior-roster';
const LIVE = { character: 'warrior-character', stats: 'warrior-stats', run: 'warrior-run' } as const;

interface Stored { character: string | null; stats: string | null; run: string | null; created: string }
interface Roster { active: string; created: string; chars: Record<string, Stored> }

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable */ }
};
const newId = () => `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

function load(): Roster {
  try {
    const r = JSON.parse(read(ROSTER_KEY) ?? 'null') as Roster | null;
    if (r?.active && r.chars) return { ...r, created: r.created ?? new Date().toISOString() };
  } catch { /* a fresh roster below */ }
  return { active: newId(), created: new Date().toISOString(), chars: {} };
}
/** The character being played (as this browser has it now), or null before there's a roster. */
export function activeId(): string | null {
  try { return (JSON.parse(read(ROSTER_KEY) ?? 'null') as Roster | null)?.active ?? null; } catch { return null; }
}
/** The character this page is playing: who was active when it opened, then whoever it switches to. Another copy of the
 *  game (they share this browser's saves) that switches character makes this page stale. */
let mine = activeId();
export const isStale = () => { const now = activeId(); return !!(mine && now && now !== mine); };
const save = (r: Roster) => { mine = r.active; write(ROSTER_KEY, JSON.stringify(r)); markSaved(true); };

/** What a character row shows. */
export interface CharacterRow { id: string; active: boolean; cls: 'knight' | 'archer'; name: string | null; level: number; itemLevel: number | null; played: number }

function summary(id: string, active: boolean, character: string | null, stats: string | null): CharacterRow {
  let level = 1, itemLevel: number | null = null, played = 0, cls: CharacterRow['cls'] = 'knight', name: string | null = null;
  try {
    const p = JSON.parse(character ?? '{}') as { level?: number; cls?: string; name?: string; worn?: Record<string, { level: number }> };
    level = p.level ?? 1; if (p.cls === 'archer') cls = 'archer'; name = p.name?.trim() || null;
    const items = Object.values(p.worn ?? {});
    if (items.length) itemLevel = Math.round(items.reduce((a, it) => a + it.level, 0) / items.length);
  } catch { /* defaults */ }
  try { played = (JSON.parse(stats ?? '{}') as { timePlayed?: number }).timePlayed ?? 0; } catch { /* none */ }
  return { id, active, cls, name, level, itemLevel, played };
}

/** Every character, the one in play first, then oldest first. */
export function characters(): CharacterRow[] {
  const r = load();
  const others = Object.entries(r.chars).sort(([, a], [, b]) => a.created.localeCompare(b.created))
    .map(([id, c]) => summary(id, false, c.character, c.stats));
  return [summary(r.active, true, read(LIVE.character), read(LIVE.stats)), ...others];
}

/** Put the character in play away into the roster. */
const stash = (r: Roster) => {
  r.chars[r.active] = { character: read(LIVE.character), stats: read(LIVE.stats), run: read(LIVE.run), created: r.created };
};
/** Bring a stored character into play (or, with none, a new one at level 1). */
const bring = (r: Roster, id: string | null) => {
  const c = id ? r.chars[id] : undefined;
  write(LIVE.character, c?.character ?? null); write(LIVE.stats, c?.stats ?? null); write(LIVE.run, c?.run ?? null);
  if (id && c) { r.active = id; r.created = c.created; delete r.chars[id]; } else { r.active = newId(); r.created = new Date().toISOString(); }
};

/** Start a new level-1 character of a class (the current one is kept): stored as just its class till it's first loaded
 *  (profile.ts gives it its class's starting gear). */
export function newCharacter(cls: 'knight' | 'archer' = 'knight', name?: string) { const r = load(); stash(r); bring(r, null); write(LIVE.character, JSON.stringify({ cls, name })); save(r); }

/** Rename a character waiting in the roster (the one in play is renamed through its profile). */
export function renameCharacter(id: string, name: string) {
  const r = load(), c = r.chars[id];
  if (!c) return;
  try { c.character = JSON.stringify({ ...(JSON.parse(c.character ?? '{}') as object), name }); save(r); } catch { /* left as it was */ }
}

/** Play another character. */
export function selectCharacter(id: string) {
  const r = load();
  if (id === r.active || !r.chars[id]) return;
  stash(r); bring(r, id); save(r);
}

/** Delete a character. Deleting the one in play brings in the oldest other, or a new level-1 if it was the only one. */
export function deleteCharacter(id: string) {
  const r = load();
  if (id !== r.active) { delete r.chars[id]; save(r); return; }
  const next = Object.entries(r.chars).sort(([, a], [, b]) => a.created.localeCompare(b.created))[0]?.[0] ?? null;
  bring(r, next); save(r);
}
