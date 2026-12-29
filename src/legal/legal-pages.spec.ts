import { describe, expect, it } from 'vitest';
import { legalPage, PRIVACY, TERMS } from './legal-pages.js';

describe('legal pages', () => {
  it('renders every section, escaped, with the contact address', () => {
    const html = legalPage('Privacy Policy', [{ heading: 'A & B', paragraphs: ['<b>x</b>'] }], 'team@example.com');
    expect(html).toContain('<h2>A &amp; B</h2>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('mailto:team@example.com');
    expect(html).not.toContain('<script');
  });
  it('covers what the stores ask about', () => {
    const privacy = JSON.stringify(PRIVACY);
    for (const needed of ['delete your account', 'Stripe', 'never sold', 'under 13', 'India']) {
      expect(privacy).toContain(needed);
    }
    expect(JSON.stringify(TERMS)).toContain('not medical advice');
  });
});

describe('privacy policy and Google Analytics', () => {
  it('names it, says how to turn it off, and no longer denies it', () => {
    const page = JSON.stringify(PRIVACY);
    expect(page).toContain('turn off sharing app usage with Google Analytics');
    expect(page).toContain('Google Analytics (helps us understand how the app is used.');
    expect(page).not.toContain('third-party analytics');
  });
  it('covers the website as well as the app', () => {
    const page = JSON.stringify(PRIVACY);
    expect(page).toContain('what you do in the app and our website');
    expect(page).toContain('your phone or browser first checks the photo');
    expect(page).toContain('We do not use advertising cookies.');
  });
});

describe('privacy policy and face data (Apple App Review, guideline 2.1)', () => {
  it('has one section on what is collected, why, who receives it, where and for how long', () => {
    const section = PRIVACY.find(({ heading }) => heading === 'Face data');
    expect(section?.paragraphs.map((text) => text.split(':')[0])).toEqual([
      'What we collect',
      'How we use it',
      'Who receives it',
      'Where it is stored and for how long',
    ]);
    expect(JSON.stringify(section)).toContain('We do not use face data to identify you');
    // Google's own retention period and the "same or equal protection" wording App Review looks for.
    expect(JSON.stringify(section)).toContain('for up to 55 days');
    expect(JSON.stringify(section)).toContain('the same or equal protection');
    // The old wording said the photo is kept nowhere, which left out Google's misuse checks.
    expect(JSON.stringify(PRIVACY)).not.toContain('it is not kept and not used to train any model');
  });
});
