import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { IntroSplash } from './components/menu/IntroSplash';
import { useGameStore } from './store/gameStore';
import { MainMenu } from './components/menu/MainMenu';
import { ToastHost } from './components/ui/Toast';
import { UpdateBanner } from './components/layout/UpdateBanner';

// Les écrans lourds sont chargés à la demande : le menu s'affiche plus vite au démarrage.
const loadGame = () => import('./components/layout/GameLayout');
const GameLayout = lazy(() => loadGame().then((m) => ({ default: m.GameLayout })));
const CreationWizard = lazy(() => import('./components/creation/CreationWizard').then((m) => ({ default: m.CreationWizard })));
const EditorScreen = lazy(() => import('./components/editor/EditorScreen').then((m) => ({ default: m.EditorScreen })));
const LegendScreen = lazy(() => import('./components/career/LegendScreen').then((m) => ({ default: m.LegendScreen })));
const AfterCareerScreen = lazy(() => import('./components/aftercareer/AfterCareerScreen').then((m) => ({ default: m.AfterCareerScreen })));

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" aria-label="Chargement" />
    </div>
  );
}

export default function App() {
  const screen = useGameStore((s) => s.screen);
  const hasCareer = useGameStore((s) => s.career !== null);
  const retired = useGameStore((s) => s.career?.retired === true);
  const afterActive = useGameStore((s) => s.career?.afterCareer?.active === true);
  const [intro, setIntro] = useState(true);
  const endIntro = useCallback(() => setIntro(false), []);

  // Une fois le menu affiché, on précharge l'écran de jeu en tâche de fond : « Continuer » reste instantané.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 800));
    idle(() => void loadGame());
  }, []);

  return (
    <>
      {screen === 'menu' && <MainMenu />}
      <Suspense fallback={<Loading />}>
        {screen === 'creation' && <CreationWizard />}
        {screen === 'editor' && <EditorScreen />}
        {screen === 'game' && hasCareer && !retired && <GameLayout />}
        {screen === 'game' && hasCareer && retired && !afterActive && <LegendScreen />}
        {screen === 'game' && hasCareer && retired && afterActive && <AfterCareerScreen />}
      </Suspense>
      <ToastHost />
      <UpdateBanner />
      {intro && <IntroSplash onDone={endIntro} />}
    </>
  );
}
