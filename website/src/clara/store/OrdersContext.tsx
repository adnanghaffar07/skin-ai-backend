import { AppState } from 'react-native';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getPaymentsConfig, listOrders, PaymentsConfig, ServerOrder } from '../api/endpoints';
import { apiLog } from '../api/log';
import { useUser } from './UserContext';

export type Order = ServerOrder;

type OrdersValue = {
  /** The signed-in person's orders from the Clara API, newest first. Empty for guests. */
  orders: Order[];
  loading: boolean;
  /** True when the last load of the orders failed (offline, server down): not the same as having none. */
  failed: boolean;
  refresh: () => Promise<void>;
  /** Puts a just-created or just-updated order in the list without waiting for a refresh. */
  upsert: (order: Order) => void;
  /** Whether checkout is on, and Clara's delivery prices. Null until loaded (or when offline). */
  checkout: PaymentsConfig | null;
};

const OrdersContext = createContext<OrdersValue | null>(null);

/**
 * Orders live on the server: they are paid for on Stripe and fulfilled by the team, so the server is the only place
 * that knows their status. Nothing is kept on the phone, so the next person to sign in never sees someone else's.
 */
/** The same orders with nothing changed (the list is short, so comparing it whole is cheap and catches any change). */
const sameOrders = (a: Order[], b: Order[]) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

export function OrdersProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [checkout, setCheckout] = useState<PaymentsConfig | null>(null);
  const [failed, setFailed] = useState(false);

  // Loaded until it works: a failed first try (offline at launch) must not leave payments looking switched off all session.
  const haveCheckout = useRef(false);
  const loadCheckout = useCallback(async () => {
    if (haveCheckout.current) {
      return;
    }
    try {
      setCheckout(await getPaymentsConfig());
      haveCheckout.current = true;
    } catch (error) {
      apiLog('checkout settings could not be loaded', String(error));
    }
  }, []);
  useEffect(() => {
    loadCheckout();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        loadCheckout();
      }
    });
    return () => subscription.remove();
  }, [loadCheckout]);

  const loaded = useRef(false);
  const refresh = useCallback(async () => {
    loadCheckout();
    if (!user) {
      loaded.current = false;
      setOrders([]);
      setFailed(false);
      return;
    }
    // Only the first load shows as loading; the 30-second refreshes on order screens stay quiet.
    const first = !loaded.current;
    if (first) {
      setLoading(true);
    }
    try {
      const reply = await listOrders();
      const fresh = Array.isArray(reply?.items) ? reply.items : [];
      loaded.current = true;
      setFailed(false);
      // Nothing changed: keep the same list, so screens showing orders do not redraw.
      setOrders(prev => (sameOrders(prev, fresh) ? prev : fresh));
    } catch (error) {
      apiLog('orders could not be loaded', String(error));
      setFailed(true);
    } finally {
      if (first) {
        setLoading(false);
      }
    }
  }, [user, loadCheckout]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const upsert = useCallback(
    (order: Order) => setOrders(prev => [order, ...prev.filter(item => item.id !== order.id)].sort((a, b) => b.created_at.localeCompare(a.created_at))),
    [],
  );

  const value = useMemo(() => ({ orders, loading, failed, refresh, upsert, checkout }), [orders, loading, failed, refresh, upsert, checkout]);
  return <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>;
}

export function useOrders() {
  const ctx = useContext(OrdersContext);
  if (!ctx) {
    throw new Error('useOrders must be used inside OrdersProvider');
  }
  return ctx;
}
