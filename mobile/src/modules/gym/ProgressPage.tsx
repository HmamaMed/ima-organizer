import { useI18n } from '../../shared/i18n';
import { useCallback, useState } from 'react';
import { IonPage, IonRefresher, IonRefresherContent, useIonViewWillEnter } from '@ionic/react';
import { trendingUpOutline } from 'ionicons/icons';
import { useCouplesSession } from '../../couples/sessionContext';
import BrandHeader from '../../shared/ui/BrandHeader';
import AppScreen from '../../shared/ui/AppScreen';
import FeedbackState from '../../shared/ui/FeedbackState';
import {
  buildHeatmap,
  buildWeekdayStrip,
  computeStreak,
  isSameLocalDay,
  localDateKey,
} from '../../shared/utils/date';
import { fetchLogs, fetchTicks, type ExerciseTick, type WorkoutLog } from './gymApi';
import './gym.css';

interface Badge {
  emoji: string;
  label: string;
  hint: string;
  earned: boolean;
}

function buildBadges(logs: WorkoutLog[], streak: number): Badge[] {
  const total = logs.length;
  const nowIso = new Date().toISOString();
  const lastWeek = new Date();
  lastWeek.setDate(lastWeek.getDate() - 7);
  const inLastWeek = logs.filter((log) => new Date(log.completedAt) >= lastWeek).length;

  return [
    { emoji: '🌱', label: 'First step', hint: 'Finish one session', earned: total >= 1 },
    { emoji: '🔥', label: 'Week warrior', hint: '7-day streak', earned: streak >= 7 },
    { emoji: '💪', label: 'Ten strong', hint: '10 sessions done', earned: total >= 10 },
    {
      emoji: '👑',
      label: 'Consistency',
      hint: '4 sessions in a week',
      earned: inLastWeek >= 4,
    },
    { emoji: '🏆', label: 'Thirty club', hint: '30 sessions done', earned: total >= 30 },
    {
      emoji: '☀️',
      label: 'Today counts',
      hint: 'Train today',
      earned: logs.some((log) => isSameLocalDay(log.completedAt, nowIso)),
    },
  ];
}

export default function ProgressPage() {
  const { language, t } = useI18n();
  const { token, user, space } = useCouplesSession();
  const partner = space?.members.find((member) => member.userId !== user?.userId);

  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [ticks, setTicks] = useState<ExerciseTick[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showing, setShowing] = useState<'partner' | 'mine'>('mine');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [workoutLogs, exerciseTicks] = await Promise.all([fetchLogs(token), fetchTicks(token, 8)]);
      setLogs(workoutLogs);
      setTicks(exerciseTicks);
      setLoaded(true);
      setError(null);
    } catch {
      setError('Could not load progress.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useIonViewWillEnter(() => {
    void load();
  });

  const selectedId = showing === 'partner' && partner ? partner.userId : user?.userId;
  const visible = logs.filter((log) => log.userId === selectedId);

  const dates = visible.map((log) => log.completedAt);
  const streak = computeStreak(dates);
  const heatmap = buildHeatmap(dates, 12);
  const badges = buildBadges(visible, streak);

  const week = buildWeekdayStrip(dates);
  const weekDates = new Set(week.map((day) => localDateKey(day.date)));
  const exercisesThisWeek = ticks.filter(
    (tick) => tick.userId === selectedId && weekDates.has(tick.tickDate),
  ).length;
  const thisWeek = visible.filter((log) =>
    week.some((d) => isSameLocalDay(log.completedAt, d.date.toISOString())),
  ).length;
  const legacyCount = logs.filter((log) => log.userId === null).length;

  return (
    <IonPage>
      <BrandHeader icon={trendingUpOutline} title={t("Progress")} accent="gold" showBack backTo="/gym" />

      <AppScreen
        title={t("Workout progress")}
        eyebrow={t("Gym Coach")}
        fixedContent={(
          <IonRefresher slot="fixed" onIonRefresh={(event) => { void load().finally(() => event.detail.complete()); }}>
            <IonRefresherContent />
          </IonRefresher>
        )}
      >
        {loading && !loaded && <FeedbackState kind="loading" heading={t("Finding your progress…")} />}
        {error && <FeedbackState kind="failure" heading={error} onRetry={load} />}
        {loaded && (
          <div className="progress">
            {partner && <div className="progress__toggle" role="group" aria-label={t("Whose progress")}>
              <button
                type="button"
                className={`progress__tab ${showing === 'mine' ? 'progress__tab--on' : ''}`}
                aria-pressed={showing === 'mine'}
                onClick={() => setShowing('mine')}
              >
                {t("My progress")}
              </button>
              <button
                type="button"
                className={`progress__tab ${showing === 'partner' ? 'progress__tab--on' : ''}`}
                aria-pressed={showing === 'partner'}
                onClick={() => setShowing('partner')}
              >
                {partner.name}
              </button>
            </div>}

            <div className="progress__feature">
              <strong>{thisWeek}</strong>
              <p>{t(thisWeek === 1 ? "session this week" : "sessions this week")}</p>
              <p>{t(exercisesThisWeek === 1 ? "{count} exercise checked off this week" : "{count} exercises checked off this week", { count: exercisesThisWeek })}</p>
            </div>
            <div className="progress__stats">
              <div className="stat">
                <span className="stat__value font-display">{streak}</span>
                <span className="stat__label">{t(streak === 1 ? "consecutive day" : "consecutive days")}</span>
              </div>
              <div className="stat">
                <span className="stat__value font-display">{visible.length}</span>
                <span className="stat__label">{t(visible.length === 1 ? "session" : "sessions")}</span>
              </div>
            </div>

            <section className="progress__section">
              <h2 className="progress__heading">{t("This week")}</h2>
              <div className="days-strip">
                {week.map((day) => (
                  <div
                    key={day.date.toISOString()}
                    className={`day-pip ${day.isToday ? 'day-pip--today' : ''} ${day.hasLog ? 'day-pip--done' : ''}`}
                    aria-label={`${day.date.toLocaleDateString(language, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'short',
                    })}${day.isToday ? `, ${t('Today')}` : ''}, ${t(day.hasLog ? 'Session completed' : 'No session')}`}
                  >
                    <span>{day.date.toLocaleDateString(language, { weekday: 'narrow' })}</span>
                    <span>{day.hasLog ? '✓' : day.date.getDate()}</span>
                  </div>
                ))}
              </div>
            </section>
            <section className="progress__section">
              <h2 className="progress__heading">{t("Last 12 weeks")}</h2>
              <div className="heatmap" aria-label={t("Workout calendar")}>
                {heatmap.map((cell) => {
                  const date = cell.date.toLocaleDateString(language, { dateStyle: 'medium' });
                  const count = cell.count === 0 ? t("No session")
                    : t(cell.count === 1 ? "{count} session completed" : "{count} sessions completed", { count: cell.count });
                  const label = `${date} · ${count}${cell.isToday ? ` · ${t("Today")}` : ''}`;
                  return (
                    <span
                      key={cell.key}
                      className={`heatmap__cell ${cell.count > 0 ? 'heatmap__cell--on' : ''} ${
                        cell.isToday ? 'heatmap__cell--today' : ''
                      }`}
                      role="img"
                      aria-label={label}
                      title={label}
                    />
                  );
                })}
              </div>
              <div className="heatmap-legend">
                <span>
                  <i />
                  {t("No session")}
                </span>
                <span>
                  <i />
                  {t("Session completed")}
                </span>
                <span>{t("Rose outline · Today")}</span>
              </div>
            </section>

            <section className="progress__section">
              <h2 className="progress__heading">{t("Little milestones")}</h2>
              <div className="badges">
                {badges.map((badge) => (
                  <div key={badge.label} className={`badge ${badge.earned ? 'badge--earned' : ''}`}>
                    <span className="badge__emoji">{badge.emoji}</span>
                    <span className="badge__label">{t(badge.label)}</span>
                    <span className="badge__hint">
                      {t(badge.earned ? "Earned · {hint}" : "To unlock · {hint}", { hint: t(badge.hint) })}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {legacyCount > 0 && (
              <p className="compose-hint">
                {t(legacyCount === 1
                  ? "{count} older session has no recorded person and is excluded from these totals."
                  : "{count} older sessions have no recorded person and are excluded from these totals.", { count: legacyCount })}
              </p>
            )}
            {visible.length === 0 && (
              <p className="empty-state">
                {t("No completed sessions yet.")}
              </p>
            )}
          </div>
        )}
      </AppScreen>
    </IonPage>
  );
}
