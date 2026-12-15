import { Building2, HeartPulse, Landmark } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, MgmtClub } from '../../store/types';
import {
  askBoard,
  boardAvailable,
  boardChance,
  boardCooldown,
  BOARD_REQUESTS,
  canRush,
  FACILITY_MAX,
  injuryName,
  rushReturn,
  trainingLevel,
  WORKS_WEEKS,
  youthLevel,
} from '../../engine/clubLife';
import { getDerbyRivals, getClub } from '../../data/clubs';
import { Badge, Card, EmptyState } from '../ui/Card';
import { Button } from '../ui/Button';

function chanceLabel(c: number): { text: string; cls: string } {
  if (c >= 0.65) return { text: 'Probable', cls: 'bg-emerald-500/15 text-emerald-200' };
  if (c >= 0.4) return { text: 'Incertain', cls: 'bg-amber-500/15 text-amber-200' };
  return { text: 'Peu probable', cls: 'bg-rose-500/15 text-rose-200' };
}

function Stars({ value }: { value: number }) {
  return (
    <span className="text-amber-300" aria-label={`${value} sur ${FACILITY_MAX}`}>
      {'★'.repeat(value)}
      <span className="text-slate-600">{'★'.repeat(FACILITY_MAX - value)}</span>
    </span>
  );
}

/** Bureau du président : demandes, installations, derbies. */
export function DirectionCard({ ac, club }: { ac: AfterCareerState; club: MgmtClub }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const coach = ac.coach;
  if (!coach) return null;
  const cd = boardCooldown(ac);
  const derbies = getDerbyRivals(club.clubId);
  const d = coach.derbies;
  return (
    <Card title="Bureau du président" icon={<Landmark className="h-4 w-4" />}>
      <p className="mb-2 text-sm text-slate-400">
        {cd > 0 ? `Prochain rendez-vous possible dans ${cd} semaine(s).` : 'Le président peut te recevoir cette semaine. Un refus entame sa confiance.'}
      </p>
      <ul className="space-y-1.5">
        {BOARD_REQUESTS.map((r) => {
          const why = boardAvailable(ac, r.id);
          const ch = chanceLabel(boardChance(ac, r.id));
          return (
            <li key={r.id}>
              <button
                type="button"
                disabled={cd > 0 || !!why}
                onClick={() => act((c, rng) => askBoard(c, r.id, rng))}
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-left enabled:hover:border-sky-400/60 disabled:opacity-45"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{r.label}</span>
                  {!why && <Badge className={ch.cls}>{ch.text}</Badge>}
                </span>
                <span className="block text-[11px] text-slate-500">{why ?? r.hint}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mb-1 mt-4 flex items-center gap-1.5 text-xs uppercase tracking-wider text-slate-500">
        <Building2 className="h-3.5 w-3.5" /> Installations
      </p>
      <div className="space-y-1.5 text-sm">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2">
          <span>
            Centre d'entraînement
            <span className="block text-[11px] text-slate-500">Progression et prévention des blessures</span>
          </span>
          <Stars value={trainingLevel(club)} />
        </div>
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2">
          <span>
            Centre de formation
            <span className="block text-[11px] text-slate-500">Qualité et progression des jeunes</span>
          </span>
          <Stars value={youthLevel(club)} />
        </div>
        {club.works && (
          <div className="rounded-lg bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
            🏗️ Chantier en cours ({club.works.kind === 'training' ? 'centre d\'entraînement' : 'centre de formation'}) : encore {club.works.weeksLeft} semaine(s)
            <div className="mt-1 h-1.5 rounded-full bg-slate-800">
              <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.round(((WORKS_WEEKS - club.works.weeksLeft) / WORKS_WEEKS) * 100)}%` }} />
            </div>
          </div>
        )}
      </div>

      {derbies.length > 0 && (
        <>
          <p className="mb-1 mt-4 text-xs uppercase tracking-wider text-slate-500">Derbies</p>
          <p className="text-sm text-slate-300">
            {derbies.map((x) => `${x.name} (${getClub(x.clubId).shortName})`).join(' · ')}
          </p>
          <p className="text-xs text-slate-500">
            Ton bilan : {d ? `${d.w}V ${d.d}N ${d.l}D` : 'aucun derby joué'} · une victoire enflamme la ville, une défaite se paie cher.
          </p>
        </>
      )}
    </Card>
  );
}

/** Infirmerie : blessés, retours anticipés, joueurs fragiles. */
export function InfirmaryCard({ ac, club }: { ac: AfterCareerState; club: MgmtClub }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const injured = club.squad.filter((p) => p.injuredWeeks > 0).sort((a, b) => b.injuredWeeks - a.injuredWeeks);
  const fragile = club.squad.filter((p) => p.fragile && p.injuredWeeks === 0);
  return (
    <Card title={`Infirmerie (${injured.length})`} icon={<HeartPulse className="h-4 w-4" />}>
      {injured.length === 0 ? (
        <EmptyState icon={<HeartPulse className="h-6 w-6" />} title="Aucun blessé">Tout le groupe est disponible.</EmptyState>
      ) : (
        <ul className="space-y-1.5">
          {injured.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-2 text-sm">
              <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-[11px] text-slate-500">
                  {injuryName(p)} · retour semaine {ac.week + p.injuredWeeks}
                  {p.fragile ? ' · retour anticipé' : ''}
                </p>
              </div>
              <span className="text-xs tabular-nums text-rose-300">{p.injuredWeeks} sem.</span>
              {canRush(p) && (
                <Button variant="secondary" className="min-h-9 px-2 text-xs" onClick={() => act((c) => rushReturn(c, p.id))}>
                  Accélérer
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {fragile.length > 0 && <p className="mt-2 text-xs text-amber-300">Fragiles (risque de rechute) : {fragile.map((p) => `${p.name} (${p.fragile} sem.)`).join(', ')}</p>}
      <p className="mt-2 text-[11px] text-slate-500">Accélérer divise l'absence par deux, mais le joueur reste fragile six semaines : titulaire, il peut rechuter plus longtemps. Ton préparateur physique limite les risques.</p>
    </Card>
  );
}
