import { useState } from 'react';
import { GraduationCap, Sprout, TrendingUp } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AcademyProspect, AfterCareerState, MgmtClub } from '../../store/types';
import { potentialEstimate } from '../../engine/coachCareer';
import { ACADEMY_MAX, isGem, isReady, promoteProspect, releaseProspect } from '../../engine/academy';
import { getPositionInfo } from '../../engine/progression';
import { ActionPill } from '../ui/ActionPill';
import { Badge, Card, EmptyState, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';

type Sort = 'potential' | 'gen' | 'age';

/** Barre GEN actuel → potentiel estimé, avec la progression depuis l'arrivée. */
function GrowthBar({ p, lo, hi, target }: { p: AcademyProspect; lo: number; hi: number; target: number }) {
  const min = 30;
  const max = 95;
  const pos = (v: number) => `${((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100}%`;
  return (
    <div className="relative mt-1.5 h-2 rounded-full bg-slate-800" aria-hidden>
      <div className="absolute inset-y-0 rounded-full bg-sky-500/25" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
      <div className="absolute inset-y-0 left-0 rounded-full bg-slate-500" style={{ width: pos(p.startGen) }} />
      <div className="absolute inset-y-0 rounded-full bg-emerald-400" style={{ left: pos(p.startGen), width: `calc(${pos(p.gen)} - ${pos(p.startGen)})` }} />
      <div className="absolute -inset-y-0.5 w-0.5 bg-amber-300" style={{ left: pos(target) }} title="Niveau de l'équipe première" />
    </div>
  );
}

export function AcademyCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const [sort, setSort] = useState<Sort>('potential');
  const [release, setRelease] = useState<string | null>(null);
  const a = ac.academy && ac.academy.clubId === club.clubId ? ac.academy : null;
  if (!a)
    return (
      <Card title="Centre de formation" icon={<Sprout className="h-4 w-4" />} fill={fill}>
        <EmptyState icon={<Sprout className="h-6 w-6" />} title="Bientôt disponible">
          Ton staff présentera les jeunes du centre dès la première semaine.
        </EmptyState>
      </Card>
    );
  const est = (p: AcademyProspect) => potentialEstimate(ac, p);
  const list = [...a.prospects].sort((x, y) => (sort === 'gen' ? y.gen - x.gen : sort === 'age' ? y.age - x.age || y.gen - x.gen : est(y)[1] - est(x)[1]));
  const target = Math.round(club.strength);
  const relP = release ? a.prospects.find((p) => p.id === release) : null;
  return (
    <Card title={`Centre de formation (${a.prospects.length}/${ACADEMY_MAX})`} icon={<Sprout className="h-4 w-4" />} fill={fill}>
      <div className="mb-2 grid grid-cols-3 gap-2">
        <StatTile label="Lancés en pro" value={a.graduates} tone="text-emerald-300" />
        <StatTile label="Partis" value={a.lost} />
        <StatTile label="Staff jeunes" value={`niv. ${ac.coach?.staff.youth ?? 0}`} />
      </div>
      <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
        <ActionPill active={sort === 'potential'} onClick={() => setSort('potential')}>
          Potentiel
        </ActionPill>
        <ActionPill active={sort === 'gen'} onClick={() => setSort('gen')}>
          Niveau
        </ActionPill>
        <ActionPill active={sort === 'age'} onClick={() => setSort('age')}>
          Âge
        </ActionPill>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="Centre vide">
          Une nouvelle génération arrive à chaque fin de saison.
        </EmptyState>
      ) : (
        <ul className="space-y-1.5">
          {list.map((p) => {
            const [lo, hi] = est(p);
            const gem = isGem(ac, p);
            const ready = isReady(ac, p);
            const gained = p.gen - p.startGen;
            return (
              <li key={p.id} className={`rounded-xl px-2.5 py-2 text-sm ${gem ? 'bg-emerald-500/5 ring-1 ring-emerald-500/20' : 'bg-slate-950/60'}`}>
                <div className="flex items-center gap-2">
                  <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      <span className="truncate">{p.name}</span>
                      {gem && <Badge className="bg-emerald-500/15 text-emerald-200">Pépite</Badge>}
                      {p.age >= 18 && <Badge className="bg-amber-500/15 text-amber-200">Dernière année</Badge>}
                    </p>
                    <p className="text-[11px] tabular-nums text-slate-500">
                      {p.age} ans · {getPositionInfo(p.position).label} · pot. {lo === hi ? lo : `${lo}–${hi}`}
                      {gained > 0 && (
                        <span className="text-emerald-400">
                          {' '}
                          · <TrendingUp className="inline h-3 w-3" /> +{gained}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="w-8 text-right text-base font-black tabular-nums">{p.gen}</span>
                </div>
                <GrowthBar p={p} lo={lo} hi={hi} target={target} />
                <div className="mt-2 flex items-center gap-2">
                  <p className={`min-w-0 flex-1 text-[11px] ${ready ? 'text-emerald-300' : 'text-slate-500'}`}>{ready ? 'Prêt à s\'entraîner avec les pros' : `Encore ${Math.max(1, target - 8 - p.gen)} point(s) avant d'être prêt`}</p>
                  <Button variant="ghost" className="min-h-9 shrink-0 px-2 text-xs" onClick={() => setRelease(p.id)}>
                    Libérer
                  </Button>
                  <Button variant={ready ? 'primary' : 'secondary'} className="min-h-9 shrink-0 px-3 text-xs" disabled={club.squad.length >= 32} onClick={() => act((c) => promoteProspect(c, p.id))}>
                    Contrat pro
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Barre : vert = progression depuis son arrivée, bleu = potentiel estimé, trait jaune = niveau de ton équipe. À 19 ans, un jeune sans contrat pro quitte le club. Le staff jeunes, la philosophie Formateur et ta compétence Développement accélèrent leur progression.
      </p>
      <ConfirmDialog
        open={!!relP}
        title={relP ? `Libérer ${relP.name} ?` : ''}
        confirmLabel="Libérer"
        danger
        onCancel={() => setRelease(null)}
        onConfirm={() => {
          const id = release;
          setRelease(null);
          if (id) act((c) => releaseProspect(c, id));
        }}
      >
        Il quitte définitivement le centre et laisse sa place à la génération suivante.
      </ConfirmDialog>
    </Card>
  );
}
