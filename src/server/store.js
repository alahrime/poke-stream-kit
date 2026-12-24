// Pure state model + command reducer. Persistence and broadcast are injected.
export const VERSION = 1;
const SET_SIZE = 5;
const UNDO_LIMIT = 30;
export const LEAGUES = ['great', 'ultra', 'master'];
export const FORMATS = { gbl: 3, show6: 6 }; // format -> team size
const MAX_BATTLES = 10000;
const MAX_BOARDS = 12;
const MAX_ENTRIES = 100;

export class OpError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const invalid = (msg) => new OpError('INVALID', msg);

export function initialState() {
  return {
    version: VERSION,
    rev: 0,
    elo: { current: null, best: null }, // best: this season's highest, which decides the rank title
    session: { active: false, startElo: null, startedAt: null },
    record: { wins: 0, losses: 0, history: [] },
    team: { name: '', members: [] },
    league: 'great',
    mode: 'gbl',
    foes: [], // opponent being entered now
    bench: { team: { name: '', members: [] }, foes: [] }, // the other format's team and opponent
    battles: [], // every GBL battle, oldest first; never mutated in place so identity shows change
    logStart: 1, // the tracker shows battles from this id on; the spreadsheet shows them all
    nextBattleId: 1,
    boards: [], // [{ id, name, on, entries: [{ id, shadow, by }] }]; never mutated in place either
    nextBoardId: 1,
  };
}

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

const cleanMembers = (list, max) => (Array.isArray(list) ? list : [])
  .filter((m) => isInt(m?.id, 1, 99999)).slice(0, max).map((m) => ({ id: m.id, shadow: m.shadow === true }));
const cleanTeam = (t, max) => ({ name: typeof t.name === 'string' ? t.name.slice(0, 40) : '', members: cleanMembers(t.members, max) });

const rating = (v) => (isInt(v, 0, 9999) ? v : null);
const highest = (a, b) => (a == null ? b : b == null ? a : Math.max(a, b));
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const boardName = (v) => text(v, 30);
const sameMon = (a, id, shadow) => a.id === id && a.shadow === (shadow === true);
function cleanBoards(list) {
  const out = [];
  for (const b of Array.isArray(list) ? list : []) {
    if (!isInt(b?.id, 1, Number.MAX_SAFE_INTEGER) || !boardName(b.name) || out.length >= MAX_BOARDS || out.some((x) => x.id === b.id)) continue;
    const entries = [];
    for (const e of Array.isArray(b.entries) ? b.entries : []) {
      if (isInt(e?.id, 1, 99999) && entries.length < MAX_ENTRIES && !entries.some((x) => sameMon(x, e.id, e.shadow))) entries.push({ id: e.id, shadow: e.shadow === true, by: text(e.by, 30) });
    }
    out.push({ id: b.id, name: boardName(b.name), on: b.on !== false, entries });
  }
  return out;
}

// Accepts anything read from disk; returns a valid current-version state.
export function migrate(raw) {
  const base = initialState();
  const r = obj(raw);
  const elo = obj(r.elo), ses = obj(r.session), rec = obj(r.record), bench = obj(r.bench);
  const mode = Object.hasOwn(FORMATS, r.mode) ? r.mode : base.mode;
  const benchSize = FORMATS[mode === 'gbl' ? 'show6' : 'gbl'];
  const seen = new Set();
  const battles = (Array.isArray(r.battles) ? r.battles : [])
    .filter((b) => isInt(b?.id, 1, Number.MAX_SAFE_INTEGER) && (b.result === 'W' || b.result === 'L') && !seen.has(b.id) && seen.add(b.id))
    .slice(-MAX_BATTLES)
    .map((b) => ({ id: b.id, result: b.result, foes: cleanMembers(b.foes, FORMATS.gbl), at: Number.isFinite(b.at) ? b.at : null, team: cleanMembers(b.team, FORMATS.gbl), league: LEAGUES.includes(b.league) ? b.league : null, elo: rating(b.elo) }));
  const lastId = battles.reduce((m, b) => Math.max(m, b.id), 0);
  const boards = cleanBoards(r.boards);
  const lastBoard = boards.reduce((m, b) => Math.max(m, b.id), 0);
  const s = {
    version: VERSION,
    rev: isInt(r.rev, 0, Number.MAX_SAFE_INTEGER) ? r.rev : 0,
    elo: { current: rating(elo.current), best: highest(rating(elo.best), rating(elo.current)) },
    session: {
      active: ses.active === true,
      startElo: isInt(ses.startElo, 0, 9999) ? ses.startElo : null,
      startedAt: Number.isFinite(ses.startedAt) ? ses.startedAt : null,
    },
    record: {
      wins: isInt(rec.wins, 0, SET_SIZE) ? rec.wins : 0,
      losses: isInt(rec.losses, 0, SET_SIZE) ? rec.losses : 0,
      history: Array.isArray(rec.history)
        ? rec.history.filter((h) => isInt(h?.wins, 0, SET_SIZE) && isInt(h?.losses, 0, SET_SIZE)).slice(-200)
        : [],
    },
    team: cleanTeam(obj(r.team), FORMATS[mode]),
    league: LEAGUES.includes(r.league) ? r.league : base.league,
    mode,
    foes: cleanMembers(r.foes, FORMATS[mode]),
    bench: { team: cleanTeam(obj(bench.team), benchSize), foes: cleanMembers(bench.foes, benchSize) },
    battles,
    logStart: isInt(r.logStart, 1, Number.MAX_SAFE_INTEGER) ? r.logStart : 1,
    nextBattleId: isInt(r.nextBattleId, lastId + 1, Number.MAX_SAFE_INTEGER) ? r.nextBattleId : lastId + 1,
    boards,
    nextBoardId: isInt(r.nextBoardId, lastBoard + 1, Number.MAX_SAFE_INTEGER) ? r.nextBoardId : lastBoard + 1,
  };
  if (s.record.wins + s.record.losses > SET_SIZE) s.record = { ...base.record, history: s.record.history };
  return s;
}

export function teamHash(members) {
  return members.map((m) => `${m.id}${m.shadow ? 's' : ''}`).join('.');
}

export function parseMembers(members, ctx, max = FORMATS.gbl) {
  if (!Array.isArray(members) || members.length > max) throw invalid(`team must have 0-${max} members`);
  return members.map((m) => {
    if (!isInt(m?.id, 1, 99999) || !ctx.hasPokemon(m.id)) throw invalid(`unknown pokemon id ${m?.id}`);
    return { id: m.id, shadow: m.shadow === true };
  });
}

function applyBoardOp(s, boards, cmd, ctx) {
  if (cmd.op === 'board.add') {
    const name = boardName(cmd.name);
    if (!name) throw invalid('give the board a name');
    if (boards.length >= MAX_BOARDS) throw invalid(`up to ${MAX_BOARDS} boards; delete one first`);
    s.boards = [...boards, { id: s.nextBoardId++, name, on: true, entries: [] }];
    return;
  }
  const board = boards.find((b) => b.id === cmd.id);
  if (!board) throw invalid('that board no longer exists');
  const patch = (p) => { s.boards = boards.map((b) => (b === board ? { ...b, ...p } : b)); };
  const { entries } = board;
  const has = (shadow) => entries.some((e) => sameMon(e, cmd.mon, shadow));
  const entry = () => { const e = entries.find((x) => sameMon(x, cmd.mon, cmd.shadow)); if (!e) throw invalid('that Pokémon is no longer on the board'); return e; };
  switch (cmd.op) {
    case 'board.update': {
      const p = {};
      if (cmd.name !== undefined && !(p.name = boardName(cmd.name))) throw invalid('give the board a name');
      if (cmd.on !== undefined) { if (typeof cmd.on !== 'boolean') throw invalid('on must be true or false'); p.on = cmd.on; }
      return patch(p);
    }
    case 'board.put': {
      const [m] = parseMembers([{ id: cmd.mon, shadow: cmd.shadow }], ctx);
      if (has(m.shadow)) throw invalid('already on this board');
      if (entries.length >= MAX_ENTRIES) throw invalid(`a board holds up to ${MAX_ENTRIES} Pokémon`);
      return patch({ entries: [...entries, { ...m, by: text(cmd.by, 30) }] });
    }
    case 'board.drop': { const e = entry(); return patch({ entries: entries.filter((x) => x !== e) }); }
    case 'board.shadow': { // flips it
      const e = entry();
      if (has(!e.shadow)) throw invalid('already on this board');
      return patch({ entries: entries.map((x) => (x === e ? { ...e, shadow: !e.shadow } : x)) });
    }
    case 'board.clear': return patch({ entries: [] });
    case 'board.remove': s.boards = boards.filter((b) => b !== board); return;
    default: throw invalid(`unknown op ${String(cmd.op).slice(0, 40)}`);
  }
}

// Pure: returns a new state or throws OpError. `undo` is handled by Store.
export function applyOp(state, cmd, ctx) {
  const { battles, boards, ...rest } = state;
  const s = { ...structuredClone(rest), battles, boards };
  const size = FORMATS[s.mode];
  const rec = s.record;
  switch (cmd?.op) {
    case 'elo.set':
      if (!isInt(cmd.value, 0, 9999)) throw invalid('elo must be an integer 0-9999');
      s.elo = { current: cmd.value, best: highest(s.elo.best, cmd.value) };
      if (s.session.active) s.session.startElo ??= cmd.value; // first rating of the stream, or of a new season
      break;
    case 'elo.best':
      if (!isInt(cmd.value, s.elo.current ?? 0, 9999)) throw invalid(`season best must be ${s.elo.current ?? 0}-9999`);
      s.elo.best = cmd.value;
      break;
    case 'season.new':
      s.elo = { current: null, best: null };
      s.session.startElo = null;
      break;
    case 'session.start':
      s.session = { active: true, startElo: s.elo.current, startedAt: ctx.now() };
      break;
    case 'session.end':
      s.session.active = false;
      break;
    case 'record.win':
    case 'record.loss':
      if (rec.wins + rec.losses >= SET_SIZE) throw new OpError('SET_FULL', 'set is complete — end the set first');
      if (cmd.op === 'record.win') rec.wins++; else rec.losses++;
      if (s.mode === 'gbl') {
        const battle = { id: s.nextBattleId++, result: cmd.op === 'record.win' ? 'W' : 'L', foes: s.foes, at: ctx.now(), team: s.team.members, league: s.league, elo: s.elo.current };
        s.battles = [...battles, battle].slice(-MAX_BATTLES);
        s.foes = [];
      }
      break;
    case 'record.set':
      if (!isInt(cmd.wins, 0, SET_SIZE) || !isInt(cmd.losses, 0, SET_SIZE) || cmd.wins + cmd.losses > SET_SIZE) {
        throw invalid('wins/losses must be integers 0-5 with wins + losses <= 5');
      }
      rec.wins = cmd.wins; rec.losses = cmd.losses;
      break;
    case 'record.endSet':
      if (rec.wins + rec.losses > 0) rec.history = [...rec.history, { wins: rec.wins, losses: rec.losses, endedAt: ctx.now() }].slice(-200);
      rec.wins = 0; rec.losses = 0;
      break;
    case 'record.clearHistory':
      rec.history = [];
      break;
    case 'mode.set':
      if (!Object.hasOwn(FORMATS, cmd.mode)) throw invalid(`mode must be one of ${Object.keys(FORMATS).join(', ')}`);
      if (cmd.mode !== s.mode) {
        const { team, foes } = s.bench;
        s.bench = { team: s.team, foes: s.foes };
        Object.assign(s, { mode: cmd.mode, team, foes });
      }
      break;
    case 'foes.set':
      s.foes = parseMembers(cmd.members, ctx, size);
      break;
    case 'battle.update': {
      if (!battles.some((b) => b.id === cmd.id)) throw invalid('that battle is no longer in the log');
      const patch = {};
      if (cmd.foes !== undefined) patch.foes = parseMembers(cmd.foes, ctx, FORMATS.gbl);
      if (cmd.result !== undefined) {
        if (cmd.result !== 'W' && cmd.result !== 'L') throw invalid('result must be W or L');
        patch.result = cmd.result;
      }
      s.battles = battles.map((b) => (b.id === cmd.id ? { ...b, ...patch } : b));
      break;
    }
    case 'battle.remove':
      if (!battles.some((b) => b.id === cmd.id)) throw invalid('that battle is no longer in the log');
      s.battles = battles.filter((b) => b.id !== cmd.id);
      break;
    case 'battles.clear': // the tracker only; the spreadsheet keeps them
      s.logStart = s.nextBattleId;
      break;
    case 'history.clear':
      s.battles = [];
      break;
    case 'team.set':
      s.team.members = parseMembers(cmd.members, ctx, size);
      s.team.name = typeof cmd.name === 'string' ? cmd.name.slice(0, 40) : '';
      break;
    case 'league.set':
      if (!LEAGUES.includes(cmd.league)) throw invalid(`league must be one of ${LEAGUES.join(', ')}`);
      s.league = cmd.league;
      break;
    default:
      if (String(cmd?.op).startsWith('board.')) { applyBoardOp(s, boards, cmd, ctx); break; }
      throw invalid(`unknown op ${String(cmd?.op).slice(0, 40)}`);
  }
  s.rev = state.rev + 1;
  return s;
}

// Stateful wrapper: undo stack, persistence, change notification.
export class Store {
  constructor({ state, ctx, save = () => {}, onChange = () => {} }) {
    Object.assign(this, { state, ctx, save, onChange, undoStack: [] });
  }

  apply(cmd) {
    const prev = this.state;
    let next;
    if (cmd?.op === 'undo') {
      if (!this.undoStack.length) throw new OpError('NOTHING_TO_UNDO', 'nothing to undo');
      next = { ...this.undoStack.pop(), rev: prev.rev + 1, nextBattleId: prev.nextBattleId, nextBoardId: prev.nextBoardId }; // ids are never reused
    } else {
      next = applyOp(prev, cmd, this.ctx);
      this.undoStack.push(prev);
      if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    }
    this.state = next;
    this.save(next);
    this.onChange(next, prev);
    return next;
  }
}
