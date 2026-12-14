import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Award,
  Banknote,
  Building2,
  ClipboardList,
  Crown,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Landmark,
  Megaphone,
  Search,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career, LedgerKey, MgmtClub, OwnerAmbition, OwnerFacility, OwnerProfile, OwnerSkill, SponsorSlot } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getLeague } from '../../data/leagues';
import { STADIUM_EXPANSIONS, TICKET_PRICES } from '../../data/afterCareer';
import { getPhilosophy } from '../../data/coach';
import { AMBITIONS, FACILITIES, FACILITY_MAX, LEDGER_COSTS, LEDGER_INCOME, LEDGER_LABELS, LOANS, OWNER_SKILL_MAX, OWNER_SKILLS, SPONSOR_SLOTS } from '../../data/owner';
import { attendance, buyClub, clubPrice, injectFunds, purchasableClubs, sellClub, setTicketPrice, startExpansion } from '../../engine/afterCareer';
import {
  GROUP_LABEL,
  ambitionRank,
  answerOwnerEvent,
  clubValuation,
  coachWish,
  extendCoach,
  facilityCost,
  facilityWeeks,
  fairTicketPrice,
  firingCost,
  gateReceipts,
  hireOwnerCoach,
  ledgerNet,
  ownerBid,
  ownerObjectiveProgress,
  ownerPrice,
  ownerWeeklyBudget,
  quickSell,
  renewOwnerPlayer,
  repayLoan,
  setAmbition,
  signSponsor,
  spendOwnerSkill,
  takeLoan,
  toggleListed,
  transferWindowOpen,
  upgradeFacility,
} from '../../engine/ownerCareer';
import { playerValue, rankOf } from '../../engine/management';
import { getPositionInfo } from '../../engine/progression';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { Chip, FormStrip, LeagueTable, MatchCard, Meter, Overlay, Tabs, fitnessTone } from './shared';

// ============================================================================
// Mode Président 2.0
// ============================================================================

type OwnerTab = 'office' | 'squad' | 'market' | 'coach' | 'facilities' | 'commercial' | 'finance' | 'table' | 'career';

function useAct() {
  return useGameStore((s) => s.afterCareerAct);
}

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${formatMoneyShort(Math.abs(n))}`;

function Stars({ level, max = FACILITY_MAX }: { level: number; max?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`Niveau ${level} sur ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`h-2 w-4 rounded-sm ${i < level ? 'bg-amber-400' : 'bg-slate-700'}`} />
      ))}
    </span>
  );
}

export function OwnerMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<OwnerTab>('office');
  const o = ac.owner;
  if (!ac.club || !ac.league || !o) return <BuyClub career={career} ac={ac} />;
  const club = ac.club;
  const league = ac.league;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ClubCrest club={getClub(club.clubId)} size={44} />
        <div className="min-w-0">
          <p className="text-xl font-black">{getClub(club.clubId).name}</p>
          <p className="text-sm text-slate-400">
            {league.name} · {rankOf(league, club.clubId)}e · ambition top {ambitionRank(ac)} · force {club.strength}
          </p>
          <p className="text-xs text-indigo-300">
            Trésorerie {formatMoneyShort(club.balance)} · popularité {Math.round(o.popularity)}/100 · réputation {o.reputation}/100
            {o.share < 100 && ` · ${o.share} % du capital`}
            {o.skillPoints > 0 && <span className="ml-1 rounded bg-amber-500/20 px-1.5 text-amber-200">{o.skillPoints} point(s) à dépenser</span>}
          </p>
        </div>
      </div>
      <Tabs<OwnerTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'office', label: 'Bureau' },
          { id: 'squad', label: 'Effectif' },
          { id: 'market', label: transferWindowOpen(ac) ? 'Mercato •' : 'Mercato' },
          { id: 'coach', label: 'Entraîneur' },
          { id: 'facilities', label: 'Infrastructures' },
          { id: 'commercial', label: o.sponsorOffers.length > 0 ? 'Commercial •' : 'Commercial' },
          { id: 'finance', label: 'Finances' },
          { id: 'table', label: 'Classement' },
          { id: 'career', label: o.skillPoints > 0 ? `Carrière (${o.skillPoints})` : 'Carrière' },
        ]}
      />
      {tab === 'office' && <OfficeTab ac={ac} o={o} club={club} />}
      {tab === 'squad' && <SquadTab ac={ac} o={o} club={club} />}
      {tab === 'market' && <MarketTab ac={ac} o={o} club={club} />}
      {tab === 'coach' && <CoachTab ac={ac} o={o} />}
      {tab === 'facilities' && <FacilitiesTab ac={ac} o={o} club={club} />}
      {tab === 'commercial' && <CommercialTab ac={ac} o={o} club={club} />}
      {tab === 'finance' && <FinanceTab career={career} ac={ac} o={o} club={club} />}
      {tab === 'table' && (
        <Card title={league.name} icon={<Trophy className="h-4 w-4" />}>
          <LeagueTable league={league} clubId={club.clubId} />
        </Card>
      )}
      {tab === 'career' && <CareerTab ac={ac} o={o} />}
      {o.event && career.pendingEvents.length === 0 && <OwnerEventOverlay o={o} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Rachat
// ---------------------------------------------------------------------------

function BuyClub({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const act = useAct();
  const clubs = purchasableClubs(career);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Card title="Racheter un club" icon={<Crown className="h-4 w-4" />}>
        <p className="mb-3 text-sm text-slate-400">Ton patrimoine : {formatMoneyShort(career.finances.balance)}. Voici les clubs les plus prestigieux à ta portée. Tu hérites de l'effectif, de l'entraîneur en place, des infrastructures et des sponsors.</p>
        {clubs.length === 0 ? (
          <EmptyState icon={<Crown className="h-6 w-6" />} title="Aucun club à ta portée">
            Il te faut davantage de patrimoine : essaie d'abord le métier d'agent ou d'entraîneur.
          </EmptyState>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {clubs.map((id) => {
              const c = getClub(id);
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
                  <ClubCrest club={c} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="text-xs text-slate-400">
                      {getLeague(c.leagueId).name} · prestige {c.prestige}
                    </p>
                    <Stars level={c.facilities} />
                  </div>
                  <Button className="min-h-11 px-3 text-xs" onClick={() => act((k, rng) => buyClub(k, id, rng))}>
                    {formatMoneyShort(clubPrice(id))}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {ac.owner && <ProfileCard o={ac.owner} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bureau
// ---------------------------------------------------------------------------

function OfficeTab({ ac, o, club }: { ac: AfterCareerState; o: OwnerProfile; club: MgmtClub }) {
  const act = useAct();
  const net = ledgerNet(o.ledger);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <MatchCard ac={ac} />
        <Card title="Forme" icon={<Trophy className="h-4 w-4" />} action={<FormStrip results={o.lastResults} />}>
          <StatRow label="Bilan de la saison" value={`${o.seasonStats.wins}V ${o.seasonStats.draws}N ${o.seasonStats.losses}D`} />
          <StatRow label="Buts" value={`${o.seasonStats.goalsFor} pour · ${o.seasonStats.goalsAgainst} contre`} />
        </Card>
      </div>
      <div className="space-y-4">
        <Card title="Objectifs de la saison" icon={<Target className="h-4 w-4" />}>
          <ul className="space-y-1.5">
            {o.objectives.map((obj) => {
              const pr = ownerObjectiveProgress(ac, obj);
              return (
                <li key={obj.kind} className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${pr.done ? 'bg-emerald-500/10 text-emerald-100' : 'bg-slate-950/60'}`}>
                  <span>{obj.label}</span>
                  <span className={`shrink-0 text-xs font-semibold ${pr.done ? 'text-emerald-300' : 'text-slate-400'}`}>{pr.text}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Chaque saison : 1 point de compétence, +1 si au moins 2 objectifs sont remplis, +1 avec un trophée.</p>
        </Card>
        <Card title="Climat" icon={<Megaphone className="h-4 w-4" />}>
          <div className="space-y-3">
            <Meter value={o.popularity} tone={o.popularity >= 60 ? 'bg-emerald-400' : o.popularity >= 35 ? 'bg-amber-400' : 'bg-rose-400'} label={<><span>Ta popularité</span><span>{Math.round(o.popularity)}/100</span></>} />
            <Meter value={club.fanMood} tone="bg-sky-400" label={<><span>Ambiance chez les supporters</span><span>{Math.round(club.fanMood)}/100</span></>} />
            {o.coach && <Meter value={o.coach.relation} tone={o.coach.relation >= 50 ? 'bg-indigo-400' : 'bg-rose-400'} label={<><span>Relation avec {o.coach.name}</span><span>{Math.round(o.coach.relation)}/100</span></>} />}
          </div>
          <div className="mt-3 border-t border-white/10 pt-2">
            <StatRow label="Résultat de l'exercice" value={<span className={net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{signed(net)}</span>} />
            <StatRow label="Valeur du club" value={formatMoneyShort(clubValuation(ac))} />
          </div>
        </Card>
        {ac.week <= 3 && (
          <Card title="Ambition annoncée" icon={<Target className="h-4 w-4" />}>
            <p className="mb-2 text-xs text-slate-400">Fixe le cap avant la reprise. Une ambition irréaliste braque l'entraîneur ; une ambition timide déçoit les supporters. Attente des supporters : top {club.objectiveRank}.</p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(AMBITIONS) as OwnerAmbition[]).map((a) => (
                <Chip key={a} active={o.ambition === a} onClick={() => act((c) => setAmbition(c, a))}>
                  {AMBITIONS[a].label}
                </Chip>
              ))}
            </div>
          </Card>
        )}
        <Card title="Rapport du staff" icon={<ClipboardList className="h-4 w-4" />}>
          <ul className="space-y-1 text-sm text-slate-300">
            {(o.report.length > 0 ? o.report : ['La saison commence : le staff te fera son rapport chaque semaine.']).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Effectif
// ---------------------------------------------------------------------------

function SquadTab({ ac, o, club }: { ac: AfterCareerState; o: OwnerProfile; club: MgmtClub }) {
  const act = useAct();
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...club.squad].sort((a, b) => Number(b.starter) - Number(a.starter) || b.gen - a.gen);
  const wf = getLeague(getClub(club.clubId).leagueId).wageFactor;
  const window = transferWindowOpen(ac);
  return (
    <Card title={`Effectif (${club.squad.length})`} icon={<Users className="h-4 w-4" />} action={<Badge>Masse salariale {formatMoneyShort(ownerWeeklyBudget(ac).wages)}/sem.</Badge>}>
      <p className="mb-2 text-xs text-slate-400">
        L'entraîneur choisit le onze ({club.formation}). Toi, tu gères les contrats et les ventes. Il réclame {GROUP_LABEL[coachWish(club)]}.
      </p>
      <ul className="space-y-1">
        {sorted.map((p) => {
          const isOpen = open === p.id;
          const listed = o.listed.includes(p.id);
          return (
            <li key={p.id} className="rounded-lg bg-slate-950/60 text-sm">
              <button type="button" className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left" onClick={() => setOpen(isOpen ? null : p.id)}>
                <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {p.name}
                    {p.homegrown && <Sparkles className="ml-1 inline h-3 w-3 text-sky-300" />}
                    {listed && <span className="ml-1 text-xs text-amber-300">listé</span>}
                    {p.injuredWeeks > 0 && <span className="ml-1 text-xs text-rose-300">blessé {p.injuredWeeks} sem.</span>}
                    {p.leaving && <span className="ml-1 text-xs text-amber-300">part en fin de saison</span>}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {p.age} ans · contrat {p.contractYears} an(s) · {formatMoneyShort(Math.round(p.weeklyWage * wf))}/sem. · {p.goals} but(s)
                  </p>
                </div>
                <span className={`h-2 w-2 shrink-0 rounded-full ${fitnessTone(p.fitness ?? 100)}`} />
                <span className={`w-8 text-right text-base font-black tabular-nums ${p.starter ? 'text-indigo-200' : ''}`}>{p.gen}</span>
              </button>
              {isOpen && (
                <div className="border-t border-white/10 px-2.5 pb-2.5 pt-2">
                  <div className="grid grid-cols-2 gap-x-4 text-xs text-slate-400 sm:grid-cols-3">
                    <span>Potentiel : <b className="text-slate-200">{p.potential}</b></span>
                    <span>Valeur : <b className="text-slate-200">{formatMoneyShort(playerValue(p.gen, p.age))}</b></span>
                    <span>Moral : <b className="text-slate-200">{Math.round(p.morale)}</b></span>
                    <span>Matchs : <b className="text-slate-200">{p.apps}</b></span>
                    <span>Forme : <b className="text-slate-200">{(p.form ?? 6.5).toFixed(1)}</b></span>
                    <span>{p.starter ? 'Titulaire' : 'Remplaçant'}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {p.contractYears <= 2 && (
                      <Button variant="secondary" className="min-h-9 px-2.5 text-xs" onClick={() => act((c, rng) => renewOwnerPlayer(c, p.id, rng))}>
                        Prolonger (+3 ans)
                      </Button>
                    )}
                    <Button variant="secondary" className="min-h-9 px-2.5 text-xs" onClick={() => act((c) => toggleListed(c, p.id))}>
                      {listed ? 'Retirer de la liste' : 'Placer sur la liste des transferts'}
                    </Button>
                    <Button variant="danger" className="min-h-9 px-2.5 text-xs" disabled={!window} onClick={() => act((c, rng) => quickSell(c, p.id, rng))}>
                      Vente express
                    </Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Touche un joueur pour gérer son contrat. Liste des transferts : les offres arrivent au fil des semaines, à meilleur prix qu'une vente express.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Mercato
// ---------------------------------------------------------------------------

function MarketTab({ ac, o, club }: { ac: AfterCareerState; o: OwnerProfile; club: MgmtClub }) {
  const act = useAct();
  const open = transferWindowOpen(ac);
  const wish = coachWish(club);
  return (
    <Card title="Mercato" icon={<Search className="h-4 w-4" />} action={<Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : ''}>{open ? 'Fenêtre ouverte' : 'Fermé'}</Badge>}>
      {o.transferBan > 0 && <p className="mb-2 rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-200">Interdiction de recruter cette saison (fair-play financier).</p>}
      <p className="mb-2 text-xs text-slate-400">
        Trésorerie : <b className="text-slate-200">{formatMoneyShort(club.balance)}</b>. Fenêtres : 4 premières semaines et mi-saison. Ta cellule de recrutement (niveau {o.facilities.scouting}) cible {club.market.length} joueurs.
      </p>
      {club.market.length === 0 ? (
        <p className="text-sm text-slate-400">Aucune cible pour l'instant.</p>
      ) : (
        <ul className="space-y-1.5">
          {club.market.map((p) => {
            const price = ownerPrice(ac, p.fee, 1);
            const low = ownerPrice(ac, p.fee, 0.85);
            const wanted = getPositionInfo(p.position).group === wish;
            return (
              <li key={p.id} className="rounded-lg bg-slate-950/60 px-2.5 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {p.name}
                      {wanted && <span className="ml-1 rounded bg-indigo-500/20 px-1 text-[10px] text-indigo-200">souhait du coach</span>}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.age} ans · pot. {p.potential} · {formatMoneyShort(Math.round(p.weeklyWage * getLeague(getClub(club.clubId).leagueId).wageFactor))}/sem.
                    </p>
                  </div>
                  <span className="w-8 text-right text-base font-black tabular-nums">{p.gen}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" className="min-h-9 px-2.5 text-xs" disabled={!open || o.transferBan > 0 || club.balance < low} onClick={() => act((c, rng) => ownerBid(c, p.id, 0.85, rng))}>
                    Offre {formatMoneyShort(low)}
                  </Button>
                  <Button className="min-h-9 px-2.5 text-xs" disabled={!open || o.transferBan > 0 || club.balance < price} onClick={() => act((c, rng) => ownerBid(c, p.id, 1, rng))}>
                    Payer {formatMoneyShort(price)}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Entraîneur
// ---------------------------------------------------------------------------

function CoachTab({ ac, o }: { ac: AfterCareerState; o: OwnerProfile }) {
  const act = useAct();
  const c = o.coach;
  const fee = firingCost(o);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Ton entraîneur" icon={<ClipboardList className="h-4 w-4" />}>
        {c ? (
          <>
            <p className="text-lg font-bold">{c.name}</p>
            <p className="text-xs text-indigo-300">{getPhilosophy(c.philosophy)?.label} · {c.age} ans · {c.seasons} saison(s) au club</p>
            <div className="mt-3 space-y-1">
              <StatRow label="Note" value={c.rating} />
              <StatRow label="Formation des jeunes" value={`${c.development}/5`} />
              <StatRow label="Salaire" value={`${formatMoneyShort(c.weeklyWage)}/sem.`} />
              <StatRow label="Contrat" value={`${c.contractYears} saison(s)`} />
            </div>
            <div className="mt-3">
              <Meter value={c.relation} tone={c.relation >= 50 ? 'bg-indigo-400' : 'bg-rose-400'} label={<><span>Relation</span><span>{Math.round(c.relation)}/100</span></>} />
            </div>
            <p className="mt-2 text-xs text-slate-500">{getPhilosophy(c.philosophy)?.description}</p>
            <Button variant="secondary" className="mt-3 min-h-10 px-3 text-xs" disabled={c.contractYears >= 3} onClick={() => act((k) => extendCoach(k))}>
              Prolonger de 2 saisons (+15 %)
            </Button>
          </>
        ) : (
          <p className="text-sm text-slate-400">Aucun entraîneur : recrute-en un.</p>
        )}
      </Card>
      <Card title="Candidats" icon={<Users className="h-4 w-4" />}>
        {fee > 0 && <p className="mb-2 text-xs text-amber-200">Changer d'entraîneur coûte une indemnité de {formatMoneyShort(fee)}.</p>}
        <ul className="space-y-2">
          {o.coachCandidates.map((k, i) => (
            <li key={k.name} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{k.name}</p>
                  <p className="text-xs text-slate-400">
                    note {k.rating} · {getPhilosophy(k.philosophy)?.label} · jeunes {k.development}/5 · {formatMoneyShort(k.weeklyWage)}/sem.
                  </p>
                </div>
                <Button variant="secondary" className="min-h-10 shrink-0 px-2.5 text-xs" onClick={() => act((x) => hireOwnerCoach(x, i))}>
                  Embaucher
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">La note de l'entraîneur pèse sur chaque match ; sa philosophie fixe la formation et le style. Ta réputation attire de meilleurs candidats. Ambition actuelle : top {ambitionRank(ac)}.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Infrastructures
// ---------------------------------------------------------------------------

const FACILITY_ICON: Record<OwnerFacility, ReactNode> = {
  training: <Dumbbell className="h-4 w-4" />,
  academy: <GraduationCap className="h-4 w-4" />,
  medical: <HeartPulse className="h-4 w-4" />,
  scouting: <Search className="h-4 w-4" />,
  commercial: <ShoppingBag className="h-4 w-4" />,
};

function FacilitiesTab({ ac, o, club }: { ac: AfterCareerState; o: OwnerProfile; club: MgmtClub }) {
  const act = useAct();
  const fair = fairTicketPrice(club);
  const att = attendance(club);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Stade & billetterie" icon={<Building2 className="h-4 w-4" />} action={<Badge>{club.stadiumCapacity.toLocaleString('fr-FR')} places</Badge>}>
        <p className="text-sm">
          Affluence attendue : <b>{att.toLocaleString('fr-FR')}</b> ({Math.round((att / club.stadiumCapacity) * 100)} %) · recette ≈ <b>{formatMoneyShort(gateReceipts(club, o, att))}</b>/match
        </p>
        <p className="mb-2 mt-1 text-xs text-slate-400">Prix jugé juste par les supporters : {fair} €. Plus cher, ta popularité s'érode.</p>
        <div className="flex flex-wrap gap-1.5">
          {TICKET_PRICES.map((p) => (
            <Chip key={p} active={club.ticketPrice === p} onClick={() => act((c) => setTicketPrice(c, p))}>
              {p} €
            </Chip>
          ))}
        </div>
        <div className="mt-3 border-t border-white/10 pt-3">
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
                  <Button className="min-h-10 px-2.5 text-xs" disabled={club.balance < e.seats * e.costPerSeat} onClick={() => act((c) => startExpansion(c, i))}>
                    {formatMoneyShort(e.seats * e.costPerSeat)}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <Card title="Installations" icon={<Landmark className="h-4 w-4" />}>
        {o.building && (
          <p className="mb-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            Chantier : {FACILITIES[o.building.facility].label} niveau {o.facilities[o.building.facility] + 1} — encore {o.building.weeksLeft} semaine(s).
          </p>
        )}
        <ul className="space-y-2">
          {(Object.keys(FACILITIES) as OwnerFacility[]).map((f) => {
            const lvl = o.facilities[f];
            const cost = facilityCost(ac, f);
            return (
              <li key={f} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold">
                    {FACILITY_ICON[f]} {FACILITIES[f].label}
                  </span>
                  <Stars level={lvl} />
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{FACILITIES[f].description}</p>
                {lvl < FACILITY_MAX && (
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">{FACILITIES[f].perLevel} · {facilityWeeks(ac, f)} sem.</span>
                    <Button variant="secondary" className="min-h-9 shrink-0 px-2.5 text-xs" disabled={!!o.building || club.balance < cost} onClick={() => act((c) => upgradeFacility(c, f))}>
                      Niveau {lvl + 1} · {formatMoneyShort(cost)}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Entretien : {formatMoneyShort(ownerWeeklyBudget(ac).facilities)}/sem. Un seul chantier à la fois.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Commercial
// ---------------------------------------------------------------------------

function CommercialTab({ ac, o, club }: { ac: AfterCareerState; o: OwnerProfile; club: MgmtClub }) {
  const act = useAct();
  const b = ownerWeeklyBudget(ac);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Contrats en cours" icon={<Banknote className="h-4 w-4" />}>
        <ul className="space-y-2">
          {(Object.keys(SPONSOR_SLOTS) as SponsorSlot[]).map((slot) => {
            const s = o.sponsors.find((x) => x.slot === slot);
            return (
              <li key={slot} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                <p className="text-xs uppercase text-slate-500">{SPONSOR_SLOTS[slot].label}</p>
                {s ? (
                  <p>
                    <b>{s.brand}</b> · {formatMoneyShort(s.weekly)}/sem. · {s.years} saison(s) · prime trophée {formatMoneyShort(s.bonus)}
                  </p>
                ) : (
                  <p className="text-amber-200">Emplacement libre : choisis une offre.</p>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-3 border-t border-white/10 pt-2">
          <StatRow label="Sponsors" value={`${formatMoneyShort(b.sponsors)}/sem.`} />
          <StatRow label="Merchandising" value={`${formatMoneyShort(b.merch)}/sem.`} />
        </div>
        <p className="mt-2 text-xs text-slate-500">Le merchandising grimpe avec l'ambiance ({Math.round(club.fanMood)}/100), ta réputation, le pôle commercial et ta compétence Marketing.</p>
      </Card>
      <Card title="Offres de sponsoring" icon={<Megaphone className="h-4 w-4" />}>
        {o.sponsorOffers.length === 0 ? (
          <p className="text-sm text-slate-400">Aucune offre en attente. De nouvelles marques se manifestent quand un contrat expire (fin de saison).</p>
        ) : (
          <ul className="space-y-2">
            {o.sponsorOffers.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="text-xs uppercase text-slate-500">{SPONSOR_SLOTS[s.slot].label}</p>
                  <p className="truncate font-semibold">{s.brand}</p>
                  <p className="text-xs text-slate-400">
                    {formatMoneyShort(s.weekly)}/sem. · {s.years} saisons · prime {formatMoneyShort(s.bonus)}
                  </p>
                </div>
                <Button className="min-h-10 shrink-0 px-2.5 text-xs" onClick={() => act((c) => signSponsor(c, s.id))}>
                  Signer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Finances
// ---------------------------------------------------------------------------

function LedgerTable({ l }: { l: Record<LedgerKey, number> }) {
  const net = ledgerNet(l);
  return (
    <div className="text-sm">
      {LEDGER_INCOME.map((k) => (
        <StatRow key={k} label={LEDGER_LABELS[k]} value={<span className="text-emerald-300">{signed(l[k])}</span>} />
      ))}
      {LEDGER_COSTS.map((k) => (
        <StatRow key={k} label={LEDGER_LABELS[k]} value={<span className={l[k] < 0 ? 'text-rose-300' : 'text-emerald-300'}>{signed(l[k])}</span>} />
      ))}
      <div className="mt-1 border-t border-white/10 pt-1">
        <StatRow label="Résultat" value={<b className={net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{signed(net)}</b>} />
      </div>
    </div>
  );
}

function FinanceTab({ career, ac, o, club }: { career: Career; ac: AfterCareerState; o: OwnerProfile; club: MgmtClub }) {
  const act = useAct();
  const [confirmSell, setConfirmSell] = useState(false);
  const b = ownerWeeklyBudget(ac);
  const value = clubValuation(ac);
  const recurring = b.tv + b.sponsors + b.merch - b.wages - b.coach - b.facilities - b.loan;
  const limit = Math.max(2_000_000, getClub(club.clubId).budget * 0.15);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Budget hebdomadaire" icon={<Banknote className="h-4 w-4" />}>
        <StatRow label="Droits TV" value={`+${formatMoneyShort(b.tv)}`} />
        <StatRow label="Sponsors" value={`+${formatMoneyShort(b.sponsors)}`} />
        <StatRow label="Merchandising" value={`+${formatMoneyShort(b.merch)}`} />
        <StatRow label="Billetterie (par match à domicile)" value={`+${formatMoneyShort(gateReceipts(club, o, attendance(club)))}`} />
        <StatRow label="Salaires des joueurs" value={`−${formatMoneyShort(b.wages)}`} />
        <StatRow label="Entraîneur" value={`−${formatMoneyShort(b.coach)}`} />
        <StatRow label="Entretien des installations" value={`−${formatMoneyShort(b.facilities)}`} />
        {b.loan > 0 && <StatRow label="Emprunt" value={`−${formatMoneyShort(b.loan)}`} />}
        <div className="mt-1 border-t border-white/10 pt-1">
          <StatRow label="Solde (hors billetterie)" value={<b className={recurring >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{signed(recurring)}</b>} />
        </div>
      </Card>
      <Card title={`Exercice ${ac.year}`} icon={<ClipboardList className="h-4 w-4" />}>
        <LedgerTable l={o.ledger} />
        {o.injected > 0 && <p className="mt-2 text-xs text-slate-500">Apports en capital cette saison : {formatMoneyShort(o.injected)} (non comptés par le fair-play financier).</p>}
      </Card>
      <Card title="Fair-play financier" icon={<Landmark className="h-4 w-4" />}>
        <p className="text-sm text-slate-300">Déficit toléré par saison : <b>{formatMoneyShort(limit)}</b> (hors apports). Deux dépassements = interdiction de recruter.</p>
        <StatRow label="Avertissements" value={`${o.ffpWarnings}/2`} />
        <StatRow label="Interdiction de recrutement" value={o.transferBan > 0 ? 'Oui' : 'Non'} />
        {o.lastLedger && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-slate-400">Exercice précédent</summary>
            <div className="mt-2">
              <LedgerTable l={o.lastLedger} />
            </div>
          </details>
        )}
      </Card>
      <Card title="Banque & capital" icon={<Banknote className="h-4 w-4" />}>
        <StatRow label="Valeur du club" value={formatMoneyShort(value)} />
        <StatRow label="Ta part" value={`${o.share} % · ${formatMoneyShort(Math.round((value * o.share) / 100))}`} />
        <StatRow label="Prix d'achat" value={formatMoneyShort(club.purchasePrice)} />
        {o.loan ? (
          <div className="mt-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
            Emprunt : {formatMoneyShort(o.loan.weeklyRepayment)}/sem. pendant {o.loan.weeksLeft} semaine(s).
            <Button variant="secondary" className="mt-2 min-h-10 px-3 text-xs" onClick={() => act((c) => repayLoan(c))}>
              Solder ({formatMoneyShort(o.loan.weeklyRepayment * o.loan.weeksLeft)})
            </Button>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {LOANS.map((l, i) => (
              <Button key={l.label} variant="secondary" className="min-h-10 px-3 text-xs" onClick={() => act((c) => takeLoan(c, i))}>
                {l.label} ({formatMoneyShort(Math.round((value * l.share) / 100_000) * 100_000)})
              </Button>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs uppercase text-slate-500">Ton argent personnel ({formatMoneyShort(career.finances.balance)})</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {[1_000_000, 5_000_000, 20_000_000].map((amount) => (
            <Button key={amount} variant="secondary" className="min-h-10 px-3 text-xs" disabled={career.finances.balance < amount} onClick={() => act((c) => injectFunds(c, amount))}>
              Injecter {formatMoneyShort(amount)}
            </Button>
          ))}
        </div>
        <div className="mt-3 border-t border-white/10 pt-3">
          {confirmSell ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-amber-200">Revendre pour ≈ {formatMoneyShort(Math.round((value * o.share) / 100))} ?</span>
              <Button variant="danger" className="min-h-10 px-3 text-xs" onClick={() => act((c) => sellClub(c))}>
                Confirmer
              </Button>
              <Button variant="secondary" className="min-h-10 px-3 text-xs" onClick={() => setConfirmSell(false)}>
                Annuler
              </Button>
            </div>
          ) : (
            <Button variant="danger" className="min-h-10 px-3 text-xs" onClick={() => setConfirmSell(true)}>
              Revendre le club
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Carrière de président
// ---------------------------------------------------------------------------

function ProfileCard({ o }: { o: OwnerProfile }) {
  const st = o.stats;
  return (
    <Card title="Ton profil de président" icon={<Crown className="h-4 w-4" />}>
      <div className="space-y-3">
        <Meter value={o.reputation} tone="bg-violet-400" label={<><span>Réputation</span><span>{o.reputation}/100</span></>} />
        <Meter value={o.popularity} tone="bg-emerald-400" label={<><span>Popularité</span><span>{Math.round(o.popularity)}/100</span></>} />
      </div>
      <div className="mt-3">
        <StatRow label="Saisons de présidence" value={o.seasonsOwned} />
        <StatRow label="Matchs" value={`${st.matches} · ${st.wins}V ${st.draws}N ${st.losses}D`} />
      </div>
    </Card>
  );
}

function CareerTab({ ac, o }: { ac: AfterCareerState; o: OwnerProfile }) {
  const act = useAct();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ProfileCard o={o} />
      <Card title="Compétences" icon={<Sparkles className="h-4 w-4" />} action={<Badge>{o.skillPoints} point(s)</Badge>}>
        <ul className="space-y-2">
          {(Object.keys(OWNER_SKILLS) as OwnerSkill[]).map((k) => (
            <li key={k} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{OWNER_SKILLS[k].label}</span>
                <Stars level={o.skills[k]} max={OWNER_SKILL_MAX} />
              </div>
              <p className="text-xs text-slate-400">{OWNER_SKILLS[k].description}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">{OWNER_SKILLS[k].perLevel}</span>
                <Button variant="secondary" className="min-h-9 shrink-0 px-2.5 text-xs" disabled={o.skillPoints <= 0 || o.skills[k] >= OWNER_SKILL_MAX} onClick={() => act((c) => spendOwnerSkill(c, k))}>
                  +1
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Distinctions" icon={<Award className="h-4 w-4" />}>
        {o.awards.length === 0 ? <p className="text-sm text-slate-400">Aucune distinction pour l'instant.</p> : (
          <ul className="flex flex-wrap gap-1.5">
            {o.awards.map((a, i) => (
              <li key={i}>
                <Badge className="bg-amber-500/15 text-amber-200">{a}</Badge>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs uppercase text-slate-500">Trophées remportés</p>
        <p className="text-sm text-slate-300">{ac.trophies.length > 0 ? ac.trophies.join(' · ') : '—'}</p>
      </Card>
      <Card title="Valeur du club au fil des saisons" icon={<Landmark className="h-4 w-4" />}>
        {o.valueHistory.length === 0 ? <p className="text-sm text-slate-400">Première saison en cours.</p> : (
          <ul className="space-y-1 text-sm">
            {o.valueHistory.map((v) => (
              <li key={v.year} className="flex justify-between border-b border-white/10 py-1 last:border-0">
                <span>Fin {v.year}</span>
                <b>{formatMoneyShort(v.value)}</b>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Décisions
// ---------------------------------------------------------------------------

function OwnerEventOverlay({ o }: { o: OwnerProfile }) {
  const act = useAct();
  const e = o.event;
  if (!e) return null;
  return (
    <Overlay>
      <div className="flex items-center gap-2 text-indigo-300">
        <Crown className="h-5 w-5" />
        <p className="text-xs font-semibold uppercase tracking-widest">Bureau du président</p>
      </div>
      <h3 className="mt-1 text-xl font-black">{e.title}</h3>
      <p className="mt-2 text-sm text-slate-300">{e.text}</p>
      <ul className="mt-4 space-y-2">
        {e.options.map((opt) => (
          <li key={opt.id}>
            <button type="button" onClick={() => act((c, rng) => answerOwnerEvent(c, opt.id, rng))} className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 text-left transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/10">
              <p className="font-semibold">{opt.label}</p>
              <p className="text-xs text-slate-400">{opt.hint}</p>
            </button>
          </li>
        ))}
      </ul>
    </Overlay>
  );
}

export function ownerBlocked(ac: AfterCareerState): boolean {
  return ac.mode === 'owner' && !!ac.owner?.event && !!ac.club;
}
