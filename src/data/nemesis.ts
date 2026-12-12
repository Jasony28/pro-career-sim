// ============================================================================
// Rival de génération : déclarations croisées dans les médias (données pures).
// Variables : {me} (ton nom), {him} (le rival), {club} (son club), {myClub}.
// ============================================================================

export type NemesisMood = 'after_win' | 'after_loss' | 'season' | 'ballon';

/** Déclarations du rival, selon le contexte. */
export const NEMESIS_QUOTES: Record<NemesisMood, string[]> = {
  after_win: [
    '« {me} a du talent, mais ce soir il a vu qui était le patron. »',
    '« Je respecte {me}. Mais sur le terrain, il n\'y a pas de place pour deux. »',
    '« Quand on se croise, je joue toujours un peu plus fort. Ce soir encore. »',
  ],
  after_loss: [
    '« Bravo à {me}. Profite, la prochaine fois sera différente. »',
    '« Une défaite ne change rien : on verra qui sera encore là dans dix ans. »',
    '« {me} a eu de la réussite. Moi, je n\'ai pas besoin de chance. »',
  ],
  season: [
    '« Les comparaisons avec {me} ? Je regarde mes stats, pas les siennes. »',
    '« {me} et moi, c\'est une histoire qui ne fait que commencer. »',
    '« On me parle sans arrêt de {me}. Je préfère qu\'on parle de mes buts. »',
    '« Il me pousse à me dépasser, je ne vais pas le nier. »',
  ],
  ballon: [
    '« Le Ballon d\'Or ? Je le veux, et je sais que {me} aussi. Que le meilleur gagne. »',
    '« Les votes ne mentent pas : cette année, j\'étais devant {me}. »',
  ],
};

/** Tes réponses possibles (le texte est publié et conservé dans l'historique du duel). */
export const MY_ANSWERS: Record<'respect' | 'provoke' | 'silence', { label: string; hint: string; quote: string }> = {
  respect: {
    label: 'Saluer son talent',
    hint: 'Médias +, moral +',
    quote: '« {him} est un immense joueur. Notre rivalité nous fait grandir tous les deux. »',
  },
  provoke: {
    label: 'Répondre du tac au tac',
    hint: 'Supporters ++, médias −, forme +',
    quote: '« {him} parle beaucoup. Moi, je réponds sur le terrain. Rendez-vous au prochain match. »',
  },
  silence: {
    label: 'Ne pas répondre',
    hint: 'Le coach apprécie la sobriété',
    quote: '« Je ne commente pas les déclarations des autres joueurs. »',
  },
};
