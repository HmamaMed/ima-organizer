import { useI18n } from '../../shared/i18n';
import { useCallback, useState } from 'react';
import { IonIcon, IonPage, useIonViewWillEnter } from '@ionic/react';
import { useHistory } from 'react-router-dom';
import {
  addCircleOutline,
  barbellOutline,
  checkmarkCircle,
  chevronForwardOutline,
  libraryOutline,
  listOutline,
  trendingUpOutline,
} from 'ionicons/icons';
import { useAuth } from '../../shared/auth/AuthContext';
import BrandHeader from '../../shared/ui/BrandHeader';
import AppScreen from '../../shared/ui/AppScreen';
import AppButton from '../../shared/ui/AppButton';
import FeedbackState from '../../shared/ui/FeedbackState';
import {
  buildWeekdayStrip,
  computeStreak,
  isSameLocalDay,
  localDateKey,
} from '../../shared/utils/date';
import {
  fetchActiveProgramme,
  fetchLogs,
  fetchTicks,
  type ExerciseTick,
  type Programme,
  type WorkoutLog,
} from './gymApi';
import './gym.css';
import gymEmpty from '../../assets/empty-states/gym.svg';

function WeekStrip({ logs }: { logs: WorkoutLog[] }) {
  const { language, t } = useI18n();
  const days = buildWeekdayStrip(logs.map((l) => l.completedAt));
  return (
    <div className="days-strip" aria-label={t("This week")}>
      {days.map((day, i) => (
        <div
          key={i}
          aria-label={`${day.date.toLocaleDateString(language, {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          })}${day.isToday ? `, ${t('Today')}` : ''}, ${t(day.hasLog ? 'Session completed' : 'No session')}`}
          className={`day-pip ${day.isToday ? 'day-pip--today' : ''} ${day.hasLog ? 'day-pip--done' : ''}`}
        >
          <span>{day.date.toLocaleDateString(language, { weekday: 'narrow' })}</span>
          <span>{day.hasLog ? '✓' : day.date.getDate()}</span>
        </div>
      ))}
    </div>
  );
}

export default function GymPage() {
  const { language, t } = useI18n();
  const { token, user } = useAuth();
  const history = useHistory();

  const [programme, setProgramme] = useState<Programme | null>(null);
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [ticks, setTicks] = useState<ExerciseTick[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [activeProgramme, logData, tickData] = await Promise.all([
        fetchActiveProgramme(token),
        fetchLogs(token),
        fetchTicks(token, 2),
      ]);
      setProgramme(activeProgramme);
      setLogs(logData.filter((log) => log.userId === user?.userId));
      setTicks(tickData.filter((tick) => tick.userId === user?.userId));
      setLoaded(true);
      setError(null);
    } catch {
      setError('Could not load the plan.');
    } finally {
      setLoading(false);
    }
  }, [token, user?.userId]);

  useIonViewWillEnter(() => {
    void load();
  });

  const streak = computeStreak(logs.map((l) => l.completedAt));
  const today = localDateKey();
  const todayTickIds = new Set(
    ticks.filter((t) => t.tickDate === today).map((t) => t.dayExerciseId),
  );
  const nowIso = new Date().toISOString();

  const doneTodayDayIds = new Set(
    logs.filter((log) => isSameLocalDay(log.completedAt, nowIso)).map((log) => log.programmeDayId),
  );

  const lastDoneFor = (dayId: string): string | null => {
    const forDay = logs.filter((log) => log.programmeDayId === dayId);
    if (forDay.length === 0) return null;
    const latest = forDay.reduce((best, log) =>
      new Date(log.completedAt) > new Date(best.completedAt) ? log : best,
    );
    return new Date(latest.completedAt).toLocaleDateString(language, {
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <IonPage>
      <BrandHeader icon={barbellOutline} title={t("Gym Coach")} accent="gold" showBack />

      <AppScreen
        title={t("Your little strength ritual.")}
        eyebrow={t("Gym Coach")}
        subtitle={t("One step at a time. At your own pace.")}
      >
        {loading && !loaded && <FeedbackState kind="loading" heading={t("Finding your plan…")} />}
        {error && (
          <FeedbackState
            kind="failure"
            heading={error}
            detail={loaded ? t("Your previous plan is still here.") : undefined}
            onRetry={load}
          />
        )}
        {loaded && (
          <div className="gym">
            <div className="coach-bar">
              <button
                type="button"
                className="coach-btn"
                onClick={() => history.push('/gym/exercises')}
              >
                <IonIcon icon={libraryOutline} />
                <span>{t("Exercises")}</span>
              </button>
              <button
                type="button"
                className="coach-btn"
                onClick={() => history.push('/gym/programmes')}
              >
                <IonIcon icon={listOutline} />
                <span>{t("Programmes")}</span>
              </button>
            </div>

            {programme ? (
              <>
                <div className="gym-programme">
                  <p className="lo-eyebrow">{t("Your active programme")}</p>
                  <p className="gym-programme__name font-display">{programme.name}</p>
                  {programme.description && (
                    <p className="gym-programme__desc">{programme.description}</p>
                  )}
                  <p className="gym-programme__desc">
                    {t(programme.days.length === 1 ? "{count} session" : "{count} sessions", { count: programme.days.length })} · {t("Your own pace")}
                  </p>
                  {programme.days.length > 0 && (
                    <AppButton
                      variant="secondary"
                      onClick={() =>
                        document.getElementById('gym-sessions')?.scrollIntoView({ block: 'start' })
                      }
                    >
                      {t("Choose a session")}
                    </AppButton>
                  )}
                </div>

                {programme.days.length === 0 ? (
                  <p className="empty-state">
                    {t("This programme has no sessions yet. Open Programmes to add one.")}
                  </p>
                ) : (
                  <div id="gym-sessions">
                    <h2 className="lo-section-heading">{t("Your sessions")}</h2>
                    <div className="day-cards">
                      {programme.days.map((day) => {
                        const done = doneTodayDayIds.has(day.id);
                        const ticked = day.exercises.filter((e) => todayTickIds.has(e.id)).length;
                        const inProgress = !done && ticked > 0;
                        const lastDone = lastDoneFor(day.id);

                        return (
                          <button
                            key={day.id}
                            type="button"
                            className={`day-card ${done ? 'day-card--done' : ''}`}
                            onClick={() => history.push(`/gym/day/${day.id}`)}
                          >
                            <div className="day-card__main">
                              <span className="day-card__label font-display">{day.label}</span>
                              <span className="day-card__meta">
                                {t(day.exercises.length === 1 ? "{count} exercise" : "{count} exercises", { count: day.exercises.length })}
                                {inProgress && ` · ${t("{count} done", { count: ticked })}`}
                                {!inProgress && !done && lastDone && ` · ${t("last {date}", { date: lastDone })}`}
                              </span>
                            </div>
                            {done ? (
                              <IonIcon icon={checkmarkCircle} className="day-card__done-icon" />
                            ) : (
                              <IonIcon icon={chevronForwardOutline} className="day-card__chevron" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="gym-empty">
                <img className="gym-empty__illustration" src={gymEmpty} alt="" aria-hidden="true" />
                <p className="gym-empty__text">
                  {t("Create a programme to plan your sessions.")}
                </p>
                <button
                  type="button"
                  className="gym-empty__cta"
                  onClick={() => history.push('/gym/programmes')}
                >
                  <IonIcon icon={addCircleOutline} /> {t("Create a programme")}
                </button>
              </div>
            )}

            <div className="gym-hero">
              <h2 className="progress__heading">{t("Your week")}</h2>
              <button
                type="button"
                className="gym-hero__streak"
                onClick={() => history.push('/gym/progress')}
              >
                <span className="gym-hero__flame">{streak > 0 ? '🔥' : '🌱'}</span>
                <span className="gym-hero__streak-text">
                  <span className="gym-hero__streak-num font-display">{streak}</span>
                  <span className="gym-hero__streak-label">{t(streak === 1 ? "consecutive day" : "consecutive days")}</span>
                </span>
                <IonIcon icon={chevronForwardOutline} className="gym-hero__chevron" />
              </button>
              <WeekStrip logs={logs} />
            </div>

            <button
              type="button"
              className="gym-progress-link"
              onClick={() => history.push('/gym/progress')}
            >
              <IonIcon icon={trendingUpOutline} />
              {t("See workout progress")}
            </button>
          </div>
        )}
      </AppScreen>
    </IonPage>
  );
}
