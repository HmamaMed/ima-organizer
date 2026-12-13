import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { IonIcon, IonPage, IonRefresher, IonRefresherContent, IonToast, useIonViewDidLeave, useIonViewWillEnter } from '@ionic/react';
import { addOutline, checkboxOutline, checkmarkCircleOutline, createOutline, squareOutline, trashOutline } from 'ionicons/icons';
import { useCouplesSession } from '../../couples/sessionContext';
import { useI18n } from '../../shared/i18n';
import { ApiError } from '../../shared/api/client';
import AppScreen from '../../shared/ui/AppScreen';
import BrandHeader from '../../shared/ui/BrandHeader';
import AppButton from '../../shared/ui/AppButton';
import FeedbackState from '../../shared/ui/FeedbackState';
import ConfirmSheet from '../../shared/ui/ConfirmSheet';
import { completeTodo, deleteTodo, fetchTodos, saveTodo, TODOS_PAGE_SIZE, type Todo, type TodoOwner, type TodoStatus } from './todosApi';
import './todos.css';

export default function TodosPage() {
  const { t, language } = useI18n();
  const { user, token, space } = useCouplesSession();
  const partner = space?.members.find(member => member.userId !== user?.userId);
  const [owner, setOwner] = useState<TodoOwner>('mine');
  const [status, setStatus] = useState<TodoStatus>('all');
  const [entries, setEntries] = useState<Todo[] | null>(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Todo | null>(null);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [selected, setSelected] = useState<Todo | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [toast, setToast] = useState('');
  const version = useRef(0), pending = useRef(false), active = useRef(false);
  const requestKey = useRef<string | null>(null);
  const pages = useRef(1);
  const load = useCallback(async (next = 0) => {
    if (!token || pending.current) return;
    const request = ++version.current;
    setLoading(true);
    try {
      const data = await fetchTodos(token, owner, status, next);
      if (request !== version.current) return;
      setEntries(previous => next ? [...new Map([...(previous ?? []), ...data].map(item => [item.id, item])).values()] : data);
      setPage(next); pages.current = next + 1; setMore(data.length === TODOS_PAGE_SIZE); setError('');
    } catch { if (request === version.current) setError(t('Impossible de charger les tâches.')); }
    finally { if (request === version.current) setLoading(false); }
  }, [token, owner, status, t]);
  /** Reloads every page already shown, so changes refill the list without skipping tasks. */
  const refresh = useCallback(async () => {
    if (!token || pending.current) return;
    const count = Math.max(pages.current, 1);
    const request = ++version.current;
    setLoading(true);
    try {
      const results = await Promise.all(Array.from({ length: count }, (_, index) => fetchTodos(token, owner, status, index)));
      if (request !== version.current) return;
      setEntries([...new Map(results.flat().map(item => [item.id, item])).values()]);
      setPage(count - 1); setMore(results[count - 1].length === TODOS_PAGE_SIZE); setError('');
    } catch { if (request === version.current) setError(t('Impossible de charger les tâches.')); }
    finally { if (request === version.current) setLoading(false); }
  }, [token, owner, status, t]);
  useEffect(() => {
    const requests = version;
    setEntries(null); setMore(false); pages.current = 1; void load();
    return () => { requests.current++; };
  }, [load]);
  useIonViewWillEnter(() => { active.current = true; void refresh(); });
  useIonViewDidLeave(() => { active.current = false; });
  useEffect(() => {
    const update = () => { if (active.current && document.visibilityState === 'visible') void refresh(); };
    const interval = window.setInterval(update, 60000);
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', update); };
  }, [refresh]);

  function resetForm() { setEditing(null); setTitle(''); setDetails(''); setFormError(''); requestKey.current = null; }
  function beginMutation() {
    if (pending.current) return false;
    pending.current = true; version.current++; setLoading(false); setBusy(true);
    return true;
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!token || !title.trim() || !beginMutation()) return;
    setFormError('');
    requestKey.current ??= crypto.randomUUID();
    try {
      await saveTodo(token, { title: title.trim(), details: details.trim() || null }, requestKey.current, editing?.id);
      resetForm(); setToast(t('Tâche enregistrée.'));
      pending.current = false; await refresh();
    } catch { setFormError(t('Impossible d’enregistrer cette tâche. Réessayez.')); }
    finally { pending.current = false; setBusy(false); }
  }
  async function toggle(entry: Todo) {
    if (!token || !beginMutation()) return;
    try {
      const updated = await completeTodo(token, entry.id, !entry.completedAt);
      setToast(updated.completedAt ? t('Une chose de faite !') : t('Tâche remise à faire.'));
      pending.current = false; await refresh();
    } catch { setError(t('Impossible de modifier cette tâche. Réessayez.')); }
    finally { pending.current = false; setBusy(false); }
  }
  async function remove() {
    if (!token || !selected || !beginMutation()) return;
    setDeleteError('');
    try {
      try { await deleteTodo(token, selected.id); }
      catch (cause) { if (!(cause instanceof ApiError && cause.status === 404)) throw cause; }
      if (editing?.id === selected.id) resetForm();
      setSelected(null); setToast(t('Tâche supprimée.'));
      pending.current = false; await refresh();
    } catch { setDeleteError(t('Impossible de supprimer cette tâche. Réessayez.')); }
    finally { pending.current = false; setBusy(false); }
  }
  return <IonPage lang={language}>
    <BrandHeader icon={checkboxOutline} title={t('Nos tâches')} accent="plum" showBack />
    <AppScreen title={t('Un petit pas à la fois.')} subtitle={t('Chacun sa liste, le quotidien se partage.')}
      fixedContent={<IonRefresher slot="fixed" onIonRefresh={event => { void refresh().finally(() => event.detail.complete()); }}><IonRefresherContent /></IonRefresher>}>
      <div className="todos">
        <div className="todo-owners" role="group" aria-label={t('Choisir une liste de tâches')}>
          {(['mine', 'partner'] as const).map(value => <button key={value} type="button" aria-pressed={owner === value} disabled={busy} onClick={() => {
            if (pending.current || value === owner) return;
            version.current++; setEntries(null); setError(''); resetForm(); setOwner(value);
          }}>{value === 'mine' ? t('Ma liste') : t('Sa liste')}</button>)}
        </div>
        {owner === 'mine' && <form className="todo-form" onSubmit={submit}>
          <h2>{editing ? t('Modifier la tâche') : t('Une chose à faire ?')}</h2>
          <fieldset disabled={busy}>
            <label htmlFor="todo-title">{t('Tâche')}<input id="todo-title" required maxLength={150} value={title} onChange={event => { setTitle(event.target.value); requestKey.current = null; }} placeholder={t('Prendre rendez-vous, préparer le week-end…')} /></label>
            <label htmlFor="todo-details">{t('Détails (facultatif)')}<textarea id="todo-details" maxLength={2000} rows={2} value={details} onChange={event => { setDetails(event.target.value); requestKey.current = null; }} /></label>
          </fieldset>
          {formError && <p role="alert" className="todo-error">{formError}</p>}
          <div className="todo-form__actions"><AppButton type="submit" icon={editing ? checkmarkCircleOutline : addOutline} busy={busy} disabled={!title.trim()}>{editing ? t('Enregistrer') : t('Ajouter une tâche')}</AppButton>
            {editing && <AppButton variant="quiet" disabled={busy} onClick={resetForm}>{t('Annuler')}</AppButton>}</div>
        </form>}
        <section aria-labelledby="todo-list-heading" aria-busy={loading}>
          <div className="todo-heading"><h2 id="todo-list-heading">{owner === 'mine' ? t('Ma liste') : partner?.name ? t('La liste de {name}', { name: partner.name }) : t('Sa liste')}</h2>
            <select aria-label={t('Afficher les tâches')} value={status} disabled={busy} onChange={event => { version.current++; setEntries(null); setStatus(event.target.value as TodoStatus); }}>
              <option value="all">{t('Toutes les tâches')}</option><option value="open">{t('À faire')}</option><option value="done">{t('Terminées')}</option>
            </select></div>
          {owner === 'partner' && <p className="todo-hint">{t('Votre partenaire gère sa liste. Vous pouvez suivre ses petits pas ici.')}</p>}
          {loading && !entries && <FeedbackState kind="loading" heading={t('On retrouve les tâches…')} />}
          {error && <FeedbackState kind="failure" heading={error} onRetry={() => { void refresh(); }} />}
          {entries?.length === 0 && !error && <div className="todo-empty"><IonIcon icon={checkboxOutline} aria-hidden="true" /><h3>{status === 'done' ? t('Les tâches terminées apparaîtront ici.') : status === 'open' ? t('Rien à faire pour le moment.') : t('Une liste prête pour le quotidien.')}</h3><p>{owner === 'mine' ? t('Ajoutez une première tâche avec le formulaire ci-dessus.') : t('Les tâches de votre partenaire apparaîtront ici.')}</p></div>}
          <ul className="todo-list">{entries?.map(entry => <li className={`todo-card ${entry.completedAt ? 'todo-card--done' : ''}`} key={entry.id}>
            {entry.ownerId === user?.userId ? <input type="checkbox" className="todo-check" checked={!!entry.completedAt} disabled={busy} aria-label={t('Terminer ou rouvrir : {title}', { title: entry.title })} onChange={() => { void toggle(entry); }} /> : <IonIcon className="todo-check" icon={entry.completedAt ? checkmarkCircleOutline : squareOutline} aria-label={entry.completedAt ? t('Terminée') : t('À faire')} />}
            <div className="todo-card__body"><h3>{entry.title}</h3>{entry.details && <p>{entry.details}</p>}<small>{entry.completedAt ? t('Terminée') : t('À faire')}</small></div>
            {entry.ownerId === user?.userId && <div className="todo-actions"><button className="icon-btn" type="button" disabled={busy} aria-label={t('Modifier {title}', { title: entry.title })} onClick={() => {
              setEditing(entry); setTitle(entry.title); setDetails(entry.details ?? ''); setFormError(''); requestKey.current = null; document.getElementById('todo-title')?.focus();
            }}><IonIcon icon={createOutline} aria-hidden="true" /></button><button className="icon-btn" type="button" disabled={busy} aria-label={t('Supprimer {title}', { title: entry.title })} onClick={() => { setSelected(entry); setDeleteError(''); }}><IonIcon icon={trashOutline} aria-hidden="true" /></button></div>}
          </li>)}</ul>
          {more && <AppButton variant="secondary" busy={loading} disabled={busy} onClick={() => { void load(page + 1); }}>{t('Voir plus de tâches')}</AppButton>}
        </section>
        <p className="todo-hint">{t('Vos deux listes sont visibles uniquement dans votre espace à deux.')}</p>
      </div>
    </AppScreen>
    <ConfirmSheet open={!!selected} title={t('Supprimer cette tâche ?')} detail={deleteError || t('« {title} » sera supprimée de votre liste.', { title: selected?.title ?? '' })} confirmLabel={t('Supprimer')} cancelLabel={t('Annuler')} busy={busy} onConfirm={() => { void remove(); }} onClose={() => { setSelected(null); setDeleteError(''); }} />
    <IonToast isOpen={!!toast} message={toast} duration={2400} onDidDismiss={() => setToast('')} />
  </IonPage>;
}
