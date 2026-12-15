import { useState } from 'react';
import { Binoculars, Medal } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, CoachProfile, MgmtClub, PositionGroup, ScoutProfile, ScoutRegion } from '../../store/types';
import { cancelMission, launchMission, missionCost, missionSlots, missionWeeks, PROFILES, REGIONS, reportsPerMission } from '../../engine/scouting';
import { formatMoneyShort } from '../../engine/finance';
import { getClub } from '../../data/clubs';
import { ActionPill } from '../ui/ActionPill';
import { Badge, Card, EmptyState, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';

const GROUPS: Array<{ id: PositionGroup | 'any'; label: string }> = [
  { id: 'any', label: 'Tous postes' },
  { id: 'GK', label: 'Gardien' },
  { id: 'DEF', label: 'Défenseur' },
  { id: 'MIL', label: 'Milieu' },
  { id: 'ATT', label: 'Attaquant' },
];

export const GRADE_CLASS: Record<'A' | 'B' | 'C', string> = {
  A: 'bg-emerald-500/15 text-emerald-200',
  B: 'bg-sky-500/15 text-sky-200',
  C: 'bg-slate-800 text-slate-300',
};

/** Cellule de recrutement : missions ciblées et rapports. */
export function ScoutingCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const [region, setRegion] = useState<ScoutRegion>('home');
  const [group, setGroup] = useState<PositionGroup | 'any'>('any');
  const [profile, setProfile] = useState<ScoutProfile>('any');
  const missions = ac.mercato?.missions ?? [];
  const slots = missionSlots(ac);
  const cost = missionCost(ac, region);
  const reports = club.market.filter((p) => p.report);
  return (
    <Card title="Cellule de recrutement" icon={<Binoculars className="h-4 w-4" />} fill={fill}>
      <div className="mb-3 grid grid-cols-3 gap-2">
        <StatTile label="Recruteurs" value={`${slots - missions.length}/${slots}`} sub="disponibles" />
        <StatTile label="Durée" value={`${missionWeeks(ac)} sem.`} sub="par mission" />
        <StatTile label="Rapports" value={reportsPerMission(ac)} sub="par mission" />
      </div>
      {missions.length > 0 && (
        <ul className="mb-3 space-y-1.5">
          {missions.map((m) => (
            <li key={m.id} className="rounded-lg bg-sky-500/10 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">
                  {REGIONS[m.region].label} · {GROUPS.find((g) => g.id === m.group)?.label} · {PROFILES[m.profile]}
                </span>
                <Button variant="ghost" className="min-h-8 shrink-0 px-2 text-xs" onClick={() => act((c) => cancelMission(c, m.id))}>
                  Annuler
                </Button>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.round(((m.total - m.weeksLeft) / m.total) * 100)}%` }} />
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">Rapport dans {m.weeksLeft} semaine(s)</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Nouvelle mission</p>
      <div className="no-scrollbar -mx-1 mb-1 flex gap-1.5 overflow-x-auto px-1">
        {(Object.keys(REGIONS) as ScoutRegion[]).map((r) => (
          <ActionPill key={r} tone="sky" active={region === r} onClick={() => setRegion(r)}>
            {REGIONS[r].label}
          </ActionPill>
        ))}
      </div>
      <p className="mb-2 text-[11px] text-slate-500">{REGIONS[region].hint}</p>
      <div className="no-scrollbar -mx-1 mb-1.5 flex gap-1.5 overflow-x-auto px-1">
        {GROUPS.map((g) => (
          <ActionPill key={g.id} active={group === g.id} onClick={() => setGroup(g.id)}>
            {g.label}
          </ActionPill>
        ))}
      </div>
      <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
        {(Object.keys(PROFILES) as ScoutProfile[]).map((p) => (
          <ActionPill key={p} tone="amber" active={profile === p} onClick={() => setProfile(p)}>
            {PROFILES[p]}
          </ActionPill>
        ))}
      </div>
      <Button className="w-full" disabled={missions.length >= slots || club.budget < cost} onClick={() => act((c, rng) => launchMission(c, region, group, profile, rng))}>
        Envoyer un recruteur · {formatMoneyShort(cost)}
      </Button>
      <p className="mt-3 mb-1 text-xs uppercase tracking-wider text-slate-500">Derniers rapports ({reports.length})</p>
      {reports.length === 0 ? (
        <EmptyState icon={<Binoculars className="h-6 w-6" />} title="Aucun rapport">Les joueurs dénichés apparaissent en tête de tes cibles, avec un potentiel mieux estimé.</EmptyState>
      ) : (
        <ul className="space-y-1">
          {reports.slice(0, 6).map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
              <Badge className={GRADE_CLASS[p.report!.grade]}>{p.report!.grade}</Badge>
              <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
              <span className="min-w-0 flex-1 truncate">
                {p.name}
                <span className="block truncate text-[11px] text-slate-500">
                  {p.age} ans · {p.clubId ? getClub(p.clubId).shortName : 'libre'} · {formatMoneyShort(p.fee)}
                </span>
              </span>
              <span className="w-8 text-right font-black tabular-nums">{p.gen}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-slate-500">Les missions continuent hors mercato : prépare tes cibles avant l'ouverture. Négocie depuis la liste des cibles.</p>
    </Card>
  );
}

/** Distinctions : joueur du mois, entraîneur du mois, trophées du club. */
export function HonoursCard({ coach }: { coach: CoachProfile }) {
  const awards = [...(coach.clubAwards ?? [])].reverse();
  const pom = coach.lastPlayerOfMonth;
  return (
    <Card title="Distinctions" icon={<Medal className="h-4 w-4" />}>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <StatTile label="Entraîneur du mois" value={`${coach.monthAwards ?? 0}×`} />
        <StatTile label="Joueur du mois" value={pom ? pom.name : '—'} sub={pom ? `note ${pom.avg} · ${pom.year} S${pom.week}` : 'pas encore élu'} />
      </div>
      {awards.length === 0 ? (
        <p className="text-sm text-slate-400">Les trophées du club (joueur de la saison, meilleur buteur, révélation) sont remis à la fin de chaque saison.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {awards.map((a, i) => (
            <li key={i} className="rounded-lg bg-slate-950/60 px-3 py-2">
              <p className="text-xs font-semibold text-slate-400">
                {a.year} · {getClub(a.clubId).shortName}
              </p>
              <p>🌟 {a.best}</p>
              <p className="text-slate-300">⚽ {a.scorer}</p>
              {a.young && <p className="text-slate-300">🌱 {a.young}</p>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
