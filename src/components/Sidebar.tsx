import type { User as FirebaseUser } from 'firebase/auth';
import {
  BarChart3,
  Clock,
  Cloud,
  CloudOff,
  LayoutDashboard,
  Moon,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import type { RankSummary, XpSummary } from '../domain/studyLogic';
import type { NavView, ThemeMode } from '../domain/types';
import { RankEmblem } from './RankEmblem';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  xp: XpSummary;
  rank: RankSummary;
  user: FirebaseUser | null;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  theme: ThemeMode;
  onToggleTheme: () => void;
  timerRunning: boolean;
  timerLabel: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: NavView;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'today', label: 'Today', icon: LayoutDashboard },
  { id: 'timer', label: 'Focus Timer', icon: Clock },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'progress', label: 'Progress & Marks', icon: TrendingUp },
  { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
  { id: 'profile', label: 'Profile', icon: User },
];

export function Sidebar({
  activeView,
  onSelectView,
  xp,
  rank,
  user,
  syncStatus,
  theme,
  onToggleTheme,
  timerRunning,
  timerLabel,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNav = (view: NavView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col bg-[var(--surface)] border-r border-[var(--border)]">
      {/* Brand zone: single text wordmark */}
      <div className="flex h-16 items-center justify-between px-6 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => handleNav('today')}
          className="font-display text-lg font-bold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          GROW
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Main navigation" className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNav(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[var(--primary-tint)] text-[var(--primary)] font-semibold'
                  : 'text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
              {id === 'timer' && timerRunning && (
                <span className="font-mono-tabular text-xs font-medium text-[var(--primary)] shrink-0">
                  {timerLabel}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quiet Rank, Level, Sync & Theme footer */}
      <div className="border-t border-[var(--border)] px-4 py-4 space-y-3.5">
        <button
          type="button"
          onClick={() => handleNav('profile')}
          className="w-full text-left rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-2.5 space-y-2 hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <RankEmblem
              tierId={rank.currentRank.tierId}
              accentColor={rank.currentRank.accentColor}
              secondaryColor={rank.currentRank.secondaryColor}
              division={rank.currentRank.division}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs font-bold text-[var(--ink)] truncate">
                {rank.currentRank.displayName}
              </p>
              <p className="font-mono-tabular text-[11px] text-[var(--muted)]">
                Lv.{xp.level} ·{' '}
                <span className={xp.totalXp < 0 ? 'font-semibold text-[var(--danger)]' : ''}>
                  {xp.totalXp.toLocaleString()} XP
                </span>
              </p>
            </div>
          </div>

          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]"
            role="progressbar"
            aria-valuenow={rank.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progress toward next rank"
          >
            <div
              className="h-full transition-transform duration-200 origin-left"
              style={{
                transform: `scaleX(${rank.progressPercent / 100})`,
                backgroundColor: rank.currentRank.isLegendary
                  ? rank.currentRank.secondaryColor
                  : rank.currentRank.accentColor,
              }}
            />
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-[var(--muted-soft)] truncate">
            {user ? (
              <Cloud className="h-3 w-3 shrink-0 text-[var(--success)]" aria-hidden="true" />
            ) : (
              <CloudOff className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {user
                ? syncStatus === 'syncing'
                  ? 'Syncing cloud...'
                  : `Synced · ${user.displayName?.split(' ')[0] || 'Account'}`
                : 'Local only · Sign in on Profile'}
            </span>
          </p>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] whitespace-nowrap cursor-pointer"
        >
          <span>{theme === 'light' ? 'Late-Night Slate' : 'Calm Daylight'}</span>
          {theme === 'light' ? (
            <Moon className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block w-[248px] shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[260px] max-w-[82vw] h-full">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
