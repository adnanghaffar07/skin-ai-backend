"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { tabs } from "@/clara/components/navbar/tabIcons";
import { useCart } from "@/clara/store/CartContext";
import { useNotifications } from "@/clara/store/NotificationsContext";
import { useUser } from "@/clara/store/UserContext";
import { ALARM_EVENT, AlarmEventDetail } from "@/clara/native/alarm";
import { showAlert } from "@/clara/components/common/AppAlert";
import { usePhotos } from "@/clara/store/PhotosContext";
import {
  signingOut,
  useDemoAnswersUpgrade,
  useSignOut,
} from "../hooks";
import { Avatar } from "./ProfilePhoto";
import { routes, TAB_ROUTES } from "../routes";
import { Blobs, Icon, ICONS } from "./kit";
import { useFlyToCart } from "./useFlyToCart";
import { Logo } from "@/components/layout/Logo";

/** Which tab a page belongs to, by its address (the app's stacks: ScanStack, ProgressStack, ...). */
function activeTab(path: string) {
  // The AI skin detail is part of the scan, though the app keeps it in the shop stack.
  if (path.startsWith("/shop/recommendations")) return "progress";
  if (path.startsWith("/shop")) return "scan";
  if (path.startsWith("/progress")) return "progress";
  if (path.startsWith("/routine")) return "routine";
  if (path.startsWith("/cart")) return "cart";
  if (path.startsWith("/profile/wishlist")) return "wishlist";
  if (path.startsWith("/profile/orders") || path.startsWith("/orders"))
    return "orders";
  if (path.startsWith("/profile")) return "profile";
  // Screens over the tabs (the app's root stack): no tab is lit while they are open.
  if (path.startsWith("/diary")) return "diary";
  if (path.startsWith("/notifications")) return "notifications";
  return "home";
}

/** The side bar's sections (wide screens), with the app's own screens and labels. */
const SIDE_GROUPS = [
  { label: "Overview", keys: ["home"] },
  { label: "My skin", keys: ["progress", "routine", "diary"] },
  { label: "Shopping", keys: ["scan", "wishlist", "cart", "orders"] },
  // Profile is reached from the account card at the foot of the side bar.
  { label: "Account", keys: ["notifications"] },
];

/** Side bar items that are not tabs in the app (its screens over the tabs and profile rows). */
const SIDE_EXTRAS: Record<
  string,
  { href: string; label: string; icon: string[] }
> = {
  diary: { href: routes.diary, label: "Skin diary", icon: ICONS.sparkle },
  wishlist: { href: routes.wishlist, label: "Wishlist", icon: ICONS.heart },
  orders: { href: routes.myOrders, label: "My Orders", icon: ICONS.truck },
  notifications: {
    href: routes.notifications,
    label: "Notifications",
    icon: ICONS.bell,
  },
};

/**
 * The signed-in area (the app's MainTabs): the six tabs as the app's bottom bar on phones, and as a side bar on wide
 * screens. Someone who is neither signed in nor a guest is sent to the start, as the app does.
 */
export default function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  const router = useRouter();
  const { user, guest, ready, name, email } = useUser();
  const { count: cartCount } = useCart();
  // The badge goes up when the product lands in the cart.
  const count = useFlyToCart(cartCount);
  const { unread } = useNotifications();
  const current = activeTab(path);
  const { photos } = usePhotos();
  const leave = useSignOut();
  const confirmSignOut = () =>
    showAlert(
      "Sign out?",
      "Your scans, routine and orders stay with your account. Sign in again to see them.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: () => leave("signIn"),
        },
      ],
    );
  useDemoAnswersUpgrade();
  // A reminder that rings while Clara is open shows on the page too (the browser notification may be off or hidden).
  useEffect(() => {
    const onAlarm = (event: Event) => {
      const { title, body } = (event as CustomEvent<AlarmEventDetail>).detail;
      showAlert(title, body);
    };
    window.addEventListener(ALARM_EVENT, onAlarm);
    return () => window.removeEventListener(ALARM_EVENT, onAlarm);
  }, []);

  // On desktop the white panel is the scroller (see app.css "fixed frame"): a new page starts at its top, and the
  // panel takes focus so Page Up, Page Down and the arrow keys scroll it.
  useEffect(() => {
    const panel = document.getElementById("main");
    panel?.scrollTo(0, 0);
    if (
      panel &&
      (!document.activeElement || document.activeElement === document.body)
    )
      panel.focus({ preventScroll: true });
  }, [path, ready]);

  useEffect(() => {
    if (ready && !user && !guest && !signingOut.current)
      router.replace(routes.welcome);
  }, [ready, user, guest, router]);

  if (!ready || (!user && !guest)) return null;

  const link = (
    key: string,
    label: string,
    paths: string[],
    className: string,
  ) => (
    <Link
      key={key}
      href={TAB_ROUTES[key]}
      className={className}
      aria-current={current === key ? "page" : undefined}
      data-cart-target={key === "cart" ? "" : undefined}
    >
      <span className="c-tab__icon">
        <Icon paths={paths} size={22} />
      </span>
      <span>{label}</span>
      {key === "cart" && count > 0 ? (
        <span className="c-tab__badge">{count > 9 ? "9+" : count}</span>
      ) : null}
    </Link>
  );

  return (
    <div className="c-shell">
      <Blobs />
      <aside className="c-sidebar" aria-label="Clara">
        <Link
          href={routes.home}
          className="c-sidebar__brand"
          aria-label="Clara home"
        >
          <Logo tone="cream" width={124} />
        </Link>
        <nav aria-label="Main" className="c-sidebar__nav">
          {SIDE_GROUPS.map((group) => (
            <div key={group.label} className="c-sidebar__group">
              <p className="c-sidebar__label">{group.label}</p>
              {group.keys.map((key) => {
                const tab = tabs.find((item) => item.key === key);
                if (tab)
                  return link(tab.key, tab.label, tab.paths, "c-side-link");
                const extra = SIDE_EXTRAS[key];
                return (
                  <Link
                    key={key}
                    href={extra.href}
                    className="c-side-link"
                    aria-current={current === key ? "page" : undefined}
                  >
                    <span className="c-tab__icon">
                      <Icon paths={extra.icon} size={20} />
                    </span>
                    <span>{extra.label}</span>
                    {key === "notifications" && unread > 0 ? (
                      <span
                        className="c-tab__badge"
                        aria-label={`${unread} unread`}
                      >
                        {unread > 9 ? "9+" : unread}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <AccountMenu
          active={current === "profile"}
          avatar={
            <Avatar
              photo={photos.profile ?? user?.avatarUrl}
              name={guest ? "Guest" : name}
              className="c-pm-avatar c-sidebar__avatar"
            />
          }
          name={guest ? "Guest" : name}
          detail={guest ? "Not signed in" : email}
          onSignOut={user ? confirmSignOut : undefined}
        />
      </aside>
      <main className="c-shell__main" id="main" tabIndex={-1}>
        {children}
      </main>
      <nav className="c-tabbar" aria-label="Main">
        {tabs.map((tab) => link(tab.key, tab.label, tab.paths, "c-tab"))}
      </nav>
    </div>
  );
}

/**
 * The account card at the foot of the side bar: it opens a small menu upward with Profile and Log out.
 * Keyboard: Enter or Space opens it on the first item, the arrow keys move, Escape closes and returns to the card.
 */
/**
 * The account card at the foot of the sidebar: the whole card opens Profile, and its own button logs out
 * (after the existing confirm). The log out button sits above the card's link, so it never also opens Profile.
 */
function AccountMenu({
  active,
  avatar,
  name,
  detail,
  onSignOut,
}: {
  active: boolean;
  avatar: ReactNode;
  name: string;
  detail: string;
  onSignOut?: () => void;
}) {
  return (
    <div className={`c-sidebar__user c-sidebar__account${active ? " is-active" : ""}`}>
      <Link
        href={routes.profile}
        className="c-sidebar__profile"
        aria-current={active ? "page" : undefined}
        aria-label={`Profile: ${name}`}
      >
        {avatar}
        <span className="c-sidebar__who">
          <span className="c-sidebar__name">{name}</span>
          {detail ? <span className="c-sidebar__email">{detail}</span> : null}
        </span>
      </Link>
      {onSignOut ? (
        <button type="button" className="c-sidebar__act c-sidebar__logout" aria-label="Log out" title="Log out" onClick={onSignOut}>
          <Icon paths={ICONS.logout} size={18} />
        </button>
      ) : null}
    </div>
  );
}
