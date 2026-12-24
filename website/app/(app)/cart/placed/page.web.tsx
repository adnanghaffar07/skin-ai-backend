'use client';
import { useSearchParams } from 'next/navigation';
import { images } from '@/clara/assets/images';
import { productFromOrderItem } from '@/clara/catalog/fromApi';
import { deliveryOption } from '@/clara/data/checkout';
import { toMoney } from '@/clara/store/CartContext';
import { useOrders } from '@/clara/store/OrdersContext';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductPhoto } from '@/web/ui/cards';
import { BackButton, Button, Icon, ICONS, Img } from '@/web/ui/kit';

/** The app's OrderPlacedScreen: the paid order, its delivery estimate and its items. */
export default function OrderPlacedPage() {
  return (
    <AppShell>
      <OrderPlaced />
    </AppShell>
  );
}

function OrderPlaced() {
  const orderId = useSearchParams().get('id') ?? '';
  const order = useOrders().orders.find(item => item.id === orderId);
  const estimate = deliveryOption(order?.shipping_option)?.estimate ?? '8-12 weeks';
  const lines = (order?.items ?? []).map(item => ({ product: productFromOrderItem(item, order?.currency_code ?? 'USD'), qty: item.quantity }));

  return (
    <div className="c-page c-narrow c-placed">
      <Img source={images.cart.leafRight} alt="" className="c-placed__leaf c-placed__leaf--right" />
      <Img source={images.cart.leafLeft} alt="" className="c-placed__leaf c-placed__leaf--left" />
      <BackButton fallback={routes.cart} />
      <div className="c-placed__head">
        <span className="c-placed__mark" aria-hidden="true">
          <Icon paths={ICONS.check} size={34} stroke={2.4} />
        </span>
        <h1 className="c-h2">Order Placed Successfully!</h1>
        <p className="c-body">{order ? `Your order #${order.number} is paid. We will let you know when it ships.` : 'Your order has been placed.'}</p>
        <div className="c-card c-placed__eta">
          <span className="c-small">Estimated Delivery</span>
          <strong>{estimate}</strong>
        </div>
        <Button variant="outline" href={routes.trackOrder(orderId)}>
          Track Order
        </Button>
      </div>
      <h2 className="c-h3" style={{ marginTop: 28 }}>
        Order Items
      </h2>
      <div className="c-card">
        {lines.map(line => (
          <div key={line.product.id} className="c-cartline c-cartline--flat">
            <span className="c-cartline__photo">
              <ProductPhoto product={line.product} />
            </span>
            <div className="c-cartline__info">
              <p className="c-cartline__name">{line.product.name}</p>
              <p className="c-small">{`Qty ${line.qty}`}</p>
            </div>
            <span className="c-price">{toMoney(line.product.amount * line.qty)}</span>
          </div>
        ))}
      </div>
      <Button block href={routes.shop} style={{ marginTop: 24 }}>
        Continue Shopping
      </Button>
    </div>
  );
}
