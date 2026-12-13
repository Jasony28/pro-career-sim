import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Dices, RefreshCw, Search, Shuffle } from 'lucide-react';
import type { AttributeCategory, ClubDef, Origin, Position, PreferredFoot } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { getAgent } from '../../data/agents';
import { getLeague } from '../../data/leagues';
import { getNation, NATIONS } from '../../data/nations';
import { NAME_POOLS } from '../../data/names';
import { getStartingClubOptions, previewPlayer } from '../../engine/careerFactory';
import { formatMoney } from '../../engine/finance';
import {
  attributeLabel,
  attributesByCategory,
  attributeWeight,
  CATEGORY_LABELS,
  genColorClass,
  getPositionInfo,
  ORIGIN_PROFILES,
  potentialEstimate,
} from '../../engine/progression';
import { Rng, randomSeed } from '../../engine/random';
import { referenceWeeklyWage } from '../../engine/transferEngine';
import { AttributeBar } from '../ui/AttributeBar';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import type { ScenarioId } from '../../store/types';
import { SCENARIOS } from '../../data/dynasty';
import { PositionPicker } from './PositionPicker';

const STEPS = ['Identité', 'Parcours', 'Poste', 'Club', 'Signature'] as const;
const ORIGINS: Origin[] = ['academy', 'amateur', 'street'];
const CATEGORIES: AttributeCategory[] = ['technique', 'physique', 'mental'];
const MAX_REROLLS = 3;

const FOOT_LABELS: Record<PreferredFoot, string> = { right: 'Droit', left: 'Gauche', both: 'Ambidextre' };

/** Statut probable à l'arrivée selon l'écart avec le GEN moyen du club. */
function expectedStatus(gen: number, club: ClubDef): { label: string; className: string } {
  const diff = gen - club.avgGen;
  if (diff <= -8) return { label: 'Réserve', className: 'bg-slate-600 text-slate-100' };
  if (diff <= -4) return { label: 'Remplaçant', className: 'bg-amber-500/20 text-amber-300' };
  if (diff <= 1) return { label: 'Rotation', className: 'bg-sky-500/20 text-sky-300' };
  return { label: 'Titulaire', className: 'bg-emerald-500/20 text-emerald-300' };
}

const inputClass =
  'min-h-11 w-full rounded-xl border border-white/10 bg-slate-800 px-3 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';

export function CreationWizard() {
  const cancelCreation = useGameStore((s) => s.cancelCreation);
  const createNewCareer = useGameStore((s) => s.createNewCareer);
  const pendingSlot = useGameStore((s) => s.pendingSlot);
  const heritage = useGameStore((s) => s.heritage);
  const league = useGameStore((s) => s.pendingLeague);
  const takenClubs = useMemo(() => new Set((league?.members ?? []).filter((m) => m.userId !== league?.userId).map((m) => m.clubId)), [league]);

  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState(heritage?.childFirstName ?? '');
  const [lastName, setLastName] = useState(heritage?.lastName ?? '');
  const [nationality, setNationality] = useState(heritage?.nationality ?? 'FRA');
  const [hasSecond, setHasSecond] = useState(false);
  const [secondNationality, setSecondNationality] = useState('MAR');
  const [foot, setFoot] = useState<PreferredFoot>('right');
  const [origin, setOrigin] = useState<Origin>('academy');
  const [position, setPosition] = useState<Position>('BU');
  const [clubId, setClubId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<ScenarioId | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>('Tous');
  const [search, setSearch] = useState('');
  const [seed, setSeed] = useState<number>(() => randomSeed());
  const [rerolls, setRerolls] = useState(MAX_REROLLS);

  const preview = useMemo(() => previewPlayer({ origin, position, seed }), [origin, position, seed]);
  const clubOptions = useMemo(() => getStartingClubOptions(origin), [origin]);
  const countries = useMemo(() => ['Tous', ...Array.from(new Set(clubOptions.map((c) => c.country)))], [clubOptions]);
  const filteredClubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clubOptions.filter((c) => !takenClubs.has(c.id) && (countryFilter === 'Tous' || c.country === countryFilter) && (q === '' || c.name.toLowerCase().includes(q)));
  }, [clubOptions, countryFilter, search, takenClubs]);
  const selectedClub = clubOptions.find((c) => c.id === clubId) ?? null;

  const identityValid =
    firstName.trim().length >= 2 && lastName.trim().length >= 2 && firstName.trim().length <= 20 && lastName.trim().length <= 24 && (!hasSecond || secondNationality !== nationality);

  const canNext = step === 0 ? identityValid : step === 3 ? selectedClub !== null : true;

  const randomName = (): void => {
    const pool = NAME_POOLS[getNation(nationality).namePool];
    const rng = new Rng(randomSeed());
    setFirstName(rng.pick(pool.first));
    setLastName(rng.pick(pool.last));
  };

  const changeOrigin = (o: Origin): void => {
    setOrigin(o);
    setClubId(null);
    setCountryFilter('Tous');
  };

  const reroll = (): void => {
    if (rerolls <= 0) return;
    setSeed(randomSeed());
    setRerolls((r) => r - 1);
  };

  const submit = (): void => {
    if (!selectedClub || !identityValid) return;
    createNewCareer({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      nationality,
      secondNationality: hasSecond ? secondNationality : null,
      origin,
      position,
      preferredFoot: foot,
      clubId: selectedClub.id,
      seed,
      scenario: heritage ? null : scenario,
    });
  };

  const profile = ORIGIN_PROFILES[origin];
  const [potMin, potMax] = potentialEstimate(preview.potential, profile.startAge);

  return (
    <div className="pt-safe pb-safe pl-safe pr-safe min-h-screen">
      <div className="mx-auto max-w-4xl px-4 pb-32 pt-6">
        <div className="flex items-center justify-between">
          <button type="button" onClick={cancelCreation} className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-slate-400 hover:text-slate-100">
            <ArrowLeft className="h-4 w-4" /> Menu
          </button>
          <p className="text-xs text-slate-500">Emplacement {pendingSlot ?? 1}</p>
        </div>
        <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{heritage ? `Mode Héritage — génération ${heritage.generation}` : 'Création du joueur'}</h1>
        {heritage && (
          <p className="mt-2 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
            L'enfant de la légende reprend le flambeau : potentiel +{heritage.potentialBonus}, réputation +{heritage.reputationBonus}
            {heritage.inheritance > 0 ? `, héritage de ${heritage.inheritance.toLocaleString('fr-FR')} €` : ''}. Mais attention : la presse attend beaucoup d'un nom pareil.
          </p>
        )}
        {league && (
          <p className="mt-2 rounded-xl border border-sky-400/40 bg-sky-400/10 p-3 text-sm text-sky-100">
            Ligue « {league.name} » · code <span className="font-mono font-bold tracking-widest">{league.code}</span>. Partage ce code : tes amis le saisissent dans le menu. Les clubs déjà pris n'apparaissent pas.
          </p>
        )}

        <ol className="mt-4 grid grid-cols-5 gap-1.5" aria-label="Étapes">
          {STEPS.map((label, i) => (
            <li key={label} className="space-y-1">
              <div className={`h-1.5 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-slate-800'}`} />
              <p className={`truncate text-[11px] ${i === step ? 'font-semibold text-emerald-300' : 'text-slate-500'}`}>{label}</p>
            </li>
          ))}
        </ol>

        <div className="mt-6">
          {step === 0 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-sm text-slate-300">Prénom</span>
                  <input className={inputClass} value={firstName} maxLength={20} onChange={(e) => setFirstName(e.target.value)} placeholder="Ex : Kylian" autoComplete="off" />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm text-slate-300">Nom</span>
                  <input className={inputClass} value={lastName} maxLength={24} onChange={(e) => setLastName(e.target.value)} placeholder="Ex : Moreau" autoComplete="off" />
                </label>
              </div>
              <Button variant="secondary" icon={<Shuffle className="h-4 w-4" />} onClick={randomName}>
                Nom aléatoire
              </Button>
              <label className="block space-y-1.5">
                <span className="text-sm text-slate-300">Nationalité principale</span>
                <select className={inputClass} value={nationality} onChange={(e) => setNationality(e.target.value)}>
                  {NATIONS.map((n) => (
                    <option key={n.code} value={n.code}>
                      {n.flag} {n.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3">
                <label className="flex min-h-11 items-center justify-between gap-3">
                  <span>
                    <span className="block text-sm font-semibold">Double nationalité</span>
                    <span className="block text-xs text-slate-400">Déclenchera plus tard un dilemme : deux fédérations te convoqueront, choix définitif.</span>
                  </span>
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-emerald-500" checked={hasSecond} onChange={(e) => setHasSecond(e.target.checked)} />
                </label>
                {hasSecond && (
                  <select className={`${inputClass} mt-2`} value={secondNationality} onChange={(e) => setSecondNationality(e.target.value)}>
                    {NATIONS.filter((n) => n.code !== nationality).map((n) => (
                      <option key={n.code} value={n.code}>
                        {n.flag} {n.name}
                      </option>
                    ))}
                  </select>
                )}
                {hasSecond && secondNationality === nationality && <p className="mt-1 text-xs text-rose-400">Choisis une nationalité différente.</p>}
              </div>
              <div>
                <p className="mb-1.5 text-sm text-slate-300">Pied fort</p>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(FOOT_LABELS) as PreferredFoot[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFoot(f)}
                      className={`min-h-11 rounded-xl text-sm font-semibold ${foot === f ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
                    >
                      {FOOT_LABELS[f]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-3 md:grid-cols-3">
              {ORIGINS.map((o) => {
                const p = ORIGIN_PROFILES[o];
                const active = o === origin;
                return (
                  <button
                    key={o}
                    type="button"
                    onClick={() => changeOrigin(o)}
                    aria-pressed={active}
                    className={`flex flex-col rounded-2xl border p-4 text-left transition-colors ${
                      active ? 'border-emerald-500 bg-emerald-500/10' : 'border-white/10 bg-slate-900/90 hover:border-slate-500'
                    }`}
                  >
                    <span className="text-xs uppercase tracking-wider text-emerald-400">{p.tagline}</span>
                    <span className="mt-1 text-lg font-bold">{p.name}</span>
                    <span className="mt-1 text-xs text-slate-400">Début à {p.startAge} ans</span>
                    <span className="mt-2 text-sm text-slate-300">{p.description}</span>
                    <ul className="mt-3 space-y-1 text-xs">
                      {p.pros.map((x) => (
                        <li key={x} className="text-emerald-300">
                          + {x}
                        </li>
                      ))}
                      {p.cons.map((x) => (
                        <li key={x} className="text-rose-300">
                          − {x}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          )}

          {step === 2 && <PositionPicker value={position} onChange={setPosition} />}

          {step === 3 && (
            <div className="space-y-3">
              <p className="text-sm text-slate-400">
                Clubs ouverts à un profil « {profile.name} ». Ton GEN de départ est estimé à <strong className="text-slate-100">{preview.gen}</strong>.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input className={`${inputClass} pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un club" />
                </div>
                <select className={`${inputClass} sm:w-56`} value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)}>
                  {countries.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <ul className="grid max-h-[55vh] gap-2 overflow-y-auto pr-1 scrollbar-thin sm:grid-cols-2">
                {filteredClubs.map((c) => {
                  const league = getLeague(c.leagueId);
                  const status = expectedStatus(preview.gen, c);
                  const active = c.id === clubId;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => setClubId(c.id)}
                        aria-pressed={active}
                        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${
                          active ? 'border-emerald-500 bg-emerald-500/10' : 'border-white/10 bg-slate-900/90 hover:border-slate-500'
                        }`}
                      >
                        <ClubCrest club={c} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{c.name}</span>
                          <span className="block truncate text-xs text-slate-400">
                            {league.flag} {league.name} · Prestige {c.prestige} · {'★'.repeat(c.facilities)}
                          </span>
                        </span>
                        <span className="flex flex-col items-end gap-1">
                          <span className="text-xs text-slate-400">GEN {c.avgGen}</span>
                          <Badge className={status.className}>{status.label}</Badge>
                        </span>
                      </button>
                    </li>
                  );
                })}
                {filteredClubs.length === 0 && <li className="text-sm text-slate-500">Aucun club ne correspond à ta recherche.</li>}
              </ul>
            </div>
          )}

          {step === 4 && selectedClub && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4">
                <div className="flex items-start gap-4">
                  <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-slate-900">
                    <span className={`text-4xl font-black ${genColorClass(preview.gen)}`}>{preview.gen}</span>
                    <span className="text-[10px] uppercase text-slate-500">GEN</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-400">
                      {getNation(nationality).flag}
                      {hasSecond && ` ${getNation(secondNationality).flag}`} · {profile.startAge} ans · {profile.name}
                    </p>
                    <p className="truncate text-xl font-extrabold">
                      {firstName} <span className="uppercase">{lastName}</span>
                    </p>
                    <p className="text-sm text-slate-300">
                      {position} · {getPositionInfo(position).label}
                    </p>
                    <p className="mt-1 text-sm">
                      Potentiel estimé : <strong className="text-amber-300">{potMin}–{potMax}</strong>
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} disabled={rerolls <= 0} onClick={reroll}>
                    Relancer le profil ({rerolls})
                  </Button>
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    <Dices className="h-3.5 w-3.5" /> Les détections de talent sont imprévisibles.
                  </span>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {CATEGORIES.map((cat) => (
                  <div key={cat} className="rounded-2xl border border-white/10 bg-slate-900/90 p-3">
                    <p className="mb-2 text-xs font-semibold uppercase text-slate-400">{CATEGORY_LABELS[cat]}</p>
                    <div className="space-y-2">
                      {attributesByCategory(cat).map((k) => (
                        <AttributeBar key={k} label={attributeLabel(k, position)} value={preview.attributes[k]} important={attributeWeight(position, k) >= 0.1} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                <div className="flex items-center gap-3">
                  <ClubCrest club={selectedClub} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">Premier contrat — {selectedClub.name}</p>
                    <p className="text-xs text-slate-400">
                      {origin === 'academy' ? '3 saisons' : '2 saisons'} · Agent : {getAgent('family').title} (3 %)
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-sm">
                  Salaire proposé :{' '}
                  <strong className="text-emerald-300">
                    {formatMoney(referenceWeeklyWage({ gen: preview.gen, age: profile.startAge, club: selectedClub, wageBoost: getAgent('family').wageBoost }))}
                  </strong>{' '}
                  brut / semaine · Statut probable : <Badge className={expectedStatus(preview.gen, selectedClub).className}>{expectedStatus(preview.gen, selectedClub).label}</Badge>
                </p>
              </div>

              {!heritage && !league && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
                  <p className="text-sm font-bold">Mode de jeu</p>
                  <p className="mb-3 text-xs text-slate-400">Un défi remplace le club choisi et impose des conditions de départ particulières.</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <ScenarioOption active={scenario === null} onClick={() => setScenario(null)} title="Carrière libre" text="Ton club, ton rythme, tes règles." />
                    {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => (
                      <ScenarioOption key={id} active={scenario === id} onClick={() => setScenario(id)} title={`Défi : ${SCENARIOS[id].name}`} text={`${SCENARIOS[id].description} Objectif : ${SCENARIOS[id].objective}`} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 border-t border-white/10 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl gap-2 px-4 py-3">
          {step > 0 && (
            <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => setStep((s) => s - 1)}>
              Retour
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button block disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
              Continuer <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button block disabled={!selectedClub || !identityValid} icon={<Check className="h-4 w-4" />} onClick={submit}>
              Signer mon premier contrat
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function ScenarioOption({ active, onClick, title, text }: { active: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border p-3 text-left transition-colors ${active ? 'border-amber-400 bg-amber-400/10' : 'border-white/10 bg-slate-950/60 hover:border-slate-500'}`}
    >
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-0.5 text-xs text-slate-400">{text}</p>
    </button>
  );
}
