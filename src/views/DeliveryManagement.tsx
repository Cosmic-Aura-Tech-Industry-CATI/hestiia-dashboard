'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Truck,
  Search,
  RefreshCw,
  X,
  Phone,
  Clock,
  CheckCircle2,
  UserPlus,
  Trash2,
  Copy,
  MessageCircle,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { getCachedAuthUser, invalidateApiCache, isManagerRole } from '../services/apiClient';
import {
  AdminUser,
  DeliveryAssignment,
  DeliveryRider,
  DeliveryTrackingStatus,
  Order,
} from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastContext';
import { AssignSavedRiderModal } from '../components/delivery/AssignSavedRiderModal';

type DeliveryTab = 'dispatches' | 'riders';

function normalizeIndianPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function getTrackingBadge(status: DeliveryTrackingStatus) {
  if (status === 'delivered') return 'bg-emerald-950/60 text-emerald-300 border-emerald-600/40';
  if (status === 'on_the_way' || status === 'picked_up') return 'bg-sky-950/60 text-sky-300 border-sky-500/40';
  if (status === 'assigned') return 'bg-amber-950/60 text-amber-300 border-amber-500/40';
  if (status === 'failed' || status === 'cancelled') return 'bg-rose-950/60 text-rose-300 border-rose-500/40';
  return 'bg-zinc-800/80 text-zinc-400 border-zinc-700';
}

function OnlinePaymentBadge({ paymentStatus }: { paymentStatus?: string }) {
  const status = (paymentStatus || '').toLowerCase();
  if (status === 'paid') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-950/50 text-emerald-300 border border-emerald-600/30">
        UPI · Paid
      </span>
    );
  }
  if (!status) return null;
  return (
    <Link
      href="/admin/payments"
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-950/50 text-amber-300 border border-amber-500/30 hover:border-amber-400 transition-colors"
      title="Open Payments & GST to verify online UPI/QR payment"
    >
      UPI · {status === 'awaiting_verification' ? 'Verify Due' : status.replace(/_/g, ' ')}
    </Link>
  );
}

export const DeliveryManagement: React.FC = () => {
  const currentUser = getCachedAuthUser<AdminUser>();
  const isManager = isManagerRole(currentUser?.role);
  const { success, error } = useToast();

  const [activeTab, setActiveTab] = useState<DeliveryTab>('dispatches');

  // Dispatches State
  const [deliveries, setDeliveries] = useState<DeliveryAssignment[]>([]);
  const [countsByStatus, setCountsByStatus] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryTrackingStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null);

  // Saved Riders Roster (Backend)
  const [riders, setRiders] = useState<DeliveryRider[]>([]);
  const [isLoadingRiders, setIsLoadingRiders] = useState(true);
  const [isSavingRider, setIsSavingRider] = useState(false);
  const [deletingRiderId, setDeletingRiderId] = useState<string | null>(null);
  const [isAddRiderOpen, setIsAddRiderOpen] = useState(false);
  const [riderForm, setRiderForm] = useState({ name: '', phone: '', vehicleNumber: '' });

  // Unassigned Eligible Delivery Orders (confirmed / preparing / ready_for_pickup)
  const [deliveryOrders, setDeliveryOrders] = useState<Order[]>([]);

  // Assign Saved Rider Modal (strictly saved riders only; triggered from Unassigned Orders or /admin/orders/[id])
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [assignOrderNumber, setAssignOrderNumber] = useState<string>('');

  const searchParams = useSearchParams();
  const autoOpenedOrderRef = useRef<string | null>(null);

  // Verify OTP Modal
  const [otpModalTarget, setOtpModalTarget] = useState<DeliveryAssignment | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  // Debounce search input (350ms) so typing filters automatically
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchDeliveries = useCallback(
    async (silent = false, targetPage = page) => {
      if (!silent) setIsLoading(true);
      else setIsRefreshing(true);

      try {
        const res = await adminApi.getDeliveries({
          status: statusFilter !== 'all' ? statusFilter : undefined,
          search: debouncedSearch || undefined,
          page: targetPage,
          limit: 20,
        });
        if (res.success) {
          setDeliveries(res.deliveries || []);
          setCountsByStatus(res.countsByStatus || {});
          setTotalPages(res.pagination?.totalPages || 1);
          setTotal(res.pagination?.total ?? res.deliveries?.length ?? 0);
        }
      } catch (err: any) {
        if (!silent) error(err.message || 'Failed to load delivery dispatches.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statusFilter, debouncedSearch, page]
  );

  const fetchRiders = useCallback(async () => {
    try {
      setIsLoadingRiders(true);
      const res = await adminApi.getDeliveryRiders();
      if (res.success && Array.isArray(res.riders)) {
        setRiders(res.riders);
      }
    } catch (err: any) {
      error(err.message || 'Failed to load delivery riders.');
    } finally {
      setIsLoadingRiders(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchDeliveryOrders = useCallback(async () => {
    try {
      const res = await adminApi.getOrders({ fulfillmentType: 'delivery', limit: 30 });
      if (res.success && Array.isArray(res.orders)) {
        const eligible = res.orders.filter((o) =>
          ['pending', 'confirmed', 'preparing', 'ready_for_pickup'].includes((o.orderStatus || '').toLowerCase())
        );
        setDeliveryOrders(eligible);
      }
    } catch {}
  }, []);

  // Fetch deliveries whenever filter, debounced search, or page changes
  useEffect(() => {
    fetchDeliveries(false, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, debouncedSearch, page]);

  // Initial load for riders and eligible unassigned delivery orders
  useEffect(() => {
    try {
      localStorage.removeItem('hestiia_saved_riders');
    } catch {}
    fetchRiders();
    fetchDeliveryOrders();
  }, [fetchRiders, fetchDeliveryOrders]);

  // Background auto-refresh every 20s (paused when tab is hidden or a modal is open)
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (isAssignOpen || isAddRiderOpen || otpModalTarget) return;
      invalidateApiCache('/delivery');
      fetchDeliveries(true, page);
      fetchDeliveryOrders();
    }, 20_000);
    return () => clearInterval(interval);
  }, [fetchDeliveries, fetchDeliveryOrders, page, isAssignOpen, isAddRiderOpen, otpModalTarget]);

  // Auto-open Assign Saved Rider modal when navigated from /admin/orders/[id]?assignOrder=HST-26-XXX
  useEffect(() => {
    const targetOrder = searchParams?.get('assignOrder')?.trim();
    if (targetOrder && autoOpenedOrderRef.current !== targetOrder) {
      autoOpenedOrderRef.current = targetOrder;
      setAssignOrderNumber(targetOrder);
      setIsAssignOpen(true);
    }
  }, [searchParams]);

  // Compute unassigned delivery orders (eligible online delivery orders not present in dispatches)
  const unassignedOrders = useMemo(() => {
    const assignedSet = new Set(deliveries.map((d) => d.orderNumber));
    return deliveryOrders.filter((o) => !assignedSet.has(o.orderNumber));
  }, [deliveryOrders, deliveries]);

  // Local fallback rider stats if backend response does not yet include activeCount/deliveredCount
  const riderStatsFallback = useMemo(() => {
    const map = new Map<string, { active: number; delivered: number }>();
    for (const d of deliveries) {
      const key = normalizeIndianPhone(d.riderPhone);
      if (!key) continue;
      const entry = map.get(key) || { active: 0, delivered: 0 };
      if (d.trackingStatus === 'delivered') entry.delivered += 1;
      else if (['assigned', 'picked_up', 'on_the_way'].includes(d.trackingStatus)) entry.active += 1;
      map.set(key, entry);
    }
    return map;
  }, [deliveries]);

  const handleManualRefresh = () => {
    invalidateApiCache('/delivery');
    fetchDeliveries(true, page);
    fetchRiders();
    fetchDeliveryOrders();
  };

  const handleOpenAssignModal = (orderNumber: string) => {
    setAssignOrderNumber(orderNumber);
    setIsAssignOpen(true);
  };

  const handleAdvanceStatus = async (dispatch: DeliveryAssignment, nextStatus: 'picked_up' | 'on_the_way') => {
    try {
      setUpdatingOrder(dispatch.orderNumber);
      const res = await adminApi.updateDeliveryStatus(dispatch.orderNumber, { status: nextStatus });
      if (res.success) {
        success(
          `Order ${dispatch.orderNumber} marked as ${nextStatus === 'picked_up' ? 'Picked Up' : 'On The Way'}.`
        );
        invalidateApiCache('/delivery');
        fetchDeliveries(true, page);
        fetchRiders();
      }
    } catch (err: any) {
      error(err.message || 'Failed to update delivery status.');
    } finally {
      setUpdatingOrder(null);
    }
  };

  const handleAddRiderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = riderForm.name.trim();
    const phone = normalizeIndianPhone(riderForm.phone);
    const vehicleNumber = riderForm.vehicleNumber.trim().toUpperCase();

    if (!name) {
      error('Rider name is required.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      error('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (riders.some((r) => normalizeIndianPhone(r.phone) === phone)) {
      error(`A rider with phone ${phone} is already saved.`);
      return;
    }

    try {
      setIsSavingRider(true);
      const res = await adminApi.createDeliveryRider({
        name,
        phone,
        vehicleNumber: vehicleNumber || undefined,
      });
      if (res.success && res.rider) {
        setRiders((prev) => [{ ...res.rider, activeCount: 0, deliveredCount: 0 }, ...prev]);
        setRiderForm({ name: '', phone: '', vehicleNumber: '' });
        setIsAddRiderOpen(false);
        success(res.message || `Rider "${name}" saved.`);
      }
    } catch (err: any) {
      error(err.message || 'Failed to save rider.');
    } finally {
      setIsSavingRider(false);
    }
  };

  const handleRemoveRider = async (id: string) => {
    try {
      setDeletingRiderId(id);
      const res = await adminApi.deleteDeliveryRider(id);
      if (res.success) {
        setRiders((prev) => prev.filter((r) => r.id !== id));
        success(res.message || 'Rider removed from roster.');
      }
    } catch (err: any) {
      error(err.message || 'Failed to remove rider.');
    } finally {
      setDeletingRiderId(null);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModalTarget || !otpInput.trim()) return;
    try {
      setIsVerifyingOtp(true);
      const res = await adminApi.verifyDeliveryOtp(otpModalTarget.orderNumber, otpInput.trim());
      if (res.success) {
        success(res.message || 'Delivery confirmed via OTP.');
        setOtpModalTarget(null);
        setOtpInput('');
        invalidateApiCache('/delivery');
        fetchDeliveries(true, page);
        fetchRiders();
      }
    } catch (err: any) {
      error(err.message || 'Invalid OTP or verification failed.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleCopyAddress = (address: string) => {
    if (!address) return;
    navigator.clipboard
      ?.writeText(address)
      .then(() => success('Delivery address copied.'))
      .catch(() => error('Could not copy address.'));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedSearch(searchQuery.trim());
    setPage(1);
  };

  const kpiCards: Array<{
    key: 'all' | DeliveryTrackingStatus;
    label: string;
    value: number;
    borderClass: string;
    textClass: string;
  }> = [
    {
      key: 'all',
      label: 'Total',
      value: countsByStatus.total ?? total,
      borderClass: 'border-charcoal-border',
      textClass: 'text-warmwhite',
    },
    {
      key: 'assigned',
      label: 'Assigned',
      value: countsByStatus.assigned ?? 0,
      borderClass: 'border-amber-500/30',
      textClass: 'text-amber-300',
    },
    {
      key: 'picked_up',
      label: 'Picked Up',
      value: countsByStatus.picked_up ?? 0,
      borderClass: 'border-sky-500/30',
      textClass: 'text-sky-300',
    },
    {
      key: 'on_the_way',
      label: 'On The Way',
      value: countsByStatus.on_the_way ?? 0,
      borderClass: 'border-sky-500/30',
      textClass: 'text-sky-300',
    },
    {
      key: 'delivered',
      label: 'Delivered',
      value: countsByStatus.delivered ?? 0,
      borderClass: 'border-emerald-600/30',
      textClass: 'text-emerald-300',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Dispatch"
        subtitle="Track online-paid deliveries, assign saved riders, and verify customer handoff OTPs"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="p-2.5 rounded-xl bg-charcoal border border-charcoal-border text-beige hover:text-gold hover:border-gold/40 transition-colors cursor-pointer"
              title="Refresh Dispatches & Riders"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-gold' : ''}`} />
            </button>

            {!isManager && (
              <button
                type="button"
                onClick={() => setIsAddRiderOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-gold hover:bg-gold-light text-charcoal-950 font-bold text-xs uppercase tracking-wider shadow-md inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Rider</span>
              </button>
            )}
          </div>
        }
      />

      {/* Unassigned Delivery Orders Alert */}
      {unassignedOrders.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 space-y-3">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {unassignedOrders.length} delivery order(s) ready without a rider
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {unassignedOrders.map((o) => (
              <div
                key={o.id || o.orderNumber}
                className="p-3 rounded-xl bg-charcoal-card/90 border border-amber-500/30 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/admin/orders/${o.id || o.orderNumber}`}
                      className="font-mono font-bold text-gold hover:underline"
                    >
                      {o.orderNumber}
                    </Link>
                    <OnlinePaymentBadge paymentStatus={o.paymentStatus} />
                  </div>
                  <div className="text-warmwhite font-medium truncate mt-0.5">
                    {o.customerName || 'Guest'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenAssignModal(o.orderNumber)}
                  className="px-3 py-1.5 rounded-lg bg-gold hover:bg-gold-light text-charcoal-950 font-bold text-[11px] uppercase tracking-wider shrink-0 cursor-pointer"
                >
                  Assign Rider
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-charcoal-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('dispatches')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer ${
            activeTab === 'dispatches'
              ? 'bg-gold text-charcoal-950 shadow-md'
              : 'bg-charcoal-card border border-charcoal-border text-beige hover:text-warmwhite'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Live Dispatches ({countsByStatus.total ?? total})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('riders')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer ${
            activeTab === 'riders'
              ? 'bg-gold text-charcoal-950 shadow-md'
              : 'bg-charcoal-card border border-charcoal-border text-beige hover:text-warmwhite'
          }`}
        >
          <UserPlus className="w-4 h-4" />
          <span>Saved Riders ({riders.length})</span>
        </button>
      </div>

      {/* TAB 1: LIVE DISPATCHES */}
      {activeTab === 'dispatches' && (
        <div className="space-y-5">
          {/* Clickable KPI Cards (sync directly with statusFilter) */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {kpiCards.map((card) => {
              const isActive = statusFilter === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(card.key);
                    setPage(1);
                  }}
                  className={`text-left p-4 rounded-2xl bg-charcoal-card border transition-all cursor-pointer ${
                    isActive
                      ? 'border-gold ring-1 ring-gold/40 bg-gold/5'
                      : `${card.borderClass} hover:border-gold/40`
                  }`}
                >
                  <span className={`text-[10px] uppercase tracking-wider block ${card.textClass}`}>
                    {card.label}
                  </span>
                  <span className={`font-serif text-2xl font-bold mt-1 block ${card.textClass}`}>
                    {card.value}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Status Pills */}
          <div className="p-4 rounded-2xl bg-charcoal-card border border-charcoal-border space-y-3">
            <div className="flex flex-wrap gap-2">
              {(['all', 'assigned', 'picked_up', 'on_the_way', 'delivered', 'failed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize border transition-all cursor-pointer ${
                    statusFilter === st
                      ? 'bg-gold/15 border-gold text-gold'
                      : 'bg-charcoal border-charcoal-border text-beige hover:text-warmwhite'
                  }`}
                >
                  {st.replace(/_/g, ' ')}
                </button>
              ))}
            </div>

            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-beige-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search order #, rider name, phone, customer, or address..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-charcoal border border-charcoal-border text-warmwhite placeholder-beige-muted focus:border-gold focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setDebouncedSearch('');
                      setStatusFilter('all');
                      setPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-beige-muted hover:text-warmwhite cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold text-xs font-semibold text-warmwhite hover:text-gold cursor-pointer shrink-0"
              >
                Search
              </button>
            </form>
          </div>

          {/* Dispatch Table */}
          {isLoading ? (
            <LoadingState message="Loading active delivery dispatches..." />
          ) : deliveries.length === 0 ? (
            <EmptyState
              title="No Delivery Dispatches Found"
              description="Confirmed online delivery orders waiting for a rider will appear above automatically."
            />
          ) : (
            <div className="bg-charcoal-card border border-charcoal-border rounded-3xl overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-charcoal-border bg-charcoal/60 text-beige-muted uppercase tracking-wider text-[10px]">
                      <th className="py-3.5 px-4 font-semibold">Order &amp; Payment</th>
                      <th className="py-3.5 px-4 font-semibold">Customer &amp; Destination</th>
                      <th className="py-3.5 px-4 font-semibold">Assigned Rider</th>
                      <th className="py-3.5 px-4 font-semibold">Tracking Status</th>
                      <th className="py-3.5 px-4 font-semibold">ETA</th>
                      <th className="py-3.5 px-4 font-semibold text-right">Dispatch Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-charcoal-border/60">
                    {deliveries.map((d) => {
                      const riderDigits = normalizeIndianPhone(d.riderPhone);
                      const isUpdating = updatingOrder === d.orderNumber;
                      return (
                        <tr key={d.id} className="hover:bg-charcoal/40 transition-colors">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Link
                              href={`/admin/orders/${encodeURIComponent(d.orderNumber)}`}
                              className="font-mono font-bold text-gold hover:underline block"
                            >
                              {d.orderNumber}
                            </Link>
                            <div className="mt-1">
                              <OnlinePaymentBadge paymentStatus={d.paymentStatus} />
                            </div>
                          </td>
                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="font-semibold text-warmwhite">{d.customerName || 'Guest'}</div>
                            <div className="flex items-start gap-1.5 mt-0.5">
                              <span className="text-[11px] text-beige line-clamp-1">{d.destinationAddress}</span>
                              {d.destinationAddress && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyAddress(d.destinationAddress)}
                                  className="text-beige-muted hover:text-gold shrink-0 cursor-pointer"
                                  title="Copy delivery address"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-warmwhite">{d.riderName}</div>
                            <div className="text-[11px] text-beige flex items-center gap-1.5 mt-0.5 font-mono">
                              <span>{d.riderPhone}</span>
                              {riderDigits && (
                                <>
                                  <a
                                    href={`tel:+91${riderDigits}`}
                                    className="text-gold hover:text-gold-light"
                                    title="Call rider"
                                  >
                                    <Phone className="w-3 h-3" />
                                  </a>
                                  <a
                                    href={`https://wa.me/91${riderDigits}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-emerald-400 hover:text-emerald-300"
                                    title="WhatsApp rider"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                  </a>
                                </>
                              )}
                              {d.vehicleNumber && (
                                <span className="text-beige-muted">• {d.vehicleNumber}</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border capitalize ${getTrackingBadge(
                                d.trackingStatus
                              )}`}
                            >
                              {d.trackingStatus.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-[11px] text-beige">
                            {d.estimatedArrival ? (
                              <div className="text-[11px] text-beige-muted flex items-center space-x-1">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {new Date(d.estimatedArrival).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                            ) : (
                              <span className="text-beige-muted">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {d.trackingStatus === 'assigned' && (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleAdvanceStatus(d, 'picked_up')}
                                className="px-2.5 py-1 rounded-lg bg-sky-950/60 border border-sky-500/40 hover:border-sky-400 text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <ArrowRight className="w-3 h-3" />
                                <span>{isUpdating ? 'Updating...' : 'Picked Up'}</span>
                              </button>
                            )}
                            {d.trackingStatus === 'picked_up' && (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleAdvanceStatus(d, 'on_the_way')}
                                className="px-2.5 py-1 rounded-lg bg-sky-950/60 border border-sky-500/40 hover:border-sky-400 text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Truck className="w-3 h-3" />
                                <span>{isUpdating ? 'Updating...' : 'On The Way'}</span>
                              </button>
                            )}
                            {d.trackingStatus === 'on_the_way' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOtpInput('');
                                  setOtpModalTarget(d);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-950/50 border border-emerald-600/40 hover:border-emerald-400 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Mark Delivered</span>
                              </button>
                            )}
                            {['delivered', 'cancelled', 'failed'].includes(d.trackingStatus) && (
                              <span className="text-[11px] text-beige-muted capitalize">
                                {d.trackingStatus}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="p-4 border-t border-charcoal-border flex items-center justify-between text-xs text-beige">
                  <div>
                    Page <strong className="text-warmwhite">{page}</strong> of{' '}
                    <strong className="text-warmwhite">{totalPages}</strong>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-lg border border-charcoal-border bg-charcoal disabled:opacity-40 text-warmwhite hover:border-gold cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1.5 rounded-lg border border-charcoal-border bg-charcoal disabled:opacity-40 text-warmwhite hover:border-gold cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SAVED RIDERS */}
      {activeTab === 'riders' && (
        <div className="space-y-4">
          {isLoadingRiders ? (
            <LoadingState message="Loading saved delivery riders..." />
          ) : riders.length === 0 ? (
            <EmptyState
              icon={<UserPlus className="w-7 h-7 text-gold" />}
              title="No Saved Riders Yet"
              description="Add your delivery riders once so you can assign them to online delivery orders in one click."
              action={
                !isManager ? (
                  <button
                    type="button"
                    onClick={() => setIsAddRiderOpen(true)}
                    className="px-4 py-2 rounded-xl bg-gold hover:bg-gold-light text-charcoal-950 font-bold text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Add Rider
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {riders.map((r) => {
                const digits = normalizeIndianPhone(r.phone);
                const fallback = riderStatsFallback.get(digits) || { active: 0, delivered: 0 };
                const activeCount = r.activeCount ?? fallback.active;
                const deliveredCount = r.deliveredCount ?? fallback.delivered;
                return (
                  <div
                    key={r.id}
                    className="p-5 rounded-3xl bg-charcoal-card border border-charcoal-border hover:border-gold/40 transition-all space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-lg font-bold text-warmwhite">{r.name}</h3>
                        <div className="text-xs text-beige-muted flex items-center gap-2 mt-1 font-mono">
                          <span>{r.phone}</span>
                          {digits && (
                            <>
                              <a href={`tel:+91${digits}`} className="text-gold hover:text-gold-light" title="Call rider">
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                              <a
                                href={`https://wa.me/91${digits}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-400 hover:text-emerald-300"
                                title="WhatsApp rider"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </>
                          )}
                        </div>
                        {r.vehicleNumber && (
                          <div className="text-[11px] text-gold font-mono mt-1">{r.vehicleNumber}</div>
                        )}
                      </div>
                      {!isManager && (
                        <button
                          type="button"
                          disabled={deletingRiderId === r.id}
                          onClick={() => handleRemoveRider(r.id)}
                          className="p-1.5 rounded-lg bg-charcoal border border-charcoal-border hover:border-rose-500/40 text-beige hover:text-rose-400 cursor-pointer disabled:opacity-50"
                          title="Remove Rider"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Rider Delivery Metrics */}
                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-charcoal-border">
                      <div className="p-2.5 rounded-xl bg-charcoal border border-amber-500/20 text-center">
                        <span className="block text-[10px] uppercase tracking-wider text-amber-300">Active</span>
                        <span className="font-serif text-lg font-bold text-amber-300">{activeCount}</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-charcoal border border-emerald-600/20 text-center">
                        <span className="block text-[10px] uppercase tracking-wider text-emerald-300">Delivered</span>
                        <span className="font-serif text-lg font-bold text-emerald-300">{deliveredCount}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ASSIGN SAVED RIDER MODAL (shared reusable component) */}
      <AssignSavedRiderModal
        isOpen={isAssignOpen}
        orderNumber={assignOrderNumber}
        riders={riders}
        canAddRider={!isManager}
        onAddRiderClick={() => setIsAddRiderOpen(true)}
        onClose={() => setIsAssignOpen(false)}
        onAssigned={() => {
          fetchDeliveries(true, page);
          fetchRiders();
          fetchDeliveryOrders();
        }}
      />

      {/* ADD RIDER MODAL */}
      {isAddRiderOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-charcoal-card border border-gold/30 p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-bold text-warmwhite flex items-center space-x-2">
                <UserPlus className="w-5 h-5 text-gold" />
                <span>Add Delivery Rider</span>
              </h3>
              <button onClick={() => setIsAddRiderOpen(false)} className="text-beige hover:text-warmwhite cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddRiderSubmit} className="space-y-3">
              <div>
                <label className="block text-beige mb-1 font-medium">Rider Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={riderForm.name}
                  onChange={(e) => setRiderForm({ ...riderForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-beige mb-1 font-medium">Rider Phone (10-digit) *</label>
                <input
                  type="tel"
                  required
                  maxLength={14}
                  placeholder="e.g. 9876543210"
                  value={riderForm.phone}
                  onChange={(e) => setRiderForm({ ...riderForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite font-mono focus:border-gold focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-beige mb-1 font-medium">Vehicle Number</label>
                <input
                  type="text"
                  placeholder="e.g. UP 78 AB 1234"
                  value={riderForm.vehicleNumber}
                  onChange={(e) => setRiderForm({ ...riderForm, vehicleNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite uppercase focus:border-gold focus:outline-none"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-charcoal-border">
                <button
                  type="button"
                  onClick={() => setIsAddRiderOpen(false)}
                  className="px-4 py-2 rounded-xl border border-charcoal-border text-beige hover:text-warmwhite cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingRider}
                  className="px-5 py-2 rounded-xl bg-gold hover:bg-gold-light text-charcoal-950 font-bold uppercase tracking-wider inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isSavingRider ? 'Saving...' : 'Save Rider'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VERIFY OTP MODAL */}
      {otpModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="absolute inset-0" onClick={() => setOtpModalTarget(null)} />
          <div className="relative w-full max-w-sm bg-charcoal-card border border-emerald-500/40 rounded-3xl p-6 shadow-2xl z-10 text-xs space-y-4">
            <h3 className="font-serif text-xl font-bold text-warmwhite">Confirm Delivery OTP</h3>
            <p className="text-beige">
              Enter the 4-digit OTP shared by customer for order{' '}
              <strong className="text-gold font-mono">{otpModalTarget.orderNumber}</strong>.
            </p>
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <input
                type="text"
                required
                maxLength={6}
                placeholder="4-digit OTP"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                className="w-full px-3 py-2.5 text-center text-lg tracking-widest font-mono rounded-xl bg-charcoal border border-charcoal-border text-gold focus:border-gold focus:outline-none"
              />
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOtpModalTarget(null)}
                  className="px-4 py-2 rounded-xl border border-charcoal-border text-beige cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingOtp}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wider inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isVerifyingOtp ? 'Verifying...' : 'Confirm Delivered'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
