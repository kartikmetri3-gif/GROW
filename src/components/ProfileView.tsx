import type { User } from 'firebase/auth';
import {
  Bell,
  CalendarHeart,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  formatMinutes,
  formatReadableDate,
  getStreakVisualTier,
  RANK_TIERS,
  type LeaveBankSummary,
  type MonthlyConsistencySummary,
  type RankSummary,
  type StreakSummary,
  type UrgeInsightsSummary,
  type XpSummary,
} from '../domain/studyLogic';
import type { StudySession } from '../domain/types';
import { PWAInstallButton } from './PWAInstallButton';
import { RankEmblem } from './RankEmblem';

interface ProfileViewProps {
  user: User | null;
  authReady: boolean;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  syncError: string | null;
  xp: XpSummary;
  rank: RankSummary;
  streak: StreakSummary;
  leaveBank: LeaveBankSummary;
  monthlyConsistency: MonthlyConsistencySummary;
  urgeInsights: UrgeInsightsSummary;
  sessions: StudySession[];
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onManualSync: () => void;
  onToggleNotifications: () => void;
  onTestNotification?: () => void;
}

export function ProfileView({
  user,
  authReady,
  syncStatus,
  syncError,
  xp,
  rank,
  streak,
  leaveBank,
  monthlyConsistency,
  urgeInsights,
  sessions,
  notificationsEnabled,
  notificationPermission,
  onSignInGoogle,
  onSignOut,
  onManualSync,
  onToggleNotifications,
  onTestNotification,
}: ProfileViewProps) {
  const streakTier = getStreakVisualTier(streak.currentStreak);
  const totalMinutes = sessions.reduce((sum, s) => sum + s.actualMinutes, 0);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Student Profile &amp; Ranks
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Your academic rank progression, evolving streak tier, stored leave
          bank, and cloud backup.
        </p>
      </div>

      {/* Top row: Rank Identity Card + Account Cloud Sync */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Rank Identity Hero */}
        <section
          className="lg:col-span-7 rounded-xl border p-6 sm:p-7 space-y-5 relative overflow-hidden"
          style={{
            borderColor: rank.currentRank.isLegendary
              ? rank.currentRank.secondaryColor
              : 'var(--border)',
            backgroundColor: 'var(--surface)',
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <RankEmblem
              tierId={rank.currentRank.tierId}
              accentColor={rank.currentRank.accentColor}
              secondaryColor={rank.currentRank.secondaryColor}
              division={rank.currentRank.division}
              size="lg"
            />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Tier {rank.currentRank.tierIndex} of 8
                </span>
                {rank.currentRank.isLegendary && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-semibold"
                    style={{ color: rank.currentRank.secondaryColor }}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Legendary Prestige
                  </span>
                )}
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
                {rank.currentRank.displayName}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {rank.currentRank.subtitle}
                <span aria-hidden="true"> · </span>
                Level{' '}
                <span className="font-mono-tabular font-semibold">
                  {xp.level}
                </span>
                <span aria-hidden="true"> · </span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    xp.totalXp < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {xp.totalXp.toLocaleString()} XP
                </span>
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--border)]">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-[var(--muted)]">
                {rank.nextRank
                  ? `Next: ${rank.nextRank.displayName} (${rank.nextRank.minXp.toLocaleString()} XP)`
                  : 'Maximum rank reached'}
              </span>
              <span className="font-mono-tabular font-semibold text-[var(--ink)]">
                {rank.nextRank
                  ? `${rank.xpToNextRank.toLocaleString()} XP to go`
                  : 'Apex Legend'}
              </span>
            </div>
            <div
              className="h-2.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden"
              role="progressbar"
              aria-valuenow={rank.progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Rank progression"
            >
              <div
                className="h-full origin-left transition-transform duration-300"
                style={{
                  transform: `scaleX(${rank.progressPercent / 100})`,
                  backgroundColor: rank.currentRank.isLegendary
                    ? rank.currentRank.secondaryColor
                    : rank.currentRank.accentColor,
                }}
              />
            </div>
          </div>
        </section>

        {/* Account & Cloud Sync Card */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                Cloud Sync
              </h2>
              <span
                className="inline-flex items-center gap-1.5 text-xs font-medium"
                style={{
                  color:
                    syncStatus === 'synced'
                      ? 'var(--success)'
                      : syncStatus === 'error'
                        ? 'var(--danger)'
                        : 'var(--muted)',
                }}
              >
                {user ? (
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {syncStatus === 'synced'
                  ? 'Synced to cloud'
                  : syncStatus === 'syncing'
                    ? 'Syncing...'
                    : syncStatus === 'error'
                      ? 'Sync issue'
                      : 'Local browser only'}
              </span>
            </div>

            {user ? (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-1">
                <p className="text-sm font-semibold text-[var(--ink)] truncate">
                  {user.displayName || 'Student'}
                </p>
                <p className="text-xs text-[var(--muted)] truncate">
                  {user.email}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                Sign in with Google to back up your XP, ranks, streaks, leave
                bank, test marks, and goals across devices so clearing browser
                cache never erases your progress.
              </p>
            )}

            {syncError && (
              <p className="text-xs text-[var(--danger)]">{syncError}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!authReady ? (
              <span className="text-xs text-[var(--muted)]">
                Checking session...
              </span>
            ) : user ? (
              <>
                <button
                  type="button"
                  onClick={onManualSync}
                  disabled={syncStatus === 'syncing'}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Sync now
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--danger)] hover:border-[var(--danger)]/40 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Sign in with Google for Cloud Sync
              </button>
            )}
            <PWAInstallButton variant="profile" />
          </div>
        </section>
      </div>

      {/* Stats Strip (Streaks, Consistency, Study Hours, Stored Leave Bank) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">
            Active Streak
          </p>
          <p
            className="font-mono-tabular text-2xl font-bold flex items-center gap-1.5"
            style={{ color: streakTier.color }}
          >
            <span aria-hidden="true">🔥</span>
            <span>{streak.currentStreak}d</span>
          </p>
          <p className="text-xs text-[var(--muted-soft)]">
            Tier:{' '}
            <span className="font-medium text-[var(--ink)]">
              {streakTier.label}
            </span>
            <span aria-hidden="true"> · </span>
            Best: <span className="font-mono-tabular">{streak.bestStreak}d</span>
          </p>
        </div>

        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">
            Month Consistency
          </p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
            {monthlyConsistency.percentage}%
          </p>
          <p className="text-xs text-[var(--muted-soft)]">
            {monthlyConsistency.qualifiedDays}/{monthlyConsistency.elapsedDays}{' '}
            days kept
          </p>
        </div>

        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">
            Total Study Time
          </p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
            {formatMinutes(totalMinutes)}
          </p>
          <p className="text-xs text-[var(--muted-soft)]">
            {sessions.length}{' '}
            {sessions.length === 1 ? 'session' : 'sessions'} ·{' '}
            {urgeInsights.total > 0
              ? `${urgeInsights.resistanceRate}% urges resisted`
              : 'Urge shield ready'}
          </p>
        </div>

        <div className="px-6 py-5 space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">
            Stored Leave Bank
          </p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--success)]">
            {leaveBank.bankedLeaveDays}d
          </p>
          <p className="text-xs text-[var(--muted-soft)]">
            {leaveBank.monthlyLeaveAllowance}d/mo +{' '}
            {leaveBank.festivalDaysThisMonth}d festival this month
          </p>
        </div>
      </section>

      {/* Leave Bank Breakdown + Browser Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--ink)] flex items-center gap-2">
              <CalendarHeart
                className="h-4 w-4 text-[var(--primary)]"
                aria-hidden="true"
              />
              Leave Bank &amp; Festival Allowance
            </h2>
            <p className="text-xs text-[var(--muted)]">
              You earn {leaveBank.monthlyLeaveAllowance} leaves per month plus 2
              days per festival. Unused days stay stored so you can take rest or
              schedule Pre-Leave on the Insights calendar anytime.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-center">
            <div>
              <p className="font-mono-tabular text-lg font-bold text-[var(--ink)]">
                +{leaveBank.monthlyEarnedSoFar}d
              </p>
              <p className="text-[11px] text-[var(--muted)]">Monthly leaves earned</p>
            </div>
            <div>
              <p className="font-mono-tabular text-lg font-bold text-[var(--warning)]">
                +{leaveBank.festivalEarnedSoFar}d
              </p>
              <p className="text-[11px] text-[var(--muted)]">Festival allowance</p>
            </div>
            <div>
              <p className="font-mono-tabular text-lg font-bold text-[var(--success)]">
                {leaveBank.bankedLeaveDays}d
              </p>
              <p className="text-[11px] text-[var(--muted)]">Stored &amp; ready</p>
            </div>
          </div>

          {leaveBank.scheduledPreLeaveDates.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-medium text-[var(--ink)]">
                Upcoming Pre-Leave scheduled ({leaveBank.scheduledPreLeaveDates.length})
              </p>
              <p className="text-xs text-[var(--muted)]">
                {leaveBank.scheduledPreLeaveDates
                  .slice(0, 6)
                  .map((d) => formatReadableDate(d))
                  .join(' · ')}
              </p>
            </div>
          )}
        </section>

        {/* Browser Notifications & Tab Clock Info */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--ink)] flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
              Timer &amp; Urge Alerts
            </h2>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              Shows live time left in your notification tray while a timer runs,
              alerts when sessions finish, and warns during your peak urge hour.
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--muted)] space-y-1">
            <p className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
              <ShieldCheck
                className="h-3.5 w-3.5 text-[var(--success)]"
                aria-hidden="true"
              />
              Live browser tab clock is always active
            </p>
            <p>
              While a session runs, your browser tab title and sidebar show the
              exact remaining countdown.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-[var(--muted)]">
              Browser status:{' '}
              <span className="font-semibold text-[var(--ink)] capitalize">
                {notificationPermission === 'unsupported'
                  ? 'Unsupported'
                  : notificationPermission}
              </span>
            </span>
            <div className="flex items-center gap-2">
              {notificationPermission === 'granted' && onTestNotification && (
                <button
                  type="button"
                  onClick={onTestNotification}
                  className="h-9 px-3 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  Test Alert
                </button>
              )}
              <button
                type="button"
                onClick={onToggleNotifications}
                disabled={notificationPermission === 'unsupported'}
                className={`h-9 px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                  notificationsEnabled && notificationPermission === 'granted'
                    ? 'border border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]'
                    : 'bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)]'
                } disabled:opacity-45`}
              >
                {notificationsEnabled && notificationPermission === 'granted'
                  ? 'Alerts Enabled'
                  : 'Enable Alerts'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* All 8 Ranks Ladder Showcase */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            8-Rank Academic Ladder
          </h2>
          <p className="text-xs text-[var(--muted)]">
            6 tiered ranks (I · II · III) + 2 undivided legendary prestige ranks
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {RANK_TIERS.map((tier) => {
            const isCurrentTier = rank.currentRank.tierId === tier.tierId;
            const isUnlocked = xp.totalXp >= tier.minXp;
            return (
              <div
                key={tier.tierId}
                className="rounded-xl border p-4 space-y-3 transition-colors"
                style={{
                  borderColor: isCurrentTier
                    ? tier.isLegendary
                      ? tier.secondaryColor
                      : tier.accentColor
                    : 'var(--border)',
                  backgroundColor: isCurrentTier
                    ? 'var(--surface-subtle)'
                    : 'var(--surface)',
                  opacity: isUnlocked || isCurrentTier ? 1 : 0.72,
                }}
              >
                <div className="flex items-center gap-3">
                  <RankEmblem
                    tierId={tier.tierId}
                    accentColor={tier.accentColor}
                    secondaryColor={tier.secondaryColor}
                    division={
                      isCurrentTier
                        ? rank.currentRank.division
                        : tier.milestones[0].division
                    }
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-[var(--ink)] truncate">
                        {tier.tierName}
                      </p>
                      {tier.isLegendary && (
                        <Sparkles
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: tier.secondaryColor }}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--muted)] truncate">
                      {tier.paceLabel}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 pt-2 border-t border-[var(--border)]">
                  {tier.milestones.map((m) => {
                    const active = rank.currentRank.id === m.id;
                    const reached = xp.totalXp >= m.minXp;
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between text-xs"
                      >
                        <span
                          className={
                            active
                              ? 'font-semibold text-[var(--primary)]'
                              : reached
                                ? 'text-[var(--ink)]'
                                : 'text-[var(--muted-soft)]'
                          }
                        >
                          {m.displayName}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[var(--muted)]">
                          {m.minXp.toLocaleString()} XP
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
