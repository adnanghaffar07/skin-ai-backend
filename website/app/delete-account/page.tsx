import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Delete your Clara account",
  description:
    "How to delete your Clara Skin AI account and its data, or only some of it, and what Clara keeps afterwards.",
  alternates: site.url ? { canonical: "/delete-account/" } : undefined,
};

/** Linked from the Google Play and App Store listings, so it must work without the app installed. */
export default function DeleteAccountPage() {
  const email = site.contactEmail;
  return (
    <LegalPage
      eyebrow="Your data"
      title="Delete your Clara account"
      intro="Clara Skin AI is made by CodeAutomation.ai LLC. You can delete your Clara account and everything in it at any time, in the app or by email."
    >
      <section>
        <h2>Delete your account in the app</h2>
        <ol>
          <li>Open Clara Skin AI and sign in.</li>
          <li>Go to Profile, then Privacy &amp; permissions.</li>
          <li>Scroll to the bottom and tap Delete my account.</li>
          <li>Confirm. Your account is deleted straight away and you are signed out.</li>
        </ol>
      </section>
      {email ? (
        <section>
          <h2>Delete your account without the app</h2>
          <p>
            Email <a href={`mailto:${email}?subject=Delete%20my%20Clara%20account`}>{email}</a> from the email address
            you use for Clara, with the subject “Delete my Clara account”. We confirm by email and delete the account
            within 30 days, usually much sooner.
          </p>
        </section>
      ) : null}
      <section>
        <h2>What is deleted</h2>
        <ul>
          <li>Your profile: name, email address, date of birth and profile photo.</li>
          <li>Your skin questionnaire answers and skin profile.</li>
          <li>Your face scans, their results and every scan photo Clara kept.</li>
          <li>Your routine, routine progress, skin diary and consultation notes with their photos.</li>
          <li>Your product recommendations, wishlist, cart, shelf and product reviews.</li>
          <li>Your privacy and consent records and your notification settings and devices.</li>
          <li>Your sign-in, including a Google or Apple sign-in linked to Clara.</li>
        </ul>
      </section>
      <section>
        <h2>What is kept, and for how long</h2>
        <ul>
          <li>
            Order records (products, price, name, email, phone and delivery address of each order) are kept, no longer
            linked to an account, for as long as tax and accounting law requires, which is usually up to 7 years.
          </li>
          <li>
            Usage events and security logs are kept without your name or account attached. Security logs are deleted
            after a limited time.
          </li>
          <li>Stripe keeps its own records of card payments, as payment law requires.</li>
        </ul>
      </section>
      <section id="delete-some-data">
        <h2>Delete some of your data and keep your account</h2>
        <ul>
          <li>A scan: open it from the Scan tab and tap Delete this scan. Its kept photo is deleted too.</li>
          <li>
            All kept scan photos: in Profile, Privacy &amp; permissions, turn off keeping photos, then delete the scans
            whose photos you want removed.
          </li>
          <li>A diary entry or consultation note: open it and tap Delete. Its photos are deleted too.</li>
          <li>A product review: open your review and tap Delete your review.</li>
          <li>To get a copy of everything first, tap Download my data in Privacy &amp; permissions.</li>
        </ul>
      </section>
    </LegalPage>
  );
}
