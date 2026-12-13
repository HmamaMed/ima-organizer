import { useI18n } from '../../shared/i18n';
import { useCallback, useMemo, useState } from 'react';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonIcon,
  IonInput,
  IonModal,
  IonPage,
  useIonViewWillEnter,
  IonTextarea,
  IonToast,
} from '@ionic/react';
import {
  addOutline,
  closeOutline,
  createOutline,
  libraryOutline,
  trashOutline,
} from 'ionicons/icons';
import { useAuth } from '../../shared/auth/AuthContext';
import BrandHeader from '../../shared/ui/BrandHeader';
import AppScreen from '../../shared/ui/AppScreen';
import ConfirmSheet from '../../shared/ui/ConfirmSheet';
import FeedbackState from '../../shared/ui/FeedbackState';
import { ApiError } from '../../shared/api/client';
import {
  createExercise,
  deleteExercise,
  fetchExercises,
  MUSCLE_GROUPS,
  muscleGroupLabel,
  updateExercise,
  type LibraryExercise,
  type MuscleGroup,
} from './gymApi';
import './gym.css';
import ZoomableImage from '../../shared/ui/ZoomableImage';

interface FormState {
  id: string | null;
  name: string;
  muscleGroup: MuscleGroup;
  imageUrl: string;
  videoUrl: string;
  instructions: string;
}

const EMPTY_FORM: FormState = {
  id: null,
  name: '',
  muscleGroup: 'LEGS',
  imageUrl: '',
  videoUrl: '',
  instructions: '',
};

/** Owner-only: the reusable exercise catalogue that programmes are built from. */
export default function ExerciseLibraryPage() {
  const { t } = useI18n();
  const { token } = useAuth();

  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LibraryExercise | null>(null);
  const [mutating, setMutating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<MuscleGroup | 'ALL'>('ALL');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setLibrary(await fetchExercises(token));
      setLoaded(true);
      setError(null);
    } catch {
      setError('Could not load your exercises.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useIonViewWillEnter(() => {
    void load();
  });

  const visible = useMemo(
    () => (filter === 'ALL' ? library : library.filter((e) => e.muscleGroup === filter)),
    [library, filter],
  );

  const canSave = !!form && form.name.trim() !== '' && form.instructions.trim() !== '';

  const save = async () => {
    if (!token || !form || !canSave || saving) return;
    setSaving(true);
    try {
      const input = {
        name: form.name.trim(),
        muscleGroup: form.muscleGroup,
        imageUrl: form.imageUrl.trim() || null,
        videoUrl: form.videoUrl.trim() || null,
        instructions: form.instructions.trim(),
      };
      if (form.id) {
        await updateExercise(token, form.id, input);
        setToast(t("Exercise updated."));
      } else {
        await createExercise(token, input);
        setToast(t("Exercise added to your library."));
      }
      setSaving(false);
      setForm(null);
      await load();
    } catch {
      setToast(t("Could not save that exercise."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (exercise: LibraryExercise) => {
    if (!token || mutating) return;
    setMutating(true);
    try {
      await deleteExercise(token, exercise.id);
      setMutating(false);
      setDeleteTarget(null);
      setToast(t("Removed “{name}”.", { name: exercise.name }));
      await load();
    } catch (e) {
      // 409 carries the "still used in a programme" explanation from the server.
      setToast(e instanceof ApiError ? e.message : t("Could not delete that exercise."));
    } finally {
      setMutating(false);
    }
  };


  return (
    <IonPage>
      <BrandHeader icon={libraryOutline} title={t("Exercises")} accent="gold" showBack backTo="/gym" />

      <AppScreen
        title={t("Exercise library.")}
        eyebrow={t("Gym Coach")}
        subtitle={t("Your movements, ready to reuse.")}
      >
        {loading && !loaded && <FeedbackState kind="loading" heading={t("Finding your exercises…")} />}
        {error && <FeedbackState kind="failure" heading={error} onRetry={load} />}
        {loaded && (
          <div className="library">
            <button
              type="button"
              className="primary-cta"
              onClick={() => setForm({ ...EMPTY_FORM })}
            >
              <IonIcon icon={addOutline} /> {t("New exercise")}
            </button>

            <div className="picker__chips library__chips">
              <button
                type="button"
                aria-pressed={filter === 'ALL'}
                className={`chip ${filter === 'ALL' ? 'chip--on' : ''}`}
                onClick={() => setFilter('ALL')}
              >
                {t("All ({count})", { count: library.length })}
              </button>
              {MUSCLE_GROUPS.map((g) => {
                const count = library.filter((e) => e.muscleGroup === g.value).length;
                if (count === 0) return null;
                return (
                  <button
                    key={g.value}
                    type="button"
                    aria-pressed={filter === g.value}
                    className={`chip ${filter === g.value ? 'chip--on' : ''}`}
                    onClick={() => setFilter(g.value)}
                  >
                    {muscleGroupLabel(g.value)} ({count})
                  </button>
                );
              })}
            </div>

            {visible.length === 0 ? (
              <p className="empty-state">
                {library.length === 0
                  ? t("No exercises yet. Add your first one — a name and instructions. Media is optional.")
                  : t("Nothing in this group yet.")}
              </p>
            ) : (
              <div className="library__grid">
                {visible.map((exercise) => (
                  <div key={exercise.id} className="lib-card">
                    {exercise.imageUrl ? (
                      <ZoomableImage className="lib-card__image" frameClassName="lo-zoomable--inline lib-card__frame" hint={false} src={exercise.imageUrl} alt={exercise.name} />
                    ) : null}
                    <div className="lib-card__body">
                      <span className="lib-card__name">{exercise.name}</span>
                      <span className="lib-card__group">
                        {muscleGroupLabel(exercise.muscleGroup)}
                      </span>
                    </div>
                    <div className="lib-card__actions">
                      <button
                        type="button"
                        aria-label={t("Edit {v0}", { v0: exercise.name })}
                        onClick={() =>
                          setForm({
                            id: exercise.id,
                            name: exercise.name,
                            muscleGroup: exercise.muscleGroup,
                            imageUrl: exercise.imageUrl ?? '',
                            videoUrl: exercise.videoUrl ?? '',
                            instructions: exercise.instructions,
                          })
                        }
                      >
                        <IonIcon icon={createOutline} />
                      </button>
                      <button
                        type="button"
                        aria-label={t("Delete {v0}", { v0: exercise.name })}
                        disabled={mutating}
                        onClick={() => setDeleteTarget(exercise)}
                      >
                        <IonIcon icon={trashOutline} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </AppScreen>

      <IonModal isOpen={!!form} onDidDismiss={() => setForm(null)} canDismiss={!saving}>
        {form && (
          <div className="ex-form">
            <IonHeader className="ion-no-border">
              <IonToolbar>
                <div className="picker__head">
                  <button
                    type="button"
                    className="picker__close"
                    onClick={() => setForm(null)}
                    disabled={saving}
                    aria-label={t("Cancel")}
                  >
                    <IonIcon icon={closeOutline} />
                  </button>
                  <span className="picker__title font-display">
                    {form.id ? t("Edit exercise") : t("New exercise")}
                  </span>
                  <button
                    type="button"
                    className="picker__done"
                    disabled={!canSave || saving}
                    onClick={save}
                  >
                    {saving ? t("Saving…") : t("Save")}
                  </button>
                </div>
              </IonToolbar>
            </IonHeader>

            <IonContent>
              <div className="ex-form__body">
                <label className="field">
                  <span className="field__label">{t("Name")}</span>
                  <IonInput
                    className="field__input"
                    aria-label={t("Exercise name")}
                    value={form.name}
                    placeholder={t("Bulgarian split squat")}
                    onIonInput={(e) => setForm({ ...form, name: String(e.detail.value ?? '') })}
                  />
                </label>

                <div className="field">
                  <span className="field__label">{t("Muscle group")}</span>
                  <div className="picker__chips">
                    {MUSCLE_GROUPS.map((g) => (
                      <button
                        key={g.value}
                        type="button"
                        aria-pressed={form.muscleGroup === g.value}
                        className={`chip ${form.muscleGroup === g.value ? 'chip--on' : ''}`}
                        onClick={() => setForm({ ...form, muscleGroup: g.value })}
                      >
                        {muscleGroupLabel(g.value)}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="field">
                  <span className="field__label">{t("Image URL (optional)")}</span>
                  <IonInput
                    className="field__input"
                    aria-label={t("Image URL (optional)")}
                    value={form.imageUrl}
                    placeholder="https://…"
                    onIonInput={(e) => setForm({ ...form, imageUrl: String(e.detail.value ?? '') })}
                  />
                </label>

                {form.imageUrl.trim() !== '' && (
                  <img
                    className="ex-form__preview"
                    src={form.imageUrl}
                    alt={t("Preview")}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                    onLoad={(e) => {
                      (e.target as HTMLImageElement).style.display = 'block';
                    }}
                  />
                )}

                <label className="field">
                  <span className="field__label">{t("Video URL (optional)")}</span>
                  <IonInput
                    className="field__input"
                    aria-label={t("Video URL (optional)")}
                    value={form.videoUrl}
                    placeholder="https://youtube.com/…"
                    onIonInput={(e) => setForm({ ...form, videoUrl: String(e.detail.value ?? '') })}
                  />
                </label>

                <label className="field">
                  <span className="field__label">{t("How to do it")}</span>
                  <IonTextarea
                    className="field__input"
                    aria-label={t("How to do it")}
                    value={form.instructions}
                    autoGrow
                    rows={4}
                    placeholder={t("Keep your front knee tracking over your ankle…")}
                    onIonInput={(e) =>
                      setForm({
                        ...form,
                        instructions: String(e.detail.value ?? ''),
                      })
                    }
                  />
                </label>
              </div>
            </IonContent>
          </div>
        )}
      </IonModal>

      <ConfirmSheet
        open={!!deleteTarget}
        title={t("Delete this exercise?")}
        detail={t("This exercise will be removed from the library. Exercises used in a programme cannot be deleted.")}
        confirmLabel={t("Delete exercise")}
        busy={mutating}
        onConfirm={() => {
          if (deleteTarget) void remove(deleteTarget);
        }}
        onClose={() => setDeleteTarget(null)}
      />
      <IonToast
        isOpen={!!toast}
        message={toast ?? ''}
        duration={2600}
        onDidDismiss={() => setToast(null)}
      />
    </IonPage>
  );
}
