'use client';
import AppShell from './AppShell';
import { Button, PageHead } from './kit';

/** A page of the app that the web version does not have yet: says so plainly and points somewhere useful. */
export default function NextBuild({ title, body, back, shell = true }: { title: string; body: string; back: string; shell?: boolean }) {
  const content = (
    <div className="c-page c-narrow">
      <PageHead eyebrow="Clara" title={title} back fallback={back} />
      <div className="c-card c-card--soft">
        <p className="c-card__title">Coming in the next build</p>
        <p className="c-body">{body}</p>
        <Button size="sm" href="/home/">
          Back to home
        </Button>
      </div>
    </div>
  );
  return shell ? <AppShell>{content}</AppShell> : content;
}
