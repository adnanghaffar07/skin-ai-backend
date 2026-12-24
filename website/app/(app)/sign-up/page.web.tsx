'use client';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { register } from '@/clara/api/account';
import { EMAIL_ERROR_CODES } from '@/clara/api/auth';
import { ApiError } from '@/clara/api/errors';
import { recordConsent } from '@/clara/api/pending';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useAnswers } from '@/clara/store/AnswersContext';
import { usePreferences } from '@/clara/store/PreferencesContext';
import { useScans } from '@/clara/store/ScansContext';
import { useUser } from '@/clara/store/UserContext';
import { emailError, nameError, passwordError } from '@/clara/utils/validation';
import { routes } from '@/web/routes';
import { AuthLayout, LegalText } from '@/web/ui/AuthLayout';
import { Button, Field } from '@/web/ui/kit';
import PasswordField from '@/web/ui/PasswordField';
import SocialButtons from '@/web/ui/SocialButtons';

/** The app's SignUpScreen: name, email, password; then the answers and scan from this browser go to the new account. */
export default function SignUpPage() {
  const router = useRouter();
  const { signIn } = useUser();
  const { answers } = useAnswers();
  const { scans } = useScans();
  const { goals, sensitivities } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [refused, setRefused] = useState<{ email: string; message: string } | null>(null);
  const [tried, setTried] = useState(false);
  const refusedMessage = refused && refused.email === email.trim() ? refused.message : undefined;
  const errors = { name: nameError(name), email: emailError(email) ?? refusedMessage, password: passwordError(password, 6) };

  useEffect(() => {
    track('registration_started', { method: 'email' });
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (errors.name || errors.email || errors.password) {
      const first = errors.name ? 'name' : errors.email ? 'email' : 'password';
      document.getElementById(`su-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const { needsConfirmation } = await register({ name, email, password, answers, tookScan: scans.length > 0, goalIds: goals, avoidIds: sensitivities });
      track('registration_completed', { method: 'email', result: needsConfirmation ? 'needs_confirmation' : 'signed_in' });
      recordConsent('terms_of_service', true, 'sign_up');
      if (needsConfirmation) {
        showAlert('Check your email', 'We sent you a link to confirm your email. Open it, then sign in.');
        router.replace(routes.signIn);
        return;
      }
      signIn(email, name);
      router.replace(routes.home);
    } catch (error) {
      if (error instanceof ApiError && EMAIL_ERROR_CODES.includes(error.code)) {
        const short =
          error.code === 'email_exists' || error.code === 'user_already_exists'
            ? 'This email already has an account. Sign in.'
            : error.code === 'email_address_not_authorized'
              ? 'We can’t send email to this address.'
              : 'Enter a valid email, like name@example.com';
        setRefused({ email: email.trim(), message: short });
        return;
      }
      showAlert('Couldn’t sign you up', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Sign up"
      subtitle="Save your insights and revisit your routine."
      footer={
        <>
          <LegalText lead="By signing up you agree to Clara's" />
          <p style={{ marginTop: 12 }}>
            Already have an account?{' '}
            <a className="c-link" href={routes.signIn}>
              Sign in
            </a>
          </p>
        </>
      }
    >
      <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 20 }}>
        <Field id="su-name" label="Full name" icon="user" placeholder="Enter your full name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} error={tried ? errors.name : undefined} />
        <Field id="su-email" label="Email address" icon="mail" type="email" placeholder="Enter your email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} error={tried || refusedMessage ? errors.email : undefined} />
        <PasswordField id="su-password" label="Password" placeholder="Enter your password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} error={tried ? errors.password : undefined} />
        <Button type="submit" block disabled={busy}>
          {busy ? 'Signing up…' : 'Sign up'}
        </Button>
      </form>
      <p className="c-auth__or">Or</p>
      <SocialButtons from="sign_up" />
    </AuthLayout>
  );
}
