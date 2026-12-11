/** FAQ copy. Every answer restates something the Clara app itself says. */
export const FAQ = [
  {
    q: "What does the Clara app do?",
    a: "Clara is an AI skincare app. You answer ten questions about your skin, can take a guided face scan, and receive cosmetic skin observations, a morning and evening routine and product recommendations with the reason for each one.",
    img: "/images/portrait-calm.webp",
    tag: "The basics",
  },
  {
    q: "How does the face scan work?",
    a: "A guided scan asks you to centre your face and turn slowly. Your phone checks the light, focus and angle before a photo is used. Clara asks for your consent first, and if you would rather not, you can continue without a photo.",
    img: "/images/portrait-hand.webp",
    tag: "Face scan",
  },
  {
    q: "Is Clara a medical or diagnostic app?",
    a: "No. Clara shares cosmetic wellness observations, not a medical diagnosis. Results are estimates. See a doctor or dermatologist about anything that worries you.",
    img: "/images/portrait-deep.webp",
    tag: "Good to know",
  },
  {
    q: "Do I need an account to use Clara?",
    a: "No. You can continue as a guest, and your answers, routine and cart stay on your phone. A free account saves your profile, routine and scans.",
    img: "/images/portrait-sun.webp",
    tag: "Getting started",
  },
  {
    q: "How does Clara choose products for me?",
    a: "Every recommendation names the answer or observation it responds to, so you can judge it for yourself. Set a monthly budget and Clara shows the closest matches inside it, with a gentler swap when you need one.",
    img: "/images/products-lineup.webp",
    tag: "Your picks",
  },
  {
    q: "Can I buy products in the app?",
    a: "Yes. Open any pick to see why it was chosen, check its ingredients and learn how to use it. Add it to your cart and check out without leaving the app.",
    img: "/images/products-stone.webp",
    tag: "Shopping",
  },
] as const;
