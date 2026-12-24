'use client';
import { ReactNode } from 'react';
import { images } from '@/clara/assets/images';
import { PRIVACY_URL, TERMS_URL } from '@/clara/api/config';
import { BackButton, Img } from './kit';

/** The app's AuthScreenLayout: model photo, a big serif heading, and the form on a white card. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="c-flow c-flow--split c-auth">
      <div className="c-flow__col c-flow__col--center">
        <div className="c-auth__hero">
          <Img source={images.authModel} alt="" />
          <div className="c-auth__back">
            <BackButton fallback="/start/" />
          </div>
          <div className="c-auth__heading">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
        </div>
        <div className="c-auth__card">{children}</div>
        <div className="c-auth__foot">{footer}</div>
      </div>
      {/* Same cut-out portrait and halo as the website hero, so the model blends into the page. */}
      <aside className="c-flow__aside c-auth__visual" aria-hidden="true">
        <span className="c-auth__halo" />
        <img src="/images/portrait-hero.webp" width={707} height={846} alt="" />
      </aside>
    </div>
  );
}

export function LegalText({ lead }: { lead: string }) {
  return (
    <p className="c-body" style={{ textAlign: 'center', marginTop: 16 }}>
      {lead} <a className="c-link" style={{ textDecoration: 'underline', fontWeight: 400 }} href={TERMS_URL} target="_blank" rel="noreferrer">{'Terms of Service'}</a> and{' '}
      <a className="c-link" style={{ textDecoration: 'underline', fontWeight: 400 }} href={PRIVACY_URL} target="_blank" rel="noreferrer">{'Privacy Policy'}</a>.
    </p>
  );
}
