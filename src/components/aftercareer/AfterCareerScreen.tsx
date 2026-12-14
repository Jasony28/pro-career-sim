import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Briefcase, ChevronsRight, ClipboardList, Home, LogOut, Play, Settings, Trophy, UserRound, Wallet } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState } from '../../store/types';
import { getDiploma } from '../../data/afterCareer';
import { leaveMode } from '../../engine/afterCareer';
import { ensureOwner } from '../../engine/ownerCareer';
import { agencyBlocked, ensureAgency } from '../../engine/agency';
import { ensureCoach, myFixtureThisWeek, startCoachLiveMatch } from '../../engine/coachCareer';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { CoachMode, coachBlocked } from './CoachMode';
import { OwnerMode, ownerBlocked } from './OwnerMode';
import { AgentMode } from './AgentMode';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useUiStore } from '../layout/uiStore';
import { SettingsDrawer } from '../layout/SettingsDrawer';
import { Inbox } from '../layout/Inbox';
import { EventModal } from '../modals/EventModal';
import { LifeTab } from '../life/LifeTab';
import { ProfileTab } from '../career/ProfileTab';

const MODE_LABEL: Record<AfterCareerState['mode'], string> = { coach: 'Entraîneur', owner: 'Président', agent: 'Agent de joueurs' };

/** Écran principal de l'après-carrière. */
type AfterTab = 'work' | 'life' | 'journal' | 'profile';
let rememberedTab: AfterTab = 'work';

const WORK_LABEL: Record<AfterCareerState['mode'], string> = { coach: 'Banc', owner: 'Club', agent: 'Agence' };

/** Écran principal de l'après-carrière : même organisation que le jeu (onglets en bas). */
export function AfterCareerScreen() {
  const career = useGameStore((s) => s.career);
  const advance = useGameStore((s) => s.afterCareerAdvance);
  const act = useGameStore((s) => s.afterCareerAct);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [tab, setTabState] = useState<AfterTab>(rememberedTab);
  const setTab = (t: AfterTab) => {
    rememberedTab = t;
    setTabState(t);
  };
  const ac = career?.afterCareer;
  // Anciennes sauvegardes : crée le profil d'entraîneur 2.0.
  const needsCoach = ac?.mode === 'coach' && !ac.coach;
  useEffect(() => {
    if (needsCoach) act((c) => void ensureCoach(c));
  }, [needsCoach, act]);
  // Anciennes sauvegardes : crée le profil de président 2.0 (et un vrai effectif).
  const needsOwner = ac?.mode === 'owner' && !!ac.club && !ac.owner;
  useEffect(() => {
    if (needsOwner) act((c, rng) => void ensureOwner(c, rng));
  }, [needsOwner, act]);
  // Anciennes sauvegardes : agence 2.0.
  const needsAgency = ac?.mode === 'agent' && !!ac.agency && !ac.agency.pro;
  useEffect(() => {
    if (needsAgency) act((c, rng) => void ensureAgency(c.afterCareer, rng));
  }, [needsAgency, act]);
  if (!career || !ac) return null;
  const name = `${career.player.firstName} ${career.player.lastName}`;
  const idle = (ac.mode === 'owner' && !ac.club) || (ac.mode === 'coach' && ac.unemployed);
  const lifePending = career.pendingEvents.length > 0;
  const blocked = coachBlocked(ac) || ownerBlocked(ac) || agencyBlocked(ac) || lifePending || (ac.mode === 'coach' && ac.unemployed && ac.jobOffers.length > 0);
  const liveAvailable = ac.mode === 'coach' && !blocked && !!myFixtureThisWeek(ac);
  const unread = career.inbox.filter((m) => !m.read).length;
  const tabs: Array<{ id: AfterTab; label: string; icon: ReactNode; badge?: number }> = [
    { id: 'work', label: WORK_LABEL[ac.mode], icon: <Briefcase className="h-5 w-5" /> },
    { id: 'life', label: 'Vie', icon: <Wallet className="h-5 w-5" /> },
    { id: 'journal', label: 'Journal', icon: <ClipboardList className="h-5 w-5" />, badge: unread },
    { id: 'profile', label: 'Profil', icon: <UserRound className="h-5 w-5" /> },
  ];

  return (
    <div className="app-shell pt-safe flex h-[100dvh] flex-col overflow-hidden bg-gradient-to-b from-indigo-950/40 via-slate-950 to-slate-950">
      <header className="z-20 shrink-0 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="main-pad mx-auto flex max-w-6xl items-center justify-between gap-2 py-2">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-300">
              {MODE_LABEL[ac.mode]} · {name}
            </p>
            <p className="truncate text-xs text-slate-400">
              Saison {ac.year} · sem. {Math.min(ac.week, ac.seasonWeeks)}/{ac.seasonWeeks} · {career.player.age} ans · <span className="text-emerald-300">{formatMoneyShort(career.finances.balance)}</span> · {getDiploma(career.diplomas.level).name}
            </p>
          </div>
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={quitToMenu} aria-label="Menu principal" className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-900 hover:text-white">
              <Home className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Paramètres et sauvegarde" className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-900 hover:text-white">
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="main-pad mx-auto flex max-w-6xl gap-2 overflow-x-auto pb-2 no-scrollbar">
          {liveAvailable && (
            <Button className="min-h-10 shrink-0 px-3 text-xs" onClick={() => act((c, rng) => startCoachLiveMatch(c, rng))} icon={<Play className="h-4 w-4" />}>
              Vivre le match
            </Button>
          )}
          <Button variant={liveAvailable ? 'secondary' : 'primary'} className="min-h-10 shrink-0 px-3 text-xs" onClick={() => advance(1)} icon={<ChevronsRight className="h-4 w-4" />} disabled={blocked}>
            {idle ? 'Attendre une semaine' : liveAvailable ? 'Simuler' : 'Semaine suivante'}
          </Button>
          <Button variant="secondary" className="min-h-10 shrink-0 px-3 text-xs" onClick={() => advance(80)} disabled={blocked}>
            Fin de saison
          </Button>
          {(lifePending || ownerBlocked(ac) || agencyBlocked(ac)) && <span className="self-center text-xs text-amber-300">Une décision t'attend.</span>}
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        {tab === 'work' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="main-pad mx-auto max-w-6xl py-4">
              {ac.mode === 'coach' && <CoachMode career={career} ac={ac} />}
              {ac.mode === 'owner' && <OwnerMode career={career} ac={ac} />}
              {ac.mode === 'agent' && <AgentMode career={career} ac={ac} />}
            </div>
          </div>
        )}
        {tab === 'life' && (
          <div className="main-pad mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col py-2">
            <LifeTab />
          </div>
        )}
        {tab === 'profile' && (
          <div className="main-pad mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col py-2">
            <ProfileTab />
          </div>
        )}
        {tab === 'journal' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="main-pad mx-auto grid max-w-6xl gap-4 py-4 lg:grid-cols-2">
              <JournalCard ac={ac} />
              <HistoryCard ac={ac} />
              <div className="lg:col-span-2">
                <Inbox />
              </div>
              <Card title="Nouvelle voie" icon={<LogOut className="h-4 w-4" />}>
                <p className="text-sm text-slate-400">Entraîneur, président ou agent : tu peux changer d'aventure à tout moment. Ton historique et tes trophées sont conservés.</p>
                <Button variant="danger" className="mt-3" onClick={() => setConfirmLeave(true)} icon={<LogOut className="h-4 w-4" />}>
                  Changer de voie
                </Button>
              </Card>
            </div>
          </div>
        )}
      </main>
      <nav className="pb-safe relative z-30 shrink-0 border-t border-white/10 bg-slate-950/95 backdrop-blur" aria-label="Navigation de l'après-carrière">
        <ul className="mx-auto grid h-16 max-w-2xl grid-cols-4">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setTab(t.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex h-full min-h-[48px] w-full select-none flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${active ? 'text-indigo-300' : 'text-slate-500 hover:text-slate-200'}`}
                >
                  {active && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-indigo-400" />}
                  <span className="relative">
                    {t.icon}
                    {(t.badge ?? 0) > 0 && <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold leading-4 text-white tabular-nums">{(t.badge ?? 0) > 9 ? '9+' : t.badge}</span>}
                  </span>
                  <span>{t.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <SettingsDrawer />
      <EventModal />
      <ConfirmDialog
        open={confirmLeave}
        title="Changer de voie ?"
        confirmLabel="Tourner la page"
        danger
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          act((c) => leaveMode(c));
        }}
      >
        Tu quittes ton rôle actuel ({MODE_LABEL[ac.mode].toLowerCase()}) pour revenir au bilan de légende et choisir une autre aventure. Ton historique et tes trophées sont conservés.
        {ac.mode === 'owner' && ac.club ? ' Tu dois d\'abord revendre ton club.' : ''}
      </ConfirmDialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Éléments communs
// ---------------------------------------------------------------------------

function JournalCard({ ac }: { ac: AfterCareerState }) {
  return (
    <Card title="Journal" icon={<ClipboardList className="h-4 w-4" />}>
      {ac.log.length === 0 ? (
        <p className="text-sm text-slate-400">Rien à signaler pour l'instant.</p>
      ) : (
        <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1 text-sm scrollbar-thin">
          {ac.log.slice(0, 30).map((l, i) => (
            <li key={i} className="flex gap-2">
              <span className="shrink-0 text-xs text-slate-500">
                {l.year} S{l.week}
              </span>
              <span className={l.tone === 'good' ? 'text-emerald-300' : l.tone === 'bad' ? 'text-rose-300' : 'text-slate-300'}>{l.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function HistoryCard({ ac }: { ac: AfterCareerState }) {
  return (
    <Card title="Palmarès & parcours" icon={<Trophy className="h-4 w-4" />} action={<Badge>{ac.trophies.length} trophée(s)</Badge>}>
      {ac.trophies.length > 0 && <p className="mb-2 text-sm text-amber-200">{ac.trophies.join(' · ')}</p>}
      {ac.history.length === 0 ? (
        <p className="text-sm text-slate-400">Ta première saison est en cours.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {[...ac.history].reverse().map((h, i) => (
            <li key={i} className="rounded-lg bg-slate-950/60 px-3 py-2">
              <p className="font-semibold">
                {h.year} · {h.label}
              </p>
              <p className="text-xs text-slate-400">{h.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}


// ---------------------------------------------------------------------------
