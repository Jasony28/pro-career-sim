import { create } from 'zustand';
import type { Career } from './types';
import { currentWeekIndex, reconcileLeague, weekIndex } from '../engine/league';
import { SEASON_WEEKS } from '../engine/time';
import { leagueWorldHooks } from '../engine/world';
import { fetchMembers, fetchReports, pushMember, watchMembers } from '../cloud/leagueSync';

// ============================================================================
// Ligue entre amis : « Suivant » = je suis prêt. La semaine se joue quand
// tous les amis ont cliqué, après avoir intégré leurs derniers résultats.
// ============================================================================

interface LeagueWaitState {
  waiting: boolean;
  /** Amis qui n'ont pas encore cliqué « Suivant ». */
  names: string[];
  alone: boolean;
  error: string | null;
  cancel: () => void;
}

export const useLeagueWait = create<LeagueWaitState>(() => ({ waiting: false, names: [], alone: false, error: null, cancel: () => {} }));

interface GateDeps {
  getCareer: () => Career | null;
  commit: (career: Career) => void;
  proceed: () => void;
  toast: (text: string) => void;
}

let running = false;

export async function runLeagueGate(deps: GateDeps): Promise<void> {
  const start = deps.getCareer();
  const lg = start?.league;
  if (!start || !lg || running) return;
  running = true;
  let cancelled = false;
  let wake: (() => void) | null = null;
  const close = (): void => {
    cancelled = true;
    wake?.();
    useLeagueWait.setState({ waiting: false, names: [], error: null });
  };
  useLeagueWait.setState({ waiting: true, names: [], alone: false, error: null, cancel: close });
  let unwatch: () => void = () => {};
  try {
    const wi = currentWeekIndex(start);
    await pushMember(start, true);
    const sent = deps.getCareer();
    if (sent?.league) {
      const copy = structuredClone(sent);
      copy.league!.outbox = {};
      deps.commit(copy);
    }
    unwatch = await watchMembers(lg.id, () => wake?.());
    let members = await fetchMembers(lg.id);
    for (;;) {
      // Un ami à la retraite (plus de club) n'est plus attendu.
      const others = members.filter((m) => m.userId !== lg.userId && !(m.clubId === null && m.readyWeek > 0));
      const missing = others.filter((m) => m.readyWeek < wi);
      const alone = others.length === 0;
      if (!alone && missing.length === 0) break;
      useLeagueWait.setState({ alone, names: missing.map((m) => (m.clubId ? m.name : `${m.name} (crée son joueur)`)) });
      await new Promise<void>((resolve) => {
        wake = resolve;
        setTimeout(resolve, 5000);
      });
      wake = null;
      if (cancelled) return;
      members = await fetchMembers(lg.id);
    }
    if (cancelled) return;
    const current = deps.getCareer();
    if (!current?.league) return;
    const { year, week } = current.clock;
    const through = week === 1 ? weekIndex(year - 1, SEASON_WEEKS) : wi - 1;
    const reports = await fetchReports(lg.id, current.league.syncedThrough, through);
    const next = structuredClone(current);
    next.league!.members = members;
    const out = reconcileLeague(next, reports, through, leagueWorldHooks);
    deps.commit(next);
    useLeagueWait.setState({ waiting: false, names: [], error: null });
    for (const t of out.texts) deps.toast(t);
    deps.proceed();
  } catch (err) {
    if (!cancelled) useLeagueWait.setState({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    unwatch();
    running = false;
  }
}
