'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ChefHat,
  Clock,
  AlertTriangle,
  Flame,
  CheckCircle2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { KitchenKDSTicket, KitchenStats } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastContext';

export const KitchenDisplay: React.FC = () => {
  const { toast } = useToast();

  const [tickets, setTickets] = useState<KitchenKDSTicket[]>([]);
  const [stats, setStats] = useState<KitchenStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchKitchen = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ordersRes, statsRes] = await Promise.all([
        adminApi.getKitchenOrders({
          orderStatus: statusFilter || undefined,
          fulfillmentType: fulfillmentFilter || undefined,
          search: searchInput.trim() || undefined,
        }),
        adminApi.getKitchenStats(),
      ]);
      let resolvedTickets = ordersRes.tickets || [];

      // Resilient fallback: if backend hasn't redeployed comma-separated orderStatus fix yet,
      // query 'confirmed' and 'preparing' separately when viewing All Active Tickets.
      if (!statusFilter && resolvedTickets.length === 0) {
        const [confirmedRes, preparingRes] = await Promise.all([
          adminApi.getKitchenOrders({
            orderStatus: 'confirmed',
            fulfillmentType: fulfillmentFilter || undefined,
            search: searchInput.trim() || undefined,
          }),
          adminApi.getKitchenOrders({
            orderStatus: 'preparing',
            fulfillmentType: fulfillmentFilter || undefined,
            search: searchInput.trim() || undefined,
          }),
        ]);

        const merged = [...(confirmedRes.tickets || []), ...(preparingRes.tickets || [])];
        const uniqueMap = new Map<string, KitchenKDSTicket>();
        for (const t of merged) {
          uniqueMap.set(t.id, t);
        }
        resolvedTickets = Array.from(uniqueMap.values()).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      }

      setTickets(resolvedTickets);

      const computedConfirmed = resolvedTickets.filter((t) => t.orderStatus === 'confirmed').length;
      const computedPreparing = resolvedTickets.filter((t) => t.orderStatus === 'preparing').length;
      const computedDelayed = resolvedTickets.filter((t) => t.isDelayed).length;

      setStats(
        statsRes
          ? {
              ...statsRes,
              confirmedCount: statsRes.confirmedCount || computedConfirmed,
              preparingCount: statsRes.preparingCount || computedPreparing,
              delayedTicketsCount:
                statsRes.delayedTicketsCount ?? statsRes.delayedCount ?? computedDelayed,
            }
          : {
              confirmedCount: computedConfirmed,
              preparingCount: computedPreparing,
              delayedTicketsCount: computedDelayed,
            }
      );
    } catch (err: any) {
      if (!silent) {
        toast(err?.message || 'Could not load kitchen queue.', 'error', 'KDS Error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, fulfillmentFilter, searchInput, toast]);

  useEffect(() => {
    fetchKitchen();
  }, [fetchKitchen]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => fetchKitchen(true), 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchKitchen]);

  const handleMarkPreparing = async (ticket: KitchenKDSTicket) => {
    setUpdatingId(ticket.id);
    try {
      await adminApi.markKitchenOrderPreparing(ticket.id);
      toast(`Order ${ticket.orderNumber} is now cooking.`, 'success', 'Ticket Started');
      fetchKitchen(true);
    } catch (err: any) {
      toast(err?.message || 'Failed to update ticket.', 'error', 'Action Failed');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkReady = async (ticket: KitchenKDSTicket) => {
    setUpdatingId(ticket.id);
    try {
      await adminApi.markKitchenOrderReady(ticket.id);
      toast(`Order ${ticket.orderNumber} marked ready for pickup/handoff.`, 'success', 'Order Ready');
      fetchKitchen(true);
    } catch (err: any) {
      toast(err?.message || 'Failed to mark ready.', 'error', 'Action Failed');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="Kitchen Display System (KDS)"
        subtitle="FIFO live kitchen queue, SLA prep timers, and one-click station updates."
        action={
          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-charcoal-card border border-charcoal-border text-xs text-warmwhite cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
              />
              <span>Auto-refresh (15s)</span>
            </label>
            <button
              onClick={() => fetchKitchen()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {/* Stats Strip */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-charcoal-card border border-charcoal-border flex items-center justify-between">
            <div>
              <span className="text-xs text-beige-muted">Queued (Confirmed)</span>
              <div className="font-serif text-2xl font-bold text-warmwhite mt-1">
                {stats.confirmedCount ?? tickets.filter((t) => t.orderStatus === 'confirmed').length}
              </div>
            </div>
            <Clock className="w-6 h-6 text-amber-400" />
          </div>

          <div className="p-4 rounded-2xl bg-charcoal-card border border-charcoal-border flex items-center justify-between">
            <div>
              <span className="text-xs text-beige-muted">Cooking (Preparing)</span>
              <div className="font-serif text-2xl font-bold text-gold mt-1">
                {stats.preparingCount ?? tickets.filter((t) => t.orderStatus === 'preparing').length}
              </div>
            </div>
            <Flame className="w-6 h-6 text-gold" />
          </div>

          <div className="p-4 rounded-2xl bg-charcoal-card border border-rose-600/30 flex items-center justify-between">
            <div>
              <span className="text-xs text-rose-300">Delayed (&gt;= 25 min SLA)</span>
              <div className="font-serif text-2xl font-bold text-rose-300 mt-1">
                {stats.delayedTicketsCount ?? stats.delayedCount ?? tickets.filter((t) => t.isDelayed).length}
              </div>
            </div>
            <AlertTriangle className="w-6 h-6 text-rose-400" />
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-beige-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search order # or customer..."
            className="w-full pl-10 pr-4 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
        >
          <option value="">All Active Tickets</option>
          <option value="confirmed">Confirmed (Queued)</option>
          <option value="preparing">Preparing (Cooking)</option>
        </select>
        <select
          value={fulfillmentFilter}
          onChange={(e) => setFulfillmentFilter(e.target.value)}
          className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
        >
          <option value="">All Fulfillment</option>
          <option value="delivery">Delivery</option>
          <option value="dine-in">Dine-In</option>
          <option value="pickup">Pickup</option>
        </select>
      </div>

      {/* KDS Tickets Grid */}
      {loading ? (
        <LoadingState message="Loading kitchen tickets..." />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="w-7 h-7" />}
          title="Kitchen queue is clear"
          description="Confirmed and preparing orders will appear here automatically in FIFO order."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {tickets.map((t) => {
            const isPreparing = t.orderStatus === 'preparing';
            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between space-y-4 bg-charcoal-card ${
                  t.isDelayed ? 'border-rose-500/70 ring-1 ring-rose-500/30' : 'border-charcoal-border'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-charcoal-border pb-3">
                    <div>
                      <div className="font-mono font-bold text-base text-gold">{t.orderNumber}</div>
                      <div className="text-xs text-beige-muted mt-0.5">
                        {t.customerName} · <span className="uppercase">{t.fulfillmentType}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${
                          t.isDelayed
                            ? 'bg-rose-950/60 text-rose-300 border-rose-500/40'
                            : 'bg-charcoal text-warmwhite border-charcoal-border'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {t.elapsedMinutes}m
                      </span>
                      <div className="text-[10px] uppercase tracking-wider text-beige-muted mt-1">
                        {t.orderStatus}
                      </div>
                    </div>
                  </div>

                  {/* Items */}
                  <ul className="space-y-2 text-sm">
                    {t.items.map((it, idx) => (
                      <li key={idx} className="flex justify-between gap-2 text-warmwhite">
                        <div>
                          <span className="font-bold text-gold mr-1.5">{it.quantity}×</span>
                          <span>{it.name}</span>
                          {it.itemNotes && (
                            <div className="text-xs text-amber-300 mt-0.5">Note: {it.itemNotes}</div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>

                  {t.notes && (
                    <div className="p-2.5 rounded-xl bg-amber-950/30 border border-amber-600/30 text-xs text-amber-200">
                      <strong>Kitchen Note:</strong> {t.notes}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-charcoal-border">
                  {!isPreparing ? (
                    <button
                      onClick={() => handleMarkPreparing(t)}
                      disabled={updatingId === t.id}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-charcoal font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Flame className="w-4 h-4" />
                      <span>{updatingId === t.id ? 'Starting...' : 'Start Preparing'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleMarkReady(t)}
                      disabled={updatingId === t.id}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{updatingId === t.id ? 'Updating...' : 'Mark Ready'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
