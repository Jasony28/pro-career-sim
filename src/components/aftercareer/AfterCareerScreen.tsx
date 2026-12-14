import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Briefcase, Building2, ChevronsRight, ClipboardList, Crown, Home, LogOut, Play, Search, Settings, Trophy, UserRound, Users, Wallet } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getLeague } from '../../data/leagues';
import { SCOUT_REGIONS, STADIUM_EXPANSIONS, TICKET_PRICES, getDiploma } from '../../data/afterCareer';
import {
  attendance,
  buyClub,
  clubPrice,
  hireCoach,
  injectFunds,
  investInSquad,
  leaveMode,
  purchasableClubs,
  sellClub,
  setTicketPrice,
  startExpansion,
  strengthPointCost,
} from '../../engine/afterCareer';
import { agentWindowOpen, answerOffer, careForClient, observeProspect, offerCommission, potentialRange, scoutRegion, signChance, signProspect } from '../../engine/agency';
import { ensureCoach, myFixtureThisWeek, startCoachLiveMatch } from '../../engine/coachCareer';
import { rankOf } from '../../engine/management';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { CoachMode, coachBlocked } from './CoachMode';
import { Chip, LeagueTable, MatchCard, Tabs } from './shared';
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
  if (!career || !ac) return null;
  const name = `${career.player.firstName} ${career.player.lastName}`;
  const idle = (ac.mode === 'owner' && !ac.club) || (ac.mode === 'coach' && ac.unemployed);
  const lifePending = career.pendingEvents.length > 0;
  const blocked = coachBlocked(ac) || lifePending || (ac.mode === 'coach' && ac.unemployed && ac.jobOffers.length > 0);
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
          {lifePending && <span className="self-center text-xs text-amber-300">Une décision t'attend.</span>}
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
// Mode Président
// ---------------------------------------------------------------------------

type OwnerTab = 'dashboard' | 'stadium' | 'sport' | 'table';

function OwnerMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<OwnerTab>('dashboard');
  const act = useGameStore((s) => s.afterCareerAct);
  if (!ac.club || !ac.league) {
    const clubs = purchasableClubs(career);
    return (
      <Card title="Racheter un club" icon={<Crown className="h-4 w-4" />}>
        <p className="mb-3 text-sm text-slate-400">Ton patrimoine : {formatMoneyShort(career.finances.balance)}. Voici les clubs les plus prestigieux à ta portée.</p>
        {clubs.length === 0 ? (
          <EmptyState icon={<Crown className="h-6 w-6" />} title="Aucun club à ta portée">
            Il te faut davantage de patrimoine : essaie d'abord le métier d'agent ou d'entraîneur.
          </EmptyState>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {clubs.map((id) => (
              <li key={id} className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
                <ClubCrest club={getClub(id)} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{getClub(id).name}</p>
                  <p className="text-xs text-slate-400">
                    {getLeague(getClub(id).leagueId).name} · prestige {getClub(id).prestige}
                  </p>
                </div>
                <Button className="min-h-11 px-3 text-xs" onClick={() => act((c, rng) => buyClub(c, id, rng))}>
                  {formatMoneyShort(clubPrice(id))}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }
  const club = ac.club;
  const league = ac.league;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ClubCrest club={getClub(club.clubId)} size={44} />
        <div>
          <p className="text-xl font-black">{getClub(club.clubId).name}</p>
          <p className="text-sm text-slate-400">
            Président · {league.name} · {rankOf(league, club.clubId)}e · force {club.strength}
          </p>
        </div>
      </div>
      <Tabs<OwnerTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'dashboard', label: 'Tableau de bord' },
          { id: 'stadium', label: 'Stade & billetterie' },
          { id: 'sport', label: 'Entraîneur & recrutement' },
          { id: 'table', label: 'Classement' },
        ]}
      />
      {tab === 'dashboard' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Finances du club" icon={<Building2 className="h-4 w-4" />}>
            <StatRow label="Trésorerie" value={formatMoneyShort(club.balance)} />
            <StatRow label="Prix d'achat" value={formatMoneyShort(club.purchasePrice)} />
            <StatRow label="Humeur des supporters" value={`${Math.round(club.fanMood)}/100`} />
            <StatRow label="Affluence attendue" value={`${attendance(club).toLocaleString('fr-FR')} / ${club.stadiumCapacity.toLocaleString('fr-FR')}`} />
            <div className="mt-3 flex flex-wrap gap-2">
              {[1_000_000, 5_000_000].map((amount) => (
                <Button key={amount} variant="secondary" className="min-h-11 px-3 text-xs" disabled={career.finances.balance < amount} onClick={() => act((c) => injectFunds(c, amount))}>
                  Injecter {formatMoneyShort(amount)}
                </Button>
              ))}
              <Button variant="danger" className="min-h-11 px-3 text-xs" onClick={() => act((c) => sellClub(c))}>
                Revendre le club
              </Button>
            </div>
          </Card>
          <MatchCard ac={ac} />
        </div>
      )}
      {tab === 'stadium' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Billetterie" icon={<Users className="h-4 w-4" />}>
            <p className="mb-2 text-sm text-slate-400">Un billet cher remplit les caisses mais vide les tribunes et agace les supporters.</p>
            <div className="flex flex-wrap gap-1.5">
              {TICKET_PRICES.map((p) => (
                <Chip key={p} active={club.ticketPrice === p} onClick={() => act((c) => setTicketPrice(c, p))}>
                  {p} €
                </Chip>
              ))}
            </div>
            <p className="mt-2 text-sm">
              Recette estimée par match : <b>{formatMoneyShort(attendance(club) * club.ticketPrice)}</b>
            </p>
          </Card>
          <Card title="Agrandissement du stade" icon={<Building2 className="h-4 w-4" />} action={<Badge>{club.stadiumCapacity.toLocaleString('fr-FR')} places</Badge>}>
            {club.expansion ? (
              <p className="text-sm text-amber-200">
                Travaux en cours : +{club.expansion.seats.toLocaleString('fr-FR')} places, fin dans {club.expansion.weeksLeft} semaine(s).
              </p>
            ) : (
              <ul className="space-y-2">
                {STADIUM_EXPANSIONS.map((e, i) => (
                  <li key={e.label} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                    <span>
                      {e.label} <span className="text-xs text-slate-500">+{e.seats.toLocaleString('fr-FR')} places · {e.weeks} sem.</span>
                    </span>
                    <Button className="min-h-11 px-2.5 text-xs" disabled={club.balance < e.seats * e.costPerSeat} onClick={() => act((c) => startExpansion(c, i))}>
                      {formatMoneyShort(e.seats * e.costPerSeat)}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
      {tab === 'sport' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Entraîneur" icon={<ClipboardList className="h-4 w-4" />}>
            {club.hiredCoach && (
              <p className="mb-3 text-sm">
                En poste : <b>{club.hiredCoach.name}</b> (note {club.hiredCoach.rating}, {formatMoneyShort(club.hiredCoach.weeklyWage)}/sem.)
              </p>
            )}
            <p className="mb-1 text-xs uppercase text-slate-500">Candidats disponibles</p>
            <ul className="space-y-2">
              {club.coachCandidates.map((c, i) => (
                <li key={c.name} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span>
                    {c.name} <span className="text-xs text-slate-500">note {c.rating} · {formatMoneyShort(c.weeklyWage)}/sem.</span>
                  </span>
                  <Button variant="secondary" className="min-h-11 px-2.5 text-xs" disabled={club.hiredCoach?.name === c.name} onClick={() => act((k) => hireCoach(k, i))}>
                    Embaucher
                  </Button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">Un entraîneur mieux noté que la force de l'effectif le fait progresser chaque saison.</p>
          </Card>
          <Card title="Budget recrutement" icon={<Users className="h-4 w-4" />}>
            <p className="text-sm">
              Force de l'effectif : <b>{club.strength}</b>. Un point supplémentaire coûte <b>{formatMoneyShort(strengthPointCost(club.strength))}</b> (mercato d'été et d'hiver).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[1, 2, 3].map((n) => (
                <Button key={n} className="min-h-11 px-3 text-xs" disabled={club.balance < strengthPointCost(club.strength) * n} onClick={() => act((c) => investInSquad(c, n))}>
                  +{n} ({formatMoneyShort(strengthPointCost(club.strength) * n)})
                </Button>
              ))}
            </div>
          </Card>
        </div>
      )}
      {tab === 'table' && (
        <Card title={league.name} icon={<Trophy className="h-4 w-4" />}>
          <LeagueTable league={league} clubId={club.clubId} />
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Mode Agent
// ---------------------------------------------------------------------------

type AgentTab = 'agency' | 'clients' | 'scouting';

function AgentMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<AgentTab>('agency');
  const act = useGameStore((s) => s.afterCareerAct);
  const a = ac.agency;
  if (!a) return null;
  const open = agentWindowOpen(ac.week);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xl font-black">{a.name}</p>
          <p className="text-sm text-slate-400">
            Réputation {Math.round(a.reputation)}/100 · {a.clients.length} client(s) · {a.deals} transfert(s) · commissions {formatMoneyShort(a.earnings)}
          </p>
        </div>
        <Badge className="bg-indigo-500/20 text-indigo-200">Actions : {a.actionsLeft}/3 cette semaine</Badge>
      </div>
      <Tabs<AgentTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'agency', label: `Négociations (${a.offers.length})` },
          { id: 'clients', label: 'Clients' },
          { id: 'scouting', label: 'Scouting' },
        ]}
      />
      {tab === 'agency' && (
        <Card title="Offres des clubs" icon={<Briefcase className="h-4 w-4" />} action={<Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : ''}>{open ? 'Fenêtre ouverte' : 'Fenêtre fermée'}</Badge>}>
          {a.offers.length === 0 ? (
            <EmptyState icon={<Briefcase className="h-6 w-6" />} title="Aucune offre en cours">
              Les clubs se manifestent pendant les fenêtres de transferts (semaines 1–6 et 20–23) pour tes clients les plus prometteurs.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {a.offers.map((o) => {
                const client = a.clients.find((c) => c.id === o.clientId);
                return (
                  <li key={o.id} className="rounded-xl bg-slate-950/60 p-3 text-sm">
                    <p className="font-semibold">
                      {getClub(o.clubId).name} → {client?.name ?? '—'}
                    </p>
                    <p className="text-xs text-slate-400">
                      Transfert {formatMoneyShort(o.fee)} · salaire {formatMoneyShort(o.weeklyWage)}/sem. sur {o.years} ans · ta commission ≈ <b className="text-emerald-300">{formatMoneyShort(offerCommission(o))}</b> · expire semaine {o.expiresWeek}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button className="min-h-11 px-2.5 text-xs" onClick={() => act((c, rng) => answerOffer(c, o.id, 'accept', rng))}>
                        Accepter
                      </Button>
                      <Button variant="secondary" className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0} onClick={() => act((c, rng) => answerOffer(c, o.id, 'push', rng))}>
                        Faire monter les enchères
                      </Button>
                      <Button variant="ghost" className="min-h-11 px-2.5 text-xs" onClick={() => act((c, rng) => answerOffer(c, o.id, 'reject', rng))}>
                        Refuser
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
      {tab === 'clients' && (
        <Card title="Tes clients" icon={<Users className="h-4 w-4" />}>
          {a.clients.length === 0 ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title="Aucun client">
              Pars en mission de scouting pour dénicher des pépites de 16 ans.
            </EmptyState>
          ) : (
            <ul className="space-y-1.5">
              {a.clients.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span className="w-9 text-xs font-bold text-slate-400">{c.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {c.age} ans · {getClub(c.clubId).name} · {formatMoneyShort(c.weeklyWage)}/sem. · contrat {c.contractYears} an(s) · satisfaction {Math.round(c.happiness)} · a rapporté {formatMoneyShort(c.earned)}
                    </p>
                  </div>
                  <span className="text-base font-black tabular-nums">{Math.floor(c.gen)}</span>
                  <Button variant="ghost" className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0} onClick={() => act((k) => careForClient(k, c.id))}>
                    Rendre visite
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {tab === 'scouting' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Missions de scouting" icon={<Search className="h-4 w-4" />}>
            <ul className="space-y-2">
              {SCOUT_REGIONS.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span>
                    {r.label} <span className="text-xs text-slate-500">talent {'★'.repeat(r.talent)}</span>
                  </span>
                  <Button className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || career.finances.balance < r.cost} onClick={() => act((c, rng) => scoutRegion(c, r.id, rng))}>
                    {formatMoneyShort(r.cost)}
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Pépites repérées" icon={<Search className="h-4 w-4" />}>
            {a.prospects.length === 0 ? (
              <p className="text-sm text-slate-400">Aucune pépite repérée pour l'instant.</p>
            ) : (
              <ul className="space-y-1.5">
                {a.prospects.map((p) => {
                  const [lo, hi] = potentialRange(p);
                  return (
                    <li key={p.id} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-medium">
                          {p.name} <span className="text-xs text-slate-500">{p.position} · {p.age} ans · {getClub(p.clubId).shortName}</span>
                        </span>
                        <span className="text-xs">
                          GEN {Math.floor(p.gen)} · pot. <b>{lo === hi ? lo : `${lo}–${hi}`}</b>
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        <Button variant="secondary" className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || p.scouted >= 3} onClick={() => act((c) => observeProspect(c, p.id))}>
                          Observer ({p.scouted}/3)
                        </Button>
                        <Button className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || career.finances.balance < p.signingBonus} onClick={() => act((c, rng) => signProspect(c, p.id, rng))}>
                          Signer ({formatMoneyShort(p.signingBonus)} · {Math.round(signChance(a, p) * 100)} %)
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
