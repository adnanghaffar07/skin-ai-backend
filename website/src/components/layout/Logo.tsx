type LogoProps = { tone?: "ink" | "cream"; className?: string; width?: number };

/** The Clara Skin AI script logo, taken from the app's own launcher artwork. */
export function Logo({ tone = "ink", className, width = 112 }: LogoProps) {
  return (
    <img
      className={className}
      src={`/brand/logo-${tone}.webp`}
      width={width}
      height={Math.round((width * 330) / 667)}
      alt="Clara Skin AI"
      decoding="async"
    />
  );
}
