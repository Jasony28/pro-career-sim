import { useEffect, useRef } from 'react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { HomeTab } from '../dashboard/HomeTab';
import { TrainingTab } from '../dashboard/TrainingTab';
import { CompetitionsTab } from '../competitions/CompetitionsTab';
import { MarketTab } from '../market/MarketTab';
import { LifeTab } from '../life/LifeTab';
import { CareerTab } from '../career/CareerTab';
import { DataRoomTab } from '../dataroom/DataRoomTab';
import { BottomNav } from './BottomNav';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { WeekReportModal } from '../modals/WeekReportModal';
import { LiveMatchScreen } from '../match/LiveMatchScreen';
import { EventModal } from '../modals/EventModal';

export function GameLayout() {
  const tab = useGameStore((s) => s.tab);
  const { unread } = useCareerView();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);

  return (
    <div className="flex min-h-screen">
      <Sidebar unread={unread} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main ref={mainRef} className="pl-safe pr-safe mx-auto w-full max-w-5xl flex-1 px-3 pb-28 pt-4 sm:px-5 lg:pb-10">
          {tab === 'home' && <HomeTab />}
          {tab === 'training' && <TrainingTab />}
          {tab === 'competitions' && <CompetitionsTab />}
          {tab === 'market' && <MarketTab />}
          {tab === 'life' && <LifeTab />}
          {tab === 'dataroom' && <DataRoomTab />}
          {tab === 'career' && <CareerTab />}
        </main>
      </div>
      <BottomNav unread={unread} />
      <WeekReportModal />
      <LiveMatchScreen />
      <EventModal />
    </div>
  );
}
