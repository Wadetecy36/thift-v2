import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, MapPin, Package, Receipt } from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { getFirebaseAuth } from '../lib/firebase/client';
import { createRealtimePollingController } from '../lib/realtime/backoff';
import { realtimeDiagnostics } from '../lib/realtime/diagnostics';
import { Link } from '../lib/router';
import type { RealtimeSubscriptionStatus } from '../lib/supabase/notifications';
import {
  applyOptimisticOrderStatus,
  fetchAdminOrderById,
  fetchAdminOrders,
  fetchCustomerOrderById,
  fetchCustomerOrderByReference,
  fetchCustomerOrders,
  fetchSellerOrderById,
  fetchSellerOrders,
  rollbackOptimisticOrder,
  subscribeToUserOrders,
  transitionOrderStatus,
  transitionSellerOrderItems,
  upsertOrderItem,
  type CustomerOrder,
  type OrderStatus,
} from '../lib/supabase/orders';

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'dispatched',
  'delivered',
  'cancelled',
];

function statusLabel(status: string): string {
  return ORDER_STATUSES.includes(status as OrderStatus)
    ? status.charAt(0).toUpperCase() + status.slice(1)
    : status;
}

function statusStyle(status: string): string {
  if (status === 'delivered') return 'bg-brand-green-soft text-brand-green-dark';
  if (status === 'cancelled') return 'bg-brand-stone text-brand-muted';
  return 'bg-brand-yellow/35 text-brand-ink';
}

function SignInPrompt({ title }: { title: string }) {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
      <h1 className="font-display font-bold text-2xl text-brand-ink">{title}</h1>
      <p className="text-sm text-brand-muted">Sign in with your THRIFTED account to continue.</p>
      <Link
        to="/login"
        className="inline-flex items-center px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold"
      >
        Sign in
      </Link>
    </div>
  );
}

function formatStatus(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function OrderLineItems({ order }: { order: CustomerOrder }) {
  return (
    <div className="divide-y divide-brand-border border border-brand-border rounded-lg">
      {order.order_items.map((item) => (
        <div key={item.id} className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div>
            <p className="font-semibold text-brand-ink">{item.product_name}</p>
            <p className="text-xs text-brand-muted">
              Qty {item.quantity} · {formatCedi(item.unit_price_pesewas / 100)} each
            </p>
          </div>
          <div className="text-right">
            <span className="font-semibold text-brand-ink tabular-nums">
              {formatCedi(item.line_total_pesewas / 100)}
            </span>
            <p className="text-[11px] text-brand-muted">
              {formatStatus(item.fulfillment_status)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SellerOrdersPanel() {
  const { user, loading: authLoading } = useFirebaseAuth();
  const { lastOrderSignal } = useMarketplace();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeSubscriptionStatus | 'idle'>('idle');
  const ordersRef = useRef<CustomerOrder[]>([]);
  ordersRef.current = orders;

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setOrders(await fetchSellerOrders());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load seller orders.');
    }
  }, []);

  const refreshOrderById = useCallback(async (orderId: string) => {
    try {
      const updated = await fetchSellerOrderById(orderId);
      if (updated) {
        setOrders((current) => upsertOrderItem(current, updated));
      }
    } catch {
      // Next reconnect/backoff poll reconciles
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (authLoading) return;
    if (!user) {
      setOrders([]);
      setRealtimeStatus('idle');
      setLoading(false);
      return;
    }

    const uid = user.uid;
    void fetchSellerOrders()
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load seller orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubscribe = subscribeToUserOrders({
      uid,
      scope: 'seller',
      getIdToken: async () => {
        const current = getFirebaseAuth().currentUser;
        if (!current || current.uid !== uid) return null;
        return current.getIdToken(false);
      },
      onOrderChange: (orderId, eventType) => {
        if (!active) return;
        if (eventType === 'DELETE') {
          setOrders((current) => current.filter((item) => item.id !== orderId));
          return;
        }
        void refreshOrderById(orderId);
      },
      onStatusChange: (status) => {
        if (!active) return;
        setRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          void refresh();
        }
      },
    });

    const handleReconnect = () => {
      if (active && document.visibilityState === 'visible' && navigator.onLine !== false) {
        void refresh();
      }
    };
    window.addEventListener('online', handleReconnect);
    document.addEventListener('visibilitychange', handleReconnect);

    return () => {
      active = false;
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      void unsubscribe();
    };
  }, [authLoading, user, refresh, refreshOrderById]);

  useEffect(() => {
    if (!lastOrderSignal || !user) return;
    void refreshOrderById(lastOrderSignal.orderId);
  }, [lastOrderSignal, user, refreshOrderById]);

  useEffect(() => {
    if (!user) return;
    const controller = createRealtimePollingController({
      baseDelayMs: 5000,
      maxDelayMs: 60_000,
      onPoll: async () => {
        realtimeDiagnostics.recordPollingFallbackTick();
        await refresh();
      },
    });
    controller.setHealthy(realtimeStatus === 'SUBSCRIBED');
    return () => controller.stop();
  }, [user, realtimeStatus, refresh]);

  const advanceItems = async (
    orderId: string,
    nextStatus: Extract<OrderStatus, 'confirmed' | 'processing' | 'dispatched'>
  ) => {
    setBusyOrderId(orderId);
    setError(null);
    const { nextOrders, previousOrder } = applyOptimisticOrderStatus(ordersRef.current, orderId, nextStatus, {
      sellerUidOnly: user?.uid,
    });
    if (previousOrder) {
      setOrders(nextOrders);
    }
    try {
      await transitionSellerOrderItems(orderId, nextStatus);
      await refreshOrderById(orderId);
    } catch (cause) {
      if (previousOrder) {
        setOrders((current) => rollbackOptimisticOrder(current, orderId, previousOrder));
      }
      setError(cause instanceof Error ? cause.message : 'Could not update your order items.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const completeSingleSellerOrder = async (order: CustomerOrder) => {
    if (!window.confirm('Confirm that the customer paid the full cash-on-delivery amount?')) return;
    setBusyOrderId(order.id);
    setError(null);
    const { nextOrders, previousOrder } = applyOptimisticOrderStatus(
      ordersRef.current,
      order.id,
      'delivered',
      { markCodPaid: true }
    );
    if (previousOrder) {
      setOrders(nextOrders);
    }
    try {
      await transitionOrderStatus(order.id, 'delivered', true);
      await refreshOrderById(order.id);
    } catch (cause) {
      if (previousOrder) {
        setOrders((current) => rollbackOptimisticOrder(current, order.id, previousOrder));
      }
      setError(cause instanceof Error ? cause.message : 'Could not complete the order.');
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <section className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
      <div className="p-5 border-b border-brand-border">
        <h2 className="font-display font-bold text-lg text-brand-ink">Live COD orders</h2>
        <p className="text-xs text-brand-muted mt-0.5">
          You can view and update only the products assigned to your seller account.
        </p>
      </div>
      {error && <p role="alert" className="m-4 rounded-lg bg-brand-danger/5 p-3 text-sm text-brand-danger">{error}</p>}
      {loading ? (
        <p className="p-6 text-sm text-brand-muted">Loading orders…</p>
      ) : orders.length === 0 ? (
        <p className="p-6 text-sm text-brand-muted">No live orders currently contain your products.</p>
      ) : (
        <div className="divide-y divide-brand-border">
          {orders.map((order) => {
            const ownItems = order.order_items.filter((item) => item.seller_uid === user?.uid);
            const ownStatus = ownItems[0]?.fulfillment_status;
            const currentStage: Extract<OrderStatus, 'pending' | 'confirmed' | 'processing'> | null =
              ownStatus === 'pending' || ownStatus === 'confirmed' || ownStatus === 'processing'
                ? ownStatus
                : null;
            const nextStatus =
              currentStage === 'pending'
                ? 'confirmed'
                : currentStage === 'confirmed'
                  ? 'processing'
                  : currentStage === 'processing'
                    ? 'dispatched'
                    : null;
            const onlyThisSeller = order.order_items.every((item) => item.seller_uid === user?.uid);
            return (
              <article key={order.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-brand-green">{order.order_reference}</p>
                    <p className="text-xs text-brand-muted mt-1">
                      {order.customer_name} · {order.customer_phone}
                    </p>
                    <p className="text-xs text-brand-muted">
                      {order.delivery_location}: {order.delivery_address}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${statusStyle(order.status)}`}>
                      Order {formatStatus(order.status)}
                    </span>
                    <p className="text-xs text-brand-muted mt-1">
                      Cash on delivery · {order.payment_status}
                    </p>
                  </div>
                </div>
                <OrderLineItems order={{ ...order, order_items: ownItems }} />
                <div className="flex flex-wrap items-center gap-2">
                  {nextStatus && !['cancelled', 'delivered'].includes(order.status) && (
                    <button
                      type="button"
                      disabled={busyOrderId === order.id}
                      onClick={() => void advanceItems(order.id, nextStatus)}
                      className="min-h-[40px] px-3 py-2 rounded-lg bg-brand-green text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {busyOrderId === order.id
                        ? 'Updating…'
                        : `Mark my items ${formatStatus(nextStatus).toLowerCase()}`}
                    </button>
                  )}
                  {ownStatus === 'dispatched' &&
                    order.status === 'dispatched' &&
                    onlyThisSeller &&
                    order.payment_status === 'unpaid' && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => void completeSingleSellerOrder(order)}
                        className="min-h-[40px] px-3 py-2 rounded-lg border border-brand-green text-brand-green text-xs font-semibold disabled:opacity-50"
                      >
                        Confirm cash collected &amp; delivered
                      </button>
                    )}
                  {order.status === 'dispatched' && !onlyThisSeller && (
                    <p className="text-xs text-brand-muted">
                      Each seller must dispatch their items. An admin completes delivery and records COD collection.
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function AdminOrdersPanel() {
  const { user } = useFirebaseAuth();
  const { lastOrderSignal } = useMarketplace();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeSubscriptionStatus | 'idle'>('idle');
  const ordersRef = useRef<CustomerOrder[]>([]);
  ordersRef.current = orders;

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setOrders(await fetchAdminOrders());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load orders.');
    }
  }, []);

  const refreshOrderById = useCallback(async (orderId: string) => {
    try {
      const updated = await fetchAdminOrderById(orderId);
      if (updated) {
        setOrders((current) => upsertOrderItem(current, updated));
      }
    } catch {
      // Fallback reconciliation handles transient errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchAdminOrders()
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (!user) {
      return () => {
        active = false;
      };
    }

    const uid = user.uid;
    const unsubscribe = subscribeToUserOrders({
      uid,
      scope: 'admin',
      getIdToken: async () => {
        const current = getFirebaseAuth().currentUser;
        if (!current || current.uid !== uid) return null;
        return current.getIdToken(false);
      },
      onOrderChange: (orderId, eventType) => {
        if (!active) return;
        if (eventType === 'DELETE') {
          setOrders((current) => current.filter((item) => item.id !== orderId));
          return;
        }
        void refreshOrderById(orderId);
      },
      onStatusChange: (status) => {
        if (!active) return;
        setRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          void refresh();
        }
      },
    });

    const handleReconnect = () => {
      if (active && document.visibilityState === 'visible' && navigator.onLine !== false) {
        void refresh();
      }
    };
    window.addEventListener('online', handleReconnect);
    document.addEventListener('visibilitychange', handleReconnect);

    return () => {
      active = false;
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      void unsubscribe();
    };
  }, [user, refresh, refreshOrderById]);

  useEffect(() => {
    if (!lastOrderSignal || !user) return;
    void refreshOrderById(lastOrderSignal.orderId);
  }, [lastOrderSignal, user, refreshOrderById]);

  useEffect(() => {
    if (!user) return;
    const controller = createRealtimePollingController({
      baseDelayMs: 5000,
      maxDelayMs: 60_000,
      onPoll: async () => {
        realtimeDiagnostics.recordPollingFallbackTick();
        await refresh();
      },
    });
    controller.setHealthy(realtimeStatus === 'SUBSCRIBED');
    return () => controller.stop();
  }, [user, realtimeStatus, refresh]);

  const updateStatus = async (order: CustomerOrder, nextStatus: OrderStatus) => {
    const codCollected = nextStatus === 'delivered';
    if (codCollected && !window.confirm('Confirm cash was collected for this COD order and delivery is complete?')) {
      return;
    }
    if (nextStatus === 'cancelled' && !window.confirm(`Cancel ${order.order_reference}? Stock will be restored.`)) {
      return;
    }

    setBusyOrderId(order.id);
    setError(null);
    const { nextOrders, previousOrder } = applyOptimisticOrderStatus(
      ordersRef.current,
      order.id,
      nextStatus,
      { markCodPaid: codCollected }
    );
    if (previousOrder) {
      setOrders(nextOrders);
    }
    try {
      await transitionOrderStatus(order.id, nextStatus, codCollected);
      await refreshOrderById(order.id);
    } catch (cause) {
      if (previousOrder) {
        setOrders((current) => rollbackOptimisticOrder(current, order.id, previousOrder));
      }
      setError(cause instanceof Error ? cause.message : 'Could not update order status.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const availableTransitions = (order: CustomerOrder): OrderStatus[] => {
    const canCancel = !order.order_items.some((item) =>
      ['dispatched', 'delivered'].includes(item.fulfillment_status)
    );
    if (order.status === 'pending') {
      const transitions: OrderStatus[] = ['confirmed'];
      if (canCancel) transitions.push('cancelled');
      return transitions;
    }
    if (order.status === 'confirmed') {
      const transitions: OrderStatus[] = ['processing'];
      if (canCancel) transitions.push('cancelled');
      return transitions;
    }
    if (order.status === 'processing') {
      const transitions: OrderStatus[] = ['dispatched'];
      if (canCancel) transitions.push('cancelled');
      return transitions;
    }
    if (order.status === 'dispatched') return ['delivered'];
    return [];
  };

  return (
    <section className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
      <div className="p-5 border-b border-brand-border">
        <h2 className="font-display font-bold text-lg text-brand-ink">Live COD orders</h2>
        <p className="text-xs text-brand-muted mt-0.5">
          Review all order snapshots and manage authorized fulfilment transitions.
        </p>
      </div>
      {error && <p role="alert" className="m-4 rounded-lg bg-brand-danger/5 p-3 text-sm text-brand-danger">{error}</p>}
      {loading ? (
        <p className="p-6 text-sm text-brand-muted">Loading orders…</p>
      ) : orders.length === 0 ? (
        <p className="p-6 text-sm text-brand-muted">No live COD orders yet.</p>
      ) : (
        <div className="divide-y divide-brand-border">
          {orders.map((order) => (
            <article key={order.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold text-brand-green">{order.order_reference}</p>
                  <p className="text-xs text-brand-muted mt-1">
                    {order.customer_name} · {order.customer_phone}
                  </p>
                  <p className="text-xs text-brand-muted">
                    {order.delivery_location}: {order.delivery_address}
                  </p>
                </div>
                <div className="text-right">
                  <span className={`px-2 py-1 rounded text-xs font-semibold ${statusStyle(order.status)}`}>
                    {formatStatus(order.status)}
                  </span>
                  <p className="text-xs text-brand-muted mt-1">
                    Cash on delivery · {order.payment_status}
                  </p>
                  <p className="font-semibold text-sm text-brand-ink mt-1">
                    {formatCedi(order.total_pesewas / 100)}
                  </p>
                </div>
              </div>
              <OrderLineItems order={order} />
              <div className="flex flex-wrap gap-2">
                {availableTransitions(order).map((nextStatus) => (
                  <button
                    key={nextStatus}
                    type="button"
                    disabled={busyOrderId === order.id}
                    onClick={() => void updateStatus(order, nextStatus)}
                    className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 ${
                      nextStatus === 'cancelled'
                        ? 'border border-brand-danger text-brand-danger'
                        : 'bg-brand-green text-white'
                    }`}
                  >
                    {busyOrderId === order.id
                      ? 'Updating…'
                      : nextStatus === 'delivered'
                        ? 'Confirm COD collected & deliver'
                        : `${formatStatus(nextStatus)} order`}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function SupabaseOrdersPage() {
  const { user, loading: authLoading } = useFirebaseAuth();
  const { lastOrderSignal } = useMarketplace();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeSubscriptionStatus | 'idle'>('idle');
  const ordersRef = useRef<CustomerOrder[]>([]);
  ordersRef.current = orders;

  const refreshAll = useCallback(async () => {
    try {
      setOrders(await fetchCustomerOrders());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your orders.');
    }
  }, []);

  const refreshOrderById = useCallback(async (orderId: string) => {
    try {
      const updated = await fetchCustomerOrderById(orderId);
      if (updated) {
        setOrders((current) => upsertOrderItem(current, updated));
      }
    } catch {
      // Fallback reconciliation handles transient errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      setOrders([]);
      setRealtimeStatus('idle');
      return;
    }

    const uid = user.uid;
    setLoading(true);
    setError(null);
    void fetchCustomerOrders()
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load your orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubscribe = subscribeToUserOrders({
      uid,
      scope: 'customer',
      getIdToken: async () => {
        const current = getFirebaseAuth().currentUser;
        if (!current || current.uid !== uid) return null;
        return current.getIdToken(false);
      },
      onOrderChange: (orderId, eventType) => {
        if (!active) return;
        if (eventType === 'DELETE') {
          setOrders((current) => current.filter((item) => item.id !== orderId));
          return;
        }
        void refreshOrderById(orderId);
      },
      onStatusChange: (status) => {
        if (!active) return;
        setRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          void refreshAll();
        }
      },
    });

    const handleReconnect = () => {
      if (active && document.visibilityState === 'visible' && navigator.onLine !== false) {
        void refreshAll();
      }
    };
    window.addEventListener('online', handleReconnect);
    document.addEventListener('visibilitychange', handleReconnect);

    return () => {
      active = false;
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      void unsubscribe();
    };
  }, [authLoading, user, refreshAll, refreshOrderById]);

  useEffect(() => {
    if (!lastOrderSignal || !user) return;
    void refreshOrderById(lastOrderSignal.orderId);
  }, [lastOrderSignal, user, refreshOrderById]);

  useEffect(() => {
    if (!user) return;
    const controller = createRealtimePollingController({
      baseDelayMs: 6000,
      maxDelayMs: 60_000,
      onPoll: async () => {
        realtimeDiagnostics.recordPollingFallbackTick();
        await refreshAll();
      },
    });
    controller.setHealthy(realtimeStatus === 'SUBSCRIBED');
    return () => controller.stop();
  }, [user, realtimeStatus, refreshAll]);

  const cancelOrder = async (order: CustomerOrder) => {
    if (!window.confirm(`Cancel order ${order.order_reference}? Stock will be returned to the listings.`)) {
      return;
    }

    setBusyOrderId(order.id);
    setError(null);
    const { nextOrders, previousOrder } = applyOptimisticOrderStatus(
      ordersRef.current,
      order.id,
      'cancelled'
    );
    if (previousOrder) {
      setOrders(nextOrders);
    }
    try {
      await transitionOrderStatus(order.id, 'cancelled');
      await refreshOrderById(order.id);
    } catch (cause) {
      if (previousOrder) {
        setOrders((current) => rollbackOptimisticOrder(current, order.id, previousOrder));
      }
      setError(cause instanceof Error ? cause.message : 'The order could not be cancelled.');
    } finally {
      setBusyOrderId(null);
    }
  };

  if (authLoading || loading) {
    return <p className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-sm text-brand-muted">Loading orders…</p>;
  }
  if (!user) return <SignInPrompt title="Your orders" />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-border">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink">My Orders</h1>
          <p className="text-sm text-brand-muted mt-1">
            Track delivery and payment for your cash-on-delivery orders.
          </p>
        </div>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green"
        >
          Browse more finds <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-brand-danger/30 bg-brand-danger/5 p-3 text-sm text-brand-danger">
          {error}
        </p>
      )}

      {orders.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center space-y-3">
          <Package className="w-8 h-8 text-brand-green mx-auto" />
          <h2 className="font-display font-bold text-lg text-brand-ink">No orders placed yet</h2>
          <p className="text-sm text-brand-muted">Your confirmed orders will appear here.</p>
          <Link to="/shop" className="inline-flex text-sm font-semibold text-brand-green hover:underline">
            Start shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const canCancel =
              ['pending', 'confirmed', 'processing'].includes(order.status) &&
              !order.order_items.some((item) => item.fulfillment_status === 'dispatched');
            return (
              <article key={order.id} className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 bg-brand-cream/60 border-b border-brand-border flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-brand-muted block">Order ref</span>
                    <span className="font-mono text-xs font-bold text-brand-green">{order.order_reference}</span>
                    <span className="block text-[11px] text-brand-muted mt-1">
                      Placed {formatRelativeDate(order.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`px-2.5 py-1 rounded-md text-xs font-bold ${statusStyle(order.status)}`}>
                      {statusLabel(order.status)}
                    </span>
                    <div className="text-right">
                      <span className="text-[11px] text-brand-muted block">Total</span>
                      <span className="font-display font-extrabold text-base text-brand-ink tabular-nums">
                        {formatCedi(order.total_pesewas / 100)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-brand-muted">
                    <span>Cash on delivery · {order.payment_status}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-brand-green" />
                      {order.delivery_location}: {order.delivery_address}
                    </span>
                  </div>
                  <div className="divide-y divide-brand-border border border-brand-border rounded-lg">
                    {order.order_items.map((item) => (
                      <div key={item.id} className="px-3 py-2.5 flex items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-semibold text-brand-ink">{item.product_name}</p>
                          <p className="text-xs text-brand-muted">
                            Qty {item.quantity} · {formatCedi(item.unit_price_pesewas / 100)} each
                          </p>
                          <p className="text-[11px] text-brand-muted">
                            {formatStatus(item.fulfillment_status)}
                          </p>
                        </div>
                        <span className="font-semibold text-brand-ink tabular-nums">
                          {formatCedi(item.line_total_pesewas / 100)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link
                      to={`/order-confirmation/${encodeURIComponent(order.order_reference)}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-green hover:underline"
                    >
                      <Receipt className="w-3.5 h-3.5" /> View order details
                    </Link>
                    {canCancel && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => void cancelOrder(order)}
                        className="min-h-[40px] px-3 py-2 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:border-brand-danger hover:text-brand-danger disabled:opacity-50"
                      >
                        {busyOrderId === order.id ? 'Cancelling…' : 'Cancel order'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SupabaseOrderConfirmationPage({ reference }: { reference: string }) {
  const { user, loading: authLoading } = useFirebaseAuth();
  const { lastOrderSignal } = useMarketplace();
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const orderIdRef = useRef<string | null>(null);
  orderIdRef.current = order?.id ?? null;

  const refreshOrder = useCallback(async () => {
    try {
      const fresh = await fetchCustomerOrderByReference(reference);
      if (fresh) {
        setOrder(fresh);
      }
    } catch {
      // Preserve last known order on transient errors
    }
  }, [reference]);

  useEffect(() => {
    let active = true;
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    const uid = user.uid;
    setLoading(true);
    void fetchCustomerOrderByReference(reference)
      .then((data) => {
        if (active) setOrder(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load this order.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubscribe = subscribeToUserOrders({
      uid,
      scope: 'customer',
      getIdToken: async () => {
        const current = getFirebaseAuth().currentUser;
        if (!current || current.uid !== uid) return null;
        return current.getIdToken(false);
      },
      onOrderChange: (changedOrderId, eventType) => {
        if (!active || eventType === 'DELETE') return;
        if (orderIdRef.current && changedOrderId !== orderIdRef.current) return;
        void refreshOrder();
      },
    });

    const handleReconnect = () => {
      if (active && document.visibilityState === 'visible' && navigator.onLine !== false) {
        void refreshOrder();
      }
    };
    window.addEventListener('online', handleReconnect);
    document.addEventListener('visibilitychange', handleReconnect);

    return () => {
      active = false;
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleReconnect);
      void unsubscribe();
    };
  }, [authLoading, reference, user, refreshOrder]);

  useEffect(() => {
    if (!lastOrderSignal || !user) return;
    if (orderIdRef.current && lastOrderSignal.orderId !== orderIdRef.current) return;
    void refreshOrder();
  }, [lastOrderSignal, user, refreshOrder]);

  if (authLoading || loading) {
    return <p className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-sm text-brand-muted">Loading order…</p>;
  }
  if (!user) return <SignInPrompt title="Order details" />;
  if (error || !order) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display font-bold text-2xl text-brand-ink">Order not found</h1>
        {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
        <Link to="/orders" className="text-sm font-semibold text-brand-green hover:underline">
          Return to your orders
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <CheckCircle2 className="w-8 h-8 text-brand-green shrink-0" />
          <div>
            <p className="text-xs font-semibold text-brand-green">Order placed</p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink mt-0.5">
              Thank you, {order.customer_name}
            </h1>
            <p className="text-sm text-brand-muted mt-1">
              Reference <span className="font-mono font-semibold text-brand-ink">{order.order_reference}</span>
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-brand-cream border border-brand-border p-3.5 text-sm text-brand-ink">
          Payment is <strong>cash on delivery</strong>. Your order is currently <strong>{statusLabel(order.status)}</strong> and remains unpaid until delivery is completed.
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-brand-border text-sm">
          <div>
            <p className="text-xs text-brand-muted">Payment method</p>
            <p className="font-semibold text-brand-ink mt-0.5">Cash on delivery</p>
          </div>
          <div>
            <p className="text-xs text-brand-muted">Delivery area</p>
            <p className="font-semibold text-brand-ink mt-0.5">{order.delivery_location}</p>
          </div>
          <div>
            <p className="text-xs text-brand-muted">Phone</p>
            <p className="font-semibold text-brand-ink mt-0.5 tabular-nums">{order.customer_phone}</p>
          </div>
        </div>

        <div className="text-sm space-y-1">
          <p className="text-xs text-brand-muted">Delivery address</p>
          <p className="font-medium text-brand-ink">{order.delivery_address}</p>
          {order.delivery_instructions && (
            <p className="text-xs text-brand-muted">Instructions: {order.delivery_instructions}</p>
          )}
        </div>

        <div className="space-y-2">
          <h2 className="font-display font-bold text-base text-brand-ink">Items in this order</h2>
          <div className="divide-y divide-brand-border border border-brand-border rounded-xl overflow-hidden">
            {order.order_items.map((item) => (
              <div key={item.id} className="p-3.5 flex items-center justify-between gap-3 bg-brand-cream/40">
                <div>
                  <p className="text-sm font-semibold text-brand-ink">{item.product_name}</p>
                  <p className="text-xs text-brand-muted">Qty {item.quantity}</p>
                </div>
                <span className="text-sm font-bold text-brand-ink tabular-nums">
                  {formatCedi(item.line_total_pesewas / 100)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 text-sm pt-2">
          <div className="flex justify-between text-brand-muted">
            <span>Subtotal</span><span>{formatCedi(order.subtotal_pesewas / 100)}</span>
          </div>
          <div className="flex justify-between text-brand-muted">
            <span>Delivery fee</span>
            <span>{order.delivery_fee_pesewas === 0 ? 'Free' : formatCedi(order.delivery_fee_pesewas / 100)}</span>
          </div>
          <div className="flex justify-between font-display font-bold text-lg text-brand-ink pt-2 border-t border-brand-border">
            <span>Total due on delivery</span><span className="text-brand-green">{formatCedi(order.total_pesewas / 100)}</span>
          </div>
        </div>

        <Link
          to="/orders"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold"
        >
          View all my orders <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
