'use client';
import { useEffect, useState } from 'react';
import { readShareUsage, saveShareUsage } from '@/clara/analytics/track';
import { deleteMyAccount, exportMyData, getNotificationSettings, saveNotificationSettings } from '@/clara/api/endpoints';
import { setTrainingOptIn } from '@/clara/api/scanPhotos';
import { getSession } from '@/clara/api/session';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useConsents } from '@/clara/hooks/useConsents';
import { registerForPush } from '@/clara/push/push';
import { exportFileName } from '@/clara/report/downloadData';
import { useSignOut } from '@/web/hooks';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { LegalText } from '@/web/ui/AuthLayout';
import { Button, Img, PageHead, srcOf } from '@/web/ui/kit';

type Section = { title: string; lines: string[] };

/** Copy is taken from the Figma "Privacy & permissions" frame (the app's PrivacyPermissionsScreen). */
const intro: Section = {
  title: 'Your skin journey, your privacy.',
  lines: [
    'At Clara Skin AI, your privacy matters. We use your information to help you understand your skin and provide a more personalized skincare experience. You’re always in control of your permissions and personal information.',
  ],
};

const sections: Section[] = [
  {
    title: 'Camera Access',
    lines: [
      'Capture your skin with confidence.',
      'Allow camera access to take skin photos for AI-powered skin analysis and personalized skincare insights. Your camera is only accessed when you choose to use a feature that requires it.',
    ],
  },
  {
    title: 'Photo Library Access',
    lines: ['Choose photos your way.', 'Upload a photo from your gallery to analyze your skin. You decide which photos to share with Clara Skin AI.'],
  },
  {
    title: 'AI Skin Analysis',
    lines: [
      'Personalized insights, powered by AI.',
      'Your skin photos and the information you provide may be processed by AI to generate skin insights and skincare recommendations. AI results are estimates, not medical diagnoses, and should not replace professional dermatological advice.',
    ],
  },
  {
    title: 'Your Personal Data',
    lines: [
      'Your information stays yours.',
      'We aim to collect only the information needed to provide and improve your experience. Depending on the features you use, this may include your skin photos, skincare preferences, and app usage information.',
      'We do not sell your personal information. Any data sharing with service providers is handled according to our privacy practices.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <AppShell>
      <Privacy />
    </AppShell>
  );
}

/** The browser saves the export as a JSON file, like the app's "Download my data". */
function downloadJson(data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = exportFileName();
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Privacy() {
  const consents = useConsents();
  const leave = useSignOut();
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null);
  // Cart reminders and back-in-stock pushes, saved on the account (null until read; hidden for guests).
  const [shopping, setShopping] = useState<boolean | null>(null);
  // Read after mount: the session lives in this browser, so the server render cannot know it.
  const [guest, setGuest] = useState(true);
  useEffect(() => {
    setGuest(!getSession());
    if (!getSession()) return;
    getNotificationSettings()
      .then(settings => setShopping(settings.shopping))
      .catch(() => setShopping(null));
  }, []);

  // Kept in this browser, so guests have it too (null until read).
  const [sharing, setSharing] = useState<boolean | null>(null);
  useEffect(() => {
    readShareUsage().then(setSharing);
  }, []);
  const toggleSharing = (value: boolean) => {
    setSharing(value);
    void saveShareUsage(value);
  };

  const toggleShopping = async (value: boolean) => {
    setShopping(value);
    try {
      await saveNotificationSettings({ shopping: value });
      if (value) registerForPush(true);
    } catch {
      setShopping(!value);
      showAlert('Could not save', 'Check your connection and try again.');
    }
  };

  const signedIn = () => {
    if (getSession()) return true;
    showAlert('Sign in first', 'Your data is linked to your account. Sign in to download or delete it.');
    return false;
  };

  const downloadData = async () => {
    if (!signedIn()) return;
    setBusy('export');
    try {
      downloadJson(await exportMyData());
    } catch (error) {
      showAlert('Couldn’t get your data', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const deleteAccount = async () => {
    setBusy('delete');
    try {
      await deleteMyAccount();
    } catch (error) {
      setBusy(null);
      showAlert('Couldn’t delete your account', error instanceof Error ? error.message : 'Please try again.');
      return;
    }
    await leave('welcome', true);
    showAlert('Account deleted', 'Your account and the data stored with it have been deleted.');
  };

  // A guest's data is only in this browser: deleting it starts the app afresh.
  const confirmClearPhone = () =>
    showAlert('Delete data on this device?', 'This deletes your answers, scans, routine, cart and favorites from this device. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await leave('welcome', true);
          showAlert('Data deleted', 'Everything Clara kept on this device has been deleted.');
        },
      },
    ]);

  const confirmDelete = () => {
    if (!signedIn()) return;
    showAlert('Delete your account?', 'This permanently deletes your account, questionnaire answers, consents, preferences and scan history. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: deleteAccount },
    ]);
  };

  return (
    <div className="c-page c-narrow c-accp">
      <PageHead eyebrow="Profile" title="Privacy & permissions" back fallback={routes.profile} />
      <div className="c-accp-privacy">
        <div className="c-accp-copy">
          {[intro, ...sections].map(section => (
            <section key={section.title} className="c-accp-section">
              <h2 className="c-accp-title">{section.title}</h2>
              {section.lines.map((line, index) => (
                <p key={line} className={`c-accp-text${index > 1 ? ' c-accp-text--gap' : ''}`}>
                  {line}
                </p>
              ))}
            </section>
          ))}
        </div>
        <div className="c-accp-side">
          <h2 className="c-accp-title">Your choices</h2>
          <p className="c-accp-text c-accp-intro">You can change these any time.</p>
          <div className="c-accp-choices">
            <ConsentRow icon={images.profileIcons.camera} tint title="Camera access" subtitle="Take skin photos for your scan" enabled={!!consents.state.camera_access} onToggle={value => consents.set('camera_access', value)} />
            <ConsentRow
              icon={images.profileIcons.sparkle}
              title="AI skin analysis"
              subtitle="Process your face photo to give skin insights"
              enabled={!!consents.state.facial_image_processing}
              onToggle={value => consents.set('facial_image_processing', value)}
            />
            {shopping !== null ? (
              <ConsentRow icon={images.profileIcons.wishlist} title="Shopping notifications" subtitle="Reminders about your cart, and wishlist products back in stock" enabled={shopping} onToggle={toggleShopping} />
            ) : null}
            <ConsentRow
              icon={images.profileIcons.sparkle}
              title="Help improve Clara"
              subtitle="Keep my clear scan photos to improve the skin analysis"
              enabled={!!consents.state.ai_model_training}
              onToggle={value => {
                setTrainingOptIn(value);
                consents.set('ai_model_training', value);
              }}
            />
            {sharing !== null ? (
              <ConsentRow icon={images.profileIcons.privacy} title="Share app usage" subtitle="With Google Analytics. Never your photos, answers or products" enabled={sharing} onToggle={toggleSharing} />
            ) : null}
            {/* Creating an account means accepting the terms; withdrawing means closing the account, which the switch explains. */}
            {!guest ? (
              <ConsentRow
                icon={images.profileIcons.privacy}
                title="Terms of service"
                subtitle="I have read and accept the terms"
                enabled
                onToggle={value => {
                  if (!value) {
                    showAlert('Terms of service', 'You accepted the terms when you created your account. To stop using Clara, you can delete your account below.');
                    return;
                  }
                  consents.set('terms_of_service', value);
                }}
              />
            ) : null}
          </div>

          <div className="c-accp-legal">
            <LegalText lead="Read Clara's" />
          </div>

          <h2 className="c-accp-title c-accp-datatitle">Your data</h2>
          {guest ? (
            <>
              <p className="c-accp-text c-accp-intro">You are not signed in, so your answers, scans and cart are kept only on this device. You can delete them here.</p>
              <button type="button" className="c-accp-delete" disabled={!!busy} onClick={confirmClearPhone}>
                Delete data on this device
              </button>
            </>
          ) : (
            <>
              <p className="c-accp-text c-accp-intro">Get a copy of everything Clara stores about you, or delete your account.</p>
              <Button variant="outline" block className="c-accp-databtn" disabled={!!busy} onClick={downloadData}>
                {busy === 'export' ? 'Preparing your data…' : 'Download my data'}
              </Button>
              <button type="button" className="c-accp-delete" disabled={!!busy} onClick={confirmDelete}>
                {busy === 'delete' ? 'Deleting your account…' : 'Delete my account'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The app's ConsentRow: icon badge, title, one line of explanation and an on/off switch. */
function ConsentRow({ icon, tint, title, subtitle, enabled, onToggle }: { icon: unknown; tint?: boolean; title: string; subtitle: string; enabled: boolean; onToggle: (value: boolean) => void }) {
  return (
    <div className="c-accp-row">
      <span className="c-accp-badge" aria-hidden="true">
        {/* The camera icon is drawn in white; the app tints it rose. */}
        {tint ? <span className="c-accp-tint" style={{ WebkitMaskImage: `url(${srcOf(icon)})`, maskImage: `url(${srcOf(icon)})` }} /> : <Img source={icon} />}
      </span>
      <span className="c-accp-row__text">
        <span className="c-accp-row__title">{title}</span>
        <span className="c-accp-row__sub">{subtitle}</span>
      </span>
      <button type="button" role="switch" aria-checked={enabled} aria-label={title} className="c-accp-switch" onClick={() => onToggle(!enabled)}>
        <span />
      </button>
    </div>
  );
}
