import { useGameStore } from './store/gameStore';
import { MainMenu } from './components/menu/MainMenu';
import { CreationWizard } from './components/creation/CreationWizard';
import { GameLayout } from './components/layout/GameLayout';
import { ToastHost } from './components/ui/Toast';
import { LegendScreen } from './components/career/LegendScreen';
import { AfterCareerScreen } from './components/aftercareer/AfterCareerScreen';

export default function App() {
  const screen = useGameStore((s) => s.screen);
  const hasCareer = useGameStore((s) => s.career !== null);
  const retired = useGameStore((s) => s.career?.retired === true);
  const afterActive = useGameStore((s) => s.career?.afterCareer?.active === true);

  return (
    <>
      {screen === 'menu' && <MainMenu />}
      {screen === 'creation' && <CreationWizard />}
      {screen === 'game' && hasCareer && !retired && <GameLayout />}
      {screen === 'game' && hasCareer && retired && !afterActive && <LegendScreen />}
      {screen === 'game' && hasCareer && retired && afterActive && <AfterCareerScreen />}
      <ToastHost />
    </>
  );
}
