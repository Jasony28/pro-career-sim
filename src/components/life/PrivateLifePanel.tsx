import { AlertTriangle, Baby, Flag, GraduationCap, Heart, School } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { CRISES, FOUNDATION_LEVELS, SCENARIOS } from '../../data/dynasty';
import { findClub } from '../../data/clubs';
import { relationshipLabel, partnerWord } from '../../engine/privateLife';
import { canFound, foundAcademy, foundationLevelDef, upgradeAcademy } from '../../engine/legacy';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { Button } from '../ui/Button';

/** Vie privée : couple, enfants, harmonie. */
export function PrivateLifeCard() {
  const { career } = useCareerView();
  const life = career.privateLife;
  const harmonyTone = life.harmony >= 65 ? 'bg-emerald-400' : life.harmony >= 35 ? 'bg-amber-400' : 'bg-rose-400';
  return (
    <Card title="Vie privée" icon={<Heart className="h-4 w-4" />} action={<Badge className="bg-pink-500/15 text-pink-200">{relationshipLabel(life)}</Badge>}>
      {life.status === 'single' ? (
        <p className="text-sm text-slate-400">Célibataire. Les rencontres arrivent au détour d'un gala, d'une soirée ou d'un voyage… à toi de saisir ta chance (ou pas).</p>
      ) : (
        <>
          <p className="font-semibold">{life.partnerName}</p>
          <p className="text-xs text-slate-400">
            {life.partnerJob ? `${life.partnerJob} · ` : ''}attaché·e à son pays : un transfert à l'étranger pèsera sur le couple.
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
            <span>Harmonie du couple</span>
            <span className="font-semibold text-slate-200">{Math.round(life.harmony)}/100</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-valuenow={Math.round(life.harmony)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${harmonyTone}`} style={{ width: `${life.harmony}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">« Temps en famille » renforce l'harmonie ; les sorties nocturnes l'abîment. Sous 20, {partnerWord(life)} pourrait partir.</p>
        </>
      )}
      <div className="mt-3">
        <p className="mb-1 flex items-center gap-1.5 text-xs uppercase text-slate-500">
          <Baby className="h-3.5 w-3.5" /> Enfants ({life.children.length})
        </p>
        {life.children.length === 0 ? (
          <p className="text-xs text-slate-500">Pas encore d'enfant. L'aîné·e pourra reprendre le flambeau en Mode Héritage.</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {life.children.map((c, i) => (
              <li key={`${c.firstName}-${i}`} className="rounded-full bg-slate-950/60 px-2.5 py-1 text-xs">
                {c.sex === 'F' ? '👧' : '👦'} {c.firstName} · {Math.max(0, career.clock.year - c.birthYear)} an(s)
              </li>
            ))}
          </ul>
        )}
      </div>
      {life.breakups > 0 && <p className="mt-2 text-xs text-slate-500">Séparations passées : {life.breakups}</p>}
    </Card>
  );
}

/** Crises en cours et passées. */
export function CrisesCard() {
  const { career } = useCareerView();
  const { active, history } = career.crises;
  return (
    <Card title="Crises" icon={<AlertTriangle className="h-4 w-4" />} action={active.length > 0 ? <Badge className="bg-rose-500/20 text-rose-200">{active.length} en cours</Badge> : <Badge>Aucune</Badge>}>
      {active.length === 0 && history.length === 0 && <p className="text-sm text-slate-400">Aucune crise à l'horizon. Discipline, entourage sain et préparateur mental t'en protègent.</p>}
      {active.map((c) => (
        <div key={c.id} className="mb-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm">
          <p className="font-semibold text-rose-200">
            {CRISES[c.id].icon} {CRISES[c.id].title}
          </p>
          <p className="text-xs text-slate-300">{CRISES[c.id].description}</p>
          <p className="mt-1 text-xs text-slate-400">Encore {c.weeksLeft} semaine(s) environ.</p>
        </div>
      ))}
      {history.length > 0 && (
        <ul className="space-y-1 text-xs text-slate-400">
          {history.slice(0, 6).map((h, i) => (
            <li key={i}>
              {h.season} · {CRISES[h.id].icon} {CRISES[h.id].title} — {h.outcome}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Académie / fondation dans la ville natale. */
export function FoundationCard() {
  const { career } = useCareerView();
  const act = useGameStore((s) => s.perform);
  const busy = useGameStore((s) => !!s.pendingWeek || !!s.liveMatch);
  const f = career.foundation;
  if (!f) {
    const reason = canFound(career);
    const def = FOUNDATION_LEVELS[0];
    return (
      <Card title="Académie & fondation" icon={<School className="h-4 w-4" />}>
        <EmptyState icon={<School className="h-6 w-6" />} title="Rends à ta ville ce qu'elle t'a donné">
          Fonde une académie dans ta ville natale : elle forme chaque saison de vrais joueurs qui signent dans des clubs pros et peuvent devenir des stars mondiales.
        </EmptyState>
        <Button className="mt-3" block disabled={!!reason || busy} onClick={() => act((c, rng) => foundAcademy(c, rng))}>
          {reason ?? `Fonder l'académie (${formatMoneyShort(def?.cost ?? 0)})`}
        </Button>
      </Card>
    );
  }
  const def = foundationLevelDef(f.level);
  const next = FOUNDATION_LEVELS[f.level];
  const active = f.graduates.filter((g) => g.status !== 'retired');
  const sorted = [...active].sort((a, b) => Number(b.star) - Number(a.star) || b.gen - a.gen).slice(0, 10);
  return (
    <Card title={`Académie ${career.player.lastName} — ${f.city}`} icon={<School className="h-4 w-4" />} action={<Badge>Niveau {f.level}/5</Badge>}>
      <p className="text-sm text-slate-300">{def.label}</p>
      <StatRow label="Fondée en" value={f.foundedYear} />
      <StatRow label="Diplômés devenus pros" value={f.pros} />
      <StatRow label="Coût annuel" value={formatMoneyShort(def.yearlyCost)} />
      {next && (
        <Button variant="secondary" className="mt-2" block disabled={career.finances.balance < next.cost || busy} onClick={() => act((c) => upgradeAcademy(c))}>
          Niveau {next.level} : {next.label} ({formatMoneyShort(next.cost)})
        </Button>
      )}
      <p className="mb-1 mt-3 flex items-center gap-1.5 text-xs uppercase text-slate-500">
        <GraduationCap className="h-3.5 w-3.5" /> Jeunes et anciens
      </p>
      {sorted.length === 0 ? (
        <p className="text-xs text-slate-500">La première promotion arrivera en fin de saison.</p>
      ) : (
        <ul className="space-y-1">
          {sorted.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-xs">
              <span className="min-w-0 truncate">
                {g.star ? '⭐ ' : ''}
                <b>
                  {g.firstName} {g.lastName}
                </b>{' '}
                <span className="text-slate-500">
                  {g.position} · {career.clock.year - g.birthYear} ans · {g.status === 'academy' ? 'à l\'académie' : findClub(g.clubId)?.shortName ?? '—'}
                </span>
              </span>
              <span className="font-bold tabular-nums">{Math.round(g.gen)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Défi en cours (accueil). */
export function ChallengeCard() {
  const { career } = useCareerView();
  const s = career.scenario;
  if (!s) return null;
  const def = SCENARIOS[s.id];
  const tone = s.status === 'success' ? 'border-emerald-500/50 bg-emerald-500/10' : s.status === 'failed' ? 'border-rose-500/50 bg-rose-500/10' : 'border-amber-500/50 bg-amber-500/10';
  return (
    <section className={`rounded-2xl border p-4 ${tone}`}>
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
        <Flag className="h-4 w-4" /> Défi : {def.name}
        <span className="ml-auto text-xs normal-case">{s.status === 'success' ? '✅ Réussi' : s.status === 'failed' ? '❌ Échoué' : `⏳ Jusqu'à ${s.deadlineYear}`}</span>
      </p>
      <p className="mt-1 text-sm text-slate-200">{def.objective}</p>
    </section>
  );
}
