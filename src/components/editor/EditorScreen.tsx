import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Braces, Download, Plus, RotateCcw, Save, Trash2, Upload, Users } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { loadStoredPack, storePack } from '../../store/packStorage';
import { CLUBS } from '../../data/clubs';
import { LEAGUES } from '../../data/leagues';
import { NATIONS } from '../../data/nations';
import { defaultClub, emptyPack, setClubOverride, validatePack } from '../../engine/editor';
import type { CustomStar, EditorPack } from '../../engine/editor';
import type { Position } from '../../store/types';
import { Badge, Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';

type EditorTab = 'clubs' | 'players' | 'json';
const POSITIONS: Position[] = ['G', 'DG', 'DC', 'DD', 'MDC', 'MC', 'MOC', 'AG', 'AD', 'BU'];

/** Éditeur intégré : clubs (noms, couleurs, budgets, niveau), joueurs personnalisés, JSON brut, import/export. */
export function EditorScreen() {
  const openEditor = useGameStore((s) => s.openEditor);
  const showToast = useGameStore((s) => s.showToast);
  const [pack, setPack] = useState<EditorPack>(() => loadStoredPack() ?? emptyPack());
  const [tab, setTab] = useState<EditorTab>('clubs');
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const update = (next: EditorPack) => {
    setPack(next);
    setDirty(true);
  };
  const save = () => {
    storePack(Object.keys(pack.clubs).length === 0 && pack.stars.length === 0 ? null : pack);
    setDirty(false);
    showToast('Pack enregistré et appliqué. Les joueurs personnalisés apparaîtront dans les nouvelles carrières.', 'success');
  };
  const reset = () => {
    storePack(null);
    setPack(emptyPack());
    setDirty(false);
    showToast('Données d\'origine restaurées.', 'info');
  };
  const exportPack = () => {
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pack.name.replace(/[^a-z0-9-_]+/gi, '_') || 'pack'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const importPack = async (file: File) => {
    try {
      const next = validatePack(JSON.parse(await file.text()));
      setPack(next);
      setDirty(true);
      showToast(`Pack « ${next.name} » chargé : pense à l'enregistrer.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Fichier invalide.', 'error');
    }
  };

  return (
    <div className="pt-safe pb-safe min-h-screen bg-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <Button variant="ghost" onClick={() => openEditor(false)} icon={<ArrowLeft className="h-4 w-4" />}>
            Menu
          </Button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300">Éditeur de données</p>
            <input
              aria-label="Nom du pack"
              value={pack.name}
              onChange={(e) => update({ ...pack, name: e.target.value })}
              className="w-full max-w-xs rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-sm font-semibold"
            />
          </div>
          <Button onClick={save} icon={<Save className="h-4 w-4" />} disabled={!dirty}>
            Enregistrer
          </Button>
          <Button variant="secondary" onClick={exportPack} icon={<Download className="h-4 w-4" />}>
            Exporter
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()} icon={<Upload className="h-4 w-4" />}>
            Importer
          </Button>
          <Button variant="ghost" onClick={reset} icon={<RotateCcw className="h-4 w-4" />}>
            Réinitialiser
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importPack(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5">
        <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-800/70 p-1">
          {(
            [
              ['clubs', `Clubs (${Object.keys(pack.clubs).length} modifiés)`],
              ['players', `Joueurs (${pack.stars.length})`],
              ['json', 'JSON brut'],
            ] as Array<[EditorTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-10 shrink-0 rounded-lg px-3 text-sm font-semibold ${tab === id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'clubs' && <ClubsEditor pack={pack} onChange={update} />}
        {tab === 'players' && <PlayersEditor pack={pack} onChange={update} />}
        {tab === 'json' && <JsonEditor pack={pack} onChange={update} />}
        <p className="mt-4 text-xs text-slate-500">
          Les modifications de clubs s'appliquent à toutes les parties (noms, couleurs, budgets, niveau). Les joueurs personnalisés rejoignent le monde simulé des nouvelles carrières : ils jouent, changent de club et votent au Ballon d'Or.
        </p>
      </main>
    </div>
  );
}

function ClubsEditor({ pack, onChange }: { pack: EditorPack; onChange: (p: EditorPack) => void }) {
  const [leagueId, setLeagueId] = useState(LEAGUES[0]?.id ?? 'fr1');
  const clubs = useMemo(() => CLUBS.filter((c) => (defaultClub(c.id)?.leagueId ?? c.leagueId) === leagueId), [leagueId]);
  return (
    <Card
      title="Clubs"
      action={
        <select aria-label="Championnat" value={leagueId} onChange={(e) => setLeagueId(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-sm">
          {LEAGUES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.flag} {l.name}
            </option>
          ))}
        </select>
      }
    >
      <ul className="space-y-2">
        {clubs.map((c) => {
          const base = defaultClub(c.id);
          if (!base) return null;
          const o = pack.clubs[c.id] ?? {};
          const v = {
            name: o.name ?? base.name,
            shortName: o.shortName ?? base.shortName,
            primary: o.colors?.primary ?? base.colors.primary,
            secondary: o.colors?.secondary ?? base.colors.secondary,
            budget: o.budget ?? base.budget,
            prestige: o.prestige ?? base.prestige,
            avgGen: o.avgGen ?? base.avgGen,
          };
          const set = (patch: Parameters<typeof setClubOverride>[2]) => onChange(setClubOverride(pack, c.id, patch));
          return (
            <li key={c.id} className={`rounded-xl border p-3 ${pack.clubs[c.id] ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-slate-700 bg-slate-900/50'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <ClubCrest club={{ ...base, name: v.name, shortName: v.shortName, colors: { primary: v.primary, secondary: v.secondary } }} size={34} />
                <input aria-label="Nom" value={v.name} onChange={(e) => set({ name: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-sm" />
                <input aria-label="Nom court" value={v.shortName} onChange={(e) => set({ shortName: e.target.value })} className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-sm" />
                <input aria-label="Couleur principale" type="color" value={v.primary} onChange={(e) => set({ colors: { primary: e.target.value, secondary: v.secondary } })} className="h-8 w-10 rounded" />
                <input aria-label="Couleur secondaire" type="color" value={v.secondary} onChange={(e) => set({ colors: { primary: v.primary, secondary: e.target.value } })} className="h-8 w-10 rounded" />
                {pack.clubs[c.id] && (
                  <button type="button" aria-label="Rétablir le club d'origine" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-700" onClick={() => onChange({ ...pack, clubs: Object.fromEntries(Object.entries(pack.clubs).filter(([id]) => id !== c.id)) })}>
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-400">
                <NumberField label="Budget (€)" value={v.budget} step={1_000_000} onChange={(n) => set({ budget: n })} />
                <NumberField label="Prestige (1–100)" value={v.prestige} step={1} onChange={(n) => set({ prestige: Math.max(1, Math.min(100, n)) })} />
                <NumberField label="GEN moyenne (40–92)" value={v.avgGen} step={1} onChange={(n) => set({ avgGen: Math.max(40, Math.min(92, n)) })} />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function NumberField({ label, value, step, onChange }: { label: string; value: number; step: number; onChange: (n: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      {label}
      <input type="number" value={value} step={step} onChange={(e) => onChange(Number(e.target.value) || 0)} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-100" />
    </label>
  );
}

function PlayersEditor({ pack, onChange }: { pack: EditorPack; onChange: (p: EditorPack) => void }) {
  const add = () => {
    const star: CustomStar = { firstName: 'Nouveau', lastName: 'Joueur', nationality: 'FRA', position: 'BU', clubId: CLUBS[0]?.id ?? 'psg', age: 22, gen: 82 };
    onChange({ ...pack, stars: [...pack.stars, star] });
  };
  const set = (i: number, patch: Partial<CustomStar>) => onChange({ ...pack, stars: pack.stars.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  const sortedClubs = useMemo(() => [...CLUBS].sort((a, b) => a.name.localeCompare(b.name, 'fr')), []);
  return (
    <Card title="Joueurs personnalisés" icon={<Users className="h-4 w-4" />} action={<Button className="min-h-9 px-3 text-xs" onClick={add} icon={<Plus className="h-4 w-4" />} disabled={pack.stars.length >= 60}>Ajouter</Button>}>
      {pack.stars.length === 0 ? (
        <p className="text-sm text-slate-400">Ajoute tes propres stars : elles évolueront dans le monde simulé de tes prochaines carrières.</p>
      ) : (
        <ul className="space-y-2">
          {pack.stars.map((s, i) => (
            <li key={i} className="grid gap-2 rounded-xl border border-slate-700 bg-slate-900/50 p-3 text-xs sm:grid-cols-[1fr_1fr_auto_auto_1.4fr_auto_auto_auto]">
              <input aria-label="Prénom" value={s.firstName} onChange={(e) => set(i, { firstName: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1" />
              <input aria-label="Nom" value={s.lastName} onChange={(e) => set(i, { lastName: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1" />
              <select aria-label="Nationalité" value={s.nationality} onChange={(e) => set(i, { nationality: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-900 px-1 py-1">
                {NATIONS.map((n) => (
                  <option key={n.code} value={n.code}>
                    {n.flag} {n.code}
                  </option>
                ))}
              </select>
              <select aria-label="Poste" value={s.position} onChange={(e) => set(i, { position: e.target.value as Position })} className="rounded-lg border border-slate-700 bg-slate-900 px-1 py-1">
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select aria-label="Club" value={s.clubId} onChange={(e) => set(i, { clubId: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-900 px-1 py-1">
                {sortedClubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input aria-label="Âge" type="number" min={16} max={38} value={s.age} onChange={(e) => set(i, { age: Number(e.target.value) || 16 })} className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1" />
              <input aria-label="GEN" type="number" min={60} max={97} value={s.gen} onChange={(e) => set(i, { gen: Number(e.target.value) || 60 })} className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1" />
              <button type="button" aria-label="Supprimer le joueur" className="rounded-lg p-1.5 text-red-300 hover:bg-red-500/10" onClick={() => onChange({ ...pack, stars: pack.stars.filter((_, k) => k !== i) })}>
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function JsonEditor({ pack, onChange }: { pack: EditorPack; onChange: (p: EditorPack) => void }) {
  const [text, setText] = useState(() => JSON.stringify(pack, null, 2));
  const [error, setError] = useState<string | null>(null);
  const apply = () => {
    try {
      onChange(validatePack(JSON.parse(text)));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JSON invalide.');
    }
  };
  return (
    <Card title="JSON brut" icon={<Braces className="h-4 w-4" />} action={error ? <Badge className="bg-red-500/20 text-red-200">Erreur</Badge> : <Badge>Format pro-career-sim-pack v1</Badge>}>
      <textarea
        aria-label="Contenu JSON du pack"
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
        className="h-[420px] w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200"
      />
      {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={apply}>Valider le JSON</Button>
        <Button variant="ghost" onClick={() => setText(JSON.stringify(pack, null, 2))}>
          Recharger depuis le formulaire
        </Button>
      </div>
    </Card>
  );
}
