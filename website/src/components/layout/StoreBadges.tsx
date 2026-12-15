import { site } from "@/config/site";
import { AppleIcon, PlayStoreIcon } from "./Icons";

/**
 * Store badges, linked from the store URLs in src/config/site.ts. A store whose
 * URL is null shows as "coming soon".
 */
export function StoreBadges({ tone = "dark", className = "" }: { tone?: "dark" | "light" | "solid"; className?: string }) {
  const items = [
    { key: "googlePlay", label: "Google Play", os: "Android", sub: "Get it on", href: site.stores.googlePlay, Icon: PlayStoreIcon },
    { key: "appStore", label: "App Store", os: "iOS", sub: "Download on the", href: site.stores.appStore, Icon: AppleIcon },
  ];
  return (
    <ul className={`stores stores--${tone} ${className}`.trim()} aria-label="Download Clara">
      {items.map(({ key, label, sub, href, Icon }) => (
        <li key={key}>
          {href ? (
            <a className="store" href={href} target="_blank" rel="noopener noreferrer">
              <Icon />
              <span>
                <small>{sub}</small>
                {label}
              </span>
            </a>
          ) : (
            <span className="store store--soon" aria-label={`${label}: coming soon`}>
              <Icon />
              <span>
                <small>Coming soon</small>
                {label}
              </span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
