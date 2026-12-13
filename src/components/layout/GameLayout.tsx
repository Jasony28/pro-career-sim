import { useEffect } from 'react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import type { TabId } from '../../store/types';
import { HomeTab } from '../dashboard/HomeTab';
import { CompetitionsTab } from '../competitions/CompetitionsTab';
import { MarketTab } from '../market/MarketTab';
import { LifeTab } from '../life/LifeTab';
import { ProfileTab } from '../career/ProfileTab';
import { BottomNav } from './BottomNav';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { SettingsDrawer } from './SettingsDrawer';
import { NAV_ITEMS } from './navItems';
import { WeekReportModal } from '../modals/WeekReportModal';
import { PendingCeremony } from '../ceremony/PendingCeremony';
import { LiveMatchScreen } from '../match/LiveMatchScreen';
import { EventModal } from '../modals/EventModal';

/** App shell : Sidebar (PC) ou TopBar + BottomNav (mobile), zone centrale scrollable. */
export function GameLayout() {
  const tab = useGameStore((s) => s.tab);
  const setTab = useGameStore((s) => s.setTab);
  const { career, unread } = useCareerView();
  const openOffers = career.offers.filter((o) => o.status === 'open').length;
  const badges: Partial<Record<TabId, number>> = { home: unread, market: openOffers };


  // Raccourcis clavier 1 → 5 (hors champs de saisie et modales).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const item = NAV_ITEMS[Number(e.key) - 1];
      if (item) setTab(item.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setTab]);

  return (
    <div className="app-shell flex h-[100dvh] overflow-hidden bg-slate-950">
      <Sidebar badges={badges} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="main-pad mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col pb-2 pt-2 lg:pb-5 lg:pt-4">
          {tab === 'home' && <HomeTab />}
          {tab === 'season' && <CompetitionsTab />}
          {tab === 'market' && <MarketTab />}
          {tab === 'life' && <LifeTab />}
          {tab === 'profile' && <ProfileTab />}
        </main>
        <BottomNav badges={badges} />
      </div>
      <SettingsDrawer />
      <WeekReportModal />
      <PendingCeremony />
      <LiveMatchScreen />
      <EventModal />
    </div>
  );
}
