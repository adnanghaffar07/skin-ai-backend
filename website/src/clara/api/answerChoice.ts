import { showAlert } from '../components/common/AppAlert';

type Answers = Record<string, string[] | undefined>;

/** The same answers in any order: empty answers are left out and multi-select lists are compared as sets. */
export function sameAnswers(a: Answers, b: Answers): boolean {
  const clean = (answers: Answers) =>
    Object.entries(answers)
      .filter(([, value]) => value && value.length > 0)
      .map(([key, value]) => `${key}=${[...(value as string[])].sort().join('|')}`)
      .sort()
      .join(';');
  return clean(a) === clean(b);
}

/**
 * Signing in on a phone whose questionnaire answers differ from the ones saved on the account: the person chooses, so
 * neither set is replaced without asking (onboarding spec, screen 06). Resolves 'phone' or 'account'.
 */
export function askWhichAnswers(): Promise<'phone' | 'account'> {
  return new Promise(resolve => {
    showAlert(
      'Which answers should Clara use?',
      'Your skin answers on this phone are different from the ones saved in your account. Your routine and product picks are built from the answers you keep.',
      [
        { text: 'Keep my account’s answers', onPress: () => resolve('account') },
        { text: 'Use this phone’s answers', onPress: () => resolve('phone') },
      ],
      { cancelable: false },
    );
  });
}

/** The phone's answers, with every question it did not answer filled from the account's answers. */
export function mergeAnswers(account: Record<string, string[]>, phone: Record<string, string[]>): Record<string, string[]> {
  const answered = Object.fromEntries(Object.entries(phone).filter(([, values]) => (values ?? []).length > 0));
  return { ...account, ...answered };
}
