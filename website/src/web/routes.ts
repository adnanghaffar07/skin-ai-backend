/**
 * Web addresses for the app's screens. Screen names match the app's navigators (navigation/*.tsx) so the two stay
 * easy to compare. Pages that need an id take it as a query parameter, so the site can stay a static export.
 */
export const routes = {
  welcome: '/start/',
  question: (step: number) => `/start/questions/?step=${step}`,
  scanIntro: '/scan/intro/',
  scanConsent: '/scan/consent/',
  faceScan: '/scan/face/',
  photoReview: '/scan/review/',
  analysing: '/scan/analysing/',
  profilePreview: '/start/profile/',
  signIn: '/sign-in/',
  signUp: '/sign-up/',
  home: '/home/',
  // "Shop" tab: the latest scan result with picks, the shop list and product pages (ScanStack).
  shop: '/shop/',
  scanResult: '/shop/result/',
  recommendations: '/shop/recommendations/',
  product: (id: string) => `/shop/product/?id=${encodeURIComponent(id)}`,
  compare: (ids: string[]) => `/shop/compare/?ids=${ids.map(encodeURIComponent).join(',')}`,
  reviews: (id: string) => `/shop/reviews/?id=${encodeURIComponent(id)}`,
  // "Scan" tab: progress and scan history (ProgressStack).
  progress: '/progress/',
  skinReport: '/progress/report/',
  scanDetail: (id: string) => `/progress/scan/?id=${encodeURIComponent(id)}`,
  routine: '/routine/',
  routineStep: (id: string) => `/routine/step/?id=${encodeURIComponent(id)}`,
  cart: '/cart/',
  checkout: '/cart/checkout/',
  reviewOrder: '/cart/review/',
  orderPlaced: (id: string) => `/cart/placed/?id=${encodeURIComponent(id)}`,
  trackOrder: (id: string) => `/orders/track/?id=${encodeURIComponent(id)}`,
  profile: '/profile/',
  myOrders: '/profile/orders/',
  wishlist: '/profile/wishlist/',
  shelf: '/profile/shelf/',
  shelfAdd: '/profile/shelf/add/',
  personalDetails: '/profile/details/',
  skinPreferences: '/profile/preferences/',
  reminders: '/profile/reminders/',
  privacy: '/profile/privacy/',
  paymentMethods: '/profile/payment/',
  addresses: '/profile/addresses/',
  addAddress: '/profile/addresses/edit/',
  editAddress: (id: string) => `/profile/addresses/edit/?id=${encodeURIComponent(id)}`,
  consultations: '/profile/consultations/',
  consultationDetail: (id: string) => `/profile/consultations/detail/?id=${encodeURIComponent(id)}`,
  addNotes: '/profile/consultations/add/',
  diary: '/diary/',
  notifications: '/notifications/',
} as const;

/** Main tabs, in the app's order and with the app's labels (components/navbar/tabIcons.ts). */
export const TAB_ROUTES: Record<string, string> = {
  home: routes.home,
  scan: routes.shop,
  progress: routes.progress,
  routine: routes.routine,
  cart: routes.cart,
  profile: routes.profile,
};
