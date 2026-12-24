// Matches the kit's Pokémon (PokeAPI names) to paragon2's species ids, and back.
const REGION = { alola: 'alolan', galar: 'galarian', hisui: 'hisuian', paldea: 'paldean' };
const ALIAS = {
  'tauros-paldea-combat-breed': 'tauros_combat', 'tauros-paldea-blaze-breed': 'tauros_blaze', 'tauros-paldea-aqua-breed': 'tauros_aqua',
  'deoxys-normal': 'deoxys', burmy: 'burmy_plant', cherrim: 'cherrim_overcast', 'darmanitan-galar-standard': 'darmanitan_galarian_standard',
  'basculin-red-striped': 'basculin', 'basculin-blue-striped': 'basculin', 'basculin-white-striped': 'basculin',
  'frillish-male': 'frillish', 'jellicent-male': 'jellicent', 'pyroar-male': 'pyroar', 'meowstic-male': 'meowstic', 'oinkologne-male': 'oinkologne',
  'zygarde-50': 'zygarde', 'aegislash-blade': 'aegislash_shield', 'morpeko-hangry': 'morpeko_full_belly', 'mimikyu-disguised': 'mimikyu', 'mimikyu-busted': 'mimikyu',
  'necrozma-dusk': 'necrozma_dusk_mane', 'necrozma-dawn': 'necrozma_dawn_wings', 'toxtricity-amped': 'toxtricity', 'toxtricity-low-key': 'toxtricity',
  zacian: 'zacian_hero', 'zacian-crowned': 'zacian_crowned_sword', zamazenta: 'zamazenta_hero', 'zamazenta-crowned': 'zamazenta_crowned_shield',
  'maushold-family-of-four': 'maushold', 'maushold-family-of-three': 'maushold', 'dudunsparce-two-segment': 'dudunsparce', 'dudunsparce-three-segment': 'dudunsparce',
  'squawkabilly-green-plumage': 'squawkabilly', 'squawkabilly-blue-plumage': 'squawkabilly', 'squawkabilly-yellow-plumage': 'squawkabilly', 'squawkabilly-white-plumage': 'squawkabilly',
};

export function makeMap(species, dex) {
  const byId = new Map(species.map((s) => [s.id, s]));
  const bySprite = new Map(species.map((s) => [s.sprite, s.id]));
  const toId = (slug) => {
    if (slug.startsWith('minior-')) return 'minior_core'; // every colour and shell
    const plain = String(slug).replace(/-/g, '_');
    const regional = plain.replace(/_(alola|galar|hisui|paldea)$/, (_, r) => `_${REGION[r]}`);
    return ALIAS[slug] ?? [plain, regional, bySprite.get(slug)].find((id) => byId.has(id)) ?? null;
  };
  const back = new Map(), base = new Map();
  for (const p of dex) {
    const id = toId(p.n);
    if (id && !back.has(id)) back.set(id, p);
    if (p.i === p.s) base.set(p.s, p);
  }
  // A foe as the kit describes it; forms the kit lacks (Genesect drives) borrow the species' sprite.
  const toMon = (id) => {
    const s = byId.get(id), exact = back.get(id);
    return { name: exact && !ALIAS[exact.n] ? exact.d : s.name, slug: (exact ?? base.get(s.dex))?.n };
  };
  return { toId, toMon };
}
