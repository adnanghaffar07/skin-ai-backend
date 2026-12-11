import Nav from "@/components/layout/Nav";
import Footer from "@/components/layout/Footer";
import type { ReactNode } from "react";

export function LegalPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main" className="legal">
        <div className="container legal__wrap">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="h2 legal__title">{title}</h1>
          <p className="lead legal__intro">{intro}</p>
          <div className="legal__body">{children}</div>
          <p className="legal__back">
            <a className="link-arrow" href="/">
              <span>Back to the Clara home page</span>
            </a>
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
