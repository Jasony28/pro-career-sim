import { sanitizeCoach } from '../engine/dressingRoom';
import { heirFromFamily } from '../engine/life';
import { create } from 'zustand';
import type { AgentTier, Career, ClubDef, CreationInput, HousingId, LeagueDef, OfferTerms, PlannedAction, Position, SetPieceKind, Settings, SlotSummary, StaffId, TabId, WeekReport } from './types';
import { challengeSetPieceStar, negotiateSetPieceRole } from '../engine/setPieces';
import { resolveEvent } from '../engine/eventEngine';
import { heritageBonus, retireCareer } from '../engine/awards';
import { netWorth } from '../engine/wealth';
import type { LegacyRecord } from './types';
import { acceptTerms, changeAgent, finalizeAgreedOffer, negotiate, requestTransfer } from '../engine/mercato';
import { advanceAfterCareer } from '../engine/afterCareer';
import { grantTributes } from '../engine/legacy';
import { applyScenario, scenarioClub } from '../engine/scenarios';
import { buyHousing, invest, moveHousing, sellHousing, toggleStaff, withdraw } from '../engine/wealth';
import { advanceWeek, finishWeek, pendingFixtures, playWeekFixture, shouldStopSimulation, startWeek } from '../engine/weekEngine';
import type { LiveMatch } from '../engine/matchEngine';
import { autoFinish, createLiveMatch, finalizeMatch, requestSubstitution, resolveMoment, runUntilPause, tickMinute } from '../engine/matchEngine';
import { decideParticipation, resolveFixture } from '../engine/quickMatch';
import { Rng } from '../engine/random';
import { clubLeagueId } from '../engine/world';
import { createCareer } from '../engine/careerFactory';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { computeGen } from '../engine/progression';
import { contractYearsLeft, marketValue } from '../engine/transferEngine';
import { deleteSlot, downloadCareer, listSlots, parseSave, readSlot, writeSlot } from './saveManager';
import { queueDelete, queueUpload, syncNow, useCloudStore } from '../cloud/cloudSync';
import type { LeagueLink } from './types';
import { runLeagueGate } from './leagueGate';
import { pushMember } from '../cloud/leagueSync';

export type Screen = 'menu' | 'creation' | 'game' | 'editor';

export interface Toast {
  id: number;
  message: string;
  kind: 'success' | 'error' | 'info';
}

export interface HeritageContext {
  lastName: string;
  nationality: string;
  generation: number;
  legacy: LegacyRecord[];
  potentialBonus: number;
  reputationBonus: number;
  inheritance: number;
  /** Prénom de l'enfant qui reprend le flambeau (vie privée). */
  childFirstName?: string;
}

interface GameState {
  screen: Screen;
  career: Career | null;
  activeSlot: number | null;
  /** Emplacement choisi pour la carrière en cours de création. */
  pendingSlot: number | null;
  tab: TabId;
  slots: SlotSummary[];
  lastSavedAt: string | null;
  toast: Toast | null;
  /** Bilans des dernières semaines jouées (affichés dans la modale de bilan). */
  reports: WeekReport[];
  /** Semaine en cours de déroulement (actions appliquées, match(s) en attente). */
  pendingWeek: { career: Career; report: WeekReport } | null;
  /** Match en direct en cours. */
  liveMatch: LiveMatch | null;

  setPlannedAction: (index: number, action: PlannedAction | null) => void;
  setSecondaryTarget: (position: Position | null) => void;
  nextWeek: () => void;
  simulateUntilEvent: () => void;
  /** Simule un nombre fixe de semaines (1 mois = 4), en s'arrêtant sur un événement à trancher, une blessure ou la fin de saison. */
  simulateWeeks: (weeks: number) => void;
  dismissReports: () => void;
  /** Ferme la cérémonie annuelle en attente. */
  closeCeremony: () => void;
  liveTick: () => void;
  liveChoose: (optionId: string) => void;
  liveSkipToPause: () => void;
  liveAutoFinish: () => void;
  /** Le joueur demande à sortir (fatigue). */
  liveRequestSub: () => void;
  liveClose: () => void;
  /** Résultat de la dernière décision (affiché par la modale d'événement). */
  eventOutcome: { title: string; text: string } | null;
  /** Contexte du Mode Héritage pendant la création de l'héritier. */
  heritage: HeritageContext | null;
  retire: () => void;
  startHeritage: () => void;
  resolvePendingEvent: (uid: string, optionId: string) => void;
  dismissEventOutcome: () => void;
  negotiateOffer: (offerId: string, ask: OfferTerms) => string;
  acceptOffer: (offerId: string) => void;
  rejectOffer: (offerId: string) => void;
  switchAgent: (tier: AgentTier) => void;
  askForTransfer: () => void;
  /** Revendiquer un rôle de tireur : négociation avec le coach ou défi de la star du vestiaire. */
  claimSetPiece: (kind: SetPieceKind, mode: 'negotiate' | 'challenge') => void;
  /** Applique une action ponctuelle du moteur (académie, vie privée…) et affiche son compte rendu. */
  perform: (fn: (career: Career, rng: Rng) => string | void) => void;
  /** Après-carrière : applique une action du moteur et affiche son compte rendu. */
  afterCareerAct: (fn: (career: Career, rng: Rng) => string | void) => void;
  /** Après-carrière : avance d'une semaine (ou jusqu'à la fin de saison). */
  afterCareerAdvance: (weeks?: number) => void;
  housingAction: (id: HousingId, action: 'move' | 'buy' | 'sell') => void;
  staffToggle: (id: StaffId) => void;
  investIn: (productId: string, amount: number) => void;
  withdrawFrom: (productId: string) => void;
  /** Remplace la carrière (utilisé par les moteurs interactifs : match, mercato, événements). */
  replaceCareer: (career: Career) => void;
  refreshSlots: () => void;
  startCreation: (slot: number) => void;
  /** Ligue entre amis en cours de création de joueur. */
  pendingLeague: LeagueLink | null;
  /** Crée le joueur d'une ligue entre amis sur le premier emplacement libre. */
  startLeagueCreation: (link: LeagueLink) => boolean;
  cancelCreation: () => void;
  createNewCareer: (input: CreationInput) => void;
  loadCareer: (slot: number) => void;
  deleteCareer: (slot: number) => void;
  saveNow: () => void;
  quitToMenu: () => void;
  /** Ouvre (ou ferme) l'éditeur de packs depuis le menu principal. */
  openEditor: (open: boolean) => void;
  setTab: (tab: TabId) => void;
  markMessageRead: (id: string) => void;
  markAllRead: () => void;
  deleteMessage: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  exportActive: () => void;
  exportSlot: (slot: number) => void;
  importIntoSlot: (slot: number, text: string) => boolean;
  showToast: (message: string, kind?: Toast['kind']) => void;
  dismissToast: () => void;
}

let toastCounter = 0;

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Erreur inconnue.';
}

export const useGameStore = create<GameState>()((set, get) => {
  /** Remplace la carrière en mémoire et sauvegarde automatiquement si activé. */
  const commit = (career: Career, force = false): void => {
    const slot = get().activeSlot;
    if (slot !== null && (force || career.settings.autoSave)) {
      try {
        const savedAt = writeSlot(slot, career);
        queueUpload(slot);
        set({ career, lastSavedAt: savedAt, slots: listSlots() });
        return;
      } catch (err) {
        set({ career });
        get().showToast(errorMessage(err), 'error');
        return;
      }
    }
    set({ career });
  };

  /** Applique une modification à une copie de la carrière (RNG persistant), puis sauvegarde. */
  const mutate = (fn: (career: Career, rng: Rng) => string | void): string => {
    const { career, pendingWeek, liveMatch } = get();
    if (!career || pendingWeek || liveMatch) return '';
    const next: Career = structuredClone(career);
    const rng = new Rng(next.rngState);
    const result = fn(next, rng) ?? '';
    next.rngState = rng.state;
    commit(next);
    return result;
  };

  /**
   * Fait avancer la semaine en cours : chaque match officiel où le joueur participe est joué en direct,
   * les autres sont résolus instantanément. Termine la semaine quand plus rien n'est en attente.
   */
  const continueWeek = (week: { career: Career; report: WeekReport }): void => {
    const { career, report } = week;
    let guard = 0;
    for (let fixture = pendingFixtures(career)[0]; fixture && guard < 12; fixture = pendingFixtures(career)[0], guard++) {
      const rng = new Rng(career.rngState);
      const part = decideParticipation(career, fixture, rng);
      if (part.kind !== 'absent' && fixture.kind !== 'friendly') {
        const live = createLiveMatch(career, fixture, part, rng);
        const prepared = career.settings.matchSpeed === 'instant' ? runUntilPause(career, live) : live;
        set({ pendingWeek: week, liveMatch: prepared });
        return;
      }
      const result = resolveFixture(career, fixture, computeGen(career.player.attributes, career.player.position), rng, part);
      career.rngState = rng.state;
      playWeekFixture(career, report, fixture.id, result);
    }
    finishWeek(career, report);
    set({ pendingWeek: null, liveMatch: null, reports: [report] });
    commit(career);
  };

  return {
    screen: 'menu',
    career: null,
    activeSlot: null,
    pendingSlot: null,
    tab: 'home',
    slots: listSlots(),
    lastSavedAt: null,
    toast: null,
    reports: [],
    pendingWeek: null,
    liveMatch: null,
    eventOutcome: null,
    heritage: null,

    retire: () => {
      const { career } = get();
      if (!career || career.retired || get().pendingWeek || get().liveMatch) return;
      const next: Career = structuredClone(career);
      const rng = new Rng(next.rngState);
      grantTributes(next, next.clubId, rng);
      next.rngState = rng.state;
      retireCareer(next);
      commit(next);
    },

    startHeritage: () => {
      const { career, activeSlot } = get();
      if (!career || !career.retired) return;
      const last = career.legacy[career.legacy.length - 1];
      const bonus = heritageBonus(last?.legendScore ?? 0);
      const heir = heirFromFamily(career);
      set({
        screen: 'creation',
        pendingSlot: activeSlot ?? 1,
        heritage: {
          lastName: career.player.lastName,
          nationality: career.player.nationalTeam ?? career.player.nationality,
          generation: career.generation + 1,
          legacy: career.legacy,
          potentialBonus: bonus.potential + heir.potentialBonus,
          reputationBonus: bonus.reputation,
          inheritance: Math.max(0, Math.round(netWorth(career) * bonus.savingsShare)),
          childFirstName: heir.firstName,
        },
      });
    },

    resolvePendingEvent: (uid, optionId) => {
      const ev = get().career?.pendingEvents.find((e) => e.uid === uid);
      const text = mutate((c, rng) => resolveEvent(c, uid, optionId, rng));
      if (ev) set({ eventOutcome: { title: ev.title, text: text || 'Décision prise.' } });
    },

    dismissEventOutcome: () => set({ eventOutcome: null }),

    negotiateOffer: (offerId, ask) => {
      let message = '';
      mutate((c, rng) => {
        const offer = c.offers.find((o) => o.id === offerId);
        if (!offer || offer.status !== 'open') return;
        const res = negotiate(c, offer, ask, rng);
        c.offers = c.offers.map((o) => (o.id === offerId ? res.offer : o));
        message = res.message;
        if (res.outcome === 'accepted') message += ' ' + finalizeAgreedOffer(c, offerId, rng).map((e) => e.text).join(' ');
      });
      return message;
    },

    acceptOffer: (offerId) => {
      const msg = mutate((c, rng) => {
        const offer = c.offers.find((o) => o.id === offerId);
        if (!offer || offer.status !== 'open') return '';
        c.offers = c.offers.map((o) => (o.id === offerId ? acceptTerms(o) : o));
        return finalizeAgreedOffer(c, offerId, rng).map((e) => e.text).join(' ');
      });
      if (msg) get().showToast(msg, 'info');
    },

    rejectOffer: (offerId) => {
      mutate((c) => {
        const offer = c.offers.find((o) => o.id === offerId);
        if (offer) offer.status = 'refused';
      });
      get().showToast('Offre déclinée.', 'info');
    },

    switchAgent: (tier) => {
      let ok = false;
      const msg = mutate((c, rng) => {
        const r = changeAgent(c, tier, rng);
        ok = r.ok;
        return r.message;
      });
      get().showToast(msg, ok ? 'success' : 'error');
    },

    askForTransfer: () => {
      const msg = mutate((c) => requestTransfer(c));
      get().showToast(msg, 'info');
    },

    perform: (fn) => {
      const msg = mutate(fn);
      if (msg) get().showToast(msg, 'info');
    },

    afterCareerAct: (fn) => {
      const msg = mutate((c, rng) => {
        const out = fn(c, rng);
        if (c.afterCareer?.mode === 'coach') sanitizeCoach(c.afterCareer);
        return out;
      });
      if (msg) get().showToast(msg, 'info');
    },

    afterCareerAdvance: (weeks = 1) => {
      mutate((c, rng) => {
        for (let i = 0; i < weeks; i++) {
          const ac = c.afterCareer;
          if (!ac || !ac.active) break;
          const startYear = ac.year;
          advanceAfterCareer(c, rng);
          if (c.afterCareer && c.afterCareer.year !== startYear) break;
          // Entraîneur : un événement du vestiaire attend une réponse.
          if ((c.afterCareer?.mode === 'coach' && c.afterCareer.coach?.event) || (c.afterCareer?.mode === 'owner' && c.afterCareer.owner?.event) || (c.afterCareer?.mode === 'agent' && c.afterCareer.agency?.pro?.event)) break;
          // Vie privée : un événement attend une décision.
          if (c.pendingEvents.length > 0) break;
        }
      });
    },

    claimSetPiece: (kind, mode) => {
      let gained = false;
      const msg = mutate((c, rng) => {
        const res = mode === 'negotiate' ? negotiateSetPieceRole(c, kind, rng) : challengeSetPieceStar(c, kind, rng);
        gained = c.setPieces.roles[kind];
        return res;
      });
      if (msg) get().showToast(msg, gained ? 'success' : 'error');
    },

    housingAction: (id, action) => {
      let ok = true;
      const msg = mutate((c) => {
        if (action === 'move') return moveHousing(c, id);
        const r = action === 'buy' ? buyHousing(c, id) : sellHousing(c, id);
        ok = r.ok;
        return r.message;
      });
      get().showToast(msg, ok ? 'success' : 'error');
    },

    staffToggle: (id) => {
      const msg = mutate((c) => toggleStaff(c, id));
      get().showToast(msg, 'info');
    },

    investIn: (productId, amount) => {
      let ok = true;
      const msg = mutate((c) => {
        const r = invest(c, productId, amount);
        ok = r.ok;
        return r.message;
      });
      get().showToast(msg, ok ? 'success' : 'error');
    },

    withdrawFrom: (productId) => {
      let ok = true;
      const msg = mutate((c) => {
        const r = withdraw(c, productId);
        ok = r.ok;
        return r.message;
      });
      get().showToast(msg, ok ? 'success' : 'error');
    },

    setPlannedAction: (index, action) => {
      const { career } = get();
      if (!career) return;
      const planned = [...career.plannedActions];
      while (planned.length < 3) planned.push(null);
      planned[index] = action;
      commit({ ...career, plannedActions: planned.slice(0, 3) });
    },

    setSecondaryTarget: (position) => {
      const { career } = get();
      if (!career) return;
      commit({ ...career, secondaryTarget: position });
    },

    nextWeek: () => {
      const { career, pendingWeek, liveMatch } = get();
      if (!career || liveMatch || career.retired) return;
      if (!pendingWeek && career.pendingEvents.length > 0) return;
      if (career.league && !pendingWeek) {
        void runLeagueGate({
          getCareer: () => get().career,
          commit: (c) => commit(c, true),
          toast: (t) => get().showToast(t, 'info'),
          proceed: () => {
            const c = get().career;
            if (c && !get().pendingWeek && !get().liveMatch) continueWeek(startWeek(c));
          },
        });
        return;
      }
      const week = pendingWeek ?? startWeek(career);
      continueWeek(week);
    },

    simulateUntilEvent: () => {
      let { career } = get();
      if (!career || get().pendingWeek || career.pendingEvents.length > 0 || career.retired) return;
      if (career.league) return;
      const reports: WeekReport[] = [];
      for (let i = 0; i < 12; i++) {
        const res = advanceWeek(career);
        career = res.career;
        reports.push(res.report);
        if (shouldStopSimulation(career, res.report)) break;
        if (career.pendingEvents.length > 0) break;
      }
      set({ reports });
      commit(career);
    },

    simulateWeeks: (weeks) => {
      let { career } = get();
      if (!career || get().pendingWeek || career.pendingEvents.length > 0 || career.retired) return;
      if (career.league) {
        // En ligue : une seule semaine (match passé), après l'accord des amis.
        void runLeagueGate({
          getCareer: () => get().career,
          commit: (c) => commit(c, true),
          toast: (t) => get().showToast(t, 'info'),
          proceed: () => {
            const c = get().career;
            if (!c || get().pendingWeek) return;
            const res = advanceWeek(c);
            set({ reports: [res.report] });
            commit(res.career, true);
          },
        });
        return;
      }
      const reports: WeekReport[] = [];
      for (let i = 0; i < weeks; i++) {
        const wasInjured = !!career.player.injury;
        const res = advanceWeek(career);
        career = res.career;
        reports.push(res.report);
        if (res.report.seasonEnded || career.pendingEvents.length > 0) break;
        if (!wasInjured && career.player.injury) break;
      }
      set({ reports });
      commit(career);
    },

    dismissReports: () => set({ reports: [] }),

    closeCeremony: () => {
      const { career } = get();
      if (!career) return;
      commit({ ...career, pendingCeremony: null });
    },

    liveTick: () => {
      const { liveMatch, pendingWeek } = get();
      if (!liveMatch || !pendingWeek || liveMatch.finished || liveMatch.pending) return;
      set({ liveMatch: tickMinute(pendingWeek.career, liveMatch) });
    },

    liveChoose: (optionId) => {
      const { liveMatch, pendingWeek } = get();
      if (!liveMatch || !pendingWeek || !liveMatch.pending) return;
      set({ liveMatch: resolveMoment(pendingWeek.career, liveMatch, optionId) });
    },

    liveSkipToPause: () => {
      const { liveMatch, pendingWeek } = get();
      if (!liveMatch || !pendingWeek || liveMatch.pending) return;
      set({ liveMatch: runUntilPause(pendingWeek.career, liveMatch) });
    },

    liveAutoFinish: () => {
      const { liveMatch, pendingWeek } = get();
      if (!liveMatch || !pendingWeek) return;
      set({ liveMatch: autoFinish(pendingWeek.career, liveMatch) });
    },

    liveRequestSub: () => {
      const { liveMatch } = get();
      if (!liveMatch) return;
      set({ liveMatch: requestSubstitution(liveMatch) });
    },

    liveClose: () => {
      const { liveMatch, pendingWeek } = get();
      if (!liveMatch || !pendingWeek || !liveMatch.finished) return;
      const { career, report } = pendingWeek;
      const result = finalizeMatch(career, liveMatch);
      career.rngState = liveMatch.rngState;
      playWeekFixture(career, report, liveMatch.fixtureId, result);
      set({ liveMatch: null });
      continueWeek({ career, report });
    },

    replaceCareer: (career) => commit(career),

    refreshSlots: () => set({ slots: listSlots() }),

    startCreation: (slot) => set({ screen: 'creation', pendingSlot: slot, heritage: null, pendingLeague: null }),

    pendingLeague: null,
    startLeagueCreation: (link) => {
      const free = listSlots().find((s) => s.empty);
      if (!free) {
        get().showToast('Libère un emplacement de sauvegarde pour créer ton joueur de ligue.', 'error');
        return false;
      }
      set({ screen: 'creation', pendingSlot: free.slot, heritage: null, pendingLeague: link });
      return true;
    },

    cancelCreation: () => set({ screen: 'menu', pendingSlot: null, pendingLeague: null }),

    createNewCareer: (input) => {
      const slot = get().pendingSlot ?? 1;
      const league = get().pendingLeague;
      if (league) input = { ...input, scenario: null, worldSeed: league.worldSeed };
      const career = createCareer(input.scenario ? { ...input, clubId: scenarioClub(input) } : input);
      if (league) {
        career.league = league;
        set({ pendingLeague: null });
        void pushMember(career, false).catch((err: unknown) => get().showToast(err instanceof Error ? err.message : String(err), 'error'));
      }
      if (input.scenario) applyScenario(career, input.scenario);
      const heritage = get().heritage;
      if (heritage) {
        career.generation = heritage.generation;
        career.legacy = heritage.legacy;
        career.player.potential = Math.min(99, career.player.potential + heritage.potentialBonus);
        career.player.gauges.reputation = Math.min(100, career.player.gauges.reputation + heritage.reputationBonus);
        career.finances.balance += heritage.inheritance;
        if (heritage.inheritance > 0) {
          career.finances.transactions.unshift({ season: career.clock.year, week: 1, label: 'Héritage familial', amount: heritage.inheritance, category: 'divers' });
        }
      }
      set({ activeSlot: slot, pendingSlot: null, screen: 'game', pendingWeek: null, liveMatch: null, tab: 'home', heritage: null });
      commit(career, true);
      get().showToast(`Carrière créée sur l'emplacement ${slot}. Bienvenue chez les pros !`, 'success');
    },

    loadCareer: (slot) => {
      try {
        const data = readSlot(slot);
        if (!data) {
          get().showToast('Cet emplacement est vide.', 'error');
          return;
        }
        set({ career: data.career, activeSlot: slot, screen: 'game', pendingWeek: null, liveMatch: null, tab: 'home', lastSavedAt: data.savedAt });
      } catch (err) {
        get().showToast(errorMessage(err), 'error');
      }
    },

    deleteCareer: (slot) => {
      deleteSlot(slot);
      queueDelete(slot);
      const { activeSlot } = get();
      set({ slots: listSlots(), ...(activeSlot === slot ? { career: null, activeSlot: null } : {}) });
      get().showToast(`Emplacement ${slot} supprimé.`, 'info');
    },

    saveNow: () => {
      const { career } = get();
      if (!career) return;
      commit(career, true);
      get().showToast('Partie sauvegardée.', 'success');
    },

    openEditor: (open) => set({ screen: open ? 'editor' : 'menu' }),

    quitToMenu: () => {
      const { career } = get();
      if (career) commit(career, true);
      set({ screen: 'menu', career: null, activeSlot: null, slots: listSlots(), reports: [], pendingWeek: null, liveMatch: null });
      if (useCloudStore.getState().email) void syncNow();
    },

    setTab: (tab) => set({ tab }),

    markMessageRead: (id) => {
      const { career } = get();
      if (!career) return;
      const target = career.inbox.find((m) => m.id === id);
      if (!target || target.read) return;
      commit({ ...career, inbox: career.inbox.map((m) => (m.id === id ? { ...m, read: true } : m)) });
    },

    markAllRead: () => {
      const { career } = get();
      if (!career) return;
      commit({ ...career, inbox: career.inbox.map((m) => ({ ...m, read: true })) });
    },

    deleteMessage: (id) => {
      const { career } = get();
      if (!career) return;
      commit({ ...career, inbox: career.inbox.filter((m) => m.id !== id) });
    },

    updateSettings: (patch) => {
      const { career } = get();
      if (!career) return;
      commit({ ...career, settings: { ...career.settings, ...patch } }, true);
    },

    exportActive: () => {
      const { career } = get();
      if (!career) return;
      downloadCareer(career);
      get().showToast('Fichier de sauvegarde exporté.', 'success');
    },

    exportSlot: (slot) => {
      try {
        const data = readSlot(slot);
        if (!data) {
          get().showToast('Cet emplacement est vide.', 'error');
          return;
        }
        downloadCareer(data.career);
        get().showToast(`Emplacement ${slot} exporté.`, 'success');
      } catch (err) {
        get().showToast(errorMessage(err), 'error');
      }
    },

    importIntoSlot: (slot, text) => {
      try {
        const { career } = parseSave(text);
        writeSlot(slot, career);
        queueUpload(slot);
        set({ slots: listSlots() });
        get().showToast(`Carrière de ${career.player.firstName} ${career.player.lastName} importée sur l'emplacement ${slot}.`, 'success');
        return true;
      } catch (err) {
        get().showToast(errorMessage(err), 'error');
        return false;
      }
    },

    showToast: (message, kind = 'info') => {
      const id = ++toastCounter;
      set({ toast: { id, message, kind } });
      setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 3_500);
    },

    dismissToast: () => set({ toast: null }),
  };
});

// ---------------------------------------------------------------------------
// Sélecteurs dérivés
// ---------------------------------------------------------------------------

/** Migration des sauvegardes (v1 → v4), exposée pour les outils et les tests. */
export { migrateSaveData } from './saveManager';

export interface CareerView {
  career: Career;
  club: ClubDef;
  league: LeagueDef;
  gen: number;
  value: number;
  yearsLeft: number;
  unread: number;
}

/** Données dérivées de la carrière active (club, ligue, GEN, valeur). */
export function deriveCareerView(career: Career): CareerView {
  const club = getClub(career.clubId);
  const league = getLeague(clubLeagueId(career, career.clubId));
  const gen = computeGen(career.player.attributes, career.player.position);
  const yearsLeft = contractYearsLeft(career.contract, career.clock);
  const value = marketValue({
    gen,
    age: career.player.age,
    yearsLeft,
    leagueId: league.id,
    reputation: career.player.gauges.reputation,
  });
  return { career, club, league, gen, value, yearsLeft, unread: career.inbox.filter((m) => !m.read).length };
}
