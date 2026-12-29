// Pokémon que dá para ter no FireRed antes de vencer a Elite, sem LeafGreen.
// Encontros, presentes, trocas com NPC, evoluções, HMs e níveis dos líderes foram
// conferidos nos dados do jogo (github.com/pret/pokefirered).
//
// Ficam de fora: lendários, exclusivos do LeafGreen (Sandshrew, Vulpix, Bellsprout,
// Slowpoke, Staryu, Magmar, Pinsir) e tudo que só libera depois da Elite (Ilhas 4 a 7,
// Caverna Cerulean e evoluções de Johto, como Crobat, Steelix e Espeon).
//
// Tiers: partem da lista de playthrough da Smogon para FireRed/LeafGreen
// (S e A viram 5★, B 4★, C 3★, D 2★, E 1★), com ajustes nossos para cada faixa
// ter pelo menos 12 linhas. Para mudar um tier, basta trocar o número aqui.

export type Tier = 1 | 2 | 3 | 4 | 5

export interface Line {
  id: string
  name: string
  /** Números na Pokédex, do primeiro estágio ao último. */
  dex: number[]
  tier: Tier
  where: string
  starter?: boolean
  /** O último estágio só vem por troca. */
  trade?: boolean
  /** Escolha única no save: o mesmo jogador não pode ter duas linhas do mesmo grupo. */
  group?: 'eevee' | 'dojo' | 'fossil'
  /** A linha que o NPC pede em troca. */
  swap?: string
  /** Só existe um por save, então não dá para procurar outro. */
  once?: boolean
}

export const LINES: Line[] = [
  // Iniciais
  { id: 'bulbasaur', name: 'Bulbasaur', dex: [1, 2, 3], tier: 4, where: 'Laboratório do Prof. Oak', starter: true, once: true },
  { id: 'charmander', name: 'Charmander', dex: [4, 5, 6], tier: 4, where: 'Laboratório do Prof. Oak', starter: true, once: true },
  { id: 'squirtle', name: 'Squirtle', dex: [7, 8, 9], tier: 5, where: 'Laboratório do Prof. Oak', starter: true, once: true },

  // 5 estrelas
  { id: 'abra', name: 'Abra', dex: [63, 64, 65], tier: 5, where: 'Rotas 24 e 25, ou Game Corner', trade: true },
  { id: 'jynx', name: 'Jynx', dex: [124], tier: 5, where: 'Troca com NPC em Cerulean (por um Poliwhirl)', swap: 'poliwag', once: true },
  { id: 'mrmime', name: 'Mr. Mime', dex: [122], tier: 5, where: 'Troca com NPC na Rota 2 (por um Abra)', swap: 'abra', once: true },
  { id: 'clefairy', name: 'Clefairy', dex: [35, 36], tier: 5, where: 'Mt. Moon, ou Game Corner' },
  { id: 'vaporeon', name: 'Vaporeon', dex: [133, 134], tier: 5, where: 'Eevee da mansão de Celadon + Pedra da Água', group: 'eevee', once: true },
  { id: 'gastly', name: 'Gastly', dex: [92, 93, 94], tier: 5, where: 'Torre Pokémon, em Lavender', trade: true },
  { id: 'mankey', name: 'Mankey', dex: [56, 57], tier: 5, where: 'Rotas 3 e 22' },
  { id: 'nidoranm', name: 'Nidoran♂', dex: [32, 33, 34], tier: 5, where: 'Rota 3 e Zona do Safári' },
  { id: 'snorlax', name: 'Snorlax', dex: [143], tier: 5, where: 'Rotas 12 e 16, com a Poké Flauta' },
  { id: 'lapras', name: 'Lapras', dex: [131], tier: 5, where: 'Presente na Silph Co.', once: true },
  { id: 'magikarp', name: 'Magikarp', dex: [129, 130], tier: 5, where: 'Qualquer vara de pesca, ou comprado na Rota 4' },
  { id: 'growlithe', name: 'Growlithe', dex: [58, 59], tier: 5, where: 'Rotas 7 e 8, Mansão de Cinnabar' },

  // 4 estrelas
  { id: 'doduo', name: 'Doduo', dex: [84, 85], tier: 4, where: 'Rotas 16, 17 e 18' },
  { id: 'exeggcute', name: 'Exeggcute', dex: [102, 103], tier: 4, where: 'Zona do Safári' },
  { id: 'nidoranf', name: 'Nidoran♀', dex: [29, 30, 31], tier: 4, where: 'Rota 3 (raro), Safári, ou troca com NPC na Rota 5' },
  { id: 'psyduck', name: 'Psyduck', dex: [54, 55], tier: 4, where: 'Surfando nas Rotas 6, 22 e 25' },
  { id: 'spearow', name: 'Spearow', dex: [21, 22], tier: 4, where: 'Rotas 3, 4, 9, 10 e 11' },
  { id: 'tentacool', name: 'Tentacool', dex: [72, 73], tier: 4, where: 'Surfando no mar' },
  { id: 'electabuzz', name: 'Electabuzz', dex: [125], tier: 4, where: 'Usina de Força (raro)' },
  { id: 'jolteon', name: 'Jolteon', dex: [133, 135], tier: 4, where: 'Eevee da mansão de Celadon + Pedra do Trovão', group: 'eevee', once: true },
  { id: 'geodude', name: 'Geodude', dex: [74, 75, 76], tier: 4, where: 'Mt. Moon e Túnel de Pedra', trade: true },
  { id: 'machop', name: 'Machop', dex: [66, 67, 68], tier: 4, where: 'Túnel de Pedra e Victory Road', trade: true },
  { id: 'poliwag', name: 'Poliwag', dex: [60, 61, 62], tier: 4, where: 'Pescando nas Rotas 6, 22 e 25 (Good Rod)' },
  { id: 'pikachu', name: 'Pikachu', dex: [25, 26], tier: 4, where: 'Floresta de Viridian e Usina de Força' },
  { id: 'drowzee', name: 'Drowzee', dex: [96, 97], tier: 4, where: 'Rota 11' },
  { id: 'oddish', name: 'Oddish', dex: [43, 44, 45], tier: 4, where: 'Rotas 5, 6, 12, 24 e 25' },
  { id: 'shellder', name: 'Shellder', dex: [90, 91], tier: 4, where: 'Pescando em Vermilion e Pallet (Super Rod)' },
  { id: 'scyther', name: 'Scyther', dex: [123], tier: 4, where: 'Game Corner, ou Safári (raro)' },

  // 3 estrelas
  { id: 'caterpie', name: 'Caterpie', dex: [10, 11, 12], tier: 3, where: 'Floresta de Viridian, Rotas 24 e 25' },
  { id: 'flareon', name: 'Flareon', dex: [133, 136], tier: 3, where: 'Eevee da mansão de Celadon + Pedra do Fogo', group: 'eevee', once: true },
  { id: 'farfetchd', name: "Farfetch'd", dex: [83], tier: 3, where: 'Troca com NPC em Vermilion (por um Spearow)', swap: 'spearow', once: true },
  { id: 'goldeen', name: 'Goldeen', dex: [118, 119], tier: 3, where: 'Pescando em Fuchsia e no Safári' },
  { id: 'hitmonchan', name: 'Hitmonchan', dex: [107], tier: 3, where: 'Dojo de Saffron (escolha entre os dois Hitmons)', group: 'dojo', once: true },
  { id: 'hitmonlee', name: 'Hitmonlee', dex: [106], tier: 3, where: 'Dojo de Saffron (escolha entre os dois Hitmons)', group: 'dojo', once: true },
  { id: 'horsea', name: 'Horsea', dex: [116, 117], tier: 3, where: 'Pescando no mar e em Cerulean' },
  { id: 'krabby', name: 'Krabby', dex: [98, 99], tier: 3, where: 'Pescando nas Rotas 4, 10, 11 e 12' },
  { id: 'magnemite', name: 'Magnemite', dex: [81, 82], tier: 3, where: 'Usina de Força' },
  { id: 'meowth', name: 'Meowth', dex: [52, 53], tier: 3, where: 'Rotas 5, 6, 7 e 8' },
  { id: 'rattata', name: 'Rattata', dex: [19, 20], tier: 3, where: 'Rotas 1, 2, 4, 9 e 22' },
  { id: 'seel', name: 'Seel', dex: [86, 87], tier: 3, where: 'Ilhas Seafoam' },
  { id: 'venonat', name: 'Venonat', dex: [48, 49], tier: 3, where: 'Rotas 12 a 15 e Safári' },
  { id: 'voltorb', name: 'Voltorb', dex: [100, 101], tier: 3, where: 'Rota 10 e Usina de Força' },

  // 2 estrelas
  { id: 'aerodactyl', name: 'Aerodactyl', dex: [142], tier: 2, where: 'Âmbar Velho do museu de Pewter, revivido em Cinnabar', once: true },
  { id: 'cubone', name: 'Cubone', dex: [104, 105], tier: 2, where: 'Torre Pokémon, em Lavender' },
  { id: 'diglett', name: 'Diglett', dex: [50, 51], tier: 2, where: 'Caverna Diglett' },
  { id: 'dratini', name: 'Dratini', dex: [147, 148, 149], tier: 2, where: 'Pescando no Safári, ou Game Corner' },
  { id: 'kangaskhan', name: 'Kangaskhan', dex: [115], tier: 2, where: 'Zona do Safári (raro)' },
  { id: 'rhyhorn', name: 'Rhyhorn', dex: [111, 112], tier: 2, where: 'Zona do Safári' },
  { id: 'tauros', name: 'Tauros', dex: [128], tier: 2, where: 'Zona do Safári (raro)' },
  { id: 'omanyte', name: 'Omanyte', dex: [138, 139], tier: 2, where: 'Fóssil Helix do Mt. Moon (escolha entre os dois)', group: 'fossil', once: true },
  { id: 'kabuto', name: 'Kabuto', dex: [140, 141], tier: 2, where: 'Fóssil Dome do Mt. Moon (escolha entre os dois)', group: 'fossil', once: true },
  { id: 'pidgey', name: 'Pidgey', dex: [16, 17, 18], tier: 2, where: 'Rotas 1, 2, 3, 5 e 6' },
  { id: 'ponyta', name: 'Ponyta', dex: [77, 78], tier: 2, where: 'Ilha 1, depois do ginásio de Cinnabar' },
  { id: 'jigglypuff', name: 'Jigglypuff', dex: [39, 40], tier: 2, where: 'Rota 3' },

  // 1 estrela
  { id: 'chansey', name: 'Chansey', dex: [113], tier: 1, where: 'Zona do Safári (raro)' },
  { id: 'ditto', name: 'Ditto', dex: [132], tier: 1, where: 'Rotas 13, 14 e 15, Mansão de Cinnabar' },
  { id: 'lickitung', name: 'Lickitung', dex: [108], tier: 1, where: 'Troca com NPC na Rota 18 (por um Golduck)', swap: 'psyduck', once: true },
  { id: 'onix', name: 'Onix', dex: [95], tier: 1, where: 'Túnel de Pedra e Victory Road' },
  { id: 'porygon', name: 'Porygon', dex: [137], tier: 1, where: 'Game Corner de Celadon (9999 fichas)' },
  { id: 'ekans', name: 'Ekans', dex: [23, 24], tier: 1, where: 'Rotas 4, 8, 9, 10 e 11' },
  { id: 'grimer', name: 'Grimer', dex: [88, 89], tier: 1, where: 'Mansão de Cinnabar' },
  { id: 'koffing', name: 'Koffing', dex: [109, 110], tier: 1, where: 'Mansão de Cinnabar' },
  { id: 'paras', name: 'Paras', dex: [46, 47], tier: 1, where: 'Mt. Moon e Safári' },
  { id: 'tangela', name: 'Tangela', dex: [114], tier: 1, where: 'Rota 21' },
  { id: 'weedle', name: 'Weedle', dex: [13, 14, 15], tier: 1, where: 'Floresta de Viridian, Rotas 24 e 25' },
  { id: 'zubat', name: 'Zubat', dex: [41, 42], tier: 1, where: 'Mt. Moon e Túnel de Pedra' },
]

export const LINE = new Map(LINES.map((l) => [l.id, l]))
export const STARTERS = LINES.filter((l) => l.starter)
export const URN_LINES = LINES.filter((l) => !l.starter)
export const TIERS: Tier[] = [5, 4, 3, 2, 1]

export const HMS = [
  { id: 1, name: 'Cut' },
  { id: 2, name: 'Fly' },
  { id: 3, name: 'Surf' },
  { id: 4, name: 'Strength' },
  { id: 5, name: 'Flash' },
  { id: 6, name: 'Rock Smash' },
  { id: 7, name: 'Waterfall' },
] as const

// HMs que cada pokémon aprende: "número na Pokédex: HMs".
const HM_BY_DEX: Record<number, string> = {
  1: '1456', 2: '1456', 3: '1456', 4: '146', 5: '146', 6: '1246', 7: '3467', 8: '3467', 9: '3467', 12: '5',
  15: '16', 16: '2', 17: '2', 18: '2', 19: '16', 20: '146', 21: '2', 22: '2', 23: '4', 24: '4',
  25: '456', 26: '456', 29: '146', 30: '146', 31: '1346', 32: '146', 33: '146', 34: '1346', 35: '45', 36: '45',
  39: '45', 40: '45', 43: '15', 44: '15', 45: '15', 46: '156', 47: '156', 48: '5', 49: '5', 50: '16',
  51: '16', 52: '15', 53: '15', 54: '34567', 55: '34567', 56: '46', 57: '46', 58: '46', 59: '46', 60: '37',
  61: '3467', 62: '3467', 63: '5', 64: '5', 65: '5', 66: '46', 67: '46', 68: '46', 72: '137', 73: '137',
  74: '46', 75: '46', 76: '46', 77: '4', 78: '4', 81: '5', 82: '5', 83: '12', 84: '2', 85: '2',
  86: '37', 87: '37', 89: '46', 90: '3', 91: '3', 94: '46', 95: '46', 96: '5', 97: '5', 98: '1346',
  99: '1346', 100: '5', 101: '5', 102: '45', 103: '45', 104: '46', 105: '46', 106: '46', 107: '46', 108: '1346',
  109: '5', 110: '5', 111: '46', 112: '1346', 113: '456', 114: '156', 115: '1346', 116: '37', 117: '37', 118: '37',
  119: '37', 122: '5', 123: '16', 124: '5', 125: '456', 128: '346', 130: '3467', 131: '3467', 134: '37', 135: '5',
  137: '5', 138: '367', 139: '367', 140: '367', 141: '1367', 142: '246', 143: '34', 147: '37', 148: '37', 149: '123467',
}

/** HMs que a linha aprende em algum estágio. */
export function lineHms(line: Line): number[] {
  const all = new Set(line.dex.flatMap((d) => [...(HM_BY_DEX[d] ?? '')].map(Number)))
  return [...all].sort()
}

export const BADGES = ['Rocha', 'Cascata', 'Trovão', 'Arco-íris', 'Alma', 'Pântano', 'Vulcão', 'Terra']

/** Maior nível de cada líder, na ordem das insígnias, e o do Campeão no fim. */
const LEVEL_CAPS = [14, 21, 24, 29, 43, 43, 47, 50, 63]

/** O próximo ginásio (0 a 7), ou 8 quando só falta a Elite. Alguns podem ser vencidos fora de ordem. */
export function nextGym(badges: number[]): number {
  const missing = BADGES.findIndex((_, i) => !badges.includes(i))
  return missing === -1 ? BADGES.length : missing
}

export const levelCap = (badges: number[]): number => LEVEL_CAPS[nextGym(badges)]!

export const GROUP_LABEL = {
  eevee: 'só há um Eevee no jogo',
  dojo: 'só dá para escolher um Hitmon',
  fossil: 'só dá para escolher um fóssil',
} as const

export const badgeUrl = (badge: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/badges/${badge + 1}.png`

export function spriteUrl(dex: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-iii/firered-leafgreen/${dex}.png`
}
