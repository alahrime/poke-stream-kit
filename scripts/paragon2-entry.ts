// Entry point for the bundled paragon2 engine (see build-paragon2.mjs). `@paragon2` is <paragon2>/app/src/lib.
import { topThreats } from '@paragon2/matchupMatrix';
import { analyseTeam } from '@paragon2/teambuild';
import { ROSTER, SPECIES, parseRef, speciesOf } from '@paragon2/data';

const refs = new Set(ROSTER.map((r) => r.ref));
export const species = SPECIES.map(({ id, dex, name, sprite }) => ({ id, dex, name, sprite }));
export const isKnown = (ref: string): boolean => refs.has(ref);

// ratings[threat][member] = [0-shield, 1-shield, 2-shield], 0-1000 from the member's side.
export function analyse(team: string[], league: 'great' | 'ultra' | 'master', limit: number) {
  const rows = topThreats(team, league, undefined, limit);
  return {
    winRate: analyseTeam(team, league).winRate,
    foes: rows.map((r) => ({ id: speciesOf(r.ref)!.id, shadow: parseRef(r.ref).shadow })),
    ratings: rows.map((r) => r.cells),
  };
}
