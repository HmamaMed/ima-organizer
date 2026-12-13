import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IonContent, IonIcon, IonModal, IonPage, IonRefresher, IonRefresherContent, IonToast, useIonViewDidLeave, useIonViewWillEnter } from '@ionic/react';
import { addOutline, bookOutline, checkmarkCircle, checkmarkCircleOutline, chevronForwardOutline, closeOutline, createOutline, giftOutline, openOutline, sparklesOutline, trashOutline } from 'ionicons/icons';
import { useCouplesSession } from '../../couples/sessionContext';
import { useI18n } from '../../shared/i18n';
import AppScreen from '../../shared/ui/AppScreen';
import BrandHeader from '../../shared/ui/BrandHeader';
import AppButton from '../../shared/ui/AppButton';
import FeedbackState from '../../shared/ui/FeedbackState';
import ConfirmSheet from '../../shared/ui/ConfirmSheet';
import { ApiError } from '../../shared/api/client';
import WishEditor from './WishEditor';
import { completeWish, deleteWish, fetchWishes, WISH_CATEGORIES, WISHES_PAGE_SIZE, type Wish, type WishCategory, type WishStatusFilter } from './wishesApi';
import './wishes.css';
import ZoomableImage from '../../shared/ui/ZoomableImage';

const ICONS = { OBJECT: giftOutline, BOOK: bookOutline, EXPERIENCE: sparklesOutline };
export default function WishesPage() {
  const { t, language } = useI18n();
  const { user, token, space } = useCouplesSession();
  const partner = space?.members.find(member => member.userId !== user?.userId);
  const [owner, setOwner] = useState<'mine' | 'partner'>('mine');
  const [entries, setEntries] = useState<Wish[] | null>(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<WishCategory | 'ALL'>('ALL');
  const [status, setStatus] = useState<WishStatusFilter>('all');
  const [detail, setDetail] = useState<Wish | null>(null);
  const [editor, setEditor] = useState<{ entry: Wish | null } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<Wish | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [changing, setChanging] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const version = useRef(0), pending = useRef(false), active = useRef(false);
  const pages = useRef(1);
  const load = useCallback(async (next = 0) => {
    if (!token) return;
    const request = ++version.current; setLoading(true);
    try {
      const data = await fetchWishes(token, next, owner, status, filter);
      if (request === version.current) { setEntries(old => next ? [...new Map([...(old ?? []), ...data].map(entry => [entry.id, entry])).values()] : data); setPage(next); pages.current = next + 1; setMore(data.length === WISHES_PAGE_SIZE); setError(null); }
    } catch { if (request === version.current) setError(t('Impossible de charger les envies.')); }
    finally { if (request === version.current) setLoading(false); }
  }, [token, owner, status, filter, t]);
  /** Reloads every page already shown, so changes refill the list without skipping wishes. */
  const refresh = useCallback(async () => {
    if (!token) return;
    const count = Math.max(pages.current, 1);
    const request = ++version.current; setLoading(true);
    try {
      const results = await Promise.all(Array.from({ length: count }, (_, index) => fetchWishes(token, index, owner, status, filter)));
      if (request !== version.current) return;
      const all = [...new Map(results.flat().map(entry => [entry.id, entry])).values()];
      setEntries(all); setPage(count - 1); setMore(results[count - 1].length === WISHES_PAGE_SIZE); setError(null);
      setDetail(current => current && (all.find(entry => entry.id === current.id) ?? current));
    } catch { if (request === version.current) setError(t('Impossible de charger les envies.')); }
    finally { if (request === version.current) setLoading(false); }
  }, [token, owner, status, filter, t]);
  // Switching notebooks resets the filters.
  useEffect(() => { setFilter('ALL'); setStatus('all'); }, [owner]);
  useEffect(() => { const reads = version; setEntries(null); setMore(false); pages.current = 1; void load(); return () => { reads.current++; }; }, [load]);
  useIonViewWillEnter(() => { active.current = true; void refresh(); });
  useIonViewDidLeave(() => { active.current = false; });
  useEffect(() => {
    const update = () => { if (active.current && document.visibilityState === 'visible') void refresh(); };
    const interval = window.setInterval(update, 60000);
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', update); };
  }, [refresh]);
  const openEditor = (entry: Wish | null = null) => { setEditor({ entry }); setEditorOpen(true); };
  function saved(entry: Wish) {
    setEditorOpen(false); setToast(t('Une jolie envie, bien gardée.'));
    setDetail(current => current?.id === entry.id ? entry : current);
    void refresh();
  }
  async function toggleComplete(entry: Wish) {
    if (!token || pending.current) return;
    pending.current = true; setChanging(entry.id);
    try {
      const updated = await completeWish(token, entry.id, !entry.completedAt);
      setDetail(current => current?.id === updated.id ? updated : current);
      void refresh();
      setToast(updated.completedAt ? t('Une envie réalisée !') : t('Envie remise dans les idées à réaliser.'));
    } catch { setError(t('Impossible de mettre à jour cette envie. Réessayez.')); }
    finally { pending.current = false; setChanging(null); }
  }
  async function remove() {
    if (!token || !selected || pending.current) return;
    pending.current = true; setDeleting(true); setDeleteError(null);
    try {
      try { await deleteWish(token, selected.id); }
      catch (cause) { if (!(cause instanceof ApiError && cause.status === 404)) throw cause; }
      setSelected(null); setDetail(null); setToast(t('Envie supprimée.'));
      void refresh();
    } catch { setDeleteError(t('Impossible de supprimer cette envie. Réessayez.')); }
    finally { pending.current = false; setDeleting(false); }
  }
  function changeTab(event: KeyboardEvent<HTMLButtonElement>) {
    if (pending.current) return;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'mine' : event.key === 'End' ? 'partner' : owner === 'mine' ? 'partner' : 'mine';
    setOwner(next); document.getElementById(`wishes-tab-${next}`)?.focus();
  }
  // With nothing saved and no filter active, only the welcome message is shown.
  const emptyNotebook = entries?.length === 0 && filter === 'ALL' && status === 'all';
  const categoryLabel = (entry: Wish) => t(WISH_CATEGORIES.find(item => item.value === entry.category)?.label ?? '');
  return <IonPage lang={language}>
    <BrandHeader icon={giftOutline} title={t('Nos envies')} accent="rose" showBack />
    <AppScreen eyebrow={t('Des idées à garder')} title={t('Les petits « j’aimerais ».')} subtitle={t('Deux carnets, et plein de petites attentions à réaliser.')}
      fixedContent={<IonRefresher slot="fixed" onIonRefresh={event => { void refresh().finally(() => event.detail.complete()); }}><IonRefresherContent /></IonRefresher>}>
      <div className="wishes">
        <div className="wish-owner-tabs" role="tablist" aria-label={t('Choisir un carnet d’envies')}>
          <button id="wishes-tab-mine" type="button" role="tab" aria-selected={owner === 'mine'} aria-controls="wishes-panel" tabIndex={owner === 'mine' ? 0 : -1} onKeyDown={changeTab} disabled={!!changing || deleting || saving} onClick={() => { if (!pending.current) setOwner('mine'); }}>{t('Mes envies')}</button>
          <button id="wishes-tab-partner" type="button" role="tab" aria-selected={owner === 'partner'} aria-controls="wishes-panel" tabIndex={owner === 'partner' ? 0 : -1} onKeyDown={changeTab} disabled={!!changing || deleting || saving} onClick={() => { if (!pending.current) setOwner('partner'); }}>{t('Ses envies')}</button>
        </div>
        <section id="wishes-panel" role="tabpanel" aria-labelledby={`wishes-tab-${owner}`} aria-busy={loading} className="wish-panel">
          {owner === 'mine' && <AppButton icon={addOutline} onClick={() => openEditor()}>{t('Ajouter une envie')}</AppButton>}
          {loading && !entries && <FeedbackState kind="loading" heading={t('On retrouve les petites envies…')} />}
          {error && <FeedbackState kind="failure" heading={error} onRetry={() => { void refresh(); }} />}
          {entries !== null && !emptyNotebook && <>
            <div className="wish-list-heading"><h2>{owner === 'mine' ? t('Mon carnet d’envies') : partner?.name ? t('Les envies de {name}', { name: partner.name }) : t('Son carnet d’envies')}</h2><select className="wish-status-filter" aria-label={t('Afficher les envies')} value={status} onChange={event => setStatus(event.target.value as WishStatusFilter)}><option value="all">{t('Toutes les envies')}</option><option value="open">{t('À réaliser')}</option><option value="done">{t('Réalisées')}</option></select></div>
            <div className="wish-filters" role="group" aria-label={t('Filtrer les envies')}>{[{ value: 'ALL', label: 'Tout' }, ...WISH_CATEGORIES].map(item => <button key={item.value} type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value as WishCategory | 'ALL')}>{t(item.label)}</button>)}</div>
            {entries.length === 0 && <FeedbackState kind="empty" heading={t('Aucune envie avec ces filtres.')} />}
            <ul className="wish-list">{entries.map(entry => <li key={entry.id}>
              <button type="button" className={`wish-row ${entry.completedAt ? 'wish-row--done' : ''}`} aria-label={t('Voir les détails de {title}', { title: entry.title })} onClick={() => setDetail(entry)}>
                <span className="wish-row__icon" aria-hidden="true"><IonIcon icon={entry.completedAt ? checkmarkCircle : ICONS[entry.category]} /></span>
                <span className="wish-row__title">{entry.title}</span>
                <IonIcon className="wish-row__chevron" icon={chevronForwardOutline} aria-hidden="true" />
              </button>
            </li>)}</ul>
          </>}
          {more && <AppButton variant="secondary" busy={loading} onClick={() => { void load(page + 1); }}>{t('Voir plus d’envies')}</AppButton>}
          {emptyNotebook && !error && <section className="wish-empty"><span className="wish-symbol"><IonIcon icon={sparklesOutline} aria-hidden="true" /></span><h2>{t('Les belles idées commencent ici.')}</h2><p>{owner === 'mine' ? t('Ce livre repéré, ce joli objet, cette sortie à deux… Gardez votre première envie.') : t('Les envies de votre partenaire apparaîtront dans ce carnet.')}</p></section>}
        </section>
        <p className="wish-footnote">{t('Un carnet à deux, pour les petites et les grandes attentions.')}</p>
      </div>
    </AppScreen>
    <IonModal isOpen={!!detail} className="wish-detail" breakpoints={[0, 0.92]} initialBreakpoint={0.92} aria-labelledby="wish-detail-title" onDidDismiss={() => setDetail(null)}><IonContent>{detail && <div className="wish-detail__body">
      {detail.photoUrl ? <ZoomableImage className="wish-detail__photo" frameClassName="wish-detail__frame" src={detail.photoUrl} alt={detail.title} referrerPolicy="no-referrer" /> : <div className="wish-detail__placeholder" aria-hidden="true"><IonIcon icon={ICONS[detail.category]} /></div>}
      <div className="wish-detail__top"><span className={`wish-tag ${detail.completedAt ? 'wish-tag--done' : ''}`}>{categoryLabel(detail)}</span><button type="button" className="icon-btn" aria-label={t('Fermer')} onClick={() => setDetail(null)}><IonIcon icon={closeOutline} /></button></div>
      <h2 id="wish-detail-title" className={detail.completedAt ? 'wish-detail__title--done' : ''}>{detail.title}</h2>
      {detail.details && <p className="wish-card__details">{detail.details}</p>}
      {detail.link && <a className="wish-link" href={detail.link} target="_blank" rel="noopener noreferrer"><span>{t('Voir le lien')}</span><IonIcon icon={openOutline} aria-hidden="true" /><span className="wish-sr-only">{t('pour {title} (nouvelle fenêtre)', { title: detail.title })}</span></a>}
      <button type="button" className="wish-complete" aria-pressed={!!detail.completedAt} aria-label={detail.completedAt ? t('Marquer {title} comme à réaliser', { title: detail.title }) : t('Marquer {title} comme réalisée', { title: detail.title })} disabled={!!changing} aria-busy={changing === detail.id} onClick={() => { void toggleComplete(detail); }}><IonIcon icon={detail.completedAt ? checkmarkCircle : checkmarkCircleOutline} aria-hidden="true" />{detail.completedAt ? t('Réalisée') : t('Marquer comme réalisée')}</button>
      {detail.ownerId === user?.userId && <div className="wish-detail__actions">
        <AppButton variant="secondary" icon={createOutline} onClick={() => { const entry = detail; setDetail(null); openEditor(entry); }}>{t('Modifier')}</AppButton>
        <AppButton variant="danger" icon={trashOutline} onClick={() => { setSelected(detail); setDeleteError(null); }}>{t('Supprimer')}</AppButton>
      </div>}
    </div>}</IonContent></IonModal>
    <IonModal isOpen={editorOpen} className="wish-editor" canDismiss={!saving || !editorOpen} aria-labelledby="wish-editor-title" onDidPresent={() => document.getElementById('wish-title')?.focus()} onDidDismiss={() => { setEditorOpen(false); setEditor(null); }}><IonContent>{editor && token && <WishEditor entry={editor.entry} token={token} onSaved={saved} onClose={() => setEditorOpen(false)} onBusyChange={setSaving} />}</IonContent></IonModal>
    <ConfirmSheet open={!!selected} title={t('Supprimer cette envie ?')} detail={deleteError ?? t('« {title} » et sa photo seront supprimés du carnet.', { title: selected?.title ?? '' })} confirmLabel={t('Supprimer l’envie')} cancelLabel={t('Annuler')} busy={deleting} onConfirm={() => { void remove(); }} onClose={() => { setSelected(null); setDeleteError(null); }} />
    <IonToast isOpen={!!toast} message={toast} duration={2400} onDidDismiss={() => setToast('')} />
  </IonPage>;
}
