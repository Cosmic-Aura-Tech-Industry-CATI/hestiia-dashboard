'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ShoppingBag,
  Clock,
  Flame,
  CheckCircle2,
  TrendingUp,
  Users,
  CalendarCheck,
  PartyPopper,
  AlertCircle,
  Plus,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Sparkles,
  BarChart3,
  UtensilsCrossed,
  Radio,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { adminApi } from '../services/adminApi';
import { getCachedAuthUser, isStaffRole } from '../services/apiClient';
import { AdminUser, Order, TableBooking } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingState } from '../components/common/LoadingState';

const SalesTrendChart = dynamic(
  () => import('../components/dashboard/SalesTrendChart').then((m) => m.SalesTrendChart),
  { ssr: false, loading: () => <div className="h-full w-full rounded-2xl bg-charcoal/50 animate-pulse" /> }
);
const OrderStatusPieChart = dynamic(
  () => import('../components/dashboard/SalesTrendChart').then((m) => m.OrderStatusPieChart),
  { ssr: false, loading: () => <div className="h-full w-full rounded-full bg-charcoal/50 animate-pulse" /> }
);

const OVERVIEW_CACHE_KEY = 'hestiia_dashboard_overview_cache';

export const DashboardOverview: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [staffData, setStaffData] = useState<{ liveOrders: Order[]; bookings: TableBooking[] } | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [userName, setUserName] = useState<string>('Team Member');
  const [isLoading, setIsLoading] = useState(true);
  const [isLiveMode, setIsLiveMode] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      setError(null);

      const currentUser = getCachedAuthUser<AdminUser>();
      const staffMode = isStaffRole(currentUser?.role);
      setIsStaff(staffMode);
      if (currentUser?.name) setUserName(currentUser.name);

      if (staffMode) {
        const [liveRes, bookingsRes] = await Promise.all([
          adminApi.getLiveOrders(),
          adminApi.getBookings({ limit: 8 }).catch(() => ({ success: false, bookings: [] as TableBooking[] })),
        ]);
        setStaffData({
          liveOrders: liveRes.success ? liveRes.liveOrders || [] : [],
          bookings: bookingsRes.success ? bookingsRes.bookings || [] : [],
        });
      } else {
        const res = await adminApi.getDashboardOverview();
        if (res.success) {
          setData(res);
          try {
            sessionStorage.setItem(OVERVIEW_CACHE_KEY, JSON.stringify(res));
          } catch {}
        }
      }
    } catch (err: any) {
      if (!silent) setError(err.message || 'Failed to load restaurant dashboard data.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    const currentUser = getCachedAuthUser<AdminUser>();
    if (!isStaffRole(currentUser?.role)) {
      try {
        const cached = sessionStorage.getItem(OVERVIEW_CACHE_KEY);
        if (cached) {
          setData(JSON.parse(cached));
          setIsLoading(false);
          fetchOverview(true);
          return;
        }
      } catch {}
    }
    fetchOverview();
  }, []);

  // 30s visibility-aware Auto-Refresh polling effect for Shift Management
  useEffect(() => {
    if (!isLiveMode) return;
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchOverview(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [isLiveMode]);

  if (isLoading) {
    return <LoadingState message={isStaff ? 'Loading live kitchen & floor operations...' : 'Aggregating live restaurant analytics...'} />;
  }

  if (isStaff && staffData) {
    return (
      <div className="space-y-6">
        {/* Staff Welcome Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-charcoal-card via-espresso-light/60 to-charcoal-card border border-gold/30 shadow-2xl">
          <div>
            <div className="inline-flex items-center space-x-2 text-gold text-xs font-semibold uppercase tracking-widest mb-1">
              <Sparkles className="w-4 h-4" />
              <span>Hestiia Staff Operations Console</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-warmwhite tracking-wide">
              Namaste, {userName}
            </h1>
            <p className="text-xs text-beige mt-1">
              Live kitchen queue and dining floor table reservations for your active shift.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsLiveMode((prev) => !prev)}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer ${
                isLiveMode
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                  : 'bg-charcoal border-charcoal-border text-beige-muted'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 ${isLiveMode ? 'text-emerald-400 animate-pulse' : 'text-beige-muted'}`} />
              <span>{isLiveMode ? 'Live Shift Sync (30s)' : 'Live Sync Paused'}</span>
            </button>

            <Link
              href="/admin/orders"
              className="px-4 py-2.5 rounded-xl bg-gold hover:bg-gold-dark text-charcoal-950 font-bold text-xs uppercase tracking-wider shadow-gold-sm flex items-center space-x-1.5 transition-all"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Open Kitchen Orders</span>
            </Link>

            <Link
              href="/admin/bookings"
              className="px-4 py-2.5 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold/40 text-warmwhite text-xs font-semibold flex items-center space-x-1.5 transition-all"
            >
              <CalendarCheck className="w-4 h-4 text-gold" />
              <span>Table Bookings</span>
            </Link>
          </div>
        </div>

        {/* Staff KPI Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            href="/admin/orders"
            className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/40 transition-all shadow-sm group"
          >
            <div className="flex items-center justify-between text-beige mb-2">
              <span className="text-xs font-medium">Active Kitchen Orders</span>
              <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-gold">
                <Flame className="w-4 h-4" />
              </div>
            </div>
            <div className="font-serif text-3xl font-bold text-warmwhite">{staffData.liveOrders.length}</div>
            <div className="text-[11px] text-gold mt-1 flex items-center space-x-1">
              <span>Manage preparation &amp; dispatch</span>
              <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            href="/admin/bookings"
            className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/40 transition-all shadow-sm group"
          >
            <div className="flex items-center justify-between text-beige mb-2">
              <span className="text-xs font-medium">Recent Table Inquiries</span>
              <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-gold">
                <CalendarCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="font-serif text-3xl font-bold text-warmwhite">{staffData.bookings.length}</div>
            <div className="text-[11px] text-gold mt-1 flex items-center space-x-1">
              <span>Allocate tables &amp; confirm guests</span>
              <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </div>

        {/* Live Kitchen Orders & Table Reservations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 sm:p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif text-base font-semibold text-warmwhite flex items-center space-x-2">
                <Flame className="w-4 h-4 text-gold" />
                <span>Live Kitchen Queue</span>
              </h3>
              <Link href="/admin/orders" className="text-xs text-gold hover:underline">
                View All Orders &rarr;
              </Link>
            </div>
            {staffData.liveOrders.length === 0 ? (
              <p className="text-xs text-beige-muted py-6 text-center">No active orders in the kitchen right now.</p>
            ) : (
              <div className="space-y-3">
                {staffData.liveOrders.slice(0, 6).map((order) => (
                  <Link
                    key={order.id}
                    href={`/admin/orders/${order.id}`}
                    className="block p-3.5 rounded-2xl bg-charcoal border border-charcoal-border hover:border-gold/40 transition-all"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-serif font-bold text-gold">#{order.orderNumber}</span>
                      <StatusBadge status={order.orderStatus} type="order" />
                    </div>
                    <div className="flex items-center justify-between text-xs text-beige">
                      <span>{order.customerName} ({order.fulfillmentType})</span>
                      <span className="font-semibold text-warmwhite">₹{order.grandTotal}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 sm:p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif text-base font-semibold text-warmwhite flex items-center space-x-2">
                <CalendarCheck className="w-4 h-4 text-gold" />
                <span>Dining Floor Reservations</span>
              </h3>
              <Link href="/admin/bookings" className="text-xs text-gold hover:underline">
                Manage Bookings &rarr;
              </Link>
            </div>
            {staffData.bookings.length === 0 ? (
              <p className="text-xs text-beige-muted py-6 text-center">No recent table reservation inquiries.</p>
            ) : (
              <div className="space-y-3">
                {staffData.bookings.slice(0, 6).map((booking) => (
                  <Link
                    key={booking.id}
                    href="/admin/bookings"
                    className="block p-3.5 rounded-2xl bg-charcoal border border-charcoal-border hover:border-gold/40 transition-all"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-warmwhite">{booking.customerName}</span>
                      <StatusBadge status={booking.status} type="booking" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-beige">
                      <span>{booking.date} • {booking.time} • {booking.guests}</span>
                      {booking.allocatedTable && <span className="text-emerald-400">{booking.allocatedTable}</span>}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 text-center bg-charcoal-card border border-rose-600/30 rounded-2xl">
        <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
        <h3 className="font-serif text-lg text-warmwhite font-semibold">Unable to load dashboard metrics</h3>
        <p className="text-xs text-beige max-w-md mx-auto my-2">{error}</p>
        <button
          onClick={() => fetchOverview()}
          className="mt-3 px-4 py-2 bg-gold text-charcoal-950 rounded-xl text-xs font-bold uppercase tracking-wider"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const { metrics, salesTrend, statusDistribution, popularItems, recentOrders, recentBookings, recentParties } = data;

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-charcoal-card via-espresso-light/60 to-charcoal-card border border-gold/30 shadow-2xl">
        <div>
          <div className="inline-flex items-center space-x-2 text-gold text-[11px] font-semibold tracking-wider uppercase mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Operational Console — PAC Road, Shyam Nagar</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-warmwhite">
            Hestiia Restaurant Management
          </h1>
          <p className="text-xs text-beige mt-1">
            Real-time control over kitchen orders, dining inquiries, online billing and digital menu.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 flex-wrap">
          {/* Live Shift Mode Toggle */}
          <button
            onClick={() => setIsLiveMode((prev) => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all border cursor-pointer ${
              isLiveMode
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-charcoal border-charcoal-border text-beige-muted hover:text-warmwhite'
            }`}
            title="Toggle automatic 30s polling for live restaurant operations"
          >
            <Radio className={`w-3.5 h-3.5 ${isLiveMode ? 'animate-pulse text-emerald-400' : ''}`} />
            <span>{isLiveMode ? 'Live Shift Active' : 'Live Sync Paused'}</span>
          </button>

          <Link
            href="/admin/reports"
            className="px-3.5 py-2.5 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold/50 text-warmwhite text-xs font-semibold flex items-center space-x-1.5 transition-all"
          >
            <BarChart3 className="w-4 h-4 text-gold" />
            <span>BI Analytics</span>
          </Link>

          <Link
            href="/admin/menu"
            className="px-4 py-2.5 rounded-xl bg-gold hover:bg-gold-dark text-charcoal-950 font-bold text-xs uppercase tracking-wider shadow-gold-sm flex items-center space-x-1.5 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Manage Dishes</span>
          </Link>
          <Link
            href="/admin/orders?orderStatus=pending"
            className="px-4 py-2.5 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold text-warmwhite text-xs font-semibold flex items-center space-x-1.5 transition-all"
          >
            <Clock className="w-4 h-4 text-amber-400" />
            <span>Pending Orders ({metrics.pendingOrdersCount})</span>
          </Link>
        </div>
      </div>

      {/* Operational Attention Strip (Unavailable dishes, Bookings, Parties) */}
      {(metrics.unavailableDishesCount > 0 || metrics.pendingBookingsCount > 0 || metrics.pendingPartiesCount > 0) && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-charcoal-card border border-amber-500/30 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center space-x-2 text-xs text-amber-300 font-medium">
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>Operational Items Requiring Attention:</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {metrics.unavailableDishesCount > 0 && (
              <Link
                href="/admin/menu"
                className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition-colors"
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>{metrics.unavailableDishesCount} Dish(es) 86&apos;d / Unavailable</span>
              </Link>
            )}

            {metrics.pendingBookingsCount > 0 && (
              <Link
                href="/admin/bookings"
                className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-semibold hover:bg-blue-500/25 transition-colors"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>{metrics.pendingBookingsCount} Table Reservation(s) Awaiting Review</span>
              </Link>
            )}

            {metrics.pendingPartiesCount > 0 && (
              <Link
                href="/admin/party-inquiries"
                className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-semibold hover:bg-purple-500/25 transition-colors"
              >
                <PartyPopper className="w-3.5 h-3.5" />
                <span>{metrics.pendingPartiesCount} Party Event Inquiry Pending</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* 8 Primary Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Card 1: Today's Orders */}
        <div className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/30 transition-all shadow-sm">
          <div className="flex items-center justify-between text-beige-muted mb-2">
            <span className="text-xs font-medium text-beige">Today's Orders</span>
            <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-gold">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-warmwhite">
            {metrics.todayOrdersCount}
          </div>
          <div className="text-[11px] text-beige-muted mt-1">Orders placed today</div>
        </div>

        {/* Card 2: Pending Orders */}
        <Link
          href="/admin/orders?orderStatus=pending"
          className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-amber-600/30 hover:border-amber-500/60 transition-all shadow-sm group"
        >
          <div className="flex items-center justify-between text-amber-400 mb-2">
            <span className="text-xs font-medium text-amber-300">Pending Review</span>
            <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-600/30 text-amber-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-amber-300">
            {metrics.pendingOrdersCount}
          </div>
          <div className="text-[11px] text-amber-400/80 mt-1 flex items-center space-x-1">
            <span>Awaiting kitchen accept</span>
            <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        {/* Card 3: Active Orders */}
        <div className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/30 transition-all shadow-sm">
          <div className="flex items-center justify-between text-beige-muted mb-2">
            <span className="text-xs font-medium text-beige">Active Kitchen</span>
            <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-purple-400">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-purple-300">
            {metrics.activeOrdersCount}
          </div>
          <div className="text-[11px] text-beige-muted mt-1">Preparing or out for delivery</div>
        </div>

        {/* Card 4: Verified Revenue */}
        <div className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-emerald-600/30 hover:border-emerald-500/60 transition-all shadow-sm">
          <div className="flex items-center justify-between text-emerald-400 mb-2">
            <span className="text-xs font-medium text-emerald-300">Today's Revenue</span>
            <div className="p-2 rounded-xl bg-emerald-950/40 border border-emerald-600/30 text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-emerald-300">
            ₹{metrics.todayRevenue.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-emerald-400/80 mt-1">Verified payments only</div>
        </div>

        {/* Card 5: Total Customers */}
        <Link
          href="/admin/customers"
          className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/30 transition-all shadow-sm"
        >
          <div className="flex items-center justify-between text-beige-muted mb-2">
            <span className="text-xs font-medium text-beige">Customers</span>
            <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-gold">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-warmwhite">
            {metrics.totalCustomers}
          </div>
          <div className="text-[11px] text-beige-muted mt-1">Unique dining patrons</div>
        </Link>

        {/* Card 6: Completed Orders */}
        <div className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/30 transition-all shadow-sm">
          <div className="flex items-center justify-between text-beige-muted mb-2">
            <span className="text-xs font-medium text-beige">Completed Orders</span>
            <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-warmwhite">
            {metrics.completedOrdersCount}
          </div>
          <div className="text-[11px] text-beige-muted mt-1">Delivered or served</div>
        </div>

        {/* Card 7: Pending Table Bookings */}
        <Link
          href="/admin/bookings"
          className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/30 transition-all shadow-sm group"
        >
          <div className="flex items-center justify-between text-beige-muted mb-2">
            <span className="text-xs font-medium text-beige">Table Inquiries</span>
            <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-gold">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-warmwhite">
            {metrics.pendingBookingsCount}
          </div>
          <div className="text-[11px] text-gold mt-1 flex items-center space-x-1">
            <span>Pending confirmation</span>
            <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        {/* Card 8: Pending Party Inquiries */}
        <Link
          href="/admin/party-inquiries"
          className="p-4 sm:p-5 rounded-2xl bg-charcoal-card border border-charcoal-border hover:border-gold/30 transition-all shadow-sm group"
        >
          <div className="flex items-center justify-between text-beige-muted mb-2">
            <span className="text-xs font-medium text-beige">Party & Banquets</span>
            <div className="p-2 rounded-xl bg-charcoal border border-charcoal-border text-gold">
              <PartyPopper className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-bold text-warmwhite">
            {metrics.pendingPartiesCount}
          </div>
          <div className="text-[11px] text-gold mt-1 flex items-center space-x-1">
            <span>Pending coordinator</span>
            <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>
      </div>

      {/* Unavailable Dishes Alert Banner if any dish is 86'd */}
      {metrics.unavailableDishesCount > 0 && (
        <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-600/40 text-amber-200 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <span>
              <strong>{metrics.unavailableDishesCount} dish(es)</strong> are currently marked as unavailable / 86'd on the digital menu.
            </span>
          </div>
          <Link
            href="/admin/menu?available=false"
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold border border-amber-500/40 transition-colors"
          >
            Review Dishes
          </Link>
        </div>
      )}

      {/* Visual Charts: Sales Trend & Order Status Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Day Sales Trend Area Chart */}
        <div className="lg:col-span-2 p-5 sm:p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-serif text-lg font-semibold text-warmwhite">7-Day Sales & Volume Trend</h3>
              <p className="text-xs text-beige">Daily verified order revenue (INR)</p>
            </div>
            <Link
              href="/admin/reports"
              className="text-xs text-gold hover:text-gold-light flex items-center space-x-1 font-medium"
            >
              <span>Full Analytics</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="h-64 w-full">
            <SalesTrendChart data={salesTrend} />
          </div>
        </div>

        {/* Order Status Distribution Pie Chart */}
        <div className="p-5 sm:p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md flex flex-col justify-between">
          <div>
            <h3 className="font-serif text-lg font-semibold text-warmwhite">Order Status Mix</h3>
            <p className="text-xs text-beige mb-3">Live distribution across active queue</p>
          </div>

          <div className="h-48 w-full flex items-center justify-center">
            <OrderStatusPieChart data={statusDistribution} />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-charcoal-border/80 text-[11px]">
            {statusDistribution.map((item: any) => (
              <div key={item.name} className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-beige truncate">{item.name}:</span>
                <span className="text-warmwhite font-bold">{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Dual Section: Recent Orders & Popular Dishes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Orders List (2 Cols) */}
        <div className="lg:col-span-2 p-5 sm:p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-serif text-lg font-semibold text-warmwhite">Recent Dining & Delivery Orders</h3>
              <p className="text-xs text-beige">Latest transactions from customer portal</p>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs text-gold hover:text-gold-light flex items-center space-x-1 font-medium"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-charcoal-border text-beige-muted uppercase tracking-wider text-[10px]">
                  <th className="pb-3 font-medium">Order #</th>
                  <th className="pb-3 font-medium">Customer</th>
                  <th className="pb-3 font-medium">Items</th>
                  <th className="pb-3 font-medium">Total</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-border/50">
                {recentOrders.map((order: any) => (
                  <tr key={order.id} className="hover:bg-charcoal/60 transition-colors">
                    <td className="py-3 font-semibold text-warmwhite">
                      <Link href={`/admin/orders/${order.id}`} className="hover:text-gold transition-colors">
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="py-3">
                      <div className="text-warmwhite font-medium">{order.customerName}</div>
                      <div className="text-[10px] text-beige-muted">{order.customerPhone}</div>
                    </td>
                    <td className="py-3 text-beige max-w-[160px] truncate">
                      {order.items.map((i: any) => `${i.name} (x${i.quantity})`).join(', ')}
                    </td>
                    <td className="py-3 font-serif font-bold text-warmwhite">
                      ₹{order.grandTotal}
                    </td>
                    <td className="py-3">
                      <StatusBadge status={order.orderStatus} type="order" />
                    </td>
                    <td className="py-3 text-right">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="px-2.5 py-1 rounded-lg bg-charcoal border border-charcoal-border hover:border-gold/40 text-[11px] text-gold font-medium transition-all"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Popular Dishes Leaderboard (1 Col) */}
        <div className="p-5 sm:p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-serif text-lg font-semibold text-warmwhite">Top Selling Delicacies</h3>
                <p className="text-xs text-beige">Ranked by volume ordered</p>
              </div>
              <Link href="/admin/menu" className="text-xs text-gold hover:text-gold-light font-medium">
                Menu
              </Link>
            </div>

            <div className="space-y-3">
              {popularItems.map((item: any, idx: number) => (
                <div
                  key={idx}
                  className="flex items-center space-x-3 p-2.5 rounded-2xl bg-charcoal/60 border border-charcoal-border hover:border-gold/20 transition-all"
                >
                  <span className="w-6 h-6 rounded-full bg-charcoal border border-charcoal-border text-gold font-bold text-xs flex items-center justify-center flex-shrink-0">
                    {idx + 1}
                  </span>
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-charcoal flex-shrink-0 border border-charcoal-border flex items-center justify-center">
                    {item.image ? (
                      <img
                        src={
                          item.image.startsWith('http') || item.image.startsWith('data:')
                            ? item.image
                            : `${(process.env.NEXT_PUBLIC_API_URL || 'https://api.hestiiarestaurant.com').replace(/\/api\/v1\/?$/, '')}${item.image.startsWith('/') ? '' : '/'}${item.image}`
                        }
                        alt={item.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                          if (fallback) fallback.style.display = 'flex';
                        }}
                      />
                    ) : null}
                    <span className={`${item.image ? 'hidden' : 'flex'} items-center justify-center w-full h-full`}>
                      <UtensilsCrossed className="w-4 h-4 text-gold/60" />
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-warmwhite truncate">{item.name}</div>
                    <div className="text-[10px] text-beige-muted">{item.category}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-gold">{item.quantity} sold</div>
                    <div className="text-[10px] text-beige-muted">₹{item.revenue}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-charcoal-border/80">
            <Link
              href="/admin/reports"
              className="w-full py-2 px-3 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold/30 text-beige hover:text-warmwhite text-xs font-medium flex items-center justify-center space-x-1 transition-all"
            >
              <span>Download Sales Spreadsheets</span>
              <ExternalLink className="w-3.5 h-3.5 text-gold" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
