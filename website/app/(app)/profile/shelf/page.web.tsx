'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { SHELF_CATEGORIES, ShelfItem, shelfLabel } from '@/clara/api/shelf';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useShelf } from '@/clara/hooks/useShelf';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { Button, EmptyState, Icon, ICONS, PageHead } from '@/web/ui/kit';
import { ShelfThumb } from '@/web/ui/routine';

const ORDER = SHELF_CATEGORIES.map(item => item.code as string);

/** The app's ShelfScreen, "My Skincare Shelf": products the person already owns. The routine shows which of its steps they cover. */
export default function ShelfPage() {
  return (
    <AppShell>
      <Shelf />
    </AppShell>
  );
}

function Shelf() {
  const { shelf, loaded, failed, refresh, remove } = useShelf();
  // In routine order: cleanser first, "other" last.
  const items = useMemo(() => [...shelf].sort((a, b) => ORDER.indexOf(a.category_code) - ORDER.indexOf(b.category_code)), [shelf]);
  const steps = new Set(shelf.filter(item => item.category_code !== 'other').map(item => item.category_code)).size;

  const confirmRemove = (item: ShelfItem) =>
    showAlert('Remove from your shelf?', item.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void remove(item.id).catch(() => showAlert('Not removed', 'Check your connection and try again.')) },
    ]);

  return (
    <div className="c-page c-shelfpage">
      <PageHead
        eyebrow="Profile"
        title="My Skincare Shelf"
        back
        fallback={routes.profile}
        right={
          loaded && shelf.length > 0 ? (
            <Button size="sm" href={routes.shelfAdd}>
              <Icon paths={ICONS.plus} size={16} /> Add a product
            </Button>
          ) : null
        }
      />
      <p className="c-body c-shelfpage__intro">Products you already own. Your routine shows which steps they cover, so you only buy what is missing.</p>

      {!loaded && failed ? (
        <p className="c-body">
          {'Your shelf could not be loaded. '}
          <button type="button" className="c-link" onClick={refresh}>
            Try again
          </button>
        </p>
      ) : null}
      {!loaded && !failed ? (
        <p className="c-body" role="status">
          Loading your shelf…
        </p>
      ) : null}

      {loaded && shelf.length === 0 ? (
        <EmptyState icon={ICONS.bag} title="Nothing on your shelf yet" body="Add what you use today, from Clara's shop or anywhere else. Tap “I already have this” on any product page too.">
          <Button href={routes.shelfAdd}>Add a product</Button>
          <Button variant="outline" href={routes.shop}>
            Browse Clara&apos;s shop
          </Button>
        </EmptyState>
      ) : null}

      {items.length > 0 ? (
        <>
          <p className="c-shelfpage__count">
            {items.length === 1 ? '1 product' : `${items.length} products`}
            {steps ? ` · covers ${steps === 1 ? '1 routine step' : `${steps} routine steps`}` : ''}
          </p>
          <ul className="c-shelfgrid">
            {items.map(item => (
              <li key={item.id} className="c-shelfprod">
                <ShelfThumb item={item} className="c-shelfprod__media" />
                <div className="c-shelfprod__text">
                  <span className="c-shelfprod__step">{shelfLabel(item.category_code)}</span>
                  {item.brand ? <span className="c-shelfprod__brand">{item.brand}</span> : null}
                  {item.product_id ? (
                    <Link href={routes.product(item.product_id)} className="c-shelfprod__name">
                      {item.name}
                    </Link>
                  ) : (
                    <span className="c-shelfprod__name">{item.name}</span>
                  )}
                </div>
                <button type="button" className="c-shelfprod__remove" aria-label={`Remove ${item.name}`} title="Remove" onClick={() => confirmRemove(item)}>
                  <Icon paths={ICONS.trash} size={16} />
                </button>
              </li>
            ))}
          </ul>
          <div className="c-shelfpage__more">
            <Button variant="outline" href={routes.shop}>
              Browse Clara&apos;s shop
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
