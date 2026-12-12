# Pro Career Sim

PWA de simulation de carrière de footballeur (React + TypeScript + Vite + Tailwind + Zustand), 100 % hors-ligne.

```bash
npm install
npm run dev        # développement (http://localhost:5173)
npm run build      # typecheck + build de production + service worker
npm run preview    # tester la PWA buildée (installation, hors-ligne)
npm run icons      # régénérer les icônes PNG depuis scripts/generate-icons.mjs
npx tsx scripts/simulate.ts 20 academy BU lyon   # simulation headless d'une carrière (équilibrage)
npx tsx scripts/match-test.ts BU 78 tireur         # statistiques du moteur de match (option : rôles de tireur)
npx tsx scripts/scene-test.ts                      # cohérence des scènes du terrain 2D
npx tsx scripts/migration-test.ts                  # migration des sauvegardes vers le format courant
npx tsx scripts/dynasty-test.ts 22 BU              # rival, mentorat, coachs et duo sur une longue carrière
npx tsx scripts/aftercareer-test.ts 8              # après-carrière : entraîneur, président, agent
```

## Jouer en ligne

Le jeu est publié sur GitHub Pages à chaque push sur `main` (workflow `.github/workflows/deploy.yml`). Ouvre l'URL une fois, puis installe-le (« Ajouter à l'écran d'accueil ») : il fonctionne ensuite entièrement hors-ligne.

## Architecture

- `src/data/` : ligues, clubs (274), nations, traits, agents, train de vie, noms — données pures et éditables.
- `src/engine/` : logique métier — progression, semaine, match minute par minute, monde, Europe, sélection, mercato/négociation, événements narratifs, patrimoine, distinctions et Bilan de Légende.
- `src/store/` : types stricts, store Zustand, sauvegarde localStorage (3 emplacements) + export/import JSON.
- `src/components/` : menu, création, layout (TopBar, BottomNav, Sidebar, Inbox, InstallPWA) et onglets.

## État d'avancement

- [x] Phase 1 — Socle PWA, données & création de joueur
- [x] Phase 2 — Boucle hebdomadaire, entraînement & concurrence
- [x] Phase 3 — Moteur de match & simulation mondiale
- [x] Phase 4 — Mercato, contrats, coupes d'Europe & sélection
- [x] Phase 5 — Moteur narratif, médias, sponsors & vie privée
- [x] Phase 6 — Palmarès, Ballon d'Or, retraite & audit PWA

### Extension v3.0 « Dynastie & Immersion Totale »

- [x] Phase 11 — Migration des sauvegardes (format 4, `migrateSaveData`), terrain tactique 2D sur Canvas (pions animés, zones de tir xG, lignes de passe, pression, ralentis), hiérarchie des tireurs (penaltys, coups francs, corners : zone + effet), météo, pelouse et hostilité du stade
- [x] Phase 12 — Rival de génération (onglet dédié, face-à-face, Ballon d'Or, déclarations croisées), mentorat dès 30 ans, systèmes de coach et rôles tactiques (Faux 9, Regista, Latéral intérieur, Ailier inversé), chimie de duo avec combinaisons en match, Data Room (courbes GEN/valeur, radar) — format de sauvegarde 5
- [x] Phase 13 — Après-carrière jouable : licences UEFA C/B/A/Pro (cours dès 33 ans), Entraîneur (U19 → D3 → D1 et Ligue des Champions : composition, systèmes, mentalité, causeries, mercato, conseil d'administration), Président (rachat, stade, billetterie, entraîneur, recrutement, revente), Agent (scouting de 16 ans, négociations, commissions) — format de sauvegarde 6
- [x] Phase 14 — Vie privée (couple, mariage, enfants qui reprennent le flambeau en Mode Héritage, harmonie impactée par les transferts), crises majeures (dopage, contrôle fiscal, burn-out et préparateur mental, entourage toxique), académie dans la ville natale formant de vrais joueurs, Hall of Fame et records (club, compétition, sélection, monde) avec alertes, hommages (maillot retiré, tribune, statue), défis (Rédemption, L'Impossible, Opération Maintien), éditeur intégré (clubs, joueurs, JSON brut, import/export de packs) — format de sauvegarde 7
