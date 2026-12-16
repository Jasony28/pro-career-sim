// ============================================================================
// DESTIN DE LÉGENDE — Types TypeScript stricts partagés par le moteur, les données et l'UI.
// ============================================================================

import type { PitchStateId, WeatherId } from '../data/conditions';
import type { SetPieceKind } from '../data/setPieces';

export type { PitchStateId, WeatherId, SetPieceKind };

// ---------------------------------------------------------------------------
// Joueur : postes & attributs
// ---------------------------------------------------------------------------

export type Position = 'BU' | 'AG' | 'AD' | 'MOC' | 'MC' | 'MDC' | 'DC' | 'DG' | 'DD' | 'G';

export type PositionGroup = 'ATT' | 'MIL' | 'DEF' | 'GK';

export type AttributeKey =
  | 'finishing'
  | 'passing'
  | 'dribbling'
  | 'defending'
  | 'pace'
  | 'stamina'
  | 'strength'
  | 'agility'
  | 'vision'
  | 'composure'
  | 'leadership'
  | 'consistency';

export type AttributeCategory = 'technique' | 'physique' | 'mental';

export type Attributes = Record<AttributeKey, number>;

export type Origin = 'academy' | 'amateur' | 'street';

export type PreferredFoot = 'right' | 'left' | 'both';

export type SquadStatus = 'reserve' | 'substitute' | 'rotation' | 'starter' | 'star';

export type ReputationTier = 'local' | 'national' | 'continental' | 'superstar' | 'legend';

export type TraitId =
  | 'killer_box'
  | 'metronome'
  | 'clutch'
  | 'iron_lungs'
  | 'born_captain'
  | 'crowd_favorite'
  | 'set_piece'
  | 'glass'
  | 'mercenary'
  | 'hothead'
  | 'party_animal'
  | 'nervous';

export interface VitalGauges {
  /** 0–100 : sous 35 = risque de blessure élevé. */
  energy: number;
  /** 0–100 : rythme / forme du moment. */
  form: number;
  /** 0–100 */
  morale: number;
  /** 0–100 : Locale → Légende. */
  reputation: number;
}

export interface Relations {
  coach: number;
  dressingRoom: number;
  fans: number;
  media: number;
}

export interface Injury {
  name: string;
  weeksRemaining: number;
  severity: 'légère' | 'moyenne' | 'grave';
}

export interface Player {
  firstName: string;
  lastName: string;
  nationality: string;
  secondNationality: string | null;
  /** Sélection nationale définitivement choisie (null tant que non tranché). */
  nationalTeam: string | null;
  origin: Origin;
  position: Position;
  secondaryPositions: Position[];
  /** Progression (0–100) vers la maîtrise d'un poste secondaire. */
  secondaryProgress: Partial<Record<Position, number>>;
  preferredFoot: PreferredFoot;
  age: number;
  /** Semaine de la saison où le joueur fête son anniversaire (1–46). */
  birthWeek: number;
  attributes: Attributes;
  /** Potentiel dynamique (plafond de GEN) entre 70 et 99. */
  potential: number;
  traits: TraitId[];
  gauges: VitalGauges;
  relations: Relations;
  /** Discipline cachée (0–100) : influence cartons, retards, relation coach. */
  discipline: number;
  injury: Injury | null;
  squadStatus: SquadStatus;
  /** Porte le brassard de capitaine. */
  isCaptain: boolean;
  /** Matchs de suspension restants. */
  suspension: number;
}

// ---------------------------------------------------------------------------
// Monde : nations, ligues, clubs
// ---------------------------------------------------------------------------

export type NamePool = 'fr' | 'en' | 'es' | 'it' | 'de' | 'nl' | 'pt' | 'br' | 'ar' | 'maghreb' | 'afr' | 'gulf' | 'us' | 'slav';

export interface NationDef {
  code: string;
  name: string;
  /** Gentilé masculin (« Français »). */
  demonym: string;
  flag: string;
  namePool: NamePool;
  /** Force de la sélection nationale (1–100). */
  teamStrength: number;
  confederation: 'UEFA' | 'CONMEBOL' | 'CAF' | 'AFC' | 'CONCACAF';
}

export type TacticalStyle = 'possession' | 'counter' | 'pressing' | 'lowblock';

export interface LeagueDef {
  id: string;
  name: string;
  shortName: string;
  country: string;
  countryCode: string;
  flag: string;
  tier: number;
  teamCount: number;
  /** Taux d'imposition moyen sur les salaires (0–1). */
  taxRate: number;
  /** Multiplicateur des salaires par rapport à une référence Serie A = 1. */
  wageFactor: number;
  /** Multiplicateur de richesse des clubs (budgets). */
  wealth: number;
  /** CoefLigue de la formule de valeur marchande. */
  valueCoef: number;
  promotesTo: string | null;
  promotionSpots: number;
  relegatesTo: string | null;
  relegationSpots: number;
  europeanSpots: { ucl: number; uel: number };
  /** Indique une ligue « exotique » (gros salaires, impact sur la sélection). */
  exotic: boolean;
  description: string;
}

export interface ClubColors {
  primary: string;
  secondary: string;
}

export interface ClubDef {
  id: string;
  name: string;
  shortName: string;
  leagueId: string;
  country: string;
  /** 1–100 */
  prestige: number;
  /** 1–5 étoiles */
  facilities: number;
  style: TacticalStyle;
  colors: ClubColors;
  /** GEN moyen de l'effectif. */
  avgGen: number;
  /** Budget annuel (en euros). */
  budget: number;
}

// ---------------------------------------------------------------------------
// Traits
// ---------------------------------------------------------------------------

export interface TraitEffects {
  injuryRiskMult?: number;
  cardRiskMult?: number;
  recoveryMult?: number;
  staminaDrainMult?: number;
  /** Bonus/malus de probabilité lors des grands matchs (finales, derbys). */
  bigMatchMod?: number;
  /** Bonus de probabilité sur les moments clés de frappe dans la surface. */
  finishingMod?: number;
  /** Bonus de probabilité sur les moments clés de passe. */
  passingMod?: number;
  setPieceMod?: number;
  fansGainMult?: number;
  captaincyBonus?: number;
  wageDemandMult?: number;
  /** Régularité des notes de match (réduit la variance). */
  ratingVarianceMult?: number;
}

export type TraitUnlockRule =
  | { kind: 'seasonGoals'; min: number }
  | { kind: 'seasonAssists'; min: number }
  | { kind: 'decisiveBigMatches'; min: number }
  | { kind: 'attributeAtLeast'; attribute: AttributeKey; min: number }
  | { kind: 'captainSeasons'; min: number }
  | { kind: 'relationAtLeast'; relation: keyof Relations; min: number }
  | { kind: 'setPieceGoals'; min: number }
  | { kind: 'injuriesCount'; min: number }
  | { kind: 'transfersForMoney'; min: number }
  | { kind: 'redCards'; min: number }
  | { kind: 'nightOuts'; min: number }
  | { kind: 'bigMatchFailures'; min: number }
  | { kind: 'origin'; origin: Origin };

export interface TraitDef {
  id: TraitId;
  name: string;
  kind: 'positive' | 'negative';
  description: string;
  effects: TraitEffects;
  unlock: TraitUnlockRule;
  /** Texte lisible de la condition d'obtention. */
  unlockText: string;
}

// ---------------------------------------------------------------------------
// Agents, contrats & finances
// ---------------------------------------------------------------------------

export type AgentTier = 'family' | 'local' | 'international' | 'super';

export interface AgentDef {
  tier: AgentTier;
  name: string;
  title: string;
  commission: number;
  /** Réseau (0–100) : nombre et qualité des offres générées. */
  network: number;
  /** Prestige maximal des clubs atteignables. */
  maxClubPrestige: number;
  /** Multiplicateur appliqué aux salaires négociés. */
  wageBoost: number;
  /** Réputation minimale pour que l'agent accepte de te représenter. */
  minReputation: number;
  description: string;
}

export type ContractRole = 'Jeune / Réserve' | 'Remplaçant' | 'Rotation' | 'Titulaire' | 'Joueur clé';

export interface Contract {
  clubId: string;
  weeklyWage: number;
  /** Année civile de début de la première saison du contrat (ex : 2026 pour 2026/27). */
  startYear: number;
  /** Année civile de fin (le contrat expire à la fin de la saison endYear-1/endYear). */
  endYear: number;
  signingBonus: number;
  releaseClause: number | null;
  promisedRole: ContractRole;
  bonuses: { goal: number; assist: number; cleanSheet: number };
  isLoan: boolean;
  /** Club propriétaire en cas de prêt. */
  parentClubId: string | null;
}

export type HousingId = 'studio' | 'apartment' | 'house' | 'villa' | 'palace';
export type StaffId = 'chef' | 'trainer' | 'physio' | 'mental';

export interface HousingDef {
  id: HousingId;
  name: string;
  weeklyCost: number;
  purchasePrice: number;
  moraleBonus: number;
  recoveryBonus: number;
  description: string;
}

export interface StaffDef {
  id: StaffId;
  name: string;
  weeklyCost: number;
  description: string;
  effects: { recoveryBonus?: number; progressionMult?: number; injuryRiskMult?: number; declineReduction?: number };
}

export type InvestmentKind = 'realEstate' | 'stocks' | 'startup' | 'brand' | 'clubShares';

export interface InvestmentProductDef {
  id: string;
  kind: InvestmentKind;
  name: string;
  minAmount: number;
  /** Rendement annuel moyen attendu (ex : 0.05 = 5 %). */
  expectedYield: number;
  /** Volatilité annuelle (écart-type). */
  volatility: number;
  /** Revenu passif hebdomadaire par euro investi (immobilier locatif). */
  weeklyIncomeRate: number;
  minReputation: number;
  minAge: number;
  description: string;
}

export interface Lifestyle {
  housing: HousingId;
  staff: StaffId[];
}

export type TransactionCategory = 'salaire' | 'prime' | 'impôts' | 'agent' | 'train de vie' | 'sponsor' | 'investissement' | 'divers';

export interface Transaction {
  season: number;
  week: number;
  label: string;
  amount: number;
  category: TransactionCategory;
}

export interface Finances {
  balance: number;
  /** Uniquement les 40 dernières transactions (hygiène mémoire). */
  transactions: Transaction[];
  totalEarned: number;
}

// ---------------------------------------------------------------------------
// Concurrence & effectif
// ---------------------------------------------------------------------------

export interface Rival {
  id: string;
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  position: Position;
  gen: number;
  /** 0–100 */
  form: number;
  /** Relation avec toi (0–100). */
  relation: number;
  /** Semaines d'indisponibilité restantes (blessure). */
  injuredWeeks: number;
}

// ---------------------------------------------------------------------------
// Calendrier & matchs
// ---------------------------------------------------------------------------

export type FixtureKind = 'league' | 'cup' | 'friendly' | 'europe' | 'national';

export interface FixtureResult {
  goalsFor: number;
  goalsAgainst: number;
  /** Tirs au but (coupe) : vainqueur après prolongation/penalties. */
  penalties: 'won' | 'lost' | null;
  played: boolean;
  started: boolean;
  minutes: number;
  goals: number;
  assists: number;
  rating: number | null;
  yellow: boolean;
  red: boolean;
  motm: boolean;
  /** Raison de l'absence éventuelle (blessure, suspension, choix du coach). */
  absence: string | null;
  /** Blessure provoquée pendant le match (alerte musculaire ignorée). */
  forcedInjury?: boolean;
  /** Statistiques détaillées (matchs joués en direct). */
  stats?: MatchStats;
  /** Météo du match (v3). */
  weather?: WeatherId;
  /** Coups de pied arrêtés tirés pendant le match (v3). */
  setPieces?: Partial<Record<SetPieceKind, SetPieceTally>>;
}

export interface SetPieceTally {
  attempts: number;
  scored: number;
}

/** Hiérarchie des tireurs du club actuel (v3). */
export interface SetPieceState {
  /** Rôles de tireur n°1 détenus par le joueur. */
  roles: Record<SetPieceKind, boolean>;
  /** Star du vestiaire qui détient les rôles que le joueur n'a pas. */
  starName: string;
  /** Relation avec cette star (0–100). */
  starRelation: number;
  /** Semaine absolue de la dernière démarche (négociation ou défi). */
  lastTalk: number | null;
  /** Bilan en carrière par type de coup de pied arrêté (corners : passes décisives). */
  stats: Record<SetPieceKind, SetPieceTally>;
}

export interface MatchStats {
  shots: number;
  shotsOnTarget: number;
  passes: number;
  passesCompleted: number;
  defensive: number;
  saves: number;
  xg: number;
}

export interface Fixture {
  id: string;
  week: number;
  /** Ordre dans la semaine (1 = week-end, 2 = milieu de semaine). */
  slot: number;
  kind: FixtureKind;
  competition: string;
  round: string;
  opponentId: string;
  home: boolean;
  derby: boolean;
  result: FixtureResult | null;
}

export interface SeasonState {
  fixtures: Fixture[];
  cupName: string;
  /** Encore qualifié en coupe nationale. */
  cupAlive: boolean;
  /** Compétition européenne disputée cette saison. */
  europe: 'ucl' | 'uel' | null;
  europeAlive: boolean;
  /** Tournoi international de l'été (fin de saison), si sélectionné. */
  tournament: { name: string; alive: boolean; groupPoints: number } | null;
}

// ---------------------------------------------------------------------------
// Actions hebdomadaires (3 PA)
// ---------------------------------------------------------------------------

export type ActionCategory = 'training' | 'recovery' | 'relations' | 'private';

export type ActionId =
  | 'train_technique'
  | 'train_physique'
  | 'train_mental'
  | 'train_position'
  | 'train_intensive'
  | 'train_secondary'
  | 'rest_physio'
  | 'rest_cryo'
  | 'rest_rehab'
  | 'coach_playtime'
  | 'coach_captaincy'
  | 'team_outing'
  | 'fan_signing'
  | 'media_training'
  | 'family_rest'
  | 'night_out'
  | 'train_role'
  | 'mentor_session'
  | 'uefa_course'
  | 'legend_session'
  | 'abroad_camp'
  | 'scout_opponent'
  | 'charity_visit'
  | 'language_course';

export interface ActionDef {
  id: ActionId;
  category: ActionCategory;
  name: string;
  description: string;
  /** Variation d'énergie indicative (affichage). */
  energy: number;
  /** Coût en euros. */
  cost: number;
  /** healthy : interdit si blessé ; injured : uniquement si blessé. */
  requires: 'any' | 'healthy' | 'injured';
  /** Une seule fois par semaine. */
  oncePerWeek: boolean;
}

export interface PlannedAction {
  id: ActionId;
  /** Paramètre éventuel (poste secondaire visé). */
  param: Position | null;
}

export interface CareerCounters {
  nightOuts: number;
  injuries: number;
  seriousInjuries: number;
  redCards: number;
  setPieceGoals: number;
  decisiveBigMatches: number;
  bigMatchFailures: number;
  transfersForMoney: number;
  captainSeasons: number;
}

export type ReportTone = 'good' | 'bad' | 'neutral';

export interface WeekReportMatch {
  fixtureId: string;
  label: string;
  opponentId: string;
  home: boolean;
  result: FixtureResult;
}

export interface WeekReport {
  season: number;
  week: number;
  actions: Array<{ label: string; outcome: string; tone: ReportTone }>;
  gains: Partial<Record<AttributeKey, number>>;
  matches: WeekReportMatch[];
  events: Array<{ text: string; tone: ReportTone }>;
  net: number;
  bonuses: number;
  energyBefore: number;
  energyAfter: number;
  genBefore: number;
  genAfter: number;
  seasonEnded: boolean;
  /** Multiplicateur de risque de blessure de la semaine (récupération). */
  riskMult: number;
}

// ---------------------------------------------------------------------------
// Boîte de réception
// ---------------------------------------------------------------------------

export type InboxCategory = 'club' | 'coach' | 'agent' | 'médias' | 'finances' | 'sélection' | 'système';

export interface InboxMessage {
  id: string;
  season: number;
  week: number;
  from: string;
  subject: string;
  body: string;
  category: InboxCategory;
  read: boolean;
}

// ---------------------------------------------------------------------------
// Historique & palmarès (résumés légers uniquement)
// ---------------------------------------------------------------------------

export interface SeasonStats {
  appearances: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
  ratedMatches: number;
  manOfTheMatch: number;
}

export interface SeasonRecord {
  season: number;
  age: number;
  clubId: string;
  leagueId: string;
  isLoan: boolean;
  genStart: number;
  genEnd: number;
  stats: SeasonStats;
  leaguePosition: number | null;
  marketValue: number;
  awards: string[];
  /** Classement au Ballon d'Or (top 30), null si hors classement. */
  ballonDorRank?: number | null;
}

export interface Trophy {
  id: string;
  name: string;
  season: number;
  clubId: string | null;
  kind: 'league' | 'cup' | 'europe' | 'national' | 'individual';
}

// ---------------------------------------------------------------------------
// Paramètres & sauvegarde
// ---------------------------------------------------------------------------

export type MatchSpeed = 'x1' | 'x2' | 'instant';

export interface Settings {
  matchSpeed: MatchSpeed;
  autoSave: boolean;
  confirmSimulation: boolean;
}

export interface SeasonClock {
  /** Année civile de début de saison (2026 = saison 2026/27). */
  year: number;
  /** Semaine 1–46. */
  week: number;
}

export interface Career {
  id: string;
  createdAt: string;
  seed: number;
  rngState: number;
  player: Player;
  contract: Contract;
  agent: AgentTier;
  clubId: string;
  rivals: Rival[];
  clock: SeasonClock;
  /** Statistiques de la saison en cours. */
  seasonStats: SeasonStats;
  /** GEN au début de la saison en cours. */
  seasonGenStart: number;
  /** Attributs au début de la saison en cours (indicateur d'évolution, v3 UI). Absent des anciennes sauvegardes. */
  seasonAttributesStart?: Attributes;
  inbox: InboxMessage[];
  finances: Finances;
  lifestyle: Lifestyle;
  history: SeasonRecord[];
  trophies: Trophy[];
  /** Nombre de générations (Mode Héritage). 1 = première carrière. */
  generation: number;
  settings: Settings;
  /** Calendrier de la saison en cours (matchs du club). */
  season: SeasonState;
  /** Les 3 Points d'Action planifiés pour la semaine à venir. */
  plannedActions: Array<PlannedAction | null>;
  counters: CareerCounters;
  /** Pression accumulée vers un changement de statut (+ = promotion, - = rétrogradation). */
  statusPressure: number;
  /** Index absolu (année × 100 + semaine) de la dernière discussion avec le coach. */
  lastCoachTalk: number | null;
  /** Poste secondaire en cours d'apprentissage. */
  secondaryTarget: Position | null;
  /** Monde simulé : appartenance aux ligues, classements, stars. */
  world: WorldState;
  /** Dirigeants du club actuel (noms générés). */
  clubStaff: { coach: string; president: string };
  /** Offres de transfert / prêt / prolongation en cours. */
  offers: TransferOffer[];
  /** Contrat du club propriétaire pendant un prêt. */
  parentContract: Contract | null;
  /** Bras de fer en cours avec le club (demande de transfert). */
  standoff: { since: number; targetOfferId: string | null } | null;
  /** Dernier changement d'agent (index absolu de semaine). */
  lastAgentChange: number | null;
  national: NationalState;
  /** Décisions en attente (événements narratifs, choix de sélection, conférences…). */
  pendingEvents: PendingEvent[];
  /** Événements programmés (arcs narratifs). */
  scheduledEvents: Array<{ eventId: string; at: number; context: Record<string, string> }>;
  /** Drapeaux narratifs persistants. */
  flags: Record<string, number>;
  /** Dernière occurrence de chaque événement (index absolu de semaine). */
  eventLog: Record<string, number>;
  /** Contrats de sponsoring actifs. */
  sponsors: ActiveSponsor[];
  /** Investissements et biens. */
  assets: Assets;
  /** Carrières passées (Mode Héritage). */
  legacy: LegacyRecord[];
  /** Carrière terminée (retraite) : bilan affiché. */
  retired: boolean;
  /** Transferts réalisés. */
  transfers: TransferRecord[];
  /** Hiérarchie des tireurs (v3). */
  setPieces: SetPieceState;
  /** Rival de génération (v3). */
  nemesis: NemesisState | null;
  /** Pépite encadrée en fin de carrière (v3). */
  mentee: MenteeState | null;
  /** Système de jeu imposé par l'entraîneur actuel (v3). */
  coachSystem: string;
  /** Progression (0–100) des rôles tactiques spécialisés ; 100 = maîtrisé (v3). */
  tacticalRoles: Partial<Record<TacticalRoleId, number>>;
  /** Chimie de duo avec le partenaire privilégié (v3). */
  duo: DuoState;
  /** Diplômes d'entraîneur UEFA (v3). */
  diplomas: CoachingDiplomas;
  /** Après-carrière jouable (v3) : null tant qu'aucun mode n'a été choisi. */
  afterCareer: AfterCareerState | null;
  /** Vie privée (v3). */
  privateLife: PrivateLife;
  /** Vie hors terrain (v4) : créée à la volée pour les anciennes sauvegardes (cf. engine/life). */
  life?: LifeState;
  /** Ligue entre amis (monde partagé, semaines synchronisées). */
  league?: LeagueLink;
  /** Crises majeures en cours et passées (v3). */
  crises: CrisisState;
  /** Académie / fondation dans la ville natale (v3). */
  foundation: Foundation | null;
  /** Records et Hall of Fame (v3). */
  records: RecordsState;
  /** Hommages reçus des clubs (v3). */
  tributes: Tribute[];
  /** Scénario de défi (v3). */
  scenario: ScenarioState | null;
  /** Objectifs de saison fixés par le coach (absents des anciennes sauvegardes). */
  objectives?: { year: number; list: SeasonObjective[] };
  /** Coéquipiers nommés du club actuel. */
  teammates?: { clubId: string; list: Teammate[] };
  /** Fil presse & réseaux sociaux (les plus récents en premier). */
  socialFeed?: SocialPost[];
  /** Archive des cérémonies annuelles (la plus récente en dernier). */
  ceremonies?: Ceremony[];
  /** Saison dont la cérémonie reste à afficher. */
  pendingCeremony?: number | null;
}

/** Nommé / lauréat d'une cérémonie annuelle. */
export interface CeremonyEntry {
  name: string;
  clubId: string;
  nationality: string;
  position?: Position;
  isPlayer: boolean;
  /** Ligne de stats affichée (« 31 buts · 7,4 de moyenne »). */
  stat?: string;
}

export interface CeremonyAward {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  winner: CeremonyEntry;
  nominees: CeremonyEntry[];
}

/** Cérémonie de fin de saison : prix individuels, équipe type et palmarès des clubs. */
export interface Ceremony {
  season: number;
  /** Top 10 du Ballon d'Or (1er en tête). */
  ballonDor: CeremonyEntry[];
  /** Rang du joueur (null s'il n'est pas classé dans le top 30). */
  myRank: number | null;
  awards: CeremonyAward[];
  teamOfYear: CeremonyEntry[];
  clubOfYear: { clubId: string; reason: string } | null;
  coachOfYear: { name: string; clubId: string } | null;
  champions: Array<{ leagueId: string; clubId: string }>;
  ucl: string | null;
  uel: string | null;
}

export type TeammatePersonality = 'leader' | 'joker' | 'loner' | 'hothead' | 'mentor';

/** Coéquipier nommé avec une relation individuelle. */
export interface Teammate {
  id: string;
  name: string;
  position: Position;
  age: number;
  personality: TeammatePersonality;
  /** Relation avec le joueur (0–100). */
  relation: number;
}

/** Publication de presse ou de réseau social. */
export interface SocialPost {
  id: string;
  season: number;
  week: number;
  kind: 'press' | 'fan' | 'pundit' | 'teammate';
  author: string;
  handle: string;
  text: string;
  /** −1 critique, 0 neutre, +1 élogieux. */
  sentiment: -1 | 0 | 1;
  likes: number;
}

export type SeasonObjectiveKind = 'goals' | 'assists' | 'starts' | 'appearances' | 'cleanSheets' | 'rating';

export interface SeasonObjective {
  kind: SeasonObjectiveKind;
  label: string;
  target: number;
  /** Prime en semaines de salaire si l'objectif est atteint. */
  rewardWeeks: number;
  achieved: boolean;
}

// ---------------------------------------------------------------------------
// Extension v3 : vie privée, crises, académie, records, hommages, défis
// ---------------------------------------------------------------------------

export type RelationshipStatus = 'single' | 'dating' | 'couple' | 'married';

export interface FamilyChild {
  firstName: string;
  sex: 'F' | 'M';
  birthYear: number;
  /** Lien avec le joueur (0–100). Absent des anciennes sauvegardes : 60. */
  bond?: number;
  /** École choisie vers 6 ans (pèse sur un transfert à l'étranger). */
  school?: 'local' | 'international' | null;
  /** Rêve affiché à l'adolescence. */
  dream?: 'football' | 'other' | null;
  /** Étapes de vie déjà vécues (clés d'événement). */
  milestones?: string[];
}

// ---------------------------------------------------------------------------
// Vie hors terrain (v4) : famille élargie, agenda, patrimoine, image, bien-être, entourage
// ---------------------------------------------------------------------------

/** Priorité hors terrain de la semaine (agenda). */
export type LifeFocus = 'balanced' | 'family' | 'rest' | 'friends' | 'image' | 'business';

export interface Relative {
  id: string;
  role: 'father' | 'mother' | 'sibling';
  firstName: string;
  sex: 'F' | 'M';
  /** Santé (0–100) : les parents vieillissent. */
  health: number;
  /** Proximité (0–100). */
  bond: number;
  alive: boolean;
}

export interface LifeFriend {
  id: string;
  firstName: string;
  lastName: string;
  /** Ami d'enfance ou coéquipier devenu ami. */
  origin: 'childhood' | 'teammate';
  /** Caractère caché, révélé par les événements. */
  nature: 'loyal' | 'profiteer';
  revealed: boolean;
  /** Proximité (0–100). */
  bond: number;
  clubId?: string | null;
}

export interface OwnedBusiness {
  id: string;
  /** Type (cf. data/life BUSINESSES). */
  kind: string;
  name: string;
  invested: number;
  /** Santé de l'affaire (0–100) : sous 10, faillite. */
  health: number;
  /** Résultat cumulé (€). */
  profit: number;
  openedYear: number;
}

export interface LifeMoment {
  season: number;
  week: number;
  icon: string;
  text: string;
}

export interface LifeState {
  /** Bien-être (0–100) : santé mentale, à côté de l'énergie et du moral. */
  wellbeing: number;
  /** Image publique (0–100) : 50 = neutre. */
  image: number;
  /** Exposition médiatique / réseaux (0–100). */
  buzz: number;
  /** Tentations (fêtes, casino, mauvaises fréquentations) : 0–100. */
  temptation: number;
  focus: LifeFocus;
  relatives: Relative[];
  friends: LifeFriend[];
  /** Voitures possédées (ids de data/life CARS). */
  cars: string[];
  businesses: OwnedBusiness[];
  /** Causes soutenues : id → total donné. */
  charity: Record<string, number>;
  /** Vacances d'été choisies (année → type). */
  vacations: Record<string, string>;
  /** Semaine absolue de la dernière utilisation (psy, interview, cadeaux…). */
  cooldowns: Record<string, number>;
  /** Documentaire déjà tourné. */
  documentary: boolean;
  /** Prochain match avec un enfant en tribune (bonus de forme). */
  kidAtStadium: boolean;
  /** Journal des grands moments de vie (le plus récent en premier). */
  moments: LifeMoment[];
}

export interface PrivateLife {
  status: RelationshipStatus;
  partnerName: string | null;
  partnerSex: 'F' | 'M' | null;
  partnerJob: string | null;
  /** Pays d'attache du/de la partenaire : un départ à l'étranger le/la contrarie. */
  partnerRoots: string | null;
  /** Bonheur du couple (0–100). */
  harmony: number;
  /** Semaine absolue du début de la relation. */
  since: number | null;
  children: FamilyChild[];
  /** Ruptures et divorces. */
  breakups: number;
}

export type CrisisId = 'doping' | 'tax_audit' | 'burnout' | 'toxic_entourage';

export interface ActiveCrisis {
  id: CrisisId;
  since: number;
  weeksLeft: number;
  /** Personne de l'entourage toxique, produit dopant, etc. */
  detail: string;
}

export interface CrisisState {
  active: ActiveCrisis[];
  history: Array<{ id: CrisisId; season: number; outcome: string }>;
}

export interface AcademyGraduate {
  id: string;
  firstName: string;
  lastName: string;
  position: Position;
  birthYear: number;
  gen: number;
  potential: number;
  /** Club professionnel (null tant qu'il est à l'académie). */
  clubId: string | null;
  status: 'academy' | 'pro' | 'retired';
  /** Devenu une star mondiale (présent dans le monde simulé). */
  star: boolean;
}

export interface Foundation {
  city: string;
  foundedYear: number;
  level: number;
  graduates: AcademyGraduate[];
  /** Total des diplômés passés pros. */
  pros: number;
}

export interface RecordBroken {
  id: string;
  label: string;
  value: number;
  previous: number;
  season: number;
}

export interface RecordsState {
  broken: RecordBroken[];
  /** Records dont l'approche a déjà été signalée. */
  alerted: string[];
  /** Buts en coupe d'Europe par saison (records de compétition). */
  europeGoals: Record<string, number>;
}

export interface Tribute {
  clubId: string;
  kind: 'retired_number' | 'stand' | 'statue';
  label: string;
  season: number;
}

export type ScenarioId = 'redemption' | 'impossible' | 'survival';

export interface ScenarioState {
  id: ScenarioId;
  startYear: number;
  deadlineYear: number;
  status: 'active' | 'success' | 'failed';
  /** Club de départ du défi. */
  clubId: string;
}

// ---------------------------------------------------------------------------
// Extension v3 : après-carrière (entraîneur, président, agent)
// ---------------------------------------------------------------------------

/** 0 = aucun, 1 = UEFA C, 2 = UEFA B, 3 = UEFA A, 4 = UEFA Pro. */
export type DiplomaLevel = 0 | 1 | 2 | 3 | 4;

export interface CoachingDiplomas {
  level: DiplomaLevel;
  /** Progression vers le diplôme suivant. */
  progress: number;
}

export type AfterCareerMode = 'coach' | 'owner' | 'agent';
export type Mentality = 'defensive' | 'balanced' | 'attacking';
export type TeamTalk = 'encourage' | 'demand' | 'calm';

export interface MgmtPlayer {
  id: string;
  name: string;
  age: number;
  position: Position;
  gen: number;
  potential: number;
  morale: number;
  weeklyWage: number;
  contractYears: number;
  starter: boolean;
  injuredWeeks: number;
  goals: number;
  apps: number;
  /** Entraîneur 2.0 : condition physique (0–100), forme (note moyenne récente), passes décisives. */
  fitness?: number;
  form?: number;
  assists?: number;
  /** Joueur formé au club (centre de formation ou promu par l'entraîneur). */
  homegrown?: boolean;
  /** Ne prolongera pas : quitte le club en fin de saison. */
  leaving?: boolean;
  /** Prêté par ce club (repart en fin de saison). */
  loanFrom?: string;
  /** Choisi sur le banc de touche (remplaçants du jour). */
  bench?: boolean;
  /** Vestiaire vivant : statut annoncé, temps de jeu récent (0–1), frustration, demande de départ. */
  status?: PlayerStatus;
  playtime?: number;
  unrest?: number;
  wantsOut?: boolean;
  /** Semaine absolue du dernier entretien individuel. */
  lastTalk?: number;
  /** Progression du plan individuel (0–1 avant +1 GEN). */
  devXp?: number;
  /** Semaines de fragilité après un retour anticipé de blessure. */
  fragile?: number;
  /** Négociation de prolongation : tentatives de la saison (3 refus = il ne prolongera pas). */
  renewal?: { year: number; tries: number };
}

export type PlayerStatus = 'key' | 'starter' | 'rotation' | 'backup' | 'youth';
export type PlayerTrait = 'leader' | 'pro' | 'ambitious' | 'volatile' | 'calm';
export type TalkKind = 'praise' | 'demand' | 'reassure' | 'promote' | 'demote' | 'release';
export interface DevPlan {
  playerId: string;
  kind: 'progress' | 'position';
  target?: Position;
  weeks: number;
}
export type PreseasonCamp = 'home' | 'altitude' | 'tour' | 'youth';

export interface MgmtFixture {
  round: number;
  home: string;
  away: string;
  hg: number | null;
  ag: number | null;
}

export interface MgmtRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface MgmtLeague {
  leagueId: string;
  name: string;
  tier: number;
  countryCode: string;
  youth: boolean;
  clubIds: string[];
  strengths: Record<string, number>;
  fixtures: MgmtFixture[];
  table: MgmtRow[];
  rounds: number;
  /** Dynamique de chaque club (−2 à +2) : séries, confiance. */
  form?: Record<string, number>;
}

export interface MgmtKnockout {
  name: string;
  kind: 'cup' | 'europe';
  /** Semaines où se jouent les tours. */
  weeks: number[];
  round: number;
  alive: boolean;
  results: string[];
  won: boolean;
  /** Tirage du prochain tour (adversaire connu à l'avance). */
  draw?: { opponentId: string; home: boolean; week: number } | null;
  /** Coupe d'Europe moderne : phase de groupes (6 journées) puis tours à élimination en aller-retour. */
  format?: 'groups';
  group?: EuropeGroup;
  /** Match aller du tour en cours (aller-retour). */
  firstLeg?: { opponentId: string; mine: number; theirs: number; home: boolean } | null;
  /** Adversaires déjà affrontés en élimination directe (jamais retirés au sort deux fois). */
  met?: string[];
}

/** Jeune du centre de formation (15–18 ans). */
export interface AcademyProspect extends MgmtPlayer {
  /** Saison d'arrivée au centre. */
  joined: number;
  /** GEN à l'arrivée (progression affichée). */
  startGen: number;
  /** Progression accumulée (un point de GEN à chaque unité). */
  xp: number;
}

export interface CoachAcademy {
  clubId: string;
  prospects: AcademyProspect[];
  /** Jeunes lancés en équipe première depuis ce centre. */
  graduates: number;
  /** Jeunes partis sans contrat pro. */
  lost: number;
}

export interface EuropeGroupRow {
  clubId: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}

export interface EuropeGroup {
  /** Le premier club est le tien. */
  clubs: string[];
  table: EuropeGroupRow[];
  fixtures: Array<{ md: number; home: string; away: string; hg: number | null; ag: number | null }>;
}

export interface MgmtMarketPlayer extends MgmtPlayer {
  fee: number;
  /** Club actuel du joueur (null : libre de tout contrat). */
  clubId?: string | null;
  /** Disponible uniquement en prêt (jusqu'à la fin de saison). */
  loan?: boolean;
  /** Rapport de ta cellule de recrutement (joueur déniché en mission). */
  report?: { grade: 'A' | 'B' | 'C'; note: string; region: ScoutRegion; year: number };
}

export type ScoutRegion = 'home' | 'top5' | 'bene' | 'exotic';
export type ScoutProfile = 'any' | 'young' | 'prime';
export interface ScoutMission {
  id: string;
  region: ScoutRegion;
  group: PositionGroup | 'any';
  profile: ScoutProfile;
  weeksLeft: number;
  total: number;
}

/** Offre d'un club pour un de tes joueurs. */
export interface TransferBid {
  id: string;
  playerId: string;
  clubId: string;
  fee: number;
  /** Semaine limite pour répondre. */
  until: number;
  /** Le joueur rêve de ce transfert (club plus huppé). */
  wantsMove: boolean;
  countered?: boolean;
}

/** Négociation en cours (indemnité puis contrat du joueur). */
export interface TransferNegotiation {
  playerId: string;
  stage: 'fee' | 'contract';
  /** Prix affiché par le club vendeur. */
  asking: number;
  /** Prix plancher (inconnu du joueur). */
  floor: number;
  patience: number;
  counter: number | null;
  fee: number;
  wageAsk: number;
  message: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface LoanOut {
  player: MgmtPlayer;
  clubId: string;
  /** Niveau du club d'accueil (temps de jeu et progression). */
  level: number;
  since: number;
}

export interface TransferNews {
  y: number;
  w: number;
  name: string;
  pos: Position;
  gen: number;
  from: string | null;
  to: string | null;
  fee: number;
  kind: 'transfer' | 'loan' | 'free' | 'return';
  /** Transfert de ton club. */
  mine?: boolean;
}

export interface MercatoState {
  bids: TransferBid[];
  negotiation: TransferNegotiation | null;
  loansOut: LoanOut[];
  news: TransferNews[];
  /** Plafond de la masse salariale hebdomadaire. */
  wageBudget: number;
  /** Joueurs dont le club a claqué la porte (jusqu'à la prochaine fenêtre). */
  brokenOff: string[];
  /** Joueurs placés sur la liste des transferts. */
  listed?: string[];
  /** Missions de la cellule de recrutement. */
  missions?: ScoutMission[];
}

export interface MgmtCoachHire {
  name: string;
  rating: number;
  weeklyWage: number;
}

export interface MgmtClub {
  clubId: string;
  /** Budget transferts. */
  budget: number;
  /** Trésorerie du club (mode président). */
  balance: number;
  squad: MgmtPlayer[];
  formation: string;
  mentality: Mentality;
  pressing: boolean;
  talk: TeamTalk;
  market: MgmtMarketPlayer[];
  boardConfidence: number;
  objectiveRank: number;
  /** Président : stade, billetterie, entraîneur. */
  stadiumCapacity: number;
  ticketPrice: number;
  fanMood: number;
  expansion: { seats: number; weeksLeft: number } | null;
  hiredCoach: MgmtCoachHire | null;
  coachCandidates: MgmtCoachHire[];
  purchasePrice: number;
  /** Force de l'effectif (président : l'entraîneur gère le terrain). */
  strength: number;
  /** Entraîneur : niveau des installations (1–5, défaut : celui du club) et chantier en cours. */
  trainingLevel?: number;
  youthLevel?: number;
  works?: { kind: 'training' | 'youth'; weeksLeft: number } | null;
}

export type BoardRequest = 'budget' | 'wages' | 'training' | 'youth' | 'contract';

export interface AgentProspect {
  id: string;
  name: string;
  age: number;
  position: Position;
  nationality: string;
  clubId: string;
  gen: number;
  potential: number;
  /** Niveau de scouting (0–3) : affine l'estimation du potentiel. */
  scouted: number;
  signingBonus: number;
}

export interface AgentClient {
  id: string;
  name: string;
  age: number;
  position: Position;
  nationality: string;
  clubId: string;
  gen: number;
  potential: number;
  weeklyWage: number;
  contractYears: number;
  happiness: number;
  /** Total des commissions générées par ce client. */
  earned: number;
  /** Agent 2.0 : ce qui compte le plus pour lui. */
  priority?: ClientPriority;
  /** Saison en cours : matchs, buts, passes, note moyenne. */
  apps?: number;
  goals?: number;
  assists?: number;
  rating?: number;
  injuredWeeks?: number;
  /** Sélections nationales (carrière). */
  caps?: number;
  endorsements?: AgentEndorsement[];
  /** Prêté par ce club (retour en fin de saison). */
  loanFrom?: string | null;
  /** Année de la dernière renégociation. */
  renegotiated?: number;
  /** Année de son dernier changement de club (un seul par saison). */
  movedYear?: number;
  awards?: string[];
  signedYear?: number;
}

export type AgentSkill = 'negotiation' | 'network' | 'scouting' | 'charisma';
export type AgentStaffRole = 'scout' | 'lawyer' | 'media' | 'mentor';
export type ClientPriority = 'money' | 'playtime' | 'prestige';
export type AgentObjectiveKind = 'earnings' | 'deals' | 'gem' | 'topclub' | 'caps' | 'happy';

export interface AgentEndorsement {
  brand: string;
  weekly: number;
  years: number;
}

export interface AgentObjective {
  kind: AgentObjectiveKind;
  label: string;
  target: number;
}

export interface AgencyLedger {
  transfers: number;
  renewals: number;
  endorsements: number;
  costs: number;
}

export interface AgencyPro {
  skills: Record<AgentSkill, number>;
  skillPoints: number;
  staff: Partial<Record<AgentStaffRole, number>>;
  /** Bureaux : 1 (chez toi) à 4 (siège international). */
  office: number;
  ledger: AgencyLedger;
  lastLedger: AgencyLedger | null;
  objectives: AgentObjective[];
  event: CoachEvent | null;
  awards: string[];
  report: string[];
  seasonDeals: number;
  /** Faits marquants de la saison (objectifs). */
  gemSigned: boolean;
  topClubDeal: boolean;
  seasonCaps: number;
  rival: string;
  history: Array<{ year: number; earnings: number; deals: number; clients: number; reputation: number }>;
}

export interface AgentOffer {
  id: string;
  clientId: string;
  clubId: string;
  fee: number;
  weeklyWage: number;
  years: number;
  /** Tentatives de surenchère déjà faites. */
  pushes: number;
  expiresWeek: number;
}

export interface AgencyState {
  name: string;
  reputation: number;
  clients: AgentClient[];
  prospects: AgentProspect[];
  offers: AgentOffer[];
  actionsLeft: number;
  earnings: number;
  deals: number;
  /** Agent 2.0 (créé à la volée pour les anciennes sauvegardes). */
  pro?: AgencyPro;
}

export interface AfterCareerLogEntry {
  year: number;
  week: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface AfterCareerSeason {
  year: number;
  label: string;
  detail: string;
}

export interface AfterCareerState {
  /** false : le joueur choisit (ou rechoisit) un mode depuis le bilan de légende. */
  active: boolean;
  mode: AfterCareerMode;
  year: number;
  week: number;
  /** Nombre de semaines de la saison en cours. */
  seasonWeeks: number;
  club: MgmtClub | null;
  league: MgmtLeague | null;
  cups: MgmtKnockout[];
  agency: AgencyState | null;
  /** Dernier match de ton club (résumé). */
  lastMatch: { opponent: string; home: boolean; score: string; scorers: string[]; competition: string } | null;
  log: AfterCareerLogEntry[];
  history: AfterCareerSeason[];
  trophies: string[];
  /** Offres d'emploi (mode entraîneur) en attente de réponse. */
  jobOffers: Array<{ clubId: string; leagueId: string; youth: boolean }>;
  unemployed: boolean;
  /** Formation UEFA suivie pendant la saison. */
  studying: boolean;
  seasonsManaged: number;
  /** Entraîneur 2.0 (créé à la volée pour les anciennes sauvegardes). */
  coach?: CoachProfile;
  /** Entraîneurs des autres clubs (persistant d'une saison et d'un championnat à l'autre). */
  rivals?: Record<string, RivalCoach>;
  /** Entraîneurs sans club (limogés) : ils retrouvent un banc tôt ou tard. */
  coachPool?: RivalCoach[];
  /** Marché des transferts de l'entraîneur. */
  /** Un club plus huppé du championnat te veut en cours de saison. */
  poachOffer?: { clubId: string; until: number } | null;
  /** Centre de formation du club entraîné. */
  academy?: CoachAcademy;
  mercato?: MercatoState;
  /** Vie privée branchée sur l'après-carrière (messagerie de joueur archivée). */
  lifeInit?: boolean;
  /** Président 2.0 (créé à la volée pour les anciennes sauvegardes). */
  owner?: OwnerProfile;
}

// ---------------------------------------------------------------------------
// Président 2.0
// ---------------------------------------------------------------------------

export type OwnerFacility = 'training' | 'academy' | 'medical' | 'scouting' | 'commercial';
export type OwnerSkill = 'negotiation' | 'marketing' | 'vision' | 'charisma';
export type SponsorSlot = 'shirt' | 'kit' | 'stadium';
export type LedgerKey = 'tv' | 'gate' | 'sponsors' | 'merch' | 'prizes' | 'sales' | 'wages' | 'coach' | 'facilities' | 'purchases' | 'loan' | 'other';
export type OwnerAmbition = 'title' | 'europe' | 'top_half' | 'survival';

export interface OwnerSponsor {
  slot: SponsorSlot;
  brand: string;
  weekly: number;
  years: number;
  /** Prime par trophée remporté. */
  bonus: number;
}

export interface OwnerSponsorOffer extends OwnerSponsor {
  id: string;
}

export interface OwnerCoach {
  name: string;
  age: number;
  rating: number;
  weeklyWage: number;
  philosophy: CoachPhilosophy;
  contractYears: number;
  /** Relation avec toi (0–100). */
  relation: number;
  /** Capacité à faire progresser les jeunes (0–5). */
  development: number;
  seasons: number;
}

export interface OwnerLoan {
  principal: number;
  weeklyRepayment: number;
  weeksLeft: number;
}

export type OwnerObjectiveKind = 'rank' | 'profit' | 'youth' | 'cup' | 'attendance' | 'facility';

export interface OwnerObjective {
  kind: OwnerObjectiveKind;
  label: string;
  target: number;
  /** Valeur de départ (infrastructures). */
  base?: number;
}

export interface OwnerProfile {
  /** Prestige de président dans le monde du football (0–100). */
  reputation: number;
  /** Cote de popularité auprès des supporters (0–100). */
  popularity: number;
  skills: Record<OwnerSkill, number>;
  skillPoints: number;
  facilities: Record<OwnerFacility, number>;
  building: { facility: OwnerFacility; weeksLeft: number } | null;
  sponsors: OwnerSponsor[];
  sponsorOffers: OwnerSponsorOffer[];
  coach: OwnerCoach | null;
  coachCandidates: OwnerCoach[];
  /** Ambition fixée à l'entraîneur pour la saison. */
  ambition: OwnerAmbition;
  ledger: Record<LedgerKey, number>;
  lastLedger: Record<LedgerKey, number> | null;
  /** Apports personnels de la saison (exclus du fair-play financier). */
  injected: number;
  ffpWarnings: number;
  /** Interdiction de recruter (en nombre de fenêtres de mercato). */
  transferBan: number;
  loan: OwnerLoan | null;
  objectives: OwnerObjective[];
  event: CoachEvent | null;
  /** Part du capital détenue (%). */
  share: number;
  listed: string[];
  stats: CoachStats;
  seasonStats: CoachStats;
  lastResults: Array<'W' | 'D' | 'L'>;
  awards: string[];
  report: string[];
  valueHistory: Array<{ year: number; value: number }>;
  seasonsOwned: number;
  /** Matchs à domicile joués et affluence cumulée (taux de remplissage). */
  homeGames: number;
  fillSum: number;
}

// ---------------------------------------------------------------------------
// Entraîneur 2.0 : profil, entraînement, staff, vestiaire, match en direct, sélection
// ---------------------------------------------------------------------------

export type CoachPhilosophy = 'possession' | 'counter' | 'gegenpress' | 'lowblock' | 'youth';
export type CoachSkill = 'tactics' | 'motivation' | 'development' | 'management' | 'scouting';
export type TrainingFocus = 'balanced' | 'physical' | 'tactical' | 'technical' | 'recovery' | 'youth';
export type TrainingIntensity = 'light' | 'normal' | 'hard';
export type StaffRole = 'assistant' | 'fitness' | 'youth' | 'scout' | 'analyst';
export type HalftimeChoice = 'keep' | 'push' | 'protect' | 'rally' | 'calm';

export interface CoachStats {
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
}

export type CoachObjectiveKind = 'cup' | 'youth' | 'goals' | 'conceded' | 'unbeaten_home';

export interface CoachObjective {
  kind: CoachObjectiveKind;
  label: string;
  target: number;
  /** Indice de la coupe visée (kind = cup). */
  cupIndex?: number;
}

export interface CoachEventOption {
  id: string;
  label: string;
  hint: string;
}

export interface CoachEvent {
  uid: string;
  kind: string;
  title: string;
  text: string;
  playerId?: string;
  clubId?: string;
  amount?: number;
  nation?: string;
  options: CoachEventOption[];
}

export interface CoachLiveEvent {
  minute: number;
  side: 'me' | 'opp';
  kind: 'goal' | 'chance' | 'save' | 'yellow' | 'red' | 'injury' | 'sub' | 'pen' | 'info';
  text: string;
  /** Joueur concerné (buteur, carton, blessé, entrant) de ton équipe. */
  playerId?: string;
  /** Passeur décisif (but de ton équipe). */
  assistId?: string;
  /** Joueur sortant (remplacement). */
  outId?: string;
  /** Position du ballon sur le terrain 2D (x : 0 = ton but → 1 = but adverse ; y : 0–1). */
  x?: number;
  y?: number;
  /** Tir au but réussi (kind = pen). */
  scored?: boolean;
  /** Fait de jeu discret (tir anodin) : compté dans les statistiques, absent du direct. */
  quiet?: boolean;
}

export type CoachMatchKind = 'league' | 'cup' | 'europe';

/** Résultat d'un match joué en direct, consommé par la simulation de la semaine. */
export interface CoachPlayedMatch {
  kind: CoachMatchKind;
  cupIndex?: number;
  opponentId: string;
  home: boolean;
  myGoals: number;
  oppGoals: number;
  /** Tirs au but (coupes) : vainqueur de la séance. */
  pensWon?: boolean;
  pensScore?: string;
  scorerIds: string[];
  assistIds: string[];
  /** Tous les joueurs entrés sur le terrain. */
  playedIds: string[];
  ratings: Record<string, number>;
  /** Blessures subies pendant le match (semaines). */
  injuries: Record<string, number>;
}

export interface CoachLiveMatch {
  /** half : 1re mi-temps en cours ; second : 2e mi-temps en cours ; full : terminé. */
  phase: 'half' | 'second' | 'full';
  /** Entraîneur adverse et effet de son style [ses buts, tes buts]. */
  /** Score du match aller (retour d'un tour en aller-retour) : [toi, adversaire]. */
  firstLeg?: [number, number];
  oppCoach?: string;
  oppMult?: [number, number];
  kind?: CoachMatchKind;
  cupIndex?: number;
  /** Tour / journée (affichage). */
  round?: string;
  competition: string;
  opponentId: string;
  home: boolean;
  myStrength: number;
  oppStrength: number;
  myGoals: number;
  oppGoals: number;
  /** Identifiants des buteurs de ton équipe (dans l'ordre). */
  scorerIds: string[];
  events: CoachLiveEvent[];
  possession: number;
  shots: [number, number];
  halftime: HalftimeChoice | null;
  /** Homme du match (fin de rencontre). */
  motm: string | null;
  /** Entraîneur 2.0+ : réglages en cours de match. */
  mentality?: Mentality;
  pressing?: boolean;
  /** Onze de départ et joueurs sur le terrain (identifiants). */
  startXI?: string[];
  onPitch?: string[];
  subs?: Array<{ minute: number; outId: string; inId: string }>;
  /** Exclus (ton équipe) et cartons rouges [toi, adversaire]. */
  sentOff?: string[];
  oppReds?: number;
  /** Blessés pendant le match (encore sur le terrain s'ils n'ont pas été remplacés). */
  injured?: Record<string, number>;
  /** Minute jusqu'à laquelle le match a été regardé (reprise après fermeture). */
  clock?: number;
  /** Notes des joueurs (fin de match). */
  ratings?: Record<string, number>;
  /** Séance de tirs au but (coupes). */
  pens?: { me: number; opp: number; won: boolean } | null;
  /** Multiplicateurs de la causerie de mi-temps [toi, adversaire]. */
  boost?: [number, number];
}

/** Bilan de la dernière semaine (fenêtre « Bilan de la semaine »). */
export interface CoachWeekSummary {
  year: number;
  week: number;
  matches: Array<{ competition: string; opponentId: string; home: boolean; myGoals: number; oppGoals: number; pens?: string; scorers: string[]; live: boolean }>;
  notes: Array<{ text: string; tone: 'good' | 'bad' | 'neutral' }>;
  /** Fin de saison incluse dans cette avance. */
  seasonEnd?: boolean;
}

export interface CoachClubSpell {
  clubId: string;
  youth: boolean;
  from: number;
  to: number | null;
  matches: number;
  wins: number;
  trophies: number;
}

export interface NationalTeamJob {
  nation: string;
  since: number;
  matches: number;
  wins: number;
  tournaments: string[];
}

export type CoachCompKind = 'league' | 'cup' | 'europe';

/** Un match dans le carnet de l'entraîneur (clés courtes : la sauvegarde reste légère). */
export interface CoachMatchLog {
  y: number;
  w: number;
  c: CoachCompKind;
  /** Compétition (« Pro League — J3 », « Coupe de Belgique »). */
  n: string;
  club: string;
  opp: string;
  h: boolean;
  gf: number;
  ga: number;
  /** Tirs au but : score et vainqueur. */
  p?: string;
  pw?: boolean;
  live?: boolean;
  /** Homme du match (nom). */
  motm?: string;
  /** Entraîneur adverse. */
  oc?: string;
}

export interface CoachH2H {
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
}

/** Bilan d'un joueur sous tes ordres (tous clubs confondus). */
export interface CoachPlayerRecord {
  name: string;
  pos: Position;
  club: string;
  apps: number;
  goals: number;
  assists: number;
  rSum: number;
  rN: number;
  motm: number;
  from: number;
  to: number;
  homegrown?: boolean;
}

export interface CoachSeasonRecord {
  year: number;
  club: string;
  league: string;
  tier: number;
  youth: boolean;
  rank: number;
  teams: number;
  /** Points de championnat. */
  pts: number;
  objectiveRank: number;
  st: CoachStats;
  cups: string[];
  trophies: string[];
  scorer?: { name: string; goals: number };
  objectives?: [number, number];
  rep: number;
  /** Classement après chaque journée. */
  ranks: number[];
  /** Saison interrompue (limogeage, départ, démission). */
  left?: string;
}

export interface CoachStreaks {
  win: number;
  unbeaten: number;
  loss: number;
  clean: number;
  winless: number;
}

export interface CoachLedger {
  /** Saison où le carnet a commencé (les anciennes sauvegardes n'ont pas le détail d'avant). */
  since: number;
  log: CoachMatchLog[];
  byComp: Record<CoachCompKind, CoachStats>;
  home: CoachStats;
  away: CoachStats;
  cleanSheets: number;
  failedToScore: number;
  shootouts: [number, number];
  liveMatches: number;
  cur: CoachStreaks;
  best: CoachStreaks;
  bestWin?: CoachMatchLog;
  worstLoss?: CoachMatchLog;
  mostGoals?: CoachMatchLog;
  h2h: Record<string, CoachH2H>;
  /** Duels contre chaque entraîneur adverse (par nom). */
  duels?: Record<string, CoachH2H & { club: string }>;
  players: Record<string, CoachPlayerRecord>;
  seasons: CoachSeasonRecord[];
  /** Saison en cours : classement et points après chaque journée. */
  trail: { year: number; ranks: number[]; pts: number[] };
  transfers: { in: number; out: number; spent: number; earned: number; topBuy?: { name: string; fee: number; year: number }; topSale?: { name: string; fee: number; year: number } };
  sacked: number;
  /** Jeunes formés au club lancés en match. */
  debuts: number;
}

/** Entraîneur d'un club adverse (monde vivant : forme, réputation, limogeages). */
export interface RivalCoach {
  name: string;
  nation: string;
  age: number;
  /** Qualité (1–10) : force ajoutée à son équipe. */
  rating: number;
  /** Style de jeu (philosophie) ou pragmatique. */
  style: CoachPhilosophy | 'pragmatic';
  /** Saison d'arrivée au club. */
  since: number;
  matches: number;
  wins: number;
  /** Clubs entraînés auparavant (marché des entraîneurs). */
  clubs?: string[];
}

export type CoachDifficulty = 'easy' | 'normal' | 'hard';

export type PressTone = 'confident' | 'humble' | 'mind' | 'neutral';

/** Conférence de presse d'avant-match (gros matchs). */
export interface CoachPress {
  year: number;
  week: number;
  kind: CoachMatchKind;
  opponentId: string;
  tone: PressTone;
  /** Effet sur la force de l'adversaire pour ce match (négatif : avantage pour toi). */
  oppMod: number;
  /** Pique réussie (ton « mind ») ? */
  landed?: boolean;
  text: string;
}

export interface CoachProfile {
  /** Conférence de presse de la semaine (gros match). */
  press?: CoachPress | null;
  philosophy: CoachPhilosophy | null;
  /** Réputation d'entraîneur (0–100) : offres, salaire, sélection. */
  reputation: number;
  skills: Record<CoachSkill, number>;
  skillPoints: number;
  stats: CoachStats;
  seasonStats: CoachStats;
  awards: string[];
  /** Contrat avec le club actuel. */
  contractYears: number;
  wageMult: number;
  training: { focus: TrainingFocus; intensity: TrainingIntensity };
  /** Cohésion du groupe (0–100). */
  cohesion: number;
  staff: Partial<Record<StaffRole, number>>;
  objectives: CoachObjective[];
  event: CoachEvent | null;
  live: CoachLiveMatch | null;
  captainId: string | null;
  autoRotate: boolean;
  /** Bonus/malus ponctuel appliqué au prochain match (conférence de presse, piques…). */
  nextMatchMod: number;
  promises: Array<{ playerId: string; until: number }>;
  national: NationalTeamJob | null;
  spells: CoachClubSpell[];
  /** Résumé de la dernière semaine d'entraînement. */
  report: string[];
  /** Série en cours (V = victoires, N = nuls, D = défaites) : 5 derniers matchs. */
  lastResults: Array<'W' | 'D' | 'L'>;
  homeUnbeaten: boolean;
  /** Jeune du centre en attente de décision (événement « pépite »). */
  pendingYouth?: MgmtPlayer;
  /** Journée limite d'une promesse de résultats faite au président. */
  boardPromise?: number;
  /** Matchs de la semaine déjà joués en direct (consommés au passage de la semaine). */
  weekPlayed?: CoachPlayedMatch[];
  /** Résultats de la dernière semaine jouée. */
  lastWeek?: CoachWeekSummary | null;
  /** Carnet de statistiques complet (matchs, records, saisons, joueurs, adversaires). */
  ledger?: CoachLedger;
  /** Niveau de difficulté (force des entraîneurs adverses). */
  difficulty?: CoachDifficulty;
  /** Entretiens individuels de la semaine. */
  talks?: { year: number; week: number; used: number };
  /** Plans de progression individuels. */
  devPlans?: DevPlan[];
  /** Stage de présaison choisi. */
  camp?: { year: number; id: PreseasonCamp };
  /** Dernière demande à la direction (une toutes les 6 semaines). */
  boardAsk?: { year: number; week: number } | null;
  /** Bilan dans les derbies. */
  derbies?: { w: number; d: number; l: number };
  /** Distinctions : mois en cours, notes de la saison, palmarès interne. */
  month?: { ratings: Record<string, [number, number]>; points: number; games: number };
  seasonRatings?: Record<string, [number, number]>;
  monthAwards?: number;
  lastPlayerOfMonth?: { name: string; avg: number; year: number; week: number } | null;
  clubAwards?: Array<{ year: number; clubId: string; best: string; scorer: string; young?: string }>;
  /** Bilan de la dernière saison (affiché au début de la suivante). */
  review?: SeasonReview | null;
}

export interface SeasonReview {
  year: number;
  clubId: string;
  league: string;
  rank: number;
  teams: number;
  objectiveRank: number;
  points: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  trophies: string[];
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  verdict: string;
  best?: string;
  scorer?: string;
  young?: string;
  departures: string[];
  repDelta: number;
  seen?: boolean;
}

// ---------------------------------------------------------------------------
// Extension v3 : rival, mentorat, tactique, duo
// ---------------------------------------------------------------------------

export type TacticalRoleId = 'false9' | 'regista' | 'inverted_fullback' | 'inverted_winger';

export interface NemesisSeason {
  season: number;
  age: number;
  clubId: string;
  gen: number;
  goals: number;
  assists: number;
  matches: number;
  /** Classement au Ballon d'Or du rival (null si hors top 30). */
  ballonDorRank: number | null;
  /** Ton classement la même année. */
  myBallonDorRank: number | null;
  /** Tes buts la même saison (comparaison). */
  myGoals: number;
  myGen: number;
}

export interface NemesisMeeting {
  season: number;
  week: number;
  competition: string;
  /** Score de ton point de vue (« 2–1 »). */
  score: string;
  outcome: 'win' | 'draw' | 'loss';
  myGoals: number;
  hisGoals: number;
}

export interface NemesisQuote {
  season: number;
  week: number;
  by: 'me' | 'him';
  text: string;
}

export interface NemesisState {
  firstName: string;
  lastName: string;
  nationality: string;
  position: Position;
  clubId: string;
  age: number;
  gen: number;
  potential: number;
  /** Saison en cours. */
  season: { goals: number; assists: number; matches: number; ratingSum: number };
  /** Totaux en carrière (saisons terminées + saison en cours non incluse). */
  totals: { goals: number; assists: number; matches: number; trophies: number; ballonsDor: number };
  headToHead: { played: number; wins: number; draws: number; losses: number; myGoals: number; hisGoals: number; uclMeetings: number };
  meetings: NemesisMeeting[];
  history: NemesisSeason[];
  quotes: NemesisQuote[];
  retired: boolean;
}

export interface MenteeState {
  firstName: string;
  lastName: string;
  nationality: string;
  position: Position;
  age: number;
  gen: number;
  potential: number;
  clubId: string;
  sessions: number;
  /** PlayStyle (trait) hérité du mentor. */
  inheritedTrait: TraitId | null;
  /** A explosé au plus haut niveau (GEN ≥ 76). */
  exploded: boolean;
  startedSeason: number;
}

export interface DuoState {
  partnerName: string;
  partnerPosition: Position;
  kind: 'passeur' | 'défensif';
  /** Jauge d'alchimie (0–100). */
  chemistry: number;
  matchesTogether: number;
  clubId: string;
}

export type OfferKind = 'transfer' | 'loan' | 'extension';

export interface OfferTerms {
  weeklyWage: number;
  years: number;
  signingBonus: number;
  releaseClause: number | null;
  role: ContractRole;
  /** Primes de performance négociées (absentes des anciennes offres). */
  bonuses?: PerformanceBonuses;
}

export interface PerformanceBonuses {
  goal: number;
  assist: number;
  cleanSheet: number;
}

export interface TransferOffer {
  id: string;
  kind: OfferKind;
  clubId: string;
  /** Indemnité proposée au club actuel. */
  fee: number;
  terms: OfferTerms;
  /** Limites cachées du club (négociation). */
  limits: {
    maxWage: number;
    maxYears: number;
    minYears: number;
    maxBonus: number;
    minClause: number;
    bestRole: ContractRole;
    /** Multiplicateur maximal accepté sur les primes de performance par défaut. */
    maxPerf?: number;
  };
  /** Patience restante du club (0–100). */
  patience: number;
  /** Semaine absolue d'expiration. */
  expires: number;
  status: 'open' | 'agreed' | 'refused' | 'expired' | 'blocked';
  pitch: string;
  log: string[];
  rounds: number;
}

export interface TransferRecord {
  season: number;
  week: number;
  fromClubId: string;
  toClubId: string;
  fee: number;
  kind: OfferKind | 'return';
  age: number;
}

export interface NationalState {
  caps: number;
  goals: number;
  assists: number;
  /** Sélectionné pour la trêve en cours / le tournoi. */
  calledUp: boolean;
  /** Nombre de convocations chez les Espoirs. */
  youthCaps: number;
  /** Semaine absolue de la dernière convocation. */
  lastCallUp: number | null;
  tournaments: string[];
}

export interface EventOption {
  id: string;
  label: string;
  hint: string | null;
}

export interface PendingEvent {
  uid: string;
  eventId: string;
  title: string;
  body: string;
  from: string;
  options: EventOption[];
  context: Record<string, string>;
  /** Conférence de presse : affichage spécifique. */
  style: 'event' | 'press' | 'national' | 'mercato';
}

export interface ActiveSponsor {
  id: string;
  /** Semaine absolue de fin. */
  until: number;
  progress: number;
  /** Objectif atteint pour la saison en cours. */
  achieved: boolean;
}

export interface Assets {
  /** Logement acheté (plus de loyer). */
  ownedHousing: HousingId[];
  /** Placements : produit → montant investi. */
  investments: Record<string, number>;
}

export interface LegacyRecord {
  name: string;
  generation: number;
  position: Position;
  nationality: string;
  retiredAge: number;
  seasons: number;
  goals: number;
  assists: number;
  appearances: number;
  trophies: number;
  ballonsDor: number;
  peakGen: number;
  legendScore: number;
  title: string;
}

/**
 * Version du format de sauvegarde.
 * 1–2 : socle et monde simulé ; 3 : extension v2 (mercato, événements, héritage) ;
 * 4 : extension v3 « Dynastie » (tireurs, conditions de match…) ;
 * 5 : rival de génération, mentorat, rôles tactiques, chimie de duo ;
 * 6 : diplômes d'entraîneur et après-carrière jouable ;
 * 7 : vie privée, crises, académie, records, hommages et défis.
 */
export const SAVE_VERSION = 7;

// ---------------------------------------------------------------------------
// Monde simulé
// ---------------------------------------------------------------------------

export interface StandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** 5 derniers résultats (V/N/D), le plus récent en dernier. */
  form: string;
}

export interface StarPlayer {
  id: string;
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  position: Position;
  clubId: string;
  gen: number;
  goals: number;
  assists: number;
  matches: number;
  ratingSum: number;
}

/** Joueur clé simulé d'un club (classements de buteurs / passeurs). */
export interface ClubScorer {
  id: string;
  name: string;
  clubId: string;
  position: Position;
  gen: number;
  goals: number;
  assists: number;
  matches: number;
  ratingSum: number;
}

export interface WorldState {
  /** Ligue de chaque club pour la saison en cours. */
  membership: Record<string, string>;
  /** Classements triés de chaque ligue. */
  standings: Record<string, StandingRow[]>;
  /** Graine du calendrier de chaque ligue (calendrier recalculé à la demande). */
  leagueSeeds: Record<string, number>;
  /** Forme saisonnière de chaque club (−4 à +4 points de GEN). */
  clubForm: Record<string, number>;
  /** Champions de la saison précédente par ligue. */
  lastChampions: Record<string, string>;
  /** Clubs qualifiés en Ligue des Champions / Ligue Europa cette saison. */
  europe: { ucl: string[]; uel: string[] };
  /** Vainqueurs européens de la saison précédente. */
  lastEuropeWinners?: { ucl: string | null; uel: string | null };
  /** Meilleurs joueurs du monde (concurrents pour les trophées individuels). */
  stars: StarPlayer[];
  /** Joueurs clés de chaque club pour la saison en cours (classements individuels). */
  squadScorers?: { year: number; players: ClubScorer[] };
  /** Classements des phases de ligue européennes (36 clubs), saison en cours. */
  europeTables?: Partial<Record<'ucl' | 'uel', EuropeTable>>;
  /** Top 10 du dernier Ballon d'Or. */
  lastBallonDor?: Array<{ name: string; clubId: string; nationality: string; score: number; isPlayer: boolean }>;
}

export interface EuropeTable {
  /** Saison concernée (année de début). */
  year: number;
  /** Nombre de journées déjà jouées. */
  round: number;
  rows: StandingRow[];
}

export interface SaveFile {
  app: 'pro-career-sim';
  version: number;
  savedAt: string;
  career: Career;
}

export interface SlotSummary {
  slot: number;
  empty: boolean;
  playerName?: string;
  age?: number;
  position?: Position;
  gen?: number;
  clubId?: string;
  seasonLabel?: string;
  week?: number;
  savedAt?: string;
  sizeKb?: number;
  corrupted?: boolean;
}

// ---------------------------------------------------------------------------
// Création de personnage
// ---------------------------------------------------------------------------

export interface CreationInput {
  firstName: string;
  lastName: string;
  nationality: string;
  secondNationality: string | null;
  origin: Origin;
  position: Position;
  preferredFoot: PreferredFoot;
  clubId: string;
  seed: number;
  /** Défi optionnel (v3). */
  scenario?: ScenarioId | null;
  /** Ligue entre amis : graine du monde partagé. */
  worldSeed?: number;
}

export type TabId = 'home' | 'season' | 'market' | 'life' | 'profile';

// ---------------------------------------------------------------------------
// Événements narratifs (données déclaratives)
// ---------------------------------------------------------------------------

export type EventEffect =
  | { kind: 'gauge'; key: keyof VitalGauges; delta: number }
  | { kind: 'relation'; key: keyof Relations; delta: number }
  | { kind: 'money'; amount: number; label: string }
  /** Montant exprimé en semaines de salaire brut (positif ou négatif). */
  | { kind: 'wages'; weeks: number; label: string }
  | { kind: 'attribute'; key: AttributeKey; delta: number }
  | { kind: 'potential'; delta: number }
  | { kind: 'discipline'; delta: number }
  | { kind: 'injury'; maxSeverity: 'légère' | 'moyenne' | 'grave' }
  | { kind: 'flag'; key: string; value: number }
  | { kind: 'counter'; key: keyof CareerCounters; delta: number }
  | { kind: 'status'; delta: number }
  | { kind: 'rival'; delta: number }
  | { kind: 'schedule'; eventId: string; inWeeks: number }
  | { kind: 'trait'; id: TraitId }
  | { kind: 'captain' }
  /** Demande officielle de transfert (bras de fer avec le club). */
  | { kind: 'transferRequest' };

export interface EventOutcome {
  effects: EventEffect[];
  text: string;
}

export interface EventChoiceDef {
  id: string;
  label: string;
  hint?: string;
  /** Effets certains. */
  effects?: EventEffect[];
  text?: string;
  /** Issue aléatoire : probabilité de base, modulée par un attribut ou une jauge. */
  chance?: {
    base: number;
    stat?: AttributeKey | 'reputation' | 'discipline' | 'morale';
    success: EventOutcome;
    failure: EventOutcome;
  };
}

export interface EventCondition {
  minAge?: number;
  maxAge?: number;
  minRep?: number;
  maxRep?: number;
  minGen?: number;
  status?: SquadStatus[];
  injured?: boolean;
  seriousInjury?: boolean;
  flag?: string;
  noFlag?: string;
  minBalance?: number;
  weeks?: [number, number];
  hasRival?: boolean;
  captain?: boolean;
  trait?: TraitId;
  minMorale?: number;
  maxMorale?: number;
  maxRelation?: { key: keyof Relations; value: number };
  minRelation?: { key: keyof Relations; value: number };
  matchWeek?: boolean;
  nationalTeam?: boolean;
  /** Derby dans les 2 prochaines semaines. */
  derbySoon?: boolean;
  /** Le club dispute une coupe d'Europe. */
  europeSeason?: boolean;
  /** Dernier match officiel gagné / perdu. */
  lastResult?: 'win' | 'loss';
  /** Agent actuel. */
  agent?: AgentTier[];
}

export type EventCategory = 'vie privée' | 'vestiaire' | 'médias' | 'club' | 'santé' | 'carrière' | 'presse' | 'famille' | 'business';

export interface EventTemplate {
  id: string;
  category: EventCategory;
  title: string;
  from: string;
  /** Texte avec variables : {prenom}, {club}, {coach}, {president}, {rival}, {agent}, {derby}, {nation}. */
  body: string;
  /** Poids de tirage (0 = uniquement déclenché par un arc). */
  weight: number;
  /** Délai minimal (semaines) avant de revoir l'événement. */
  cooldown: number;
  once?: boolean;
  when?: EventCondition;
  style?: 'event' | 'press';
  choices: EventChoiceDef[];
}

export interface SponsorDef {
  id: string;
  brand: string;
  category: 'crampons' | 'boisson' | 'montres' | 'automobile' | 'jeux vidéo' | 'mode' | 'télécom' | 'banque';
  minReputation: number;
  weeklyPay: number;
  signingFee: number;
  seasons: number;
  objective: { kind: 'goals' | 'assists' | 'appearances' | 'rating' | 'reputation' | 'cleanSheets' | 'contributions'; target: number };
  bonus: number;
  description: string;
}

// ---------------------------------------------------------------------------
// Ligue entre amis (multijoueur au tour par tour synchronisé)
// ---------------------------------------------------------------------------

export interface LeagueMember {
  userId: string;
  /** Pseudo du joueur réel. */
  name: string;
  playerName: string;
  clubId: string | null;
  /** Dernière semaine (année × 100 + semaine) pour laquelle il a cliqué « Suivant ». */
  readyWeek: number;
  gen: number;
  /** Statistiques de la saison en cours (Ballon d'Or commun, classement des amis). */
  stats?: { goals: number; assists: number; matches: number; rating: number; position: Position; age: number; nationality: string };
}

/** Match de championnat d'un club humain, tel que joué sur son appareil. */
export interface LeagueMatchReport {
  leagueId: string;
  home: string;
  away: string;
  /** Club du joueur qui envoie le rapport. */
  clubId: string;
  /** Buts marqués par ce club. */
  goals: number;
  /** Dont buts du joueur lui-même. */
  mine: number;
  /** Buts encaissés (score de l'adversaire s'il est tenu par l'ordinateur). */
  conceded: number;
}

/** Match d'un club humain mis de côté en attendant le résultat de l'ami. */
export interface DeferredMatch {
  year?: number;
  week: number;
  leagueId: string;
  home: string;
  away: string;
  /** Si c'est mon club : mes buts (et ceux de mon joueur). */
  own?: { goals: number; mine: number; conceded: number };
}

export interface LeagueLink {
  id: string;
  code: string;
  name: string;
  worldSeed: number;
  /** Mon identifiant de compte. */
  userId: string;
  /** Dernier état connu des membres. */
  members: LeagueMember[];
  /** Semaine jusqu'à laquelle les résultats des amis sont intégrés. */
  syncedThrough: number;
  deferred: DeferredMatch[];
  /** Mes rapports pas encore envoyés, par semaine. */
  outbox: Record<string, LeagueMatchReport[]>;
}
