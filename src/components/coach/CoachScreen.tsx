import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeftRight, Award, Building2, ChevronLeft, Download, Home, House, Save, Settings, Trophy, Upload, Users, Wallet } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getPhilosophy } from '../../data/coach';
import { ensureCoach } from '../../engine/coachCareer';
import { rankOf } from '../../engine/management';
import { formatMoneyShort } from '../../engine/finance';
import { seasonLabel } from '../../engine/time';
import { haptic } from '../../native/native';
import { ClubCrest } from '../ui/ClubCrest';
import { GenBadge } from '../ui/GenBadge';
import { StatBar, toneFor, toneText } from '../ui/StatBar';
import { SettingsDrawer } from '../layout/SettingsDrawer';
import { useUiStore } from '../layout/uiStore';
import { EventModal } from '../modals/EventModal';
import { LifeTab } from '../life/LifeTab';
import { ProfileTab } from '../career/ProfileTab';
import { CoachLive } from './CoachLive';
import { CoachHome } from './CoachHome';
import { CoachTeam } from './CoachTeam';
import { CoachSeason } from './CoachSeason';
import { CoachMarket, transferWindow } from './CoachMarket';
import { CoachCareerTab } from './CoachCareerTab';
import { CoachDialogs } from './CoachDialogs';

export type CoachTabId = 'home' | 'team' | 'season' | 'market' | 'career' | 'life' | 'legend';

interface NavItem {
  id: Exclude<CoachTabId, 'legend'>;
  label: string;
  short: string;
  icon: LucideIcon;
}

const NAV: NavItem[] = [
  { id: 'home', label: 'Accueil', short: 'Accueil', icon: House },
  { id: 'team', label: 'Équipe', short: 'Équipe', icon: Users },
  { id: 'season', label: 'Saison', short: 'Saison', icon: Trophy },
  { id: 'market', label: 'Mercato', short: 'Mercato', icon: ArrowLeftRight },
  { id: 'career', label: 'Carrière', short: 'Carrière', icon: Award },
  { id: 'life', label: 'Vie & Finances', short: 'Vie', icon: Wallet },
];

let rememberedTab: CoachTabId = 'home';

/** Navigation entre onglets (utilisable depuis les cartes). */
export const coachNav = { go: (_t: CoachTabId) => {} };

function timeAgo(iso: string | null): string {
  if (!iso) return 'jamais';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  return new Date(iso).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

/** Phase de la saison d'entraîneur. */
export function coachPhase(ac: AfterCareerState): string {
  if (ac.unemployed || !ac.club) return 'Sans club';
  if (ac.week <= 2) return 'Préparation estivale';
  const win = transferWindow(ac);
  if (win) return 'Mercato ouvert';
  if (ac.week >= ac.seasonWeeks - 4) return 'Sprint final';
  return 'Championnat';
}

function MiniIndicator({ icon, value, tone, label }: { icon: ReactNode; value: ReactNode; tone: string; label: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/10 bg-slate-900/90 px-1.5 py-1 text-xs min-[400px]:px-2" title={label} aria-label={`${label} : ${String(value)}`}>
      <span className="text-slate-500">{icon}</span>
      <span className={`font-semibold tabular-nums ${tone}`}>{value}</span>
    </span>
  );
}

function CoachTopBar({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const club = ac.club && !ac.unemployed ? getClub(ac.club.clubId) : null;
  const balance = career.finances.balance;
  const balanceTone = balance < 0 ? 'text-rose-400' : 'text-emerald-400';
  const conf = ac.club && !ac.unemployed ? Math.round(ac.club.boardConfidence) : null;
  const coh = ac.coach && !ac.unemployed ? Math.round(ac.coach.cohesion) : null;
  const week = Math.min(ac.week, ac.seasonWeeks);
  return (
    <header className="pt-safe relative z-30 shrink-0 border-b border-white/10 bg-slate-950/95 backdrop-blur">
      <div className="flex h-14 items-center gap-2 px-3 lg:hidden">
        {club ? (
          <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/10" style={{ background: `linear-gradient(135deg, ${club.colors.primary} 50%, ${club.colors.secondary} 50%)` }} aria-label={club.name} />
        ) : (
          <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-slate-700 ring-2 ring-white/10" />
        )}
        <span className="flex min-w-0 flex-col leading-tight tabular-nums">
          <span className="truncate text-xs font-semibold text-slate-200">
            Sem. {week}/{ac.seasonWeeks}
          </span>
          <span className="truncate text-[10px] text-slate-500">{seasonLabel(ac.year)}</span>
        </span>
        <div className="ml-auto flex items-center gap-1">
          {conf !== null && <MiniIndicator icon={<Building2 className="h-3.5 w-3.5" />} value={`${conf}%`} tone={toneText(toneFor(conf))} label="Confiance du conseil" />}
          {coh !== null && <MiniIndicator icon={<Users className="h-3.5 w-3.5" />} value={`${coh}%`} tone={toneText(toneFor(coh))} label="Cohésion" />}
          <MiniIndicator icon={<Wallet className="h-3.5 w-3.5" />} value={formatMoneyShort(balance)} tone={balanceTone} label="Patrimoine" />
        </div>
        <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Paramètres et sauvegarde" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-900 hover:text-white">
          <Settings className="h-5 w-5" />
        </button>
      </div>
      <div className="mx-auto hidden h-14 max-w-7xl items-center gap-6 px-6 lg:flex">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {club ? `${club.name}${ac.league?.youth ? ' U19' : ''}` : 'Entraîneur sans club'}
            {club && ac.league && <span className="ml-2 text-xs font-normal text-slate-400">{ac.league.name} · {rankOf(ac.league, club.id)}e</span>}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            Saison {seasonLabel(ac.year)} · Semaine {week}/{ac.seasonWeeks} · <span className="text-sky-400">{coachPhase(ac)}</span>
          </p>
        </div>
        {conf !== null && coh !== null && ac.club && (
          <div className="ml-auto grid w-[480px] grid-cols-3 gap-4">
            <StatBar label="Conseil" value={conf} size="sm" />
            <StatBar label="Cohésion" value={coh} size="sm" />
            <StatBar label="Supporters" value={ac.club.fanMood} size="sm" />
          </div>
        )}
        <div className={`text-right ${conf === null ? 'ml-auto' : ''}`}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Patrimoine</p>
          <p className={`text-sm font-semibold tabular-nums ${balanceTone}`}>{formatMoneyShort(balance)}</p>
        </div>
      </div>
    </header>
  );
}

function CoachSidebar({ career, ac, tab, setTab, badges }: { career: Career; ac: AfterCareerState; tab: CoachTabId; setTab: (t: CoachTabId) => void; badges: Partial<Record<CoachTabId, number>> }) {
  const saveNow = useGameStore((s) => s.saveNow);
  const exportActive = useGameStore((s) => s.exportActive);
  const lastSavedAt = useGameStore((s) => s.lastSavedAt);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const coach = ac.coach;
  const club = ac.club && !ac.unemployed ? getClub(ac.club.clubId) : null;
  const philo = getPhilosophy(coach?.philosophy);
  return (
    <aside className="no-scrollbar hidden h-full w-60 shrink-0 flex-col overflow-y-auto border-r border-white/10 bg-slate-950 lg:flex">
      <div className="m-3 rounded-2xl border border-white/10 bg-slate-900/90 p-3" style={club ? { backgroundImage: `linear-gradient(135deg, ${club.colors.primary}26, transparent 70%)` } : undefined}>
        <div className="flex items-center gap-3">
          <GenBadge gen={coach?.reputation ?? 0} size={46} label="RÉP" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">
              {career.player.firstName.charAt(0)}. {career.player.lastName}
            </p>
            <p className="truncate text-xs text-slate-400">Entraîneur{philo ? ` · ${philo.label}` : ''}</p>
            <p className="text-xs tabular-nums text-slate-500">{career.player.age} ans</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-white/5 pt-2">
          {club ? (
            <>
              <ClubCrest club={club} size={20} />
              <span className="truncate text-xs font-medium text-slate-300">
                {club.name}
                {ac.league?.youth ? ' U19' : ''}
              </span>
            </>
          ) : (
            <span className="text-xs text-slate-500">Sans club</span>
          )}
        </div>
      </div>
      <nav className="flex-1 px-3" aria-label="Navigation de l'entraîneur">
        <ul className="space-y-1">
          {NAV.map((item, i) => {
            const active = tab === item.id;
            const Icon = item.icon;
            const badge = badges[item.id] ?? 0;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-keyshortcuts={String(i + 1)}
                  className={`flex min-h-11 w-full select-none items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'}`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {badge > 0 && <span className="rounded-full bg-rose-500 px-2 text-xs font-bold text-white tabular-nums">{badge}</span>}
                  <kbd className="rounded border border-white/10 px-1.5 text-[10px] font-medium text-slate-600">{i + 1}</kbd>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-1 border-t border-white/10 p-3">
        <button type="button" onClick={saveNow} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-xs text-slate-500 hover:bg-slate-900 hover:text-slate-200" title="Sauvegarder maintenant">
          <Save className="h-4 w-4 shrink-0" />
          <span className="min-w-0">
            <span className="block text-slate-300">Sauvegarde auto</span>
            <span className="block truncate">{timeAgo(lastSavedAt)}</span>
          </span>
        </button>
        <div className="grid grid-cols-2 gap-1">
          <button type="button" onClick={exportActive} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-xs text-slate-400 hover:bg-slate-900 hover:text-slate-100">
            <Download className="h-4 w-4" /> Export
          </button>
          <button type="button" onClick={() => setSettingsOpen(true)} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-xs text-slate-400 hover:bg-slate-900 hover:text-slate-100" title="Importer une sauvegarde JSON (dans les paramètres)">
            <Upload className="h-4 w-4" /> Import
          </button>
        </div>
        <button type="button" onClick={() => setSettingsOpen(true)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-400 hover:bg-slate-900 hover:text-slate-100">
          <Settings className="h-4 w-4" /> Paramètres
        </button>
        <button type="button" onClick={quitToMenu} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-400 hover:bg-slate-900 hover:text-slate-100">
          <Home className="h-4 w-4" /> Menu principal
        </button>
      </div>
    </aside>
  );
}

function CoachBottomNav({ tab, setTab, badges }: { tab: CoachTabId; setTab: (t: CoachTabId) => void; badges: Partial<Record<CoachTabId, number>> }) {
  return (
    <nav className="pb-safe relative z-30 shrink-0 border-t border-white/10 bg-slate-950/95 backdrop-blur lg:hidden" aria-label="Navigation de l'entraîneur">
      <ul className="mx-auto grid h-16 max-w-2xl grid-cols-6">
        {NAV.map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          const badge = badges[item.id] ?? 0;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  if (item.id !== tab) haptic('tap');
                  setTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full min-h-[48px] w-full select-none flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${active ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-200'}`}
              >
                {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-emerald-400" />}
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 && <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold leading-4 text-white tabular-nums">{badge > 9 ? '9+' : badge}</span>}
                </span>
                <span>{item.short}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Mode Entraîneur : même organisation que le jeu de base (barre latérale PC, barre du haut, onglets en bas). */
export function CoachScreen() {
  const career = useGameStore((s) => s.career);
  const act = useGameStore((s) => s.afterCareerAct);
  const [tab, setTabState] = useState<CoachTabId>(rememberedTab);
  const setTab = (t: CoachTabId) => {
    rememberedTab = t;
    setTabState(t);
  };
  coachNav.go = setTab;
  const ac = career?.afterCareer;
  const needsCoach = ac?.mode === 'coach' && !ac.coach;
  useEffect(() => {
    if (needsCoach) act((c) => void ensureCoach(c));
  }, [needsCoach, act]);

  // Raccourcis clavier 1 → 6
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const item = NAV[Number(e.key) - 1];
      if (item) setTab(item.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!career || !ac) return null;
  const coach = ac.coach;
  const unread = career.inbox.filter((m) => !m.read).length;
  const badges: Partial<Record<CoachTabId, number>> = {
    home: unread + (ac.poachOffer ? 1 : 0),
    market: ac.mercato?.bids.length ?? 0,
    career: (coach?.skillPoints ?? 0) + (ac.jobOffers.length > 0 && !ac.unemployed ? 1 : 0),
  };

  return (
    <div className="app-shell flex h-[100dvh] overflow-hidden bg-slate-950">
      <CoachSidebar career={career} ac={ac} tab={tab} setTab={setTab} badges={badges} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <CoachTopBar career={career} ac={ac} />
        <main className="main-pad mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col pb-2 pt-2 lg:pb-5 lg:pt-4">
          {tab === 'home' && <CoachHome career={career} ac={ac} />}
          {tab === 'team' && <CoachTeam ac={ac} />}
          {tab === 'season' && <CoachSeason ac={ac} />}
          {tab === 'market' && <CoachMarket ac={ac} />}
          {tab === 'career' && <CoachCareerTab career={career} ac={ac} onLegend={() => setTab('legend')} />}
          {tab === 'life' && <LifeTab />}
          {tab === 'legend' && (
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              <button type="button" onClick={() => setTab('career')} className="flex min-h-10 w-fit items-center gap-1.5 rounded-xl px-2 text-sm text-slate-400 hover:bg-slate-900 hover:text-white">
                <ChevronLeft className="h-4 w-4" /> Retour à ma carrière d'entraîneur
              </button>
              <div className="flex min-h-0 flex-1 flex-col">
                <ProfileTab />
              </div>
            </div>
          )}
        </main>
        <CoachBottomNav tab={tab === 'legend' ? 'career' : tab} setTab={setTab} badges={badges} />
      </div>
      <SettingsDrawer />
      <CoachDialogs career={career} ac={ac} />
      {coach?.live && ac.club && <CoachLive ac={ac} />}
      <EventModal />
    </div>
  );
}
