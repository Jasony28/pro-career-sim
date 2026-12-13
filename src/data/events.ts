import type { AttributeKey, CareerCounters, EventChoiceDef, EventCondition, EventEffect, EventTemplate, Relations, TraitId, VitalGauges } from '../store/types';

// ============================================================================
// Catalogue des événements narratifs (données pures).
// Variables : {prenom}, {club}, {coach}, {president}, {rival}, {agent}, {derby}, {nation}.
// Les événements de poids 0 ne sont déclenchés que par un arc (effet « schedule »).
// ============================================================================

const g = (key: keyof VitalGauges, delta: number): EventEffect => ({ kind: 'gauge', key, delta });
const rel = (key: keyof Relations, delta: number): EventEffect => ({ kind: 'relation', key, delta });
const money = (amount: number, label: string): EventEffect => ({ kind: 'money', amount, label });
const wages = (weeks: number, label: string): EventEffect => ({ kind: 'wages', weeks, label });
const att = (key: AttributeKey, delta: number): EventEffect => ({ kind: 'attribute', key, delta });
const flag = (key: string, value = 1): EventEffect => ({ kind: 'flag', key, value });
const sched = (eventId: string, inWeeks: number): EventEffect => ({ kind: 'schedule', eventId, inWeeks });
const disc = (delta: number): EventEffect => ({ kind: 'discipline', delta });
const pot = (delta: number): EventEffect => ({ kind: 'potential', delta });
const status = (delta: number): EventEffect => ({ kind: 'status', delta });
const rival = (delta: number): EventEffect => ({ kind: 'rival', delta });
const injury = (maxSeverity: 'légère' | 'moyenne' | 'grave'): EventEffect => ({ kind: 'injury', maxSeverity });
const counter = (key: keyof CareerCounters, delta = 1): EventEffect => ({ kind: 'counter', key, delta });
const trait = (id: TraitId): EventEffect => ({ kind: 'trait', id });
const captain: EventEffect = { kind: 'captain' };

const choice = (id: string, label: string, hint: string, effects: EventEffect[], text: string): EventChoiceDef => ({ id, label, hint, effects, text });

/** Conférence de presse à 4 tons (humble, confiant, provocateur, langue de bois). */
function press(
  id: string,
  title: string,
  body: string,
  when: EventCondition | undefined,
  weight: number,
  tones: { humble: [EventEffect[], string]; confident: [EventEffect[], string]; provocative: [EventEffect[], string]; deflect: [EventEffect[], string] },
): EventTemplate {
  return {
    id,
    category: 'presse',
    title,
    from: 'Salle de presse',
    body,
    weight,
    cooldown: 8,
    when,
    style: 'press',
    choices: [
      choice('humble', 'Humble', 'Le collectif avant tout', tones.humble[0], tones.humble[1]),
      choice('confident', 'Confiant', 'Assumer ses ambitions', tones.confident[0], tones.confident[1]),
      choice('provocative', 'Provocateur', 'Faire le buzz… à tes risques', tones.provocative[0], tones.provocative[1]),
      choice('deflect', 'Langue de bois', 'Ne rien dire, ne rien risquer', tones.deflect[0], tones.deflect[1]),
    ],
  };
}

export const EVENTS: EventTemplate[] = [
  // ------------------------------------------------------------------------
  // Conférences de presse (12)
  // ------------------------------------------------------------------------
  press('press_after_win', 'Conférence d\'après-match', 'Les journalistes se pressent après la victoire. « {prenom}, que retenez-vous de ce succès ? »', { lastResult: 'win' }, 6, {
    humble: [[rel('dressingRoom', 3), rel('coach', 2), rel('media', 1)], 'Tu salues le travail du groupe. Le vestiaire apprécie.'],
    confident: [[rel('fans', 3), g('morale', 3), rel('media', 2)], '« On est là pour tout gagner. » Les supporters adorent.'],
    provocative: [[rel('fans', 5), rel('media', 4), rel('coach', -3), rel('dressingRoom', -2)], 'Ta pique envers l\'adversaire fait le tour des réseaux.'],
    deflect: [[rel('media', -2)], 'Réponses courtes et convenues. Les journalistes repartent frustrés.'],
  }),
  press('press_after_loss', 'Questions qui fâchent', 'Après la défaite, l\'ambiance est tendue en conférence. « La responsabilité est-elle collective ? »', { lastResult: 'loss' }, 6, {
    humble: [[rel('dressingRoom', 3), rel('coach', 2), g('morale', -1)], 'Tu assumes ta part. Le staff apprécie ton honnêteté.'],
    confident: [[g('morale', 2), rel('fans', 1)], '« On se relèvera dès le prochain match. » Message reçu.'],
    provocative: [[rel('coach', -5), rel('dressingRoom', -4), rel('media', 3), status(-1)], 'Tu critiques ouvertement les choix tactiques. Gros malaise au club.'],
    deflect: [[rel('media', -1)], 'Tu esquives. Personne n\'est vraiment satisfait.'],
  }),
  press('press_derby', 'Semaine de derby', 'Le {derby} approche. Les micros se tendent : « Un message pour vos rivaux ? »', { derbySoon: true }, 10, {
    humble: [[rel('coach', 2), rel('fans', -1)], 'Respect pour l\'adversaire. Les ultras auraient aimé plus de feu.'],
    confident: [[rel('fans', 4), g('morale', 2)], '« Ce match, on va le gagner. » Le stade sera bouillant.'],
    provocative: [[rel('fans', 7), rel('media', 3), rel('coach', -2), flag('derby_provocation')], 'Ta déclaration incendiaire fait la une. Tu as intérêt à briller…'],
    deflect: [[rel('fans', -2)], 'Un match comme un autre ? Les supporters n\'ont pas aimé.'],
  }),
  press('press_status', 'Ton temps de jeu en question', '« {prenom}, vous jouez peu ces temps-ci. Êtes-vous frustré ? »', { status: ['reserve', 'substitute'] }, 5, {
    humble: [[rel('coach', 4), g('morale', -1)], '« Je dois travailler encore plus. » Le coach apprécie.'],
    confident: [[rel('media', 2), g('morale', 2), status(1)], '« Je suis prêt quand on aura besoin de moi. » Une pression saine.'],
    provocative: [[rel('coach', -7), rel('media', 4), status(-1), flag('public_complaint')], 'Tu réclames publiquement plus de temps de jeu. Le coach est furieux.'],
    deflect: [[], 'Tu restes évasif. Sujet clos… pour l\'instant.'],
  }),
  press('press_transfer_rumors', 'Rumeurs de transfert', 'Ton nom circule dans plusieurs clubs. « Serez-vous encore à {club} la semaine prochaine ? »', { weeks: [1, 8] }, 4, {
    humble: [[rel('fans', 3), rel('coach', 1)], '« Je suis concentré sur {club}. » Les supporters respirent.'],
    confident: [[rel('media', 2), g('reputation', 1)], '« Mon agent gère, moi je joue. » Les rumeurs redoublent.'],
    provocative: [[rel('fans', -6), rel('media', 4), g('reputation', 2), flag('transfer_tease')], '« Je rêve d\'un club plus ambitieux. » Le président n\'a pas apprécié.'],
    deflect: [[rel('media', -1)], '« Pas de commentaire. » Les spéculations continuent.'],
  }),
  press('press_winter_rumors', 'Mercato d\'hiver', 'Le mercato d\'hiver bat son plein. « Un départ cet hiver est-il envisageable ? »', { weeks: [24, 28] }, 4, {
    humble: [[rel('fans', 3)], 'Tu affiches ton attachement au club.'],
    confident: [[rel('media', 2)], 'Tu laisses la porte entrouverte avec assurance.'],
    provocative: [[rel('fans', -5), rel('media', 4), g('reputation', 1)], 'Tu laisses entendre que ton avenir est ailleurs.'],
    deflect: [[], 'Réponse diplomatique, rien à signaler.'],
  }),
  press('press_national', 'Conférence de la sélection', 'Au rassemblement de {nation}, la presse nationale t\'interroge sur ton rôle.', { nationalTeam: true }, 4, {
    humble: [[rel('media', 2), rel('dressingRoom', 1)], 'Tu te dis honoré de porter ce maillot.'],
    confident: [[g('reputation', 1), rel('fans', 2)], '« Je veux être un cadre de cette équipe. »'],
    provocative: [[rel('media', 4), rel('fans', 2), flag('national_coach_annoyed')], 'Tu critiques le système du sélectionneur. Polémique nationale.'],
    deflect: [[], 'Discours convenu, rien à signaler.'],
  }),
  press('press_captaincy', 'Le capitaine s\'exprime', 'En tant que capitaine, on attend tes mots sur la dynamique du groupe.', { captain: true }, 4, {
    humble: [[rel('dressingRoom', 4), rel('coach', 2)], 'Un discours rassembleur. Le vestiaire est derrière toi.'],
    confident: [[rel('dressingRoom', 2), rel('fans', 2), g('morale', 2)], 'Tu fixes un objectif ambitieux pour la saison.'],
    provocative: [[rel('dressingRoom', -4), rel('media', 3)], 'Tu pointes du doigt certains coéquipiers. Ambiance glaciale.'],
    deflect: [[rel('dressingRoom', -1)], 'Un capitaine trop discret ? Certains s\'interrogent.'],
  }),
  press('press_coach_criticism', 'Tension avec le coach ?', '« Vos relations avec {coach} semblent compliquées. Info ou intox ? »', { maxRelation: { key: 'coach', value: 40 } }, 5, {
    humble: [[rel('coach', 6)], 'Tu affiches ton respect pour le coach. Un premier pas.'],
    confident: [[rel('coach', 1), rel('media', 1)], '« Tout va bien, on se parle. » Pas sûr que tout le monde y croie.'],
    provocative: [[rel('coach', -8), rel('media', 5), status(-1)], 'Tu confirmes la brouille. La rupture est consommée.'],
    deflect: [[], 'Tu ne réponds pas. Le doute plane.'],
  }),
  press('press_young_talent', 'Le nouveau prodige ?', 'Les médias te présentent comme le grand espoir du pays. Comment gères-tu la pression ?', { maxAge: 20, minRep: 20 }, 4, {
    humble: [[rel('coach', 2), rel('dressingRoom', 2)], '« Je n\'ai encore rien prouvé. » La bonne attitude.'],
    confident: [[g('reputation', 2), rel('media', 2), g('morale', 2)], 'Tu assumes ton statut de futur crack.'],
    provocative: [[g('reputation', 3), rel('media', 3), rel('dressingRoom', -3), disc(-2)], '« Je serai Ballon d\'Or. » Les anciens lèvent les yeux au ciel.'],
    deflect: [[], 'Tu restes discret. Les médias passent à autre chose.'],
  }),
  press('press_star', 'Superstar sous les projecteurs', 'Ta notoriété explose. Une émission prime time t\'invite pour parler de ton héritage.', { minRep: 55 }, 3, {
    humble: [[rel('media', 2), rel('fans', 2)], 'Tu parles de tes débuts avec émotion.'],
    confident: [[g('reputation', 2), rel('media', 2)], 'Tu évoques sans détour les trophées que tu vises.'],
    provocative: [[g('reputation', 3), rel('media', 4), rel('fans', -2)], 'Tes propos sur les arbitres font scandale.'],
    deflect: [[rel('media', -2)], 'Interview creuse. Les audiences sont décevantes.'],
  }),
  press('press_europe', 'Nuit européenne', 'Veille de match européen : la presse internationale découvre ton profil.', { europeSeason: true }, 3, {
    humble: [[rel('media', 2)], 'Tu salues la qualité de l\'adversaire.'],
    confident: [[g('reputation', 1), g('morale', 2)], '« On peut battre n\'importe qui. »'],
    provocative: [[rel('media', 4), rel('fans', 3), rel('coach', -2)], 'Ta déclaration fait le tour de l\'Europe.'],
    deflect: [[], 'Un discours très classique.'],
  }),

  // ------------------------------------------------------------------------
  // Vie privée & famille (14)
  // ------------------------------------------------------------------------
  {
    id: 'family_dinner',
    category: 'famille',
    title: 'Repas de famille',
    from: 'Maman',
    body: 'Ta mère organise un grand repas de famille dimanche. Mais tu avais prévu une séance de récupération.',
    weight: 4,
    cooldown: 20,
    choices: [
      choice('go', 'Y aller', 'Moral en hausse, un peu de fatigue', [g('morale', 6), g('energy', -5)], 'Une journée qui fait du bien au cœur.'),
      choice('skip', 'Rester concentré', 'Récupération, mais la famille est déçue', [g('energy', 5), g('morale', -3)], 'Tu récupères, mais l\'appel de ta mère est un peu froid.'),
    ],
  },
  {
    id: 'family_money_request',
    category: 'famille',
    title: 'Un cousin a un projet',
    from: 'Ton cousin',
    body: 'Ton cousin veut ouvrir un restaurant et te demande de l\'aider à hauteur de 10 semaines de salaire.',
    weight: 3,
    cooldown: 40,
    when: { minBalance: 20_000 },
    choices: [
      choice('invest', 'L\'aider', 'Un investissement… familial', [wages(-10, 'Aide au restaurant du cousin'), g('morale', 3), sched('family_business_result', 12)], 'Ton cousin te remercie chaleureusement.'),
      choice('refuse', 'Refuser poliment', 'Tension familiale', [g('morale', -3)], 'Il dit comprendre… mais le ton a changé.'),
    ],
  },
  {
    id: 'family_business_result',
    category: 'famille',
    title: 'Des nouvelles du restaurant',
    from: 'Ton cousin',
    body: 'Trois mois après l\'ouverture, ton cousin t\'appelle pour faire le point sur le restaurant.',
    weight: 0,
    cooldown: 0,
    choices: [
      {
        id: 'listen',
        label: 'Écouter les nouvelles',
        chance: {
          base: 0.5,
          success: { effects: [wages(14, 'Bénéfices du restaurant'), g('morale', 5)], text: 'Le restaurant cartonne ! Ton cousin te reverse une belle part des bénéfices.' },
          failure: { effects: [g('morale', -4)], text: 'Le restaurant a fermé. L\'argent est perdu, mais vous restez proches.' },
        },
      },
    ],
  },
  {
    id: 'sibling_dream',
    category: 'famille',
    title: 'Ton petit frère veut devenir pro',
    from: 'Ton petit frère',
    body: 'Ton petit frère rêve de suivre tes traces. Il te demande de l\'entraîner pendant ton jour de repos.',
    weight: 3,
    cooldown: 40,
    choices: [
      choice('train', 'L\'entraîner', 'Moins de repos, beaucoup de bonheur', [g('energy', -6), g('morale', 7), att('vision', 0.3)], 'Expliquer le jeu t\'aide aussi à mieux le lire.'),
      choice('academy', 'Lui payer un stage', 'Coûte 3 semaines de salaire', [wages(-3, 'Stage de football du petit frère'), g('morale', 4)], 'Il part en stage avec des étoiles plein les yeux.'),
      choice('later', 'Une autre fois', 'Il sera déçu', [g('morale', -2)], 'Il baisse les yeux. « D\'accord… »'),
    ],
  },
  {
    id: 'relationship_meet',
    category: 'vie privée',
    title: 'Une rencontre',
    from: 'Vie privée',
    body: 'Lors d\'un événement caritatif, tu rencontres quelqu\'un qui te plaît vraiment. Vous échangez vos numéros.',
    // Remplacé par la vie privée détaillée (engine/privateLife.ts) : conservé pour les sauvegardes en cours d'arc.
    weight: 0,
    cooldown: 60,
    once: true,
    when: { minAge: 19, noFlag: 'in_relationship' },
    choices: [
      choice('date', 'Proposer un dîner', 'Une histoire commence', [g('morale', 6), flag('in_relationship'), sched('relationship_public', 8)], 'Le dîner se passe merveilleusement bien.'),
      choice('focus', 'Rester focus sur le foot', 'Pas le moment', [g('morale', -1)], 'Tu laisses filer… peut-être un regret.'),
    ],
  },
  {
    id: 'relationship_public',
    category: 'vie privée',
    title: 'Paparazzi',
    from: 'Presse people',
    body: 'Des photos de toi et ta compagne font la une des magazines people. Comment réagir ?',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('official', 'Officialiser', 'Les médias adorent', [rel('media', 4), g('reputation', 1), g('morale', 3), sched('relationship_next', 20)], 'Vous posez ensemble sur le tapis rouge. Le couple fait sensation.'),
      choice('private', 'Protéger votre vie privée', 'Discrétion', [rel('media', -2), g('morale', 2), sched('relationship_next', 20)], 'Ton avocat obtient le retrait des photos.'),
    ],
  },
  {
    id: 'relationship_next',
    category: 'vie privée',
    title: 'Un tournant',
    from: 'Vie privée',
    body: 'Votre relation dure depuis plusieurs mois. Ta compagne aimerait construire quelque chose de solide, mais ton rythme de vie est épuisant.',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('propose', 'Demander sa main', 'Engagement total', [g('morale', 10), money(-25_000, 'Bague de fiançailles'), flag('engaged')], 'Elle dit oui ! Une immense joie.'),
      choice('time', 'Passer plus de temps ensemble', 'Moins de soirées, plus de stabilité', [g('morale', 5), disc(3)], 'Vous trouvez un équilibre apaisant.'),
      choice('break', 'Faire une pause', 'Rupture', [g('morale', -10), flag('in_relationship', 0)], 'La séparation est douloureuse.'),
    ],
  },
  {
    id: 'friend_shady',
    category: 'vie privée',
    title: 'Un ami d\'enfance douteux',
    from: 'Un ami du quartier',
    body: 'Un ami d\'enfance te demande de lui prêter ta voiture de luxe « pour un rendez-vous important ». Il a mauvaise réputation.',
    weight: 3,
    cooldown: 40,
    choices: [
      {
        id: 'lend',
        label: 'Lui prêter',
        hint: 'Fidélité… risquée',
        chance: {
          base: 0.5,
          success: { effects: [g('morale', 2)], text: 'Il te rend la voiture intacte et te remercie. Fausse alerte.' },
          failure: { effects: [rel('media', -6), g('reputation', -2), rel('coach', -2)], text: 'Ta voiture est flashée lors d\'un rodéo urbain. Les médias s\'en emparent.' },
        },
      },
      choice('refuse', 'Refuser', 'Il le prend mal', [g('morale', -2), disc(2)], 'Il t\'accuse d\'avoir « oublié d\'où tu viens ».'),
    ],
  },
  {
    id: 'birthday_party',
    category: 'vie privée',
    title: 'Fête d\'anniversaire',
    from: 'Ton entourage',
    body: 'Tes amis veulent organiser une grosse fête pour ton anniversaire, en pleine semaine de match.',
    weight: 3,
    cooldown: 46,
    choices: [
      choice('big', 'Grosse fête', 'Énergie en baisse, moral au top', [g('morale', 8), g('energy', -15), disc(-3), counter('nightOuts')], 'Une soirée mémorable… et des cernes le lendemain.'),
      choice('small', 'Dîner intime', 'Le juste milieu', [g('morale', 4)], 'Un moment simple et précieux.'),
      choice('none', 'Pas de fête', 'Le pro avant tout', [rel('coach', 1), g('morale', -1)], 'Tu te couches tôt. Le coach apprécie.'),
    ],
  },
  {
    id: 'school_exams',
    category: 'vie privée',
    title: 'Le bac approche',
    from: 'Ton lycée',
    body: 'Tes examens arrivent. Tes parents insistent pour que tu les passes sérieusement en parallèle du foot.',
    weight: 4,
    cooldown: 46,
    once: true,
    when: { maxAge: 19 },
    choices: [
      choice('study', 'Réviser sérieusement', 'Fatigue, mais sécurité pour l\'avenir', [g('energy', -10), g('morale', 3), att('composure', 0.5), flag('diploma')], 'Diplôme en poche ! Tes parents sont fiers.'),
      choice('football', 'Tout miser sur le foot', 'Tes parents sont inquiets', [att('consistency', 0.4), g('morale', -2)], 'Tu te concentres à 100 % sur le terrain.'),
    ],
  },
  {
    id: 'car_temptation',
    category: 'vie privée',
    title: 'La voiture de tes rêves',
    from: 'Concession de luxe',
    body: 'Le concessionnaire te propose la supercar dont tu rêves depuis gamin. 180 000 €.',
    weight: 3,
    cooldown: 46,
    when: { minBalance: 250_000 },
    choices: [
      choice('buy', 'L\'acheter', 'Plaisir immédiat', [money(-180_000, 'Achat d\'une supercar'), g('morale', 6), rel('media', 1)], 'Le moteur rugit. Tu souris jusqu\'aux oreilles.'),
      choice('save', 'Rester raisonnable', 'Ton conseiller financier approuve', [g('morale', -1)], 'Ton conseiller te félicite pour ta sagesse.'),
    ],
  },
  {
    id: 'holiday_choice',
    category: 'vie privée',
    title: 'Vacances d\'été',
    from: 'Vie privée',
    body: 'La saison est terminée. Comment passes-tu tes vacances ?',
    weight: 8,
    cooldown: 40,
    when: { weeks: [45, 46] },
    choices: [
      choice('beach', 'Plage et farniente', 'Repos total', [g('energy', 15), g('morale', 6), att('stamina', -0.5)], 'Tu reviens bronzé et reposé… avec deux kilos en plus.'),
      choice('training', 'Stage de préparation privé', 'Coûte 4 semaines de salaire', [wages(-4, 'Stage de préparation estival'), att('stamina', 1), att('pace', 0.5), g('morale', 1)], 'Tu attaques la pré-saison en pleine forme.'),
      choice('family', 'Retour au pays', 'Ressourcement', [g('morale', 8), rel('fans', 2)], 'Tu retrouves les tiens et le terrain de ton enfance.'),
    ],
  },
  {
    id: 'grandparent_illness',
    category: 'famille',
    title: 'Mauvaise nouvelle',
    from: 'Famille',
    body: 'Ton grand-père est hospitalisé. Il aimerait te voir, mais un déplacement important approche.',
    weight: 2,
    cooldown: 80,
    once: true,
    choices: [
      choice('visit', 'Aller le voir', 'Le club comprendra', [g('morale', 4), g('energy', -5), rel('coach', -1)], 'Ce moment ensemble restera gravé.'),
      choice('dedicate', 'Lui dédier le prochain match', 'Une motivation intense', [g('morale', -2), att('composure', 0.5)], 'Tu joueras pour lui.'),
    ],
  },
  {
    id: 'house_hunting',
    category: 'vie privée',
    title: 'Envie de déménager',
    from: 'Agence immobilière',
    body: 'Ton logement actuel commence à être étroit. Un agent immobilier te propose des visites.',
    weight: 2,
    cooldown: 40,
    when: { minBalance: 100_000 },
    choices: [
      choice('visit', 'Programmer des visites', 'Va voir l\'onglet Vie & Finances', [g('morale', 2)], 'Tu as maintenant une idée claire de ce que tu veux.'),
      choice('stay', 'Rester où tu es', 'Économies', [], 'Pas besoin de changer pour l\'instant.'),
    ],
  },

  // ------------------------------------------------------------------------
  // Vestiaire (12)
  // ------------------------------------------------------------------------
  {
    id: 'rival_tension',
    category: 'vestiaire',
    title: 'Tension avec {rival}',
    from: 'Vestiaire',
    body: '{rival}, ton concurrent direct, a lâché une remarque acide sur ton niveau devant tout le vestiaire.',
    weight: 4,
    cooldown: 30,
    when: { hasRival: true },
    choices: [
      choice('confront', 'Le recadrer devant tout le monde', 'Montrer les crocs', [rival(-15), rel('dressingRoom', -2), g('morale', 2), sched('rival_dressing_room', 3)], 'Le ton monte. Le vestiaire retient son souffle.'),
      choice('peace', 'Lui proposer d\'en parler', 'Apaiser', [rival(10), rel('dressingRoom', 3)], 'Une discussion franche désamorce la situation.'),
      choice('ignore', 'Répondre sur le terrain', 'Tout donner à l\'entraînement', [att('consistency', 0.3), rival(-3), sched('rival_dressing_room', 4)], 'Tu ne dis rien, mais tu cours deux fois plus.'),
    ],
  },
  {
    id: 'rival_dressing_room',
    category: 'vestiaire',
    title: 'Le vestiaire choisit son camp',
    from: 'Vestiaire',
    body: 'L\'histoire avec {rival} divise le groupe. Certains cadres viennent te voir.',
    weight: 0,
    cooldown: 0,
    choices: [
      {
        id: 'lead',
        label: 'Rassembler le groupe autour de toi',
        hint: 'Dépend de ton charisme (réputation)',
        chance: {
          base: 0.45,
          stat: 'reputation',
          success: { effects: [rel('dressingRoom', 6), status(1), rival(-5)], text: 'Les cadres te suivent. Tu sors grandi de l\'épisode.' },
          failure: { effects: [rel('dressingRoom', -6), sched('rival_fight', 2)], text: 'Le groupe se fracture. Ça va mal finir…' },
        },
      },
      choice('coach', 'Laisser le coach trancher', 'Neutre', [rel('coach', 3)], '{coach} recadre tout le monde. Le calme revient.'),
    ],
  },
  {
    id: 'rival_fight',
    category: 'vestiaire',
    title: 'Altercation à l\'entraînement',
    from: 'Centre d\'entraînement',
    body: 'Un tacle appuyé de {rival} dégénère en bousculade. Le staff sépare les deux joueurs.',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('apologize', 'Présenter des excuses publiques', 'Désamorcer', [rel('coach', 3), rel('dressingRoom', 3), rival(8), g('morale', -2)], 'Tes excuses sont saluées par le groupe.'),
      choice('stand', 'Ne rien regretter', 'Assumer', [rel('coach', -5), disc(-4), status(-1), counter('redCards')], 'Le club te met à l\'amende et te met au placard une semaine.'),
    ],
  },
  {
    id: 'veteran_mentor',
    category: 'vestiaire',
    title: 'Un ancien te prend sous son aile',
    from: 'Le doyen du vestiaire',
    body: 'Le doyen du groupe, 35 ans et une carrière immense, propose de te transmettre ses secrets.',
    weight: 3,
    cooldown: 80,
    once: true,
    when: { maxAge: 23 },
    choices: [
      choice('accept', 'Accepter avec gratitude', 'Séances vidéo et conseils', [att('composure', 0.8), att('vision', 0.5), rel('dressingRoom', 3), sched('mentor_lesson', 10)], 'Ses conseils sont précieux.'),
      choice('decline', 'Décliner', 'Tu veux tracer ta propre route', [rel('dressingRoom', -2)], 'Il hausse les épaules. « Comme tu veux, petit. »'),
    ],
  },
  {
    id: 'mentor_lesson',
    category: 'vestiaire',
    title: 'La leçon du doyen',
    from: 'Le doyen du vestiaire',
    body: 'Ton mentor t\'emmène voir un match de jeunes : « Tu vois ce gamin ? C\'était toi. N\'oublie jamais pourquoi tu joues. »',
    weight: 0,
    cooldown: 0,
    choices: [choice('thanks', 'Le remercier', 'Sagesse', [g('morale', 6), att('consistency', 0.6), disc(4), pot(1), trait('metronome')], 'Une leçon de vie que tu n\'oublieras pas.')],
  },
  {
    id: 'teammate_birthday',
    category: 'vestiaire',
    title: 'Anniversaire d\'un coéquipier',
    from: 'Vestiaire',
    body: 'C\'est l\'anniversaire du gardien titulaire. Toute l\'équipe se cotise pour un cadeau.',
    weight: 4,
    cooldown: 20,
    choices: [
      choice('generous', 'Participer généreusement', '1 semaine de salaire', [wages(-1, 'Cadeau d\'anniversaire collectif'), rel('dressingRoom', 4)], 'Le cadeau fait sensation.'),
      choice('minimum', 'Le minimum', 'Discret', [rel('dressingRoom', 1)], 'Personne ne remarque rien.'),
    ],
  },
  {
    id: 'prank_war',
    category: 'vestiaire',
    title: 'Guerre des blagues',
    from: 'Vestiaire',
    body: 'Quelqu\'un a rempli tes crampons de mousse à raser. Le vestiaire guette ta réaction.',
    weight: 3,
    cooldown: 30,
    choices: [
      choice('revenge', 'Préparer une vengeance', 'Ambiance de colo', [rel('dressingRoom', 5), rel('coach', -1)], 'Ta riposte entre dans la légende du vestiaire.'),
      choice('laugh', 'En rire', 'Bon esprit', [rel('dressingRoom', 3)], 'Ton autodérision plaît au groupe.'),
      choice('complain', 'Se plaindre au staff', 'Pas très apprécié', [rel('dressingRoom', -4), rel('coach', 1)], 'On te traite de rabat-joie.'),
    ],
  },
  {
    id: 'clan_split',
    category: 'vestiaire',
    title: 'Clans dans le vestiaire',
    from: 'Vestiaire',
    body: 'Deux clans se forment autour des cadres. Chacun attend que tu choisisses ton camp.',
    weight: 3,
    cooldown: 40,
    choices: [
      choice('bridge', 'Jouer les médiateurs', 'Leadership', [rel('dressingRoom', 4), att('composure', 0.3)], 'Tu réussis à recréer du lien.'),
      choice('side', 'Rejoindre le clan des cadres', 'Pouvoir', [rel('dressingRoom', -1), status(1)], 'Tu gagnes des alliés influents… et quelques ennemis.'),
      choice('neutral', 'Rester à l\'écart', 'Neutralité', [], 'Tu restes concentré sur ton jeu.'),
    ],
  },
  {
    id: 'new_signing_ego',
    category: 'vestiaire',
    title: 'Une recrue arrogante',
    from: 'Vestiaire',
    body: 'La nouvelle recrue star refuse de te passer le ballon à l\'entraînement et se moque de toi.',
    weight: 3,
    cooldown: 40,
    choices: [
      choice('welcome', 'L\'inviter à dîner', 'Briser la glace', [rel('dressingRoom', 3), g('morale', 1)], 'Derrière l\'arrogance, un garçon timide. Le courant passe.'),
      choice('show', 'Lui montrer qui est le patron', 'Duel à l\'entraînement', [att('dribbling', 0.4), rel('dressingRoom', -1), rel('coach', 1)], 'Tu l\'humilies sur un petit pont. Message reçu.'),
    ],
  },
  {
    id: 'captain_request',
    category: 'vestiaire',
    title: 'Porter le brassard ?',
    from: '{coach}',
    body: 'Le capitaine est blessé pour plusieurs semaines. Le coach te demande si tu te sens prêt à porter le brassard.',
    weight: 2,
    cooldown: 46,
    when: { status: ['starter', 'star'], minAge: 22, captain: false },
    choices: [
      choice('yes', 'Accepter', 'Responsabilités', [rel('dressingRoom', 3), rel('coach', 3), g('reputation', 1), captain], 'Tu portes le brassard avec fierté.'),
      choice('no', 'Décliner', 'Rester concentré', [rel('coach', -2)], 'Le coach est surpris, mais respecte ton choix.'),
    ],
  },
  {
    id: 'team_dinner',
    category: 'vestiaire',
    title: 'Dîner d\'équipe',
    from: 'Le capitaine',
    body: 'Le capitaine organise un dîner d\'équipe. L\'addition promet d\'être salée et la coutume veut que le dernier arrivé paie.',
    weight: 3,
    cooldown: 30,
    choices: [
      choice('pay', 'Régler l\'addition', '2 semaines de salaire', [wages(-2, 'Addition du dîner d\'équipe'), rel('dressingRoom', 6)], 'Les coéquipiers t\'ovationnent.'),
      choice('share', 'Partager la note', 'Équitable', [rel('dressingRoom', 2)], 'Une soirée sympathique.'),
      choice('skip', 'Ne pas y aller', 'Repos', [g('energy', 4), rel('dressingRoom', -3)], 'Ton absence est remarquée.'),
    ],
  },
  {
    id: 'youngster_advice',
    category: 'vestiaire',
    title: 'Un jeune te demande conseil',
    from: 'Un jeune du centre',
    body: 'Un jeune de 17 ans, très prometteur, te demande conseil : il hésite à signer chez un agent véreux.',
    weight: 3,
    cooldown: 60,
    when: { minAge: 27 },
    choices: [
      choice('help', 'Le guider', 'Transmettre', [rel('dressingRoom', 4), g('morale', 3), rel('coach', 2)], 'Il te remerciera toute sa carrière.'),
      choice('busy', 'Pas le temps', 'Égoïste', [rel('dressingRoom', -2)], 'Il repart déçu.'),
    ],
  },

  // ------------------------------------------------------------------------
  // Médias & business (11)
  // ------------------------------------------------------------------------
  {
    id: 'social_challenge',
    category: 'médias',
    title: 'Challenge viral',
    from: 'Réseaux sociaux',
    body: 'Un challenge de jongles fait le buzz. Tes abonnés te réclament.',
    weight: 4,
    cooldown: 30,
    choices: [
      choice('do', 'Relever le défi', 'Buzz assuré', [rel('fans', 4), rel('media', 2), g('reputation', 1)], 'Ta vidéo cumule des millions de vues.'),
      choice('ignore', 'Ignorer', 'Pas ton style', [rel('fans', -1)], 'Les abonnés passent à autre chose.'),
    ],
  },
  {
    id: 'viral_mistake',
    category: 'médias',
    title: 'Le bêtisier',
    from: 'Réseaux sociaux',
    body: 'Ta frappe complètement ratée du dernier match tourne en boucle sur les réseaux avec des montages moqueurs.',
    weight: 3,
    cooldown: 30,
    choices: [
      choice('selfmock', 'En rire avec un post autodérisoire', 'Malin', [rel('fans', 5), rel('media', 3)], 'Ton humour retourne la situation.'),
      choice('angry', 'Répondre sèchement aux moqueurs', 'Risqué', [rel('fans', -3), rel('media', -3), g('morale', -2)], 'Ta réponse alimente encore plus les moqueries.'),
      choice('offline', 'Couper les réseaux', 'Se protéger', [g('morale', 2)], 'Une semaine loin des écrans te fait du bien.'),
    ],
  },
  {
    id: 'magazine_interview',
    category: 'médias',
    title: 'Grande interview',
    from: 'Magazine sportif',
    body: 'Un grand magazine veut te consacrer sa couverture et une longue interview intime.',
    weight: 3,
    cooldown: 40,
    when: { minRep: 30 },
    choices: [
      choice('open', 'Se livrer sans filtre', 'Authenticité', [rel('media', 5), rel('fans', 3), g('reputation', 2)], 'L\'interview est saluée pour sa sincérité.'),
      choice('controlled', 'Interview maîtrisée', 'Sans risque', [rel('media', 2), g('reputation', 1)], 'Un portrait flatteur et lisse.'),
      choice('refuse', 'Refuser', 'Garder sa bulle', [rel('media', -3)], 'Le magazine choisit une autre star.'),
    ],
  },
  {
    id: 'documentary_offer',
    category: 'business',
    title: 'Un documentaire sur ta vie',
    from: 'Plateforme de streaming',
    body: 'Une plateforme de streaming veut te suivre pendant six mois pour une série documentaire. Cachet : 25 semaines de salaire.',
    weight: 2,
    cooldown: 80,
    once: true,
    when: { minRep: 50 },
    choices: [
      choice('accept', 'Accepter', 'Caméras partout', [wages(25, 'Cachet du documentaire'), rel('dressingRoom', -3), sched('documentary_release', 18)], 'Les caméras s\'installent dans ta vie.'),
      choice('refuse', 'Refuser', 'Protéger le vestiaire', [rel('dressingRoom', 2)], 'Tes coéquipiers te remercient.'),
    ],
  },
  {
    id: 'documentary_release',
    category: 'business',
    title: 'Sortie du documentaire',
    from: 'Plateforme de streaming',
    body: 'Le documentaire sort aujourd\'hui dans 190 pays.',
    weight: 0,
    cooldown: 0,
    choices: [
      {
        id: 'watch',
        label: 'Découvrir l\'accueil du public',
        chance: {
          base: 0.6,
          stat: 'reputation',
          success: { effects: [g('reputation', 5), rel('fans', 6), rel('media', 4)], text: 'Un triomphe mondial ! Ta notoriété explose.' },
          failure: { effects: [rel('media', -4), rel('dressingRoom', -4), g('morale', -3)], text: 'Certaines scènes de vestiaire font polémique. Tes coéquipiers t\'en veulent.' },
        },
      },
    ],
  },
  {
    id: 'charity_foundation',
    category: 'business',
    title: 'Créer ta fondation',
    from: 'Ton conseiller',
    body: 'Ton conseiller te propose de lancer une fondation pour les enfants des quartiers défavorisés. Mise de départ : 15 semaines de salaire.',
    weight: 2,
    cooldown: 80,
    once: true,
    when: { minRep: 35, minBalance: 50_000 },
    choices: [
      choice('create', 'Lancer la fondation', 'Un engagement fort', [wages(-15, 'Dotation de ta fondation'), rel('fans', 6), g('reputation', 2), flag('foundation'), sched('foundation_gala', 20)], 'La fondation voit le jour. Tes premiers terrains sortent de terre.'),
      choice('later', 'Plus tard', 'Pas maintenant', [], 'Le projet est mis en attente.'),
    ],
  },
  {
    id: 'foundation_gala',
    category: 'business',
    title: 'Gala de la fondation',
    from: 'Ta fondation',
    body: 'Ta fondation organise son premier gala. Des célébrités ont répondu présent.',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('host', 'Animer la soirée', 'Rayonnement', [g('reputation', 3), rel('media', 4), rel('fans', 4), g('morale', 5)], 'Un succès : des fonds records sont levés.'),
      choice('quiet', 'Rester en coulisses', 'Humilité', [rel('fans', 3), g('morale', 3)], 'L\'essentiel est ailleurs : les enfants.'),
    ],
  },
  {
    id: 'ad_controversy',
    category: 'médias',
    title: 'Publicité polémique',
    from: 'Ton agent',
    body: 'Une marque de paris sportifs te propose 12 semaines de salaire pour une campagne publicitaire. Les associations crient au scandale.',
    weight: 2,
    cooldown: 60,
    when: { minRep: 25 },
    choices: [
      choice('accept', 'Signer', 'Argent facile', [wages(12, 'Campagne publicitaire paris sportifs'), rel('media', -5), rel('fans', -3)], 'L\'argent tombe, mais l\'image en prend un coup.'),
      choice('refuse', 'Refuser publiquement', 'Valeurs', [rel('media', 3), rel('fans', 2)], 'Ton refus est salué.'),
    ],
  },
  {
    id: 'fake_news',
    category: 'médias',
    title: 'Fausse rumeur',
    from: 'Presse à scandale',
    body: 'Un tabloïd affirme que tu es en conflit avec {president}. C\'est totalement faux.',
    weight: 3,
    cooldown: 40,
    choices: [
      choice('sue', 'Attaquer en justice', 'Coûte 2 semaines de salaire', [wages(-2, 'Frais d\'avocat'), rel('media', -1), g('morale', 2)], 'Le tabloïd publie un démenti.'),
      choice('post', 'Démentir sur les réseaux', 'Rapide', [rel('fans', 2)], 'Ton démenti met fin à la rumeur.'),
      choice('ignore', 'Ignorer', 'Ne pas alimenter', [rel('media', -1)], 'La rumeur s\'éteint d\'elle-même… presque.'),
    ],
  },
  {
    id: 'crypto_promoter',
    category: 'business',
    title: 'Une crypto-monnaie à ton nom',
    from: 'Start-up crypto',
    body: 'Des entrepreneurs veulent lancer un jeton numérique à ton effigie. Ils promettent des millions.',
    weight: 2,
    cooldown: 80,
    once: true,
    when: { minRep: 40 },
    choices: [
      {
        id: 'accept',
        label: 'Accepter',
        hint: 'Très risqué pour ton image',
        chance: {
          base: 0.3,
          success: { effects: [wages(20, 'Revenus du jeton numérique'), g('reputation', 1)], text: 'Le jeton connaît un succès inattendu.' },
          failure: { effects: [rel('media', -8), rel('fans', -6), g('reputation', -3)], text: 'Le jeton s\'effondre. Des fans ruinés t\'accusent d\'arnaque.' },
        },
      },
      choice('refuse', 'Refuser', 'Prudence', [], 'Tu passes ton tour. Sage décision.'),
    ],
  },
  {
    id: 'video_game_cover',
    category: 'business',
    title: 'Couverture de jeu vidéo',
    from: 'Éditeur de jeux vidéo',
    body: 'Un éditeur te propose de figurer sur la jaquette de son prochain jeu de football.',
    weight: 2,
    cooldown: 80,
    once: true,
    when: { minRep: 70 },
    choices: [
      choice('accept', 'Accepter', 'Gloire mondiale', [wages(15, 'Contrat jaquette de jeu vidéo'), g('reputation', 3), rel('fans', 5)], 'Ton visage s\'affiche dans le monde entier.'),
      choice('refuse', 'Refuser', 'Trop d\'exposition', [], 'Tu préfères rester discret.'),
    ],
  },

  // ------------------------------------------------------------------------
  // Club (9)
  // ------------------------------------------------------------------------
  {
    id: 'coach_tactical_change',
    category: 'club',
    title: 'Nouveau rôle tactique',
    from: '{coach}',
    body: 'Le coach veut tester un nouveau système et te demande de jouer plus défensivement.',
    weight: 3,
    cooldown: 40,
    choices: [
      choice('accept', 'Accepter le défi', 'Polyvalence', [rel('coach', 5), att('defending', 0.6), att('finishing', -0.2)], 'Tu t\'adaptes. Le coach apprécie ton esprit d\'équipe.'),
      choice('refuse', 'Demander à garder ton rôle', 'Risqué', [rel('coach', -4), g('morale', 1)], 'Le coach n\'insiste pas… pour l\'instant.'),
    ],
  },
  {
    id: 'president_dinner',
    category: 'club',
    title: 'Dîner avec le président',
    from: '{president} (Président)',
    body: 'Le président t\'invite à dîner pour parler de l\'avenir du club et de ta place dans le projet.',
    weight: 3,
    cooldown: 40,
    when: { minRep: 20 },
    choices: [
      choice('loyal', 'Afficher ta loyauté', 'Le président est ravi', [rel('fans', 2), flag('president_trust')], 'Le président te voit comme un pilier du projet.'),
      choice('ambition', 'Parler ambitions et recrutement', 'Exigeant', [rel('media', 1), g('morale', 2)], 'Il prend note de tes exigences.'),
      choice('money', 'Évoquer ton salaire', 'Direct', [rel('coach', -1), flag('wage_talk')], 'Le président sourit poliment. « On en reparlera. »'),
    ],
  },
  {
    id: 'fan_club_visit',
    category: 'club',
    title: 'Visite au fan-club',
    from: 'Fan-club officiel',
    body: 'Le fan-club t\'invite à une soirée de rencontre avec les supporters.',
    weight: 4,
    cooldown: 30,
    choices: [
      choice('go', 'Y aller', 'Proximité', [rel('fans', 6), g('energy', -4), g('morale', 3)], 'Selfies, autographes, chants : une soirée magique.'),
      choice('video', 'Envoyer une vidéo', 'Le minimum', [rel('fans', 1)], 'Les supporters apprécient le geste.'),
    ],
  },
  {
    id: 'academy_visit',
    category: 'club',
    title: 'Visite au centre de formation',
    from: 'Directeur du centre de formation',
    body: 'Le directeur du centre te demande de venir parler aux jeunes.',
    weight: 3,
    cooldown: 40,
    choices: [
      choice('speech', 'Faire un discours', 'Inspirer', [rel('dressingRoom', 2), rel('fans', 2), g('morale', 3)], 'Les gamins boivent tes paroles.'),
      choice('play', 'Jouer avec eux', 'Fun', [g('morale', 5), g('energy', -4)], 'Un petit match improvisé plein de sourires.'),
    ],
  },
  {
    id: 'coach_extra_session',
    category: 'club',
    title: 'Séance spécifique proposée',
    from: '{coach}',
    body: 'Le coach te propose des séances vidéo et spécifiques supplémentaires pendant deux semaines.',
    weight: 4,
    cooldown: 30,
    choices: [
      choice('yes', 'Accepter', 'Progression, fatigue', [g('energy', -8), att('vision', 0.5), att('composure', 0.4), rel('coach', 4)], 'Tu vois le jeu différemment.'),
      choice('no', 'Décliner poliment', 'Préserver ton énergie', [rel('coach', -2)], 'Le coach prend note.'),
    ],
  },
  {
    id: 'club_wage_delay',
    category: 'club',
    title: 'Retard de salaires',
    from: 'Direction financière',
    body: 'Le club traverse des difficultés de trésorerie et demande aux joueurs d\'accepter un report d\'un mois de salaire.',
    weight: 2,
    cooldown: 80,
    when: { status: ['starter', 'star', 'rotation'] },
    choices: [
      choice('accept', 'Accepter le report', 'Solidarité', [wages(-4, 'Report de salaire (solidarité)'), rel('fans', 3), rel('dressingRoom', 3), flag('president_trust')], 'Le club n\'oubliera pas ton geste.'),
      choice('refuse', 'Exiger ton dû', 'Business', [rel('fans', -3), rel('dressingRoom', -1)], 'Tu es payé, mais l\'image en prend un coup.'),
    ],
  },
  {
    id: 'team_curfew',
    category: 'club',
    title: 'Couvre-feu en déplacement',
    from: 'Hôtel de l\'équipe',
    body: 'En déplacement, des coéquipiers te proposent de sortir discrètement après le couvre-feu.',
    weight: 3,
    cooldown: 30,
    choices: [
      {
        id: 'sneak',
        label: 'Faire le mur',
        hint: 'Risque de se faire prendre',
        chance: {
          base: 0.55,
          success: { effects: [rel('dressingRoom', 4), g('energy', -6), counter('nightOuts')], text: 'Une soirée mémorable, et personne n\'a rien vu.' },
          failure: { effects: [rel('coach', -6), disc(-5), status(-1), wages(-1, 'Amende disciplinaire'), counter('nightOuts')], text: 'Pris en flagrant délit par le staff. Amende et mise à l\'écart.' },
        },
      },
      choice('stay', 'Rester à l\'hôtel', 'Professionnel', [rel('dressingRoom', -1), rel('coach', 1), g('energy', 3)], 'Tu dors comme un bébé.'),
    ],
  },
  {
    id: 'derby_fans',
    category: 'club',
    title: 'Les ultras te demandent un geste',
    from: 'Groupe ultra',
    body: 'Avant le {derby}, les ultras te demandent de venir saluer le virage lors de la dernière séance.',
    weight: 6,
    cooldown: 20,
    when: { derbySoon: true },
    choices: [
      choice('go', 'Aller au contact', 'Ferveur', [rel('fans', 6), g('morale', 3)], 'Fumigènes et chants : tu es gonflé à bloc.'),
      choice('focus', 'Rester concentré', 'Sérénité', [rel('fans', -2), att('composure', 0.3)], 'Tu préfères garder ton énergie pour le match.'),
    ],
  },
  {
    id: 'kit_number',
    category: 'club',
    title: 'Le numéro mythique',
    from: 'Intendance du club',
    body: 'Le numéro mythique du club se libère. Le président te le propose, mais un cadre le convoite aussi.',
    weight: 2,
    cooldown: 80,
    once: true,
    when: { minRep: 35, status: ['starter', 'star'] },
    choices: [
      choice('take', 'Le prendre', 'Héritage', [rel('fans', 5), g('reputation', 1), rel('dressingRoom', -2)], 'Le numéro te va comme un gant.'),
      choice('leave', 'Le laisser au cadre', 'Respect', [rel('dressingRoom', 4)], 'Un geste apprécié par le vestiaire.'),
    ],
  },

  // ------------------------------------------------------------------------
  // Santé (6) — dont l'arc « blessure grave »
  // ------------------------------------------------------------------------
  {
    id: 'injury_doubt',
    category: 'santé',
    title: 'Le doute',
    from: 'Staff médical',
    body: 'Ta blessure est sérieuse. Seul en rééducation, les doutes t\'assaillent : reviendras-tu au même niveau ?',
    weight: 20,
    cooldown: 30,
    when: { seriousInjury: true },
    choices: [
      choice('psy', 'Consulter un préparateur mental', '3 semaines de salaire', [wages(-3, 'Préparateur mental'), g('morale', 8), sched('injury_comeback', 6)], 'Tu transformes la blessure en défi.'),
      choice('rush', 'Accélérer le retour', 'Risque de rechute', [g('morale', 3), sched('injury_comeback', 3), flag('rushed_return')], 'Tu brûles les étapes. Le staff est inquiet.'),
      choice('family', 'Se ressourcer en famille', 'Patience', [g('morale', 5), sched('injury_comeback', 7)], 'Tes proches t\'aident à tenir.'),
    ],
  },
  {
    id: 'injury_comeback',
    category: 'santé',
    title: 'Le retour',
    from: 'Staff médical',
    body: 'Les examens sont bons. Comment abordes-tu ton retour à la compétition ?',
    weight: 0,
    cooldown: 0,
    choices: [
      {
        id: 'full',
        label: 'Revenir à 100 % tout de suite',
        hint: 'Risque de rechute selon ton endurance',
        chance: {
          base: 0.55,
          stat: 'stamina',
          success: { effects: [g('form', 15), g('morale', 6), rel('fans', 4)], text: 'Retour fracassant ! Comme si tu n\'étais jamais parti.' },
          failure: { effects: [injury('moyenne'), g('morale', -8)], text: 'Rechute… Le corps n\'était pas prêt.' },
        },
      },
      choice('progressive', 'Reprise progressive', 'Sécurité', [g('form', 6), g('morale', 3), flag('rushed_return', 0)], 'Une reprise intelligente, sans risque.'),
    ],
  },
  {
    id: 'nutrition_program',
    category: 'santé',
    title: 'Programme nutritionnel',
    from: 'Nutritionniste du club',
    body: 'Le nutritionniste te propose un régime strict : fini la malbouffe et les sucreries.',
    weight: 3,
    cooldown: 46,
    choices: [
      choice('strict', 'Suivre le régime à la lettre', 'Discipline', [att('stamina', 0.8), disc(3), g('morale', -2)], 'Ton corps te remercie.'),
      choice('flex', 'Une version souple', 'Compromis', [att('stamina', 0.3)], 'Quelques progrès sans frustration.'),
      choice('no', 'Refuser', 'Plaisir', [g('morale', 2), disc(-2)], 'Un burger pour fêter ça.'),
    ],
  },
  {
    id: 'sleep_problems',
    category: 'santé',
    title: 'Nuits blanches',
    from: 'Staff médical',
    body: 'Tu dors mal depuis plusieurs semaines. La pression commence à peser.',
    weight: 4,
    cooldown: 30,
    when: { maxMorale: 45 },
    choices: [
      choice('specialist', 'Voir un spécialiste du sommeil', '1 semaine de salaire', [wages(-1, 'Spécialiste du sommeil'), g('energy', 10), g('morale', 5)], 'Tu retrouves des nuits réparatrices.'),
      choice('meditation', 'Méditation et routine', 'Gratuit', [g('morale', 4), att('composure', 0.4)], 'Le calme revient peu à peu.'),
      choice('pills', 'Somnifères', 'Effet rapide, risqué', [g('energy', 6), att('agility', -0.3)], 'Tu dors… mais tu te sens lent au réveil.'),
    ],
  },
  {
    id: 'painkillers',
    category: 'santé',
    title: 'Infiltration ?',
    from: 'Médecin du club',
    body: 'Un match important approche. Le médecin propose une infiltration pour jouer malgré ta blessure.',
    weight: 5,
    cooldown: 30,
    when: { injured: true },
    choices: [
      {
        id: 'yes',
        label: 'Accepter l\'infiltration',
        hint: 'Jouer coûte que coûte',
        chance: {
          base: 0.5,
          success: { effects: [rel('coach', 5), rel('fans', 3), g('morale', 3)], text: 'L\'infiltration fait effet, tu tiens ta place. Le coach est impressionné.' },
          failure: { effects: [injury('grave'), rel('coach', 2)], text: 'Ta blessure s\'aggrave sérieusement.' },
        },
      },
      choice('no', 'Refuser', 'Penser à long terme', [rel('coach', -2), g('morale', -1)], 'Tu privilégies ta santé.'),
    ],
  },
  {
    id: 'alternative_medicine',
    category: 'santé',
    title: 'Un guérisseur réputé',
    from: 'Un ami',
    body: 'Un ami te recommande un guérisseur aux méthodes controversées, réputé pour soigner les sportifs.',
    weight: 3,
    cooldown: 46,
    when: { injured: true },
    choices: [
      {
        id: 'try',
        label: 'Essayer',
        hint: '2 semaines de salaire',
        chance: {
          base: 0.4,
          success: { effects: [wages(-2, 'Guérisseur'), g('morale', 5), g('energy', 8)], text: 'Étonnamment, tu te sens mieux.' },
          failure: { effects: [wages(-2, 'Guérisseur'), rel('media', -3)], text: 'Aucun effet, et la presse se moque de toi.' },
        },
      },
      choice('no', 'Faire confiance au staff', 'Rationnel', [rel('coach', 1)], 'Tu suis le protocole médical.'),
    ],
  },

  // ------------------------------------------------------------------------
  // Carrière (8)
  // ------------------------------------------------------------------------
  {
    id: 'agent_advice_move',
    category: 'carrière',
    title: 'Conseil de ton agent',
    from: '{agent}',
    body: 'Ton agent s\'inquiète : « Tu ne joues pas assez. Il faudrait penser à un prêt ou un transfert. »',
    weight: 4,
    cooldown: 30,
    when: { status: ['reserve', 'substitute'], weeks: [1, 30] },
    choices: [
      choice('market', 'Le laisser activer son réseau', 'Plus d\'offres', [flag('agent_active')], 'Ton agent passe des coups de fil.'),
      choice('fight', 'Se battre pour sa place', 'Détermination', [att('consistency', 0.4), rel('coach', 2)], 'Tu redoubles d\'efforts.'),
    ],
  },
  {
    id: 'agent_conflict',
    category: 'carrière',
    title: 'Ton agent te met la pression',
    from: '{agent}',
    body: 'Ton agent t\'a obtenu un rendez-vous secret avec un grand club, sans en parler à ta direction.',
    weight: 2,
    cooldown: 60,
    when: { minRep: 30, agent: ['international', 'super'] },
    choices: [
      choice('go', 'Y aller', 'Ambition', [g('reputation', 1), rel('fans', -2), flag('agent_active')], 'L\'entretien est prometteur… mais la presse a eu vent du rendez-vous.'),
      choice('decline', 'Refuser', 'Loyauté', [rel('fans', 2), flag('president_trust')], 'Tu restes fidèle à ton club.'),
    ],
  },
  {
    id: 'night_club_photos',
    category: 'carrière',
    title: 'Photos compromettantes',
    from: 'Presse à scandale',
    body: 'Des photos de toi en boîte de nuit à 4 h du matin, deux jours avant un match, circulent sur internet.',
    weight: 3,
    cooldown: 40,
    when: { minRep: 15 },
    choices: [
      choice('apologize', 'S\'excuser publiquement', 'Faire profil bas', [rel('coach', -1), rel('media', 1), sched('coach_discipline', 1)], 'Tes excuses sont jugées sincères.'),
      choice('deny', 'Nier en bloc', 'Risqué', [rel('media', -4), sched('coach_discipline', 1), disc(-2)], 'Personne n\'y croit vraiment.'),
      choice('own', 'Assumer : « J\'ai le droit de vivre »', 'Provocation', [rel('fans', -2), rel('media', 2), disc(-4), counter('nightOuts'), sched('coach_discipline', 1)], 'Le débat enflamme les plateaux télé.'),
    ],
  },
  {
    id: 'coach_discipline',
    category: 'carrière',
    title: 'Convoqué par le coach',
    from: '{coach}',
    body: '{coach} te convoque dans son bureau après l\'affaire des photos. Il est furieux.',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('accept', 'Accepter la sanction', 'Amende de 2 semaines', [wages(-2, 'Amende disciplinaire'), rel('coach', 3), disc(3)], 'L\'affaire est close. Le coach apprécie ton attitude.'),
      choice('argue', 'Contester', 'Bras de fer', [rel('coach', -8), status(-1)], 'Tu es écarté du groupe pour le prochain match.'),
    ],
  },
  {
    id: 'national_scout',
    category: 'carrière',
    title: 'Un recruteur fédéral dans les tribunes',
    from: 'Fédération',
    body: 'Un membre du staff de la sélection est venu te superviser. Il souhaite te rencontrer.',
    weight: 3,
    cooldown: 46,
    when: { nationalTeam: false, minGen: 65, maxAge: 26 },
    choices: [
      choice('meet', 'Le rencontrer', 'Montrer ta motivation', [g('reputation', 1), g('morale', 3), flag('fed_interest')], 'Il repart convaincu de ta motivation.'),
      choice('focus', 'Rester concentré sur le club', 'Discret', [], 'Tu laisses tes performances parler.'),
    ],
  },
  {
    id: 'legend_comparison',
    category: 'carrière',
    title: 'Le nouveau roi ?',
    from: 'Médias',
    body: 'Une légende du football déclare que tu es « le meilleur joueur de ta génération ».',
    weight: 2,
    cooldown: 80,
    when: { minRep: 60 },
    choices: [
      choice('honored', 'Se dire honoré', 'Humilité', [rel('media', 3), g('morale', 4)], 'Ta réponse humble est saluée.'),
      choice('agree', '« Il a raison »', 'Confiance absolue', [g('reputation', 2), rel('media', 2), rel('dressingRoom', -2)], 'Ton assurance fascine autant qu\'elle agace.'),
    ],
  },
  {
    id: 'retirement_thoughts',
    category: 'carrière',
    title: 'Penser à l\'après',
    from: 'Ton conseiller',
    body: 'À ton âge, ton conseiller t\'invite à préparer ta reconversion : diplôme d\'entraîneur, consultant TV ou dirigeant ?',
    weight: 4,
    cooldown: 46,
    when: { minAge: 32 },
    choices: [
      choice('coach', 'Passer tes diplômes d\'entraîneur', 'Fatigue, sagesse', [g('energy', -5), att('vision', 0.5), flag('coaching_badges')], 'Tu commences ta formation d\'entraîneur.'),
      choice('media', 'Consultant TV', 'Visibilité', [rel('media', 4), flag('tv_pundit')], 'Une chaîne te propose un contrat pour l\'après-carrière.'),
      choice('later', 'Il reste du temps', 'Focus terrain', [g('morale', 2)], 'Tu veux encore profiter du terrain.'),
    ],
  },
  {
    id: 'training_ground_injury_scare',
    category: 'santé',
    title: 'Douleur suspecte',
    from: 'Staff médical',
    body: 'Tu ressens une gêne au mollet à l\'entraînement. Le kiné te conseille de lever le pied.',
    weight: 3,
    cooldown: 30,
    when: { injured: false },
    choices: [
      choice('rest', 'Lever le pied', 'Prudence', [g('energy', 6), g('form', -3)], 'La douleur disparaît après deux jours de repos.'),
      {
        id: 'push',
        label: 'Continuer comme si de rien n\'était',
        hint: 'Risque de blessure',
        chance: {
          base: 0.6,
          stat: 'stamina',
          success: { effects: [g('form', 3), rel('coach', 2)], text: 'La gêne passe. Le coach apprécie ton engagement.' },
          failure: { effects: [injury('moyenne')], text: 'Le mollet lâche. Blessure.' },
        },
      },
    ],
  },
  {
    id: 'set_piece_specialist',
    category: 'carrière',
    title: 'Tireur de coups francs ?',
    from: '{coach}',
    body: 'Le coach cherche un nouveau tireur de coups de pied arrêtés et te propose de rester après l\'entraînement pour t\'exercer.',
    weight: 3,
    cooldown: 60,
    when: { status: ['starter', 'star', 'rotation'] },
    choices: [
      choice('practice', 'Rester t\'entraîner', 'Fatigue, technique', [g('energy', -5), att('finishing', 0.5), att('vision', 0.3), counter('setPieceGoals', 1)], 'Tes frappes enroulées deviennent redoutables.'),
      choice('pass', 'Laisser la place', 'Collectif', [rel('dressingRoom', 2)], 'Un coéquipier hérite du rôle.'),
    ],
  },

  // ------------------------------------------------------------------------
  // Nouvel entraîneur : premier entretien (déclenché par un changement de coach)
  // ------------------------------------------------------------------------
  {
    id: 'new_coach_meeting',
    category: 'club',
    title: 'Premier entretien avec le nouveau coach',
    from: '{coach}',
    body: '{coach} vient d\'arriver à {club}. Il reçoit chaque joueur pour un entretien individuel : « Ici, personne n\'a de place acquise. Montre-moi ce que tu vaux. »',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('commit', 'Afficher ton engagement total', 'Rester après chaque séance', [rel('coach', 8), g('energy', -5), status(1)], 'Il note ton investissement. Tu pars avec une longueur d\'avance.'),
      {
        id: 'guarantee',
        label: 'Demander des garanties de temps de jeu',
        hint: 'Selon ta réputation',
        chance: {
          base: 0.4,
          stat: 'reputation',
          success: { effects: [rel('coach', 2), status(2), g('morale', 4)], text: '« Tu seras un pilier de mon projet. » Le message est clair.' },
          failure: { effects: [rel('coach', -8), status(-1)], text: '« Les garanties, ça se gagne sur le terrain. » Mauvais départ.' },
        },
      },
      choice('listen', 'Écouter sans rien promettre', 'Neutre', [rel('coach', 2)], 'Un entretien courtois. Tout reste à prouver.'),
    ],
  },

  // ------------------------------------------------------------------------
  // Arc en chaîne : rumeur → clash avec le coach → demande de transfert
  // ------------------------------------------------------------------------
  {
    id: 'chain_rumor',
    category: 'médias',
    title: 'La rumeur enfle',
    from: 'Presse sportive',
    body: 'Un grand quotidien affirme qu\'un club du top européen prépare une offre pour toi. Les réseaux s\'enflamment, et le vestiaire de {club} a lu l\'article.',
    weight: 3,
    cooldown: 40,
    when: { status: ['starter', 'star'], minRep: 25, weeks: [2, 40], noFlag: 'chain_active' },
    choices: [
      choice('deny', 'Démentir fermement', 'Calmer le jeu', [rel('coach', 3), rel('fans', 3), rel('media', -1)], 'Ton démenti apaise le club. L\'affaire retombe.'),
      choice('tease', 'Laisser planer le doute', 'Faire monter les enchères', [rel('media', 3), g('reputation', 1), rel('coach', -3), flag('chain_active'), sched('chain_coach_clash', 3)], 'Ton silence en dit long. Le coach, lui, n\'a pas apprécié…'),
      choice('like', 'Liker la publication du club intéressé', 'Provocation assumée', [rel('fans', -5), rel('media', 5), rel('coach', -6), flag('chain_active'), sched('chain_coach_clash', 2)], 'Capture d\'écran, buzz immédiat. Le club est furieux.'),
    ],
  },
  {
    id: 'chain_coach_clash',
    category: 'vestiaire',
    title: 'Convocation chez le coach',
    from: '{coach}',
    body: '{coach} t\'attend dans son bureau, l\'article sur la table. « Je veux des joueurs concentrés à 100 %. Tu es avec nous ou pas ? »',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('apologize', 'S\'excuser', 'Faire profil bas', [rel('coach', 6), g('morale', -2), flag('chain_active', 0)], 'Le coach accepte tes excuses. L\'incident est clos.'),
      {
        id: 'explain',
        label: 'S\'expliquer calmement',
        hint: 'Sang-froid requis',
        chance: {
          base: 0.5,
          stat: 'composure',
          success: { effects: [rel('coach', 5), g('morale', 2), flag('chain_active', 0)], text: 'Tu trouves les mots justes. Le coach te tend la main.' },
          failure: { effects: [rel('coach', -6), status(-1), sched('chain_transfer_push', 3)], text: 'La discussion tourne mal. Tu perds ta place pour le prochain match.' },
        },
      },
      choice('slam', 'Claquer la porte', 'Rupture', [rel('coach', -12), rel('dressingRoom', -4), status(-1), disc(-4), sched('chain_transfer_push', 2)], 'La porte claque. Tout le centre d\'entraînement l\'a entendue.'),
    ],
  },
  {
    id: 'chain_transfer_push',
    category: 'carrière',
    title: 'Ton agent veut forcer le départ',
    from: '{agent}',
    body: '« La situation avec {coach} est intenable. Un club est prêt à bouger, mais il faut que tu demandes officiellement ton transfert. C\'est le moment ou jamais. »',
    weight: 0,
    cooldown: 0,
    choices: [
      choice('request', 'Demander mon transfert', 'Bras de fer avec le club', [{ kind: 'transferRequest' }, rel('fans', -4), flag('chain_active', 0)], 'C\'est officiel : tu veux partir.'),
      choice('fight', 'Rester et se battre', 'Regagner sa place', [rel('coach', 6), g('morale', 3), att('consistency', 0.4), flag('chain_active', 0)], 'Tu redoubles d\'efforts à l\'entraînement. Le coach le remarque.'),
      {
        id: 'president',
        label: 'Écrire au président',
        hint: 'Court-circuiter le coach',
        chance: {
          base: 0.45,
          stat: 'reputation',
          success: { effects: [rel('coach', -2), status(1), g('morale', 4), flag('chain_active', 0)], text: '{president} tranche en ta faveur : tu retrouves ta place.' },
          failure: { effects: [rel('coach', -8), rel('dressingRoom', -4), flag('chain_active', 0)], text: 'Le président soutient son coach. Tu es plus isolé que jamais.' },
        },
      },
    ],
  },
];

const EVENT_INDEX: Record<string, EventTemplate> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

export function findEvent(id: string): EventTemplate | undefined {
  return EVENT_INDEX[id];
}

