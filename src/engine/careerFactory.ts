import type { Career, ClubDef, Contract, CreationInput, InboxMessage, Origin, Player, SeasonStats } from '../store/types';
import { getAgent } from '../data/agents';
import { CLUBS, getClub, getDerbyRivals } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { findNation, getNation } from '../data/nations';
import { addTransaction } from './finance';
import { computeGen, generatePotential, generateStartingAttributes, ORIGIN_PROFILES } from './progression';
import { Rng } from './random';
import { computeSquadStatus, generatePersonName, generateRivals, SQUAD_STATUS_LABELS, STATUS_PLAYING_TIME, statusToContractRole } from './squad';
import { START_YEAR } from './time';
import { generateSeason } from './calendar';
import { createWorld, leagueClubIds } from './world';
import { autoPlan } from './weekEngine';
import { marketValue, referenceWeeklyWage, roundMoney } from './transferEngine';
import { createSetPieceState } from './setPieces';
import { createNemesis } from './nemesis';
import { createDuo, pickCoachSystem } from './tactics';
import { emptyPrivateLife } from './privateLife';
import { emptyCrises } from './crises';
import { emptyRecords } from './legacy';

/** Clubs proposés au départ selon l'origine (hors ligues exotiques). */
export function getStartingClubOptions(origin: Origin): ClubDef[] {
  return CLUBS.filter((club) => {
    const league = getLeague(club.leagueId);
    if (league.exotic) return false;
    switch (origin) {
      case 'academy':
        return league.tier <= 2 && club.facilities >= 3 && ['FRA', 'ENG', 'ESP', 'ITA', 'GER'].includes(league.countryCode);
      case 'amateur':
        return league.tier === 3 || (league.tier === 2 && club.prestige <= 38);
      case 'street':
        return (league.tier === 2 && club.prestige <= 50) || (league.tier === 1 && ['BEL', 'NED'].includes(league.countryCode) && club.prestige <= 50);
    }
  }).sort((a, b) => b.prestige - a.prestige);
}

export function emptySeasonStats(): SeasonStats {
  return {
    appearances: 0,
    starts: 0,
    minutes: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    yellowCards: 0,
    redCards: 0,
    ratingSum: 0,
    ratedMatches: 0,
    manOfTheMatch: 0,
  };
}

/** Aperçu rapide (sans créer la carrière) : attributs, GEN et potentiel tirés pour une graine donnée. */
export function previewPlayer(input: Pick<CreationInput, 'origin' | 'position' | 'seed'>): {
  attributes: Player['attributes'];
  gen: number;
  potential: number;
} {
  const rng = new Rng(input.seed);
  const attributes = generateStartingAttributes(input.origin, input.position, rng);
  const potential = generatePotential(input.origin, rng);
  return { attributes, gen: computeGen(attributes, input.position), potential };
}

export function createCareer(input: CreationInput): Career {
  const rng = new Rng(input.seed);
  const profile = ORIGIN_PROFILES[input.origin];
  const club = getClub(input.clubId);
  const league = getLeague(club.leagueId);
  const agent = getAgent('family');
  const nation = getNation(input.nationality);

  // Les deux premiers tirages doivent rester identiques à previewPlayer().
  const attributes = generateStartingAttributes(input.origin, input.position, rng);
  const potential = generatePotential(input.origin, rng);
  const gen = computeGen(attributes, input.position);

  const reputation = Math.min(100, profile.reputation + Math.round(club.prestige / 12));
  const rivals = generateRivals(club, input.position, rng);
  const relations = { ...profile.relations };
  const form = 60;

  const squadStatus = computeSquadStatus({
    gen,
    form,
    coachRelation: relations.coach,
    reputation,
    clubAvgGen: club.avgGen,
    rivals,
  });

  const player: Player = {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    nationality: input.nationality,
    secondNationality: input.secondNationality,
    nationalTeam: input.secondNationality ? null : input.nationality,
    origin: input.origin,
    position: input.position,
    secondaryPositions: [],
    secondaryProgress: {},
    preferredFoot: input.preferredFoot,
    age: profile.startAge,
    birthWeek: rng.int(1, 46),
    attributes,
    potential,
    traits: [...profile.startingTraits],
    gauges: { energy: 100, form, morale: 72, reputation },
    relations,
    discipline: profile.discipline,
    injury: null,
    squadStatus,
    isCaptain: false,
    suspension: 0,
  };

  const contractYears = input.origin === 'academy' ? 3 : 2;
  const weeklyWage = referenceWeeklyWage({ gen, age: player.age, club, wageBoost: agent.wageBoost });
  const signingBonus = roundMoney(weeklyWage * 4);
  const contract: Contract = {
    clubId: club.id,
    weeklyWage,
    startYear: START_YEAR,
    endYear: START_YEAR + contractYears,
    signingBonus,
    releaseClause: null,
    promisedRole: statusToContractRole(squadStatus),
    bonuses: {
      goal: Math.max(100, roundMoney(weeklyWage * 0.15)),
      assist: Math.max(50, roundMoney(weeklyWage * 0.08)),
      cleanSheet: Math.max(50, roundMoney(weeklyWage * 0.1)),
    },
    isLoan: false,
    parentClubId: null,
  };

  const id = rng.id('car');
  const fullName = `${player.firstName} ${player.lastName}`;
  const coach = generatePersonName(getLeague(club.leagueId).countryCode, rng);
  const president = generatePersonName(getLeague(club.leagueId).countryCode, rng);
  const firstRival = rivals[0];
  const derbies = getDerbyRivals(club.id);

  let msgCounter = 0;
  const msg = (partial: Omit<InboxMessage, 'id' | 'season' | 'week' | 'read'>): InboxMessage => ({
    id: `${id}-m${++msgCounter}`,
    season: START_YEAR,
    week: 1,
    read: false,
    ...partial,
  });

  const objectives =
    squadStatus === 'reserve'
      ? "Ton objectif cette saison : briller avec la réserve, gagner la confiance du staff et décrocher tes premières minutes en équipe première."
      : squadStatus === 'substitute'
        ? "Ton objectif : saisir chaque minute offerte pour bousculer la hiérarchie à ton poste."
        : squadStatus === 'rotation'
          ? "Ton objectif : t'imposer dans la rotation et viser une place de titulaire avant la trêve hivernale."
          : "Ton objectif : confirmer ton statut de titulaire et être décisif dès les premières journées.";

  const inbox: InboxMessage[] = [
    msg({
      from: `${president.firstName} ${president.lastName} (Président)`,
      category: 'club',
      subject: `Bienvenue à ${club.name} !`,
      body: `Cher ${player.firstName},\n\nC'est avec une grande fierté que nous t'accueillons au sein de ${club.name}. Tu as signé ton contrat jusqu'en juin ${contract.endYear} et nous croyons en ton potentiel.\n\n${objectives}\n\nLe club évolue en ${league.name} et compte sur ton engagement. Bonne saison !`,
    }),
    msg({
      from: `${coach.firstName} ${coach.lastName} (Entraîneur)`,
      category: 'coach',
      subject: 'Ta place dans le groupe',
      body: `Salut ${player.firstName}.\n\nPour l'instant, ton statut est : ${SQUAD_STATUS_LABELS[squadStatus]} (${STATUS_PLAYING_TIME[squadStatus].toLowerCase()}).${
        firstRival
          ? ` À ton poste, ${firstRival.firstName} ${firstRival.lastName} (${firstRival.age} ans, GEN ${firstRival.gen}) est devant dans la hiérarchie.`
          : ''
      }\n\nTravaille dur à l'entraînement, respecte le groupe et le terrain parlera pour toi.`,
    }),
    msg({
      from: `${agent.name} (${agent.title})`,
      category: 'agent',
      subject: "Je m'occupe de tes intérêts",
      body: `Mon grand,\n\nJe gère ton premier contrat : ${weeklyWage.toLocaleString('fr-FR')} € brut par semaine et une prime à la signature de ${signingBonus.toLocaleString('fr-FR')} €. Je ne prends que ${Math.round(agent.commission * 100)} % de commission.\n\nQuand ta réputation grandira, il faudra peut-être un agent avec un plus gros carnet d'adresses… mais on n'en est pas là !`,
    }),
  ];

  if (derbies.length > 0) {
    const derby = derbies[0];
    if (derby) {
      const rivalClub = getClub(derby.clubId);
      inbox.push(
        msg({
          from: 'Le Groupe des Supporters',
          category: 'club',
          subject: 'Un message des tribunes',
          body: `Bienvenue parmi nous ! Une seule chose à retenir : ici, on ne pardonne rien face à ${rivalClub.name}. ${derby.name}, c'est le match de l'année. Donne tout et tu seras l'un des nôtres.`,
        }),
      );
    }
  }

  if (input.secondNationality) {
    const second = findNation(input.secondNationality);
    if (second) {
      inbox.push(
        msg({
          from: 'Cellule de recrutement fédérale',
          category: 'sélection',
          subject: 'Double nationalité : deux fédérations te suivent',
          body: `Ta double nationalité ${nation.demonym.toLowerCase()} et ${second.demonym.toLowerCase()} n'est pas passée inaperçue. Les fédérations ${nation.flag} ${nation.name} et ${second.flag} ${second.name} suivent tes performances. Le jour où une convocation tombera, ton choix sera définitif.`,
        }),
      );
    }
  }

  const value = marketValue({ gen, age: player.age, yearsLeft: contractYears, leagueId: club.leagueId, reputation });
  inbox.push(
    msg({
      from: 'Destin de Légende',
      category: 'système',
      subject: 'Comment jouer',
      body: `Ta carrière commence à ${player.age} ans (GEN ${gen}, valeur estimée ${value.toLocaleString('fr-FR')} €).\n\n• La barre du haut affiche ton âge, la date, ton club, ton solde et tes jauges Énergie / Forme / Moral.\n• Chaque semaine, tu disposeras de 3 Points d'Action (entraînement, récupération, relations, vie privée).\n• La sauvegarde est automatique. Pense à exporter ta carrière (.json) depuis l'onglet Carrière pour la transférer sur un autre appareil.\n\nBonne chance, ${fullName} !`,
    }),
  );

  let finances = { balance: profile.savings, transactions: [], totalEarned: 0 } as Career['finances'];
  finances = addTransaction(finances, {
    season: START_YEAR,
    week: 1,
    label: `Prime à la signature — ${club.shortName}`,
    amount: signingBonus,
    category: 'prime',
  });

  const world = createWorld(input.worldSeed !== undefined ? new Rng(input.worldSeed >>> 0) : rng);
  const partial = { clubId: club.id, world } as Career;
  const season = generateSeason({
    clubId: club.id,
    leagueId: club.leagueId,
    leagueClubIds: leagueClubIds(partial, club.leagueId),
    leagueSeed: world.leagueSeeds[club.leagueId] ?? 1,
    rng,
    world,
  });

  const setPieces = createSetPieceState(club.id, rng);
  const nemesis = createNemesis({ player, clubId: club.id }, rng);
  const coachSystem = pickCoachSystem(club.id, rng);
  const duo = createDuo({ player, clubId: club.id }, rng);

  const career: Career = {
    id,
    createdAt: new Date().toISOString(),
    seed: input.seed,
    rngState: rng.state,
    player,
    contract,
    agent: agent.tier,
    clubId: club.id,
    rivals,
    clock: { year: START_YEAR, week: 1 },
    seasonStats: emptySeasonStats(),
    seasonGenStart: gen,
    seasonAttributesStart: { ...player.attributes },
    inbox,
    finances,
    lifestyle: { housing: 'studio', staff: [] },
    history: [],
    trophies: [],
    generation: 1,
    settings: { matchSpeed: 'x1', autoSave: true, confirmSimulation: true },
    season,
    plannedActions: [],
    counters: emptyCounters(),
    statusPressure: 0,
    lastCoachTalk: null,
    secondaryTarget: null,
    world,
    clubStaff: { coach: `${coach.firstName} ${coach.lastName}`, president: `${president.firstName} ${president.lastName}` },
    ...emptyExtendedState(),
    setPieces,
    nemesis,
    mentee: null,
    coachSystem,
    tacticalRoles: {},
    duo,
    diplomas: { level: 0, progress: 0 },
    afterCareer: null,
    privateLife: emptyPrivateLife(),
    crises: emptyCrises(),
    foundation: null,
    records: emptyRecords(),
    tributes: [],
    scenario: null,
  };
  career.plannedActions = autoPlan(career);
  return career;
}

/** Champs ajoutés par les phases 4 à 6 (mercato, sélection, événements, finances, héritage). */
export function emptyExtendedState(): Pick<
  Career,
  | 'offers'
  | 'parentContract'
  | 'standoff'
  | 'lastAgentChange'
  | 'national'
  | 'pendingEvents'
  | 'scheduledEvents'
  | 'flags'
  | 'eventLog'
  | 'sponsors'
  | 'assets'
  | 'legacy'
  | 'retired'
  | 'transfers'
> {
  return {
    offers: [],
    parentContract: null,
    standoff: null,
    lastAgentChange: null,
    national: { caps: 0, goals: 0, assists: 0, calledUp: false, youthCaps: 0, lastCallUp: null, tournaments: [] },
    pendingEvents: [],
    scheduledEvents: [],
    flags: {},
    eventLog: {},
    sponsors: [],
    assets: { ownedHousing: [], investments: {} },
    legacy: [],
    retired: false,
    transfers: [],
  };
}

export function emptyCounters(): Career['counters'] {
  return {
    nightOuts: 0,
    injuries: 0,
    seriousInjuries: 0,
    redCards: 0,
    setPieceGoals: 0,
    decisiveBigMatches: 0,
    bigMatchFailures: 0,
    transfersForMoney: 0,
    captainSeasons: 0,
  };
}
