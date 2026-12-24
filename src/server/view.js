// State -> render-ready view broadcast to overlays.
import { themeFor } from '../../public/shared/theme.js';
import { teamWeaknesses } from '../../public/shared/typechart.js';
import { teamHash } from './store.js';

const enrich = (members, dex) => members.map((m) => {
  const p = dex.get(m.id);
  return { id: m.id, name: p?.d ?? `#${m.id}`, slug: p?.n ?? null, types: p?.t ?? [], shadow: m.shadow, sprite: `/sprite/${m.id}` };
});

// `battles` and `boards` travel on their own topics (they can be large); `bench` is internal.
export function buildView({ battles, bench, boards, nextBoardId, ...state }, dex) {
  const view = enrich(state.team.members, dex);
  const { current } = state.elo;
  const { active, startElo } = state.session;
  return {
    ...state,
    elo: { ...state.elo, delta: active && current != null && startElo != null ? current - startElo : null },
    team: { ...state.team, view },
    foesView: enrich(state.foes, dex),
    teamHash: teamHash(state.team.members),
    theme: themeFor(view),
    weaknesses: view.length >= 2 ? teamWeaknesses(view.map((v) => v.types)) : [],
  };
}

export function buildBattles({ battles }, dex) {
  return { battles: battles.map(({ id, result, foes }) => ({
    id, result, foes: foes.map((m) => ({ id: m.id, name: dex.get(m.id)?.d ?? `#${m.id}`, shadow: m.shadow })),
  })) };
}

export function buildBoards({ boards }, dex) {
  return { boards: boards.map((b) => ({ ...b, entries: b.entries.map((e) => ({ id: e.id, name: dex.get(e.id)?.d ?? `#${e.id}`, shadow: e.shadow, by: e.by })) })) };
}
