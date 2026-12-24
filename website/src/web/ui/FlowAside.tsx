import { ReactNode } from 'react';
import { Img } from './kit';

/**
 * Right half of a desktop onboarding screen: the screen's own visual from the app, framed and full height.
 * Hidden under 1024px, where the left column is the whole screen (as in the app).
 */
export function FlowAside({ image, caption, swapKey, children }: { image?: unknown; caption?: string; swapKey?: string | number; children?: ReactNode }) {
  return (
    <aside className="c-flow__aside c-aside">
      <div className={`c-aside__media${caption ? ' is-captioned' : ''}`} key={swapKey}>
        {children ?? <Img source={image} alt="" />}
        {caption ? <span className="c-aside__caption">{caption}</span> : null}
      </div>
    </aside>
  );
}
