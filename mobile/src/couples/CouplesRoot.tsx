import { t, useI18n, getLanguage } from "../shared/i18n";
import { useCallback, useEffect, useRef, useState } from 'react';
import { IonApp, IonIcon, IonLabel, IonPage, IonRefresher, IonRefresherContent, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs, useIonViewWillEnter } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Link, Redirect, Route, useHistory, useLocation } from 'react-router-dom';
import { checkboxOutline, chevronForwardOutline, filmOutline, homeOutline, imagesOutline, mailOutline, personOutline, restaurantOutline, giftOutline, barbellOutline, leafOutline } from 'ionicons/icons';
import AppScreen from '../shared/ui/AppScreen';
import BrandLogo from '../shared/ui/BrandLogo';
import AppButton from '../shared/ui/AppButton';
import FeedbackState from '../shared/ui/FeedbackState';
import WatchlistPage from '../modules/watchlist/WatchlistPage';
import RecipesPage from '../modules/recipes/RecipesPage';
import BirthdaysPage from '../modules/birthdays/BirthdaysPage';
import NotificationsPage from '../modules/notifications/NotificationsPage';
import CouplesPushRegistration from './CouplesPushRegistration';
import TodosPage from '../modules/todos/TodosPage';
import WishesPage from '../modules/wishes/WishesPage';
import AgiosPage from '../modules/agios/AgiosPage';
import GymPage from '../modules/gym/GymPage';
import ExerciseLibraryPage from '../modules/gym/ExerciseLibraryPage';
import ProgrammesPage from '../modules/gym/ProgrammesPage';
import ProgrammeEditorPage from '../modules/gym/ProgrammeEditorPage';
import ProgressPage from '../modules/gym/ProgressPage';
import SessionPage from '../modules/gym/SessionPage';
import BackButtonHandler from '../shared/navigation/BackButtonHandler';
import { CouplesSession } from './CouplesSession';
import { useCouplesSession } from './sessionContext';
import CouplesAccessPage from './CouplesAccessPage';
import CouplesPrivacyPage from './CouplesPrivacyPage';
import CouplePairing from './CouplePairing';
import { rememberInvitation } from './invitation';
import CoupleNotesPage from './CoupleNotesPage';
import CoupleMemoriesPage from './CoupleMemoriesPage';
import CoupleAccountPage from './CoupleAccountPage';
import CoupleInboxPage from './CoupleInboxPage';
import { COUPLE_MODULES } from './modules';
import { apiRequest } from '../shared/api/client';
import { UNREAD_CHANGED } from './unread';
import './couples.css';

function Home() {
  useI18n();
  const { user, space, refreshState, error, token } = useCouplesSession();
  const [unread, setUnread] = useState({ notes: 0, memories: 0 });
  const unreadRequest = useRef(0);
  const coupleId = space?.coupleId;
  const loadUnread = useCallback(() => {
    if (!token || !coupleId) { setUnread({ notes: 0, memories: 0 }); return; }
    const request = ++unreadRequest.current;
    apiRequest<{ notes: number; memories: number }>('/api/inbox/unread', { token }).then(value => { if (request === unreadRequest.current) setUnread(value); }).catch(() => {});
  }, [token, coupleId]);
  useEffect(() => {
    const requests = unreadRequest;
    loadUnread();
    const visible = () => { if (document.visibilityState === 'visible') loadUnread(); };
    const timer = window.setInterval(visible, 30_000);
    window.addEventListener(UNREAD_CHANGED, loadUnread);
    document.addEventListener('visibilitychange', visible);
    return () => { requests.current++; window.clearInterval(timer); window.removeEventListener(UNREAD_CHANGED, loadUnread); document.removeEventListener('visibilitychange', visible); };
  }, [loadUnread]);
  useIonViewWillEnter(() => { loadUnread(); });
  const shared = [
    { path: '/notes', title: t('Nos petits mots'), detail: t('Une pensée, une conversation.'), icon: mailOutline, accent: 'rose', unread: unread.notes },
    ...(COUPLE_MODULES.moments ? [{ path: '/memories', title: t('Nos moments'), detail: t('Les instants qu’on partage.'), icon: imagesOutline, accent: 'gold', unread: unread.memories }] : []),
    { path: '/watchlist', title: t('On regarde quoi ?'), detail: t('Notre prochaine soirée canapé.'), icon: filmOutline, accent: 'plum' },
    { path: '/recipes', title: t('Nos recettes'), detail: t('À cuisiner et à savourer.'), icon: restaurantOutline, accent: 'gold' },
    { path: '/todos', title: t('Nos tâches'), detail: t('Chacun sa liste, le quotidien se partage.'), icon: checkboxOutline, accent: 'plum' },
    { path: '/wishes', title: t('Nos envies'), detail: t('Des idées pour se faire plaisir.'), icon: giftOutline, accent: 'rose' },
    { path: '/gym', title: t('Gym'), detail: t('Programmes et séances d’entraînement.'), icon: barbellOutline, accent: 'gold' },
    { path: '/agios', title: t('Agios'), detail: t('Intérêts et retraits de notre épargne.'), icon: leafOutline, accent: 'plum' },
    { path: '/birthdays', title: t('Mes rappels d’anniversaire'), detail: t('Les prochaines dates à retenir.'), icon: giftOutline, accent: 'rose' },
  ];
  return <IonPage lang={getLanguage()}><AppScreen className="content-safe-top couple-home" fixedContent={<IonRefresher slot="fixed" onIonRefresh={event => { void refreshState().finally(() => event.detail.complete()); }}><IonRefresherContent /></IonRefresher>}>
    <div className="home-brand"><BrandLogo /></div>
    <header className="lo-screen__intro"><p className="lo-eyebrow">{space?.members.map(member => member.name).join(t(' et '))}</p><h1 className="lo-screen__title">{t("Bonjour") + " "}{user?.name ?? ''}.</h1><p className="lo-screen__subtitle">{t('Nos mots, nos moments, notre quotidien.')}</p></header>
    <CouplePairing />
    {error && <FeedbackState kind="failure" heading={t(error)} onRetry={() => { void refreshState(); }} />}
    {space?.coupleId && <section aria-label={t('Modules')}><div className="home-cards">{shared.map(item => <Link className={`home-card home-card--${item.accent}`} to={item.path} key={item.path}><span className="home-card__icon"><IonIcon icon={item.icon} aria-hidden="true" /></span><span><strong>{item.title}</strong><span className="home-card__detail">{item.detail}</span></span>{'unread' in item && (item.unread ?? 0) > 0 && <span className="home-card__badge" aria-label={t('Non lu')}>{(item.unread ?? 0) > 9 ? '9+' : (item.unread ?? 0)}</span>}<IonIcon className="home-card__arrow" icon={chevronForwardOutline} aria-hidden="true" /></Link>)}</div></section>}
  </AppScreen></IonPage>;
}
function Routes() {
  useI18n();
  const history = useHistory();
  const { pathname, search } = useLocation();
  const { user, space, loading, error, refreshState, restoring, restoreFailed, retryRestore, logout } = useCouplesSession();
  const [link, setLink] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const invitation = params.get('invitation'); if (invitation) rememberInvitation(invitation);
    const action = window.location.pathname === '/verify' ? 'verify' : window.location.pathname === '/reset' ? 'reset' : null;
    const actionToken = params.get('token') ?? '';
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
    return { action, actionToken } as { action: 'verify' | 'reset' | null; actionToken: string };
  });
  const accountReady = !!user && (user.emailVerified || user.emailVerificationRequired === false);
  // An old deletion receipt must never reopen deletion for a newly signed-in account.
  if (accountReady && pathname === '/delete-account' && new URLSearchParams(search).get('requested') === '1') return <Redirect to="/home" />;
  if (pathname === '/privacy' && (!accountReady || !space || link.action)) return <CouplesPrivacyPage />;
  if ((restoring || restoreFailed) && !link.action) return <IonPage><AppScreen>
    <FeedbackState kind={restoreFailed ? 'failure' : 'loading'} heading={restoreFailed ? t("Connexion impossible. Réessayez.") : t("On retrouve votre espace…")} onRetry={restoreFailed ? () => { void retryRestore(); } : undefined} />
    {restoreFailed && <AppButton variant="quiet" onClick={() => { void logout().catch(() => {}); }}>{t("Changer de compte")}</AppButton>}
  </AppScreen></IonPage>;
  if (!accountReady || link.action) return <CouplesAccessPage action={link.action} actionToken={link.actionToken} onActionDone={() => { setLink({ action: null, actionToken: '' }); history.replace('/home'); }} />;
  if (!space) return <IonPage><AppScreen><FeedbackState kind={error ? 'failure' : 'loading'} heading={error || t("On retrouve votre espace…")} onRetry={error ? () => { void refreshState(); } : undefined} />{!loading && !error && <AppButton onClick={() => { void refreshState(); }}>{t("Retrouver mon espace")}</AppButton>}</AppScreen></IonPage>;
  return <IonTabs key={space.coupleId ?? 'unpaired'}>
    <IonRouterOutlet>
    <Route exact path="/home"><Home /></Route>
    <Route exact path="/birthdays"><BirthdaysPage /></Route>
    <Route exact path="/notifications"><NotificationsPage /></Route>
    <Route exact path="/profile"><CoupleAccountPage /></Route>
    <Route exact path="/delete-account"><CoupleAccountPage /></Route>
    <Route exact path="/privacy"><CouplesPrivacyPage /></Route>
    <Route exact path="/notes">{space.coupleId ? <CoupleNotesPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/memories">{COUPLE_MODULES.moments && space.coupleId ? <CoupleMemoriesPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/watchlist">{space.coupleId ? <WatchlistPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/recipes">{space.coupleId ? <RecipesPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/todos">{space.coupleId ? <TodosPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/wishes">{space.coupleId ? <WishesPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/inbox">{space.coupleId ? <CoupleInboxPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/gym">{space.coupleId ? <GymPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/gym/exercises">{space.coupleId ? <ExerciseLibraryPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/gym/programmes">{space.coupleId ? <ProgrammesPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/gym/programmes/:programmeId">{space.coupleId ? <ProgrammeEditorPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/gym/progress">{space.coupleId ? <ProgressPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/gym/day/:dayId">{space.coupleId ? <SessionPage /> : <Redirect to="/home" />}</Route>
    <Route exact path="/agios">{space.coupleId ? <AgiosPage /> : <Redirect to="/home" />}</Route>
    <Route><Redirect to="/home" /></Route>
    </IonRouterOutlet>
    <IonTabBar slot="bottom" className="couple-tab-bar" aria-label={t("Navigation principale")}>
      <IonTabButton tab="home" href="/home"><IonIcon icon={homeOutline} aria-hidden="true" /><IonLabel>{t("Home")}</IonLabel></IonTabButton>
      <IonTabButton tab="profile" href="/profile"><IonIcon icon={personOutline} aria-hidden="true" /><IonLabel>{t("Profile")}</IonLabel></IonTabButton>
    </IonTabBar>
  </IonTabs>;
}
export default function CouplesRoot() {
  useI18n();
  return <IonApp><IonReactRouter><CouplesSession><BackButtonHandler /><CouplesPushRegistration /><Routes /></CouplesSession></IonReactRouter></IonApp>;
}
