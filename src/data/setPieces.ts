// ============================================================================
// Coups de pied arrêtés : zones visées et effets donnés au ballon (données pures).
// ============================================================================

export type SetPieceKind = 'penalty' | 'freeKick' | 'corner';

export interface SetPieceZoneDef {
  id: string;
  label: string;
  description: string;
  /** Modificateur de base de la probabilité de réussite. */
  mod: number;
  /** Point visé sur le terrain 2D (x : longueur 0–1 vers le but adverse, y : largeur 0–1). */
  target: { x: number; y: number };
  risk?: string;
}

export interface SetPieceEffectDef {
  id: string;
  label: string;
  description: string;
  mod: number;
  /** Attribut principal mobilisé par l'effet. */
  stat: 'finishing' | 'passing' | 'vision' | 'composure' | 'strength' | 'agility';
  /** Courbure de la trajectoire dessinée (−1 à 1). */
  curve: number;
  /** Sensible au vent et à la pluie (ballons flottants, brossés). */
  weatherSensitive: boolean;
}

export interface SetPieceKindDef {
  kind: SetPieceKind;
  label: string;
  short: string;
  description: string;
  zones: SetPieceZoneDef[];
  effects: SetPieceEffectDef[];
  /**
   * Synergies zone × effet : combinaisons particulièrement efficaces (positif)
   * ou incohérentes (négatif). Clé : `${zoneId}:${effectId}`.
   */
  synergy: Record<string, number>;
}

export const SET_PIECES: Record<SetPieceKind, SetPieceKindDef> = {
  penalty: {
    kind: 'penalty',
    label: 'Penaltys',
    short: 'Pen.',
    description: 'Le duel à onze mètres : le n°1 tire tous les penaltys de l\'équipe.',
    zones: [
      { id: 'low_left', label: 'Ras de terre à gauche', description: 'Contre le poteau, là où les gardiens plongent rarement à temps.', mod: 0.02, target: { x: 0.995, y: 0.455 } },
      { id: 'top_right', label: 'Lucarne droite', description: 'Imparable si cadré… mais la marge est infime.', mod: -0.03, target: { x: 0.995, y: 0.545 }, risk: 'Peut passer au-dessus' },
      { id: 'center', label: 'Plein axe', description: 'Parier sur le plongeon du gardien.', mod: -0.02, target: { x: 0.995, y: 0.5 }, risk: 'Humiliation si le gardien reste debout' },
    ],
    effects: [
      { id: 'placed', label: 'Placé', description: 'Intérieur du pied, précision avant tout.', mod: 0.04, stat: 'composure', curve: 0, weatherSensitive: false },
      { id: 'power', label: 'En force', description: 'Le gardien peut deviner, il ne pourra pas arrêter.', mod: 0, stat: 'strength', curve: 0, weatherSensitive: true },
      { id: 'chip', label: 'Piqué (Panenka)', description: 'La légende… ou le ridicule.', mod: -0.1, stat: 'composure', curve: 0, weatherSensitive: true },
    ],
    synergy: {
      'center:chip': 0.12,
      'low_left:placed': 0.03,
      'top_right:power': 0.04,
      'low_left:chip': -0.12,
      'top_right:chip': -0.15,
      'center:power': 0.02,
    },
  },
  freeKick: {
    kind: 'freeKick',
    label: 'Coups francs directs',
    short: 'CF',
    description: 'Les coups francs à distance de tir : enroulés, flottants ou en puissance.',
    zones: [
      { id: 'wall_side', label: 'Côté mur', description: 'Par-dessus le mur, dans le petit filet.', mod: -0.02, target: { x: 0.995, y: 0.46 } },
      { id: 'keeper_side', label: 'Côté gardien', description: 'Le prendre à contre-pied sur son poteau.', mod: -0.05, target: { x: 0.995, y: 0.54 }, risk: 'Facile à capter si trop axial' },
      { id: 'under_wall', label: 'Sous le mur', description: 'Le mur saute… le ballon passe dessous.', mod: 0.01, target: { x: 0.995, y: 0.49 }, risk: 'Contré si le mur reste au sol' },
    ],
    effects: [
      { id: 'curl', label: 'Enroulé', description: 'Intérieur du pied, trajectoire brossée.', mod: 0.02, stat: 'vision', curve: 0.8, weatherSensitive: true },
      { id: 'knuckle', label: 'Flottant', description: 'Sans rotation : trajectoire imprévisible.', mod: -0.03, stat: 'finishing', curve: 0.15, weatherSensitive: true },
      { id: 'driven', label: 'En puissance', description: 'Coup de canon tendu.', mod: -0.01, stat: 'strength', curve: 0, weatherSensitive: false },
    ],
    synergy: {
      'wall_side:curl': 0.05,
      'keeper_side:knuckle': 0.04,
      'under_wall:driven': 0.05,
      'under_wall:curl': -0.06,
      'wall_side:driven': -0.04,
    },
  },
  corner: {
    kind: 'corner',
    label: 'Corners',
    short: 'Cor.',
    description: 'Le tireur de corners choisit la zone et l\'effet ; un coéquipier conclut.',
    zones: [
      { id: 'near_post', label: 'Premier poteau', description: 'Prolongation ou reprise au premier poteau.', mod: 0.02, target: { x: 0.955, y: 0.44 } },
      { id: 'penalty_spot', label: 'Point de penalty', description: 'Pour les grands gabarits qui arrivent lancés.', mod: 0, target: { x: 0.9, y: 0.5 } },
      { id: 'far_post', label: 'Second poteau', description: 'Par-dessus tout le monde, au défenseur qui remise.', mod: -0.02, target: { x: 0.955, y: 0.58 } },
      { id: 'short', label: 'Corner à deux', description: 'Jouer court pour décaler un centre en retrait.', mod: 0.05, target: { x: 0.94, y: 0.12 }, risk: 'Contre adverse si raté' },
    ],
    effects: [
      { id: 'inswing', label: 'Rentrant', description: 'Le ballon file vers le but.', mod: 0.02, stat: 'passing', curve: 0.7, weatherSensitive: true },
      { id: 'outswing', label: 'Sortant', description: 'Le ballon fuit le gardien vers les attaquants.', mod: 0.01, stat: 'vision', curve: -0.7, weatherSensitive: true },
      { id: 'whipped', label: 'Tendu', description: 'Centre fort à mi-hauteur, il suffit d\'une déviation.', mod: 0, stat: 'strength', curve: 0.2, weatherSensitive: false },
    ],
    synergy: {
      'near_post:inswing': 0.05,
      'far_post:outswing': 0.05,
      'penalty_spot:whipped': 0.04,
      'short:whipped': -0.05,
      'far_post:inswing': -0.03,
    },
  },
};

export const SET_PIECE_KINDS: SetPieceKind[] = ['penalty', 'freeKick', 'corner'];

export function getSetPieceDef(kind: SetPieceKind): SetPieceKindDef {
  return SET_PIECES[kind];
}
