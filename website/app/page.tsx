import Nav from "@/components/layout/Nav";
import Footer from "@/components/layout/Footer";
import SmoothScroll from "@/motion/SmoothScroll";
import TravellingPhone from "@/components/phone/TravellingPhone";
import Hero from "@/components/sections/Hero";
import Problem from "@/components/sections/Problem";
import Intro from "@/components/sections/Intro";
import HowItWorks from "@/components/sections/HowItWorks";
import WhatItReads from "@/components/sections/WhatItReads";
import Routine from "@/components/sections/Routine";
import Personalised from "@/components/sections/Personalised";
import Brands from "@/components/sections/Brands";
import Shop from "@/components/sections/Shop";
import TrackSkin from "@/components/sections/TrackSkin";
import Privacy from "@/components/sections/Privacy";
import Download from "@/components/sections/Download";
import Faq from "@/components/sections/Faq";
import Bridge from "@/components/sections/Bridge";
import { FAQ } from "@/content/faq";
import { site, absoluteUrl } from "@/config/site";


export default function Page() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "MobileApplication",
      name: site.shortName,
      operatingSystem: "Android",
      applicationCategory: "LifestyleApplication",
      description: site.description,
      url: absoluteUrl("/"),
      ...(site.stores.googlePlay ? { installUrl: site.stores.googlePlay } : {}),
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@type": "Organization", name: site.company },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: site.company,
      url: absoluteUrl("/"),
      logo: absoluteUrl("/icon.png"),
      ...(site.contactEmail ? { email: site.contactEmail } : {}),
      brand: { "@type": "Brand", name: site.shortName },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SmoothScroll />
      <Nav />
      <TravellingPhone />
      <main id="main">
        <Hero />
        <Problem />
        <Intro />
        <HowItWorks />
        <WhatItReads />
        <Routine />
        <Personalised />
        <Brands />
        <Shop />
        <TrackSkin />
        <Privacy />
        <Bridge />
        <Faq />
        <Download />
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
