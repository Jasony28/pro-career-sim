import { useState } from 'react';
import { BookHeart, Brain, Briefcase, CalendarDays, Camera, Car, Gift, HandHeart, Palmtree, Sparkles, Users } from 'lucide-react';
import type { LifeFocus } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { BUSINESSES, CARS, CAUSES, GIFTS, LIFE_FOCUS, VACATIONS, getBusiness, getCar, getVacation } from '../../data/life';
import {
  bookVacation,
  buyCar,
  carsWeeklyCost,
  childAge,
  childBond,
  donate,
  giftCooldown,
  giveGift,
  giveInterview,
  imageStyle,
  interviewCooldown,
  lifeOf,
  philanthropyTier,
  philanthropyTotal,
  psyCooldown,
  psySession,
  relativeAge,
  sellBusiness,
  sellCar,
  setFocus,
  sponsorImageMult,
  startBusiness,
  wellbeingLabel,
} from '../../engine/life';
import { partnerWord, relationshipLabel } from '../../engine/privateLife';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';
import { StatBar, type StatTone } from '../ui/StatBar';

function useAct() {
  const perform = useGameStore((s) => s.perform);
  const busy = useGameStore((s) => !!s.pendingWeek || !!s.liveMatch);
  return { perform, busy };
}

function Gauge({ label, value, inverted = false, hint }: { label: string; value: number; inverted?: boolean; hint?: string }) {
  const v = Math.round(value);
  const tone: StatTone = inverted ? (v >= 60 ? 'rose' : v >= 30 ? 'amber' : 'emerald') : v >= 65 ? 'emerald' : v >= 35 ? 'amber' : 'rose';
  return <StatBar label={label} value={v} tone={tone} display={`${v}/100`} hint={hint} />;
}

// ---------------------------------------------------------------------------
// Famille
// ---------------------------------------------------------------------------

export function FamilyCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const pl = career.privateLife;
  return (
    <Card title="Famille" icon={<Users className="h-4 w-4" />} action={<Badge className="bg-pink-500/15 text-pink-200">{relationshipLabel(pl)}</Badge>}>
      {pl.status === 'single' ? (
        <p className="text-sm text-slate-400">Célibataire. Les rencontres arrivent au détour d'un gala, d'une soirée ou d'un voyage.</p>
      ) : (
        <div className="rounded-xl border border-pink-500/20 bg-pink-500/5 p-3">
          <p className="font-semibold">
            💞 {pl.partnerName} <span className="text-xs font-normal text-slate-400">{pl.partnerJob ? `· ${pl.partnerJob}` : ''}</span>
          </p>
          <div className="mt-2">
            <Gauge label="Harmonie du couple" value={pl.harmony} />
            <p className="mt-1 text-[11px] text-slate-500">Sous 20, {partnerWord(pl)} pourrait partir.</p>
          </div>
        </div>
      )}

      <p className="mb-1.5 mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Enfants ({pl.children.length})</p>
      {pl.children.length === 0 ? (
        <p className="text-xs text-slate-500">Pas encore d'enfant. Ils grandiront avec toi : école, stade, premiers rêves… et peut-être ta relève.</p>
      ) : (
        <ul className="space-y-2">
          {pl.children.map((c, i) => {
            const age = childAge(career, c);
            const tags = [
              c.school === 'international' ? '🌍 École internationale' : c.school === 'local' ? '🏫 École du quartier' : null,
              c.dream === 'football' ? '⚽ Rêve de devenir pro' : c.dream === 'other' ? '📚 Autre voie' : null,
            ].filter(Boolean);
            return (
              <li key={`${c.firstName}-${i}`} className="rounded-xl bg-slate-950/60 p-2.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">
                    {age < 3 ? '👶' : c.sex === 'F' ? '👧' : '👦'} {c.firstName}
                  </span>
                  <span className="text-xs text-slate-400">{age === 0 ? 'nouveau-né' : `${age} an${age > 1 ? 's' : ''}`}</span>
                </div>
                <div className="mt-1.5">
                  <StatBar label="Lien avec toi" value={Math.round(childBond(c))} size="sm" display={`${Math.round(childBond(c))}`} />
                </div>
                {tags.length > 0 && <p className="mt-1 text-[11px] text-slate-400">{tags.join(' · ')}</p>}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mb-1.5 mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Parents, frères et sœurs</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {life.relatives.map((r) => (
          <li key={r.id} className={`rounded-xl p-2.5 ${r.alive ? 'bg-slate-950/60' : 'bg-slate-950/30 opacity-60'}`}>
            <p className="text-sm font-semibold">
              {r.alive ? (r.role === 'sibling' ? (r.sex === 'F' ? '👩' : '👨') : r.sex === 'F' ? '👵' : '👴') : '🕊️'} {r.firstName}{' '}
              <span className="text-xs font-normal text-slate-400">
                {r.role === 'father' ? 'ton père' : r.role === 'mother' ? 'ta mère' : r.sex === 'F' ? 'ta sœur' : 'ton frère'}
                {r.alive && r.role !== 'sibling' ? ` · ${relativeAge(career, r)} ans` : ''}
              </span>
            </p>
            {r.alive ? (
              <div className="mt-1.5 space-y-1">
                <StatBar label="Proximité" value={Math.round(r.bond)} size="sm" display={`${Math.round(r.bond)}`} />
                {r.role !== 'sibling' && <StatBar label="Santé" value={Math.round(r.health)} size="sm" display={`${Math.round(r.health)}`} />}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">Toujours dans ton cœur.</p>
            )}
          </li>
        ))}
      </ul>
      {pl.breakups > 0 && <p className="mt-2 text-xs text-slate-500">Séparations passées : {pl.breakups}</p>}
    </Card>
  );
}

export function MomentsCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  return (
    <Card title="Moments de vie" icon={<BookHeart className="h-4 w-4" />}>
      {life.moments.length === 0 ? (
        <p className="text-sm text-slate-400">Ton album est encore vide : rencontres, naissances, voyages, grands gestes… tout s'écrira ici.</p>
      ) : (
        <ol className="relative space-y-2 border-l border-white/10 pl-4">
          {life.moments.slice(0, 25).map((m, i) => (
            <li key={i} className="text-sm">
              <span className="absolute -left-[9px] mt-0.5 text-base leading-none">{m.icon}</span>
              <span className="text-xs text-slate-500">
                {m.season} · S{m.week}
              </span>
              <p className="text-slate-200">{m.text}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Agenda et cadeaux
// ---------------------------------------------------------------------------

export function AgendaCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const { perform, busy } = useAct();
  return (
    <Card title="Agenda hors terrain" icon={<CalendarDays className="h-4 w-4" />}>
      <p className="text-xs text-slate-400">
        Ta priorité en dehors du foot, chaque semaine. Elle s'ajoute à tes 3 points d'action. Trois séances d'entraînement dans la semaine pèsent sur ton couple et ton bien-être.
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {LIFE_FOCUS.map((f) => {
          const active = life.focus === f.id;
          return (
            <li key={f.id}>
              <button
                type="button"
                disabled={busy}
                aria-pressed={active}
                onClick={() => perform((c) => setFocus(c, f.id as LifeFocus))}
                className={`flex w-full min-h-11 flex-col items-start rounded-xl border p-3 text-left transition-colors ${active ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-white/10 bg-slate-950/60 hover:bg-slate-800/60'}`}
              >
                <span className="flex w-full items-center justify-between text-sm font-semibold">
                  <span>
                    {f.icon} {f.name}
                  </span>
                  {active && <Badge className="bg-emerald-500 text-slate-950">Actuel</Badge>}
                </span>
                <span className="mt-1 text-[11px] text-slate-400">{f.description}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function GiftsCard() {
  const { career } = useCareerView();
  const { perform, busy } = useAct();
  return (
    <Card title="Cadeaux & attentions" icon={<Gift className="h-4 w-4" />}>
      <ul className="space-y-2">
        {GIFTS.map((g) => {
          const cd = giftCooldown(career, g.id);
          return (
            <li key={g.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 p-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {g.icon} {g.name}
                </p>
                <p className="text-[11px] text-slate-400">{g.description}</p>
              </div>
              <Button variant="secondary" className="shrink-0" disabled={busy || cd > 0 || career.finances.balance < g.cost} onClick={() => perform((c) => giveGift(c, g.id))}>
                {cd > 0 ? (g.id === 'parents' ? 'Offert' : `${cd} sem.`) : formatMoneyShort(g.cost)}
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Patrimoine : garage, vacances, affaires
// ---------------------------------------------------------------------------

export function GarageCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const { perform, busy } = useAct();
  const rep = career.player.gauges.reputation;
  return (
    <Card title="Garage" icon={<Car className="h-4 w-4" />} action={<Badge>{formatMoneyShort(carsWeeklyCost(life))}/sem.</Badge>}>
      <ul className="grid gap-2 sm:grid-cols-2">
        {CARS.map((car) => {
          const owned = life.cars.includes(car.id);
          const locked = rep < car.minReputation;
          return (
            <li key={car.id} className={`flex flex-col rounded-xl border p-3 ${owned ? 'border-amber-500/40 bg-amber-500/10' : 'border-white/10 bg-slate-950/60'}`}>
              <p className="text-sm font-semibold">
                {car.icon} {car.name}
              </p>
              <p className="mt-1 flex-1 text-[11px] text-slate-400">
                Exposition +{car.buzz} · entretien {formatMoneyShort(car.weeklyCost)}/sem.{car.risk >= 0.004 ? ' · ⚠️ tentation de la vitesse' : ''}
                {car.resale > 1 ? ' · prend de la valeur' : ''}
              </p>
              <div className="mt-2">
                {owned ? (
                  <Button variant="ghost" disabled={busy} onClick={() => perform((c) => sellCar(c, car.id))}>
                    Revendre {formatMoneyShort(car.price * car.resale)}
                  </Button>
                ) : (
                  <Button variant="secondary" disabled={busy || locked || career.finances.balance < car.price} onClick={() => perform((c) => buyCar(c, car.id))}>
                    {locked ? `Réputation ${car.minReputation}` : `Acheter ${formatMoneyShort(car.price)}`}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function VacationCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const { perform, busy } = useAct();
  const booked = life.vacations[String(career.clock.year)];
  const bookedDef = booked ? getVacation(booked) : undefined;
  return (
    <Card title="Vacances d'été" icon={<Palmtree className="h-4 w-4" />} action={bookedDef ? <Badge className="bg-sky-500/20 text-sky-200">{bookedDef.icon} Réservé</Badge> : <Badge>À réserver</Badge>}>
      <p className="text-xs text-slate-400">Elles s'appliquent à la fin de la saison : énergie, bien-être, couple et forme à la reprise.</p>
      <ul className="mt-2 space-y-2">
        {VACATIONS.map((v) => {
          const current = booked === v.id;
          const fx = [
            v.energy ? `Énergie ${v.energy > 0 ? '+' : ''}${v.energy}` : '',
            v.wellbeing ? `Bien-être ${v.wellbeing > 0 ? '+' : ''}${v.wellbeing}` : '',
            v.harmony ? `Couple ${v.harmony > 0 ? '+' : ''}${v.harmony}` : '',
            v.form ? `Forme ${v.form > 0 ? '+' : ''}${v.form}` : '',
            v.buzz ? `Exposition +${v.buzz}` : '',
            v.injuryRisk >= 0.05 ? '⚠️ risque de blessure' : '',
          ].filter(Boolean);
          return (
            <li key={v.id} className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 ${current ? 'border-sky-500/40 bg-sky-500/10' : 'border-white/5 bg-slate-950/60'}`}>
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {v.icon} {v.name}
                </p>
                <p className="text-[11px] text-slate-400">{v.description}</p>
                <p className="text-[11px] text-emerald-300/80">{fx.join(' · ')}</p>
              </div>
              <Button variant={current ? 'ghost' : 'secondary'} className="shrink-0" disabled={busy || current || career.finances.balance < v.cost} onClick={() => perform((c) => bookVacation(c, v.id))}>
                {current ? 'Choisi' : formatMoneyShort(v.cost)}
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function BusinessCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const { perform, busy } = useAct();
  const rep = career.player.gauges.reputation;
  return (
    <Card title="Affaires" icon={<Briefcase className="h-4 w-4" />} action={life.focus === 'business' ? <Badge className="bg-emerald-500/20 text-emerald-200">Suivi de près</Badge> : <Badge>Gestion à distance</Badge>}>
      {life.businesses.length > 0 && (
        <ul className="mb-3 space-y-2">
          {life.businesses.map((b) => {
            const def = getBusiness(b.kind);
            return (
              <li key={b.id} className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-semibold">
                    {def?.icon} {b.name}
                  </p>
                  <span className={`text-xs font-semibold tabular-nums ${b.profit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {b.profit >= 0 ? '+' : ''}
                    {formatMoneyShort(b.profit)}
                  </span>
                </div>
                <div className="mt-1.5">
                  <StatBar label="Santé de l'affaire" value={Math.round(b.health)} size="sm" display={`${Math.round(b.health)}`} hint="Sous 10 : faillite" />
                </div>
                <Button variant="ghost" className="mt-1" disabled={busy} onClick={() => perform((c) => sellBusiness(c, b.id))}>
                  Céder l'affaire
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mb-1.5 text-xs text-slate-400">Une affaire suivie de près (agenda « Affaires ») rapporte ; laissée à elle-même, elle végète… ou coule.</p>
      <ul className="space-y-2">
        {BUSINESSES.filter((b) => !life.businesses.some((x) => x.kind === b.id)).map((b) => {
          const locked = rep < b.minReputation;
          return (
            <li key={b.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 p-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {b.icon} {b.name}
                </p>
                <p className="text-[11px] text-slate-400">{b.description}</p>
              </div>
              <Button variant="secondary" className="shrink-0" disabled={busy || locked || career.finances.balance < b.cost} onClick={() => perform((c, rng) => startBusiness(c, b.id, rng))}>
                {locked ? `Réput. ${b.minReputation}` : formatMoneyShort(b.cost)}
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Image publique
// ---------------------------------------------------------------------------

export function ImageCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const { perform, busy } = useAct();
  const style = imageStyle(life, career);
  const cd = interviewCooldown(career);
  const mult = sponsorImageMult(career);
  return (
    <Card title="Image publique" icon={<Camera className="h-4 w-4" />} action={<Badge className="bg-slate-800 text-slate-100">{style.icon} {style.label}</Badge>}>
      <div className="space-y-2">
        <Gauge label="Image (réputation morale)" value={life.image} hint="Discipline, comportement, gestes" />
        <Gauge label="Exposition (médias & réseaux)" value={life.buzz} hint="Plus tu es exposé, plus tout se sait" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <StatTile label="Contrats d'image" value={`×${mult.toFixed(2)}`} tone={mult >= 1 ? 'text-emerald-300' : 'text-rose-300'} sub="selon ton image" />
        <StatTile label="Documentaire" value={life.documentary ? 'Tourné' : '—'} sub="proposé aux stars" />
      </div>
      <p className="mt-3 text-xs text-slate-400">
        Les marques familiales (banque, montres, télécoms, automobile) fuient les scandales quand ton image passe sous 35. Les paparazzis guettent les sorties nocturnes.
      </p>
      <Button className="mt-3" variant="secondary" block disabled={busy || cd > 0} onClick={() => perform((c, rng) => giveInterview(c, rng))}>
        {cd > 0 ? `Prochaine interview dans ${cd} sem.` : 'Accorder une interview exclusive'}
      </Button>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Bien-être
// ---------------------------------------------------------------------------

export function WellbeingCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const { perform, busy } = useAct();
  const cd = psyCooldown(career);
  return (
    <Card title="Bien-être" icon={<Brain className="h-4 w-4" />} action={<Badge>{wellbeingLabel(life.wellbeing)}</Badge>}>
      <div className="space-y-2">
        <Gauge label="Bien-être mental" value={life.wellbeing} hint="Pèse chaque semaine sur ton moral" />
        <Gauge label="Tentations (fêtes, casino, excès)" value={life.temptation} inverted hint="Au-delà de 60 : discipline en baisse, entourage toxique" />
      </div>
      <ul className="mt-3 space-y-1 text-xs text-slate-400">
        <li>➕ Agenda « Repos » ou « Famille », couple harmonieux, préparateur mental, vacances, dons.</li>
        <li>➖ Trois entraînements par semaine, critiques, couple en crise, nuits blanches, casino.</li>
        <li>⚠️ Sous 30 : risque de burn-out. Au plus bas, tes proches s'inquiètent.</li>
      </ul>
      <Button className="mt-3" variant="secondary" block disabled={busy || cd > 0 || career.finances.balance < 3_000} onClick={() => perform((c) => psySession(c))}>
        {cd > 0 ? `Prochaine séance dans ${cd} sem.` : 'Séance avec un psychologue (3 000 €)'}
      </Button>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Entourage et causes
// ---------------------------------------------------------------------------

export function FriendsCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  return (
    <Card title="Amis" icon={<Sparkles className="h-4 w-4" />}>
      {life.friends.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="Plus d'amis proches">
          Les coéquipiers avec qui tu t'entends le mieux peuvent devenir de vrais amis.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {life.friends.map((f) => (
            <li key={f.id} className="rounded-xl bg-slate-950/60 p-2.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {f.origin === 'childhood' ? '🧒' : '⚽'} {f.firstName} {f.lastName}
                </span>
                <span className="text-[11px] text-slate-400">
                  {f.origin === 'childhood' ? 'Ami d\'enfance' : 'Coéquipier devenu ami'}
                  {f.revealed ? (f.nature === 'loyal' ? ' · 💎 fidèle' : ' · 🐍 profiteur') : ''}
                </span>
              </div>
              <div className="mt-1.5">
                <StatBar label="Proximité" value={Math.round(f.bond)} size="sm" display={`${Math.round(f.bond)}`} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">Les vrais amis se révèlent dans les moments difficiles. Les autres finissent par se servir de toi.</p>
    </Card>
  );
}

export function CharityCard() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const { perform, busy } = useAct();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card title="Causes & dons" icon={<HandHeart className="h-4 w-4" />} action={<Badge className="bg-rose-500/15 text-rose-200">{philanthropyTier(life)}</Badge>}>
      <p className="text-xs text-slate-400">Total donné : {formatMoneyShort(philanthropyTotal(life))}. Fans, image, réputation et bien-être en profitent.</p>
      <ul className="mt-2 space-y-2">
        {CAUSES.map((c) => (
          <li key={c.id} className="rounded-xl bg-slate-950/60 p-2.5">
            <button type="button" className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
              <span className="min-w-0">
                <span className="text-sm font-semibold">
                  {c.icon} {c.name}
                </span>
                <span className="block text-[11px] text-slate-400">{c.description}</span>
              </span>
              <span className="shrink-0 text-xs text-slate-400">{life.charity[c.id] ? formatMoneyShort(life.charity[c.id]!) : 'Donner'}</span>
            </button>
            {open === c.id && (
              <div className="mt-2 flex flex-wrap gap-2">
                {c.amounts.map((a) => (
                  <Button key={a} variant="secondary" disabled={busy || career.finances.balance < a} onClick={() => perform((cr) => donate(cr, c.id, a))}>
                    {formatMoneyShort(a)}
                  </Button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Résumé compact (accueil / profil) : bien-être, image, couple. */
export function LifeSummary() {
  const { career } = useCareerView();
  const life = lifeOf(career);
  const style = imageStyle(life, career);
  return (
    <div className="grid grid-cols-3 gap-2">
      <StatTile label="Bien-être" value={Math.round(life.wellbeing)} sub={wellbeingLabel(life.wellbeing)} />
      <StatTile label="Image" value={`${style.icon} ${Math.round(life.image)}`} sub={style.label} />
      <StatTile label="Garage" value={life.cars.length} sub={life.cars.map((id) => getCar(id)?.icon).join('') || '—'} />
    </div>
  );
}
