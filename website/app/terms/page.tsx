import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Where to find the Clara Skin AI Terms of Service, and the key points about cosmetic guidance in the app.",
  alternates: site.url ? { canonical: "/terms/" } : undefined,
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Terms"
      title="Terms & Conditions"
      intro="The Clara Terms of Service are shown in the app, and you agree to them when you start using Clara. Here are the points that matter most."
    >
      <section>
        <h2>Where to read the full terms</h2>
        <p>
          Open the Clara app and go to Profile, then Legal, then Terms of Service. The version in the app is the one
          that applies to you.
        </p>
      </section>
      <section>
        <h2>Cosmetic guidance, not medical advice</h2>
        <p>
          AI observations are informational, not a diagnosis. Clara gives cosmetic skincare guidance from a photo and
          your answers, and results can be wrong, especially in poor light. See a doctor or dermatologist about
          anything that worries you.
        </p>
      </section>
      <section>
        <h2>If your skin reacts</h2>
        <p>
          Stop any new or recently changed product. If you have swelling, blistering, burning that does not ease, or
          trouble breathing, get medical help now. Clara’s suggestions are cosmetic and do not replace medical care.
        </p>
      </section>
      <section>
        <h2>Orders</h2>
        <p>
          Products, delivery options and availability are shown in the app at checkout. Some products may not be
          available to order at a given time.
        </p>
      </section>
    </LegalPage>
  );
}
