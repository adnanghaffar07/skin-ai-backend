import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How the Clara Skin AI app handles your skin photos, answers and account data, and the choices you have.",
  alternates: site.url ? { canonical: "/privacy/" } : undefined,
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Privacy"
      title="Privacy at Clara"
      intro="At Clara Skin AI, your privacy matters. We use your information to help you understand your skin and provide a more personalized skincare experience. You’re always in control of your permissions and personal information."
    >
      <section>
        <h2>Where to read the full policy</h2>
        <p>
          The complete Privacy Policy is published inside the Clara app, under Profile, then Legal. It is the version
          that applies to your use of Clara. This page summarises how the app handles your information.
        </p>
      </section>
      <section>
        <h2>What Clara uses</h2>
        <p>
          Your skin photos and the information you provide may be processed by AI to generate skin insights and
          skincare recommendations. AI results are estimates, not medical diagnoses, and should not replace
          professional dermatological advice.
        </p>
      </section>
      <section>
        <h2>Consent before a face scan</h2>
        <p>
          Clara asks for your explicit consent before it uses a face photo, records what you agreed to and when, and
          lets you withdraw that consent. Face scans are not available to users under 18.
        </p>
      </section>
      <section>
        <h2>Using Clara as a guest</h2>
        <p>
          If you use Clara as a guest, your answers, routine and cart stay on your phone. A free account saves your
          profile, routine and scans so they come with you.
        </p>
      </section>
      <section>
        <h2>Your controls</h2>
        <ul>
          <li>Download a copy of your data from Privacy &amp; permissions in the app.</li>
          <li>Delete your account from the same screen.</li>
          <li>Delete individual scans and their photos.</li>
          <li>Change your consents and notification choices at any time.</li>
        </ul>
      </section>
      <section>
        <h2>Selling and sharing</h2>
        <p>
          We do not sell your personal information. Any data sharing with service providers is handled according to
          our privacy practices.
        </p>
      </section>
      <section>
        <h2>Security</h2>
        <p>
          Sign-up and sign-in are handled by a dedicated authentication service, so passwords never reach Clara’s own
          servers. Each account can only see its own records. Clara’s backend was built with technical safeguards that
          line up with SOC 2 and HIPAA security controls and with GDPR data-protection principles. Clara is not
          certified under these standards.
        </p>
      </section>
    </LegalPage>
  );
}
