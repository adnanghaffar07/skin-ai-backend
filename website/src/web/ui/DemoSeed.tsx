'use client';
import { useEffect } from 'react';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { useCart } from '@/clara/store/CartContext';
import { useNotifications } from '@/clara/store/NotificationsContext';
import { useUser } from '@/clara/store/UserContext';
import { useWishlist } from '@/clara/store/WishlistContext';
import { demoShopPicks } from '@/web/localBackend';

const DEMO_EMAIL = 'demo@claraskin.ai';
const FLAG = 'clara.demoSeed.v1';
const NOTIFS_FLAG = 'clara.demoSeed.notifications.v2';

/**
 * Local preview only: gives the demo account a wishlist, a cart and some notifications the first time it is used in a
 * browser, so those screens show with data. A flag keeps them from coming back after they are cleared.
 */
export default function DemoSeed() {
  const { user } = useUser();
  const cart = useCart();
  const wishlist = useWishlist();
  const notifications = useNotifications();
  const ready = USING_LOCAL_BACKEND && user?.email?.toLowerCase() === DEMO_EMAIL && cart.ready && wishlist.ready && notifications.ready;
  useEffect(() => {
    if (!ready) return;
    if (!localStorage.getItem(FLAG)) {
      localStorage.setItem(FLAG, '1');
      const picks = demoShopPicks();
      if (wishlist.ids.length === 0) wishlist.merge(picks.wishlist);
      if (cart.items.length === 0) cart.merge(picks.cart);
    }
    // Notifications have their own flag, so a browser seeded before (or with an order notice already) still gets the
    // demo ones it lacks, once; after that, ones the person removes stay removed.
    if (!localStorage.getItem(NOTIFS_FLAG)) {
      localStorage.setItem(NOTIFS_FLAG, '1');
      const have = new Set(notifications.items.map(item => item.title));
      const ago = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();
      notifications.addMany([
        { kind: 'routine', title: 'Time for your morning routine', body: 'Cleanse, treat and protect: three steps for today.', createdAt: ago(2), read: false },
        { kind: 'order', title: 'Payment pending', body: 'Order #CL-205374 is waiting for payment. Complete it from My Orders.', createdAt: ago(20), read: false },
        { kind: 'tip', title: 'A new skin note for you', body: 'Calm skin likes lukewarm water and a gentle, fragrance-free cleanser.', createdAt: ago(30), read: false },
        { kind: 'scan', title: 'Your scan results are ready', body: 'Clara looked at your latest photo. See what it noticed.', createdAt: ago(26 + 24), read: true },
        { kind: 'routine', title: 'Evening routine', body: 'Wind down with cleanse and moisturize before bed.', createdAt: ago(24 * 3 + 6), read: true },
        { kind: 'order', title: 'Order delivered', body: 'Order #CL-204811 has been delivered. Enjoy your new products.', createdAt: ago(24 * 6), read: true },
        { kind: 'scan', title: 'Time for your weekly scan', body: 'A new photo helps Clara see how your skin is changing.', createdAt: ago(24 * 7 - 2), read: true },
      ].filter(item => !have.has(item.title)) as Parameters<typeof notifications.addMany>[0]);
    }
  }, [ready, cart, wishlist, notifications]);
  return null;
}
