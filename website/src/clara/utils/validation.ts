// The usual rules for an address people can actually receive mail at: letters, digits and . _ % + - ' before the @,
// with no dot at the start or end and never two dots in a row; a domain of labels that start and end with a letter or
// digit; a top-level domain of at least two letters. Stricter than the standard on purpose: Supabase and Resend refuse
// the odd cases ("a..b@x.com", "a.@x.com") anyway, with confusing errors.
const LOCAL = /^[A-Za-z0-9_%+'-]+(\.[A-Za-z0-9_%+'-]+)*$/;
const DOMAIN = /^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

/** True for an email address that can receive mail (see the rules above). */
export function isValidEmail(value: string): boolean {
  const email = value.trim();
  const at = email.lastIndexOf('@');
  if (at <= 0 || email.length > 254 || email.indexOf('@') !== at) {
    return false;
  }
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  return local.length <= 64 && LOCAL.test(local) && DOMAIN.test(domain);
}

/** Message for the email field, or undefined when it is fine. */
export const emailError = (value: string) => {
  const email = value.trim();
  if (email.length === 0) {
    return 'Please enter your email address.';
  }
  return isValidEmail(email) ? undefined : 'Enter a valid email, like name@example.com.';
};

/** Message for the password field; `minLength` applies to a new password (Sign up), not to signing in. */
export const passwordError = (value: string, minLength = 0) => {
  if (value.length === 0) {
    return 'Please enter your password.';
  }
  return value.length < minLength ? `Password must be at least ${minLength} characters.` : undefined;
};

export const nameError = (value: string) => (value.trim().length === 0 ? 'Please enter your full name.' : undefined);
