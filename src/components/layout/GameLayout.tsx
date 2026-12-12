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
import { LiveMatchScreen } from '../match/LiveMatchScreen';
import { EventModal } from '../modals/EventModal';

/** App shell : Sidebar (PC) ou TopBar + BottomNav (mobile), zone centrale scrollable. */
export function GameLayout() {
  const tab = useGameStore((s) => s.tab);
  const setTab = useGameStore((s) => s.setTab);
  const { career, unread } = useCareerView();
  const openOffers = career.offers.filter((o) => o.status === 'open').length;
  const badges: Partial<Record<TabId, number>> = { home: unread, market: openOffers };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);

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
    <div className="flex min-h-screen bg-slate-950">
      <Sidebar badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="pl-safe pr-safe mx-auto w-full max-w-7xl flex-1 px-3 pb-40 pt-3 sm:px-5 lg:p-6 lg:pb-10">
          {tab === 'home' && <HomeTab />}
          {tab === 'season' && <CompetitionsTab />}
          {tab === 'market' && <MarketTab />}
          {tab === 'life' && <LifeTab />}
          {tab === 'profile' && <ProfileTab />}
        </main>
      </div>
      <BottomNav badges={badges} />
      <SettingsDrawer />
      <WeekReportModal />
      <LiveMatchScreen />
      <EventModal />
    </div>
  );
}
