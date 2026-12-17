/** FAQ copy. Every answer matches what the Clara app does; the FAQPage structured data reads from here. */
export const FAQ = [
  {
    q: "What does the Clara app do?",
    a: "Clara is a free AI skin analysis app. You answer a few questions and take a short face scan, and Clara describes what your skin is showing in plain words. It then picks products that suit your skin and budget and builds a morning and evening routine.",
    img: "/images/portrait-calm.webp",
    tag: "The basics",
  },
  {
    q: "How does the face scan work?",
    a: "Clara guides you to take a clear, front-facing photo in good light. With your consent, the photo is analysed using Google’s Gemini AI models and then deleted. If the photo is unclear, Clara asks for another one instead of guessing.",
    img: "/images/portrait-hand.webp",
    tag: "Face scan",
  },
  {
    q: "What does the scan look for?",
    a: "Eleven visible features: breakouts, redness, dark spots, larger darker patches, dark circles, texture, shine, dryness, blackheads, pores and fine lines. Each one is rated not seen, mild, moderate or marked.",
    img: "/images/portrait-apply.webp",
    tag: "Face scan",
  },
  {
    q: "Is Clara a medical or diagnostic app?",
    a: "No. Clara describes visible, cosmetic features of the skin only. It does not diagnose or treat anything. If you have a concern about your skin, please speak to a doctor or dermatologist.",
    img: "/images/portrait-deep.webp",
    tag: "Good to know",
  },
  {
    q: "Is Clara free?",
    a: "Yes. The app, the scan, your results and your routine are free. You only pay for products you choose to buy.",
    img: "/images/portrait-sun.webp",
    tag: "Getting started",
  },
  {
    q: "Do I need an account to use Clara?",
    a: "No. You can start as a guest. Create a free account with email, Apple or Google when you want to save your skin profile.",
    img: "/images/portrait-calm.webp",
    tag: "Getting started",
  },
  {
    q: "How does Clara choose products for me?",
    a: "Clara matches products to your scan results, your answers, the ingredients you want to avoid and your monthly budget. Every pick tells you which skin need it is for.",
    img: "/images/products-lineup.webp",
    tag: "Your picks",
  },
  {
    q: "Which brands does Clara recommend?",
    a: "Clara picks from 70 products by 21 well-known brands, including CeraVe, La Roche-Posay, The Ordinary, The INKEY List, EltaMD and Naturium. Brand names belong to their owners, and none of the brands endorse Clara.",
    img: "/images/products-blocks.webp",
    tag: "Your picks",
  },
  {
    q: "Can I buy products in the app?",
    a: "Yes. Add products to your cart, pay securely by card through Stripe, and track your order in the app.",
    img: "/images/products-stone.webp",
    tag: "Shopping",
  },
  {
    q: "Can I use products I already own?",
    a: "Yes. Add them to My Skincare Shelf and Clara builds your routine around them, so you only buy what’s missing.",
    img: "/images/products-botanical.webp",
    tag: "Shopping",
  },
  {
    q: "Who can use Clara?",
    a: "Clara is for adults aged 18 and over.",
    img: "/images/portrait-deep.webp",
    tag: "Good to know",
  },
  {
    q: "Where is Clara available?",
    a: "Clara is on Google Play in 178 countries. The iPhone app is coming soon to the App Store.",
    img: "/images/portrait-sun.webp",
    tag: "Getting started",
  },
  {
    q: "How do I delete my data?",
    a: "Go to Profile, then Privacy and permissions. You can download your data or delete your account there at any time.",
    img: "/images/portrait-hand.webp",
    tag: "Privacy",
  },
] as const;
