import { nav, site } from "@/config/site";
import { Logo } from "./Logo";
import { ArrowDiag, ArrowUp } from "./Icons";

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="footer" id="footer">
      <div className="footer__card">
        <div className="footer__top">
          <div className="footer__brand">
            <Logo tone="ink" width={240} className="footer__logo" />
            <p className="footer__tag">
              An AI skincare app that listens to your answers, looks closely at your skin and explains every pick it
              makes for you.
            </p>
            <a className="footer__cta" href="/#download">
              Get the Clara app
              <span>
                <ArrowDiag />
              </span>
            </a>
          </div>
          <div className="footer__cols">
              <nav className="footer__col" aria-label="Explore">
                <h2>Explore</h2>
                <ul>
                  {nav.map((l) => (
                    <li key={l.href}>
                      <a href={l.href}>{l.label}</a>
                    </li>
                  ))}
                </ul>
              </nav>
              <nav className="footer__col" aria-label="The app">
                <h2>The app</h2>
                <ul>
                  <li>
                    <a href="/#download">Get the app</a>
                  </li>
                  <li>
                    <a href="/#faq">Questions</a>
                  </li>
                  {site.contactEmail ? (
                    <li>
                      <a href={`mailto:${site.contactEmail}`}>Contact</a>
                    </li>
                  ) : null}
                </ul>
              </nav>
              <nav className="footer__col" aria-label="Legal">
                <h2>Legal</h2>
                <ul>
                  <li>
                    <a href="/privacy/">Privacy Policy</a>
                  </li>
                  <li>
                    <a href="/terms/">Terms &amp; Conditions</a>
                  </li>
                  <li>
                    <a href="/delete-account/">Delete your account</a>
                  </li>
                </ul>
              </nav>
              {site.social.length ? (
                <nav className="footer__col" aria-label="Social">
                  <h2>Social</h2>
                  <ul>
                    {site.social.map((s) => (
                      <li key={s.href}>
                        <a href={s.href} target="_blank" rel="noopener noreferrer">
                          {s.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
          </div>
        </div>
        <div className="footer__base">
          <p>© {year} {site.name}</p>
          <p className="footer__disclaimer">
            Cosmetic skincare guidance, not a medical diagnosis. See a doctor or dermatologist about anything that
            worries you.
          </p>
          <a className="footer__top-link" href="#top">
            Back to top
            <span>
              <ArrowUp />
            </span>
          </a>
        </div>
      </div>
    </footer>
  );
}
