'use client';
import { FormEvent, useState } from 'react';
import { login } from '@/clara/api/account';
import { sendPasswordReset } from '@/clara/api/auth';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { localResetPassword } from '@/web/localBackend';
import { showAlert } from '@/clara/components/common/AppAlert';
import { emailError, passwordError } from '@/clara/utils/validation';
import { useSignInFlow } from '@/web/hooks';
import { routes } from '@/web/routes';
import { AuthLayout } from '@/web/ui/AuthLayout';
import { Button, Field } from '@/web/ui/kit';
import PasswordField from '@/web/ui/PasswordField';
import SocialButtons from '@/web/ui/SocialButtons';

/** The app's SignInScreen. */
export default function SignInPage() {
  const { local, finish } = useSignInFlow();
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [emailChecked, setEmailChecked] = useState(false);
  const errors = { email: emailError(email), password: passwordError(password) };
  // Local preview only: no email is sent, so the reset link's "choose a new password" step opens here instead.
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetTried, setResetTried] = useState(false);
  const resetError = passwordError(newPassword);
  const saveNewPassword = (event: FormEvent) => {
    event.preventDefault();
    setResetTried(true);
    if (!resetFor || resetError) return;
    const changed = localResetPassword(resetFor, newPassword);
    setResetFor(null);
    setNewPassword('');
    setResetTried(false);
    setPassword('');
    showAlert(changed ? 'Password changed' : 'No account for that email', changed ? 'Sign in with your new password.' : 'There is no Clara account for that email address in this preview.');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (errors.email || errors.password) {
      document.getElementById(errors.email ? 'si-email' : 'si-password')?.focus();
      return;
    }
    setBusy(true);
    try {
      finish(await login(email, password, local), email);
    } catch (error) {
      showAlert('Couldn’t sign you in', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    const problem = emailError(email);
    if (problem) {
      if (!email.trim()) showAlert('Forgot your password?', 'Type your email address above first, then select Forgot password? again.');
      else {
        setEmailChecked(true);
        showAlert('Check your email address', 'That email address is not valid. Fix it, then select Forgot password? again.');
      }
      return;
    }
    setSending(true);
    try {
      await sendPasswordReset(email);
      const sentTo = email.trim().toLowerCase();
      showAlert('Check your email', `If there is a Clara account for ${sentTo}, we sent it a link to choose a new password. Open it, then come back and sign in.`, USING_LOCAL_BACKEND ? [{ text: 'OK', style: 'cancel' }, { text: 'Open the link', onPress: () => setResetFor(sentTo) }] : undefined);
    } catch (error) {
      showAlert('Couldn’t send the email', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back."
      subtitle="Your skin journey continues here."
      footer={
        <p>
          New to Clara?{' '}
          <a className="c-link" href={routes.signUp}>
            Sign up
          </a>
        </p>
      }
    >
      <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 20 }}>
        <Field id="si-email" label="Email address" icon="mail" type="email" placeholder="Enter your email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} error={tried || emailChecked ? errors.email : undefined} />
        <PasswordField id="si-password" label="Password" placeholder="Enter your password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} error={tried ? errors.password : undefined} />
        <div style={{ textAlign: 'right', marginTop: -8 }}>
          <button type="button" className="c-link" onClick={forgot} disabled={sending}>
            {sending ? 'Sending…' : 'Forgot password?'}
          </button>
        </div>
        <Button type="submit" block disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      {resetFor ? (
        <form onSubmit={saveNewPassword} noValidate className="c-reset" aria-label="Choose a new password">
          <p className="c-reset__title">Choose a new password</p>
          <p className="c-small">{`For ${resetFor}`}</p>
          <PasswordField id="si-new-password" label="New password" placeholder="Enter a new password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} error={resetTried ? resetError : undefined} />
          <Button type="submit" block>
            Save new password
          </Button>
        </form>
      ) : null}
      <p className="c-auth__or">Or</p>
      <SocialButtons from="sign_in" />
    </AuthLayout>
  );
}
