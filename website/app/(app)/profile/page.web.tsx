'use client';
import { useRouter } from 'next/navigation';
import { photoFindings, scanFromStored } from '@/clara/analysis/present';
import { scanCards } from '@/clara/analysis/scanCards';
import { SAVED_ADDRESSES_ENABLED } from '@/clara/api/config';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { DERMATOLOGIST_ENABLED, DERMATOLOGIST_MENU_IDS } from '@/clara/data/dermatologists';
import { profile } from '@/clara/data/profile';
import { skinGoals } from '@/clara/data/skinPreferences';
import { useFindings } from '@/clara/hooks/useFindings';
import { useAnswers } from '@/clara/store/AnswersContext';
import { useAppointments } from '@/clara/store/AppointmentsContext';
import { useNotifications } from '@/clara/store/NotificationsContext';
import { useOrders } from '@/clara/store/OrdersContext';
import { usePhotos } from '@/clara/store/PhotosContext';
import { usePreferences } from '@/clara/store/PreferencesContext';
import { useScans } from '@/clara/store/ScansContext';
import { useUser } from '@/clara/store/UserContext';
import { dayMonthYear } from '@/clara/utils/dates';
import { useAccountGate, useSignOut } from '@/web/hooks';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { Button, Icon, ICONS, Img } from '@/web/ui/kit';
import { Avatar, useProfilePhotoPicker } from '@/web/ui/ProfilePhoto';

const CHECKOUT_MENU_IDS = ['orders', 'payment', 'addresses'];
/** On wide screens the sidebar already links these, so the profile lists them on phones only. */
const IN_SIDEBAR = ['orders', 'wishlist'];
const ACCOUNT_ONLY: Record<string, string> = {
  personal: 'Personal details are kept with your account.',
  history: 'Consultations and their notes are kept with your account.',
  appointments: 'Appointments are kept with your account.',
  orders: 'Orders are kept with your account.',
  payment: 'Payment methods are kept with your account.',
  addresses: 'Saved addresses are kept with your account.',
  shelf: 'Your skincare shelf is kept with your account.',
};
const ROUTE_OF: Record<string, string> = {
  PersonalDetails: routes.personalDetails,
  MyOrders: routes.myOrders,
  Wishlist: routes.wishlist,
  Shelf: routes.shelf,
  SkinPreferences: routes.skinPreferences,
  PrivacyPermissions: routes.privacy,
  PaymentMethods: routes.paymentMethods,
  SavedAddresses: routes.addresses,
  ConsultationHistory: routes.consultations,
};

/** Desktop groups the app's menu rows (same rows, same order inside each group). */
const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Account', ids: ['personal', 'orders', 'payment', 'addresses', 'wishlist'] },
  { title: 'My skincare', ids: ['shelf', 'preferences', 'history', 'appointments'] },
  { title: 'Settings and privacy', ids: ['notifications', 'privacy'] },
];

/** The app's ProfileScreen: who is signed in, their skin summary, the account menu and sign out. */
export default function ProfilePage() {
  return (
    <AppShell>
      <Profile />
    </AppShell>
  );
}

function Profile() {
  const router = useRouter();
  const { name, email, user } = useUser();
  const { guest, requireAccount, createAccount, signIn } = useAccountGate();
  const { photos } = usePhotos();
  const photo = useProfilePhotoPicker();
  const { answers } = useAnswers();
  const prefs = usePreferences();
  const { scans } = useScans();
  const { unread } = useNotifications();
  const leave = useSignOut();
  const { appointments } = useAppointments();
  // Skin type and sensitivity are what the person answered in the questionnaire; nothing is filled in for them.
  const skinType = answers.skinType?.[0]?.replace(' / Balanced', '') ?? 'Not set';
  const sensitivity = answers.sensitivity?.[0] ?? 'Not set';
  const goals = prefs.goals.map(id => skinGoals.find(goal => goal.id === id)?.label).filter(Boolean);
  const answered = (answers.concerns ?? []).filter(concern => !concern.startsWith('None')).slice(0, 2).map(concern => concern.split(/ [&/] /)[0]);
  const { latest, ai } = useFindings();
  const seen = latest ? photoFindings(latest.analysis.metrics, ai).slice(0, 2).map(finding => finding.title) : [];
  const fromPhoto = latest ? scanCards(scanFromStored(latest, answers.skinType?.[0]).metrics, ai).filter(card => card.finding).slice(0, 2).map(card => card.title) : [];
  const concerns = fromPhoto.length ? fromPhoto : answered.length ? answered : seen;
  const lastScan = scans[0] ? dayMonthYear(new Date(scans[0].analysis.at)) : 'No scan yet';
  const { checkout, orders } = useOrders();
  const ordersOn = (checkout?.checkout_enabled ?? false) || orders.length > 0;
  const menu = profile.menu.filter(item => (SAVED_ADDRESSES_ENABLED || item.id !== 'addresses') && (ordersOn || !CHECKOUT_MENU_IDS.includes(item.id)) && (DERMATOLOGIST_ENABLED || !DERMATOLOGIST_MENU_IDS.includes(item.id)));
  const groups = GROUPS.map(group => ({ ...group, rows: menu.filter(item => group.ids.includes(item.id)) })).filter(group => group.rows.length);
  const avatar = photos.profile ?? user?.avatarUrl;

  // The next person to use this browser starts with nothing selected; asked first, as a sign out cannot be undone here.
  const confirmSignOut = () =>
    showAlert('Sign out?', 'Your scans, routine and orders stay with your account. Sign in again to see them.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => leave('signIn') },
    ]);
  const open = (id: string, route?: string) => {
    if (ACCOUNT_ONLY[id] && !requireAccount(ACCOUNT_ONLY[id])) return;
    if (route && ROUTE_OF[route]) router.push(ROUTE_OF[route]);
    else if (id === 'appointments') {
      if (!appointments[0]) showAlert('No appointments yet', 'Appointments you book with a dermatologist will show up here.');
    } else if (id === 'notifications') router.push(routes.reminders);
  };

  return (
    <div className="c-page c-prof">
      <header className="c-home__head c-prof__head">
        <div>
          <p className="c-eyebrow">Your account</p>
          <h1 className="c-h1">Profile</h1>
        </div>
        <a href={routes.notifications} className="c-icon-btn c-prof__bell" aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Icon paths={ICONS.bell} size={22} />
          {unread > 0 ? <span className="c-home__dot" aria-hidden="true" /> : null}
        </a>
      </header>
      <div className="c-prof__grid">
        <div className="c-prof__side">
          <section className="c-prof-id" aria-label="Your account">
            <button type="button" className="c-prof-id__photo" aria-label="Change profile photo" onClick={photo.change}>
              <Avatar photo={avatar} name={name} className="c-pm-avatar c-prof-id__avatar" />
              <span className="c-prof-id__badge" aria-hidden="true">
                <Icon paths={ICONS.plus} size={12} stroke={2.6} />
              </span>
            </button>
            {photo.input}
            <div className="c-prof-id__text">
              <h2 className="c-prof-id__name">{name}</h2>
              <p className="c-prof-id__email">{guest ? 'Not signed in · saved in this browser' : email}</p>
              <p className="c-prof-id__kind">{guest ? 'Guest' : 'Clara account'}</p>
            </div>
            {!guest ? (
              <a className="c-link c-prof-id__edit" href={routes.personalDetails}>
                Edit details
              </a>
            ) : null}
          </section>
          <section className="c-skinsum c-prof-skin" aria-labelledby="prof-skin-title">
            <Img source={images.profileBanner} alt="" className="c-skinsum__bg" />
            <h2 className="c-prof-skin__title" id="prof-skin-title">
              Your skin
            </h2>
            <dl className="c-skinsum__grid c-prof-skin__grid">
              <div>
                <dt>Skin type</dt>
                <dd className={skinType === 'Not set' ? 'is-empty' : undefined}>{skinType}</dd>
              </div>
              <div>
                <dt>Concerns</dt>
                <dd className={concerns.length ? undefined : 'is-empty'}>{concerns.length ? concerns.join(', ') : 'None yet'}</dd>
              </div>
              <div>
                <dt>Last scan</dt>
                <dd className={scans[0] ? undefined : 'is-empty'}>{lastScan}</dd>
              </div>
              <div>
                <dt>Sensitivity</dt>
                <dd className={sensitivity === 'Not set' ? 'is-empty' : undefined}>{sensitivity}</dd>
              </div>
              <div className="c-prof-skin__wide">
                <dt>Skin goals</dt>
                <dd className={goals.length ? undefined : 'is-empty'}>{goals.length ? goals.join(', ') : 'Not set'}</dd>
              </div>
            </dl>
            <p className="c-prof-skin__links">
              {scans[0] ? (
                <a className="c-link" href={routes.skinReport}>
                  View skin report
                </a>
              ) : (
                <a className="c-link" href={routes.scanIntro}>
                  Take your first scan
                </a>
              )}
              {!goals.length ? (
                <a className="c-link" href={routes.skinPreferences}>
                  Set your skin goals
                </a>
              ) : null}
            </p>
          </section>
        </div>
        <div className="c-prof__main">
          {groups.map(group => (
            <section key={group.title} className="c-prof-group" aria-labelledby={`prof-${group.title}`}>
              <h2 className="c-prof-group__title" id={`prof-${group.title}`}>
                {group.title}
              </h2>
              <nav className="c-menu" aria-label={group.title}>
                {group.rows.map(item => (
                  <button key={item.id} type="button" className={`c-menu__row${IN_SIDEBAR.includes(item.id) ? ' c-menu__row--phone' : ''}`} onClick={() => open(item.id, item.route)}>
                    <span className="c-menu__icon">
                      <Img source={images.profileIcons[item.icon]} alt="" />
                    </span>
                    <span className="c-menu__text">
                      <strong>{item.title}</strong>
                      <span className="c-small">{item.subtitle}</span>
                    </span>
                    <Icon paths={ICONS.chevron} size={18} />
                  </button>
                ))}
              </nav>
            </section>
          ))}
          <div className="c-prof__end">
            {guest ? (
              <div className="c-prof__guest">
                <Button block onClick={createAccount}>
                  Create free account
                </Button>
                <button type="button" className="c-link" onClick={signIn}>
                  I already have an account
                </button>
              </div>
            ) : (
              <button type="button" className="c-prof__signout" onClick={confirmSignOut}>
                <Img source={images.profileIcons.logout} alt="" />
                Sign out
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
