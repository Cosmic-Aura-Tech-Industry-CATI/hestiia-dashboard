'use client';

import React, { useState, useEffect } from 'react';
import { Save, DollarSign, Clock, Store, HardDrive, Cloud, Lock, Receipt, CalendarOff, Calculator } from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { getCachedAuthUser, isStaffRole } from '../services/apiClient';
import { AdminUser, RestaurantSettings as ISettings, UploadStorageStats, BillQuoteBreakdown } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { useToast } from '../components/common/ToastContext';

export const RestaurantSettings: React.FC = () => {
  const currentUser = getCachedAuthUser<AdminUser>();
  const isStaff = isStaffRole(currentUser?.role);

  const [settings, setSettings] = useState<ISettings | null>(null);
  const [storageStats, setStorageStats] = useState<UploadStorageStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingToggle, setIsSyncingToggle] = useState(false);

  // Embedded Bill Quote Simulator
  const [simSubtotal, setSimSubtotal] = useState('500');
  const [simFulfillment, setSimFulfillment] = useState<'delivery' | 'dine-in' | 'pickup'>('delivery');
  const [simQuote, setSimQuote] = useState<BillQuoteBreakdown | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  const { success, error } = useToast();

  const handleRunSimulation = async () => {
    const price = Math.max(1, Number(simSubtotal) || 500);
    setSimLoading(true);
    try {
      const res = await adminApi.calculatePricingQuote({
        items: [{ name: 'Sample Order', price, quantity: 1 }],
        fulfillmentType: simFulfillment,
      });
      setSimQuote(res);
    } catch (err: any) {
      error(err?.message || 'Bill quote simulation failed.');
    } finally {
      setSimLoading(false);
    }
  };

  useEffect(() => {
    if (isStaff) {
      setIsLoading(false);
      return;
    }
    Promise.all([
      adminApi.getSettings(),
      adminApi.getUploadStats().catch(() => null),
    ])
      .then(([settingsRes, statsRes]) => {
        if (settingsRes.success) {
          setSettings({
            ...settingsRes.settings,
            scheduledClosureEnabled: Boolean(settingsRes.settings.scheduledClosureEnabled),
            scheduledClosureDate: settingsRes.settings.scheduledClosureDate || '',
            scheduledClosureReason: settingsRes.settings.scheduledClosureReason || '',
          });
        }
        if (statsRes?.success) setStorageStats(statsRes);
      })
      .catch((err) => error(err.message || 'Failed to load restaurant settings.'))
      .finally(() => setIsLoading(false));
  }, [isStaff]);

  const formatDateInTz = (date: Date, timeZone = settings?.timezone || 'Asia/Kolkata') => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    } catch {
      return new Intl.DateTimeFormat('en-CA').format(date);
    }
  };

  const todayIso = formatDateInTz(new Date());

  const getFutureDateIso = (daysAhead: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return formatDateInTz(d);
  };

  const getDaysUntilClosure = (dateStr?: string) => {
    if (!dateStr) return null;
    const target = new Date(`${dateStr}T00:00:00`);
    const today = new Date(`${todayIso}T00:00:00`);
    if (isNaN(target.getTime())) return null;
    return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  };

  const persistAvailabilityPatch = async (
    patch: Partial<ISettings>,
    toastMessage?: string
  ) => {
    if (!settings) return;
    const prevSettings = settings;
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);

    try {
      setIsSyncingToggle(true);
      const res = await adminApi.updateSettings(optimistic);
      if (res.success) {
        const merged = {
          ...res.settings,
          scheduledClosureEnabled: Boolean(
            res.settings.scheduledClosureEnabled ?? optimistic.scheduledClosureEnabled
          ),
          scheduledClosureDate:
            res.settings.scheduledClosureDate ?? optimistic.scheduledClosureDate ?? '',
          scheduledClosureReason:
            res.settings.scheduledClosureReason ?? optimistic.scheduledClosureReason ?? '',
        };
        setSettings(merged);
        window.dispatchEvent(new CustomEvent('hestiia:settings-updated', { detail: merged }));
        success(toastMessage || 'Availability setting saved.');
      }
    } catch (err: any) {
      setSettings(prevSettings);
      error(err.message || 'Failed to update availability setting.');
    } finally {
      setIsSyncingToggle(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    try {
      setIsSaving(true);
      const res = await adminApi.updateSettings(settings);
      if (res.success) {
        const merged = {
          ...res.settings,
          scheduledClosureEnabled: Boolean(
            res.settings.scheduledClosureEnabled ?? settings.scheduledClosureEnabled
          ),
          scheduledClosureDate:
            res.settings.scheduledClosureDate ?? settings.scheduledClosureDate ?? '',
          scheduledClosureReason:
            res.settings.scheduledClosureReason ?? settings.scheduledClosureReason ?? '',
        };
        setSettings(merged);
        window.dispatchEvent(new CustomEvent('hestiia:settings-updated', { detail: merged }));
        success('Restaurant operational parameters updated.');
      }
    } catch (err: any) {
      error(err.message || 'Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isStaff) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Restaurant Operational Settings"
          subtitle="Manage billing rules, GST tax rates, delivery radius fees, order acceptance switch and business hours"
        />
        <div className="p-8 rounded-3xl bg-charcoal-card border border-charcoal-border text-center space-y-2">
          <Lock className="w-8 h-8 text-gold mx-auto" />
          <h3 className="font-serif text-xl font-bold text-warmwhite">Manager / Admin Access Required</h3>
          <p className="text-xs text-beige max-w-md mx-auto">
            Restaurant operational and tax settings are restricted to Manager and Admin accounts.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading || !settings) {
    return <LoadingState message="Fetching restaurant operational configuration..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Restaurant Operational Settings"
        subtitle="Manage billing rules, GST tax rates, delivery radius fees, order acceptance switch and business hours"
      />

      <form onSubmit={handleSave} className="space-y-6">
        {/* Master Toggles: Live Order Acceptance & Table Booking */}
        <div className="p-6 rounded-3xl bg-charcoal-card border border-gold/40 shadow-xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
              <Store className="w-5 h-5 text-gold" />
              <span>Master Service Availability Controls</span>
            </h2>
            {isSyncingToggle && (
              <span className="text-[11px] font-medium text-gold animate-pulse">
                Saving changes...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-charcoal border border-charcoal-border flex items-center justify-between">
              <div>
                <span className="font-semibold text-warmwhite text-xs block">Online Order Acceptance</span>
                <span className="text-[11px] text-beige">Guests can place digital delivery & pickup orders</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isSyncingToggle}
                  checked={settings.orderAcceptanceEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    persistAvailabilityPatch(
                      { orderAcceptanceEnabled: checked },
                      checked ? 'Online order acceptance enabled.' : 'Online order acceptance paused.'
                    );
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>

            <div className="p-4 rounded-2xl bg-charcoal border border-charcoal-border flex items-center justify-between">
              <div>
                <span className="font-semibold text-warmwhite text-xs block">Table Booking Module</span>
                <span className="text-[11px] text-beige">Patrons can submit reservation inquiries</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isSyncingToggle}
                  checked={settings.tableReservationEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    persistAvailabilityPatch(
                      { tableReservationEnabled: checked },
                      checked ? 'Table booking module enabled.' : 'Table booking module paused.'
                    );
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>
          </div>

          {/* Scheduled Restaurant Closure Date */}
          <div className="p-4 rounded-2xl bg-charcoal border border-charcoal-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start space-x-2.5">
                <CalendarOff className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-warmwhite text-xs block">
                    Scheduled Restaurant Closure Date
                  </span>
                  <span className="text-[11px] text-beige">
                    Set an accurate date to close the restaurant (e.g. today or after 10 days for holiday or maintenance)
                  </span>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  disabled={isSyncingToggle}
                  checked={Boolean(settings.scheduledClosureEnabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const nextDate =
                      checked && !settings.scheduledClosureDate
                        ? todayIso
                        : settings.scheduledClosureDate || '';
                    persistAvailabilityPatch(
                      {
                        scheduledClosureEnabled: checked,
                        scheduledClosureDate: nextDate,
                      },
                      checked
                        ? `Restaurant closure scheduled for ${nextDate}.`
                        : 'Scheduled restaurant closure turned off.'
                    );
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1 border-t border-charcoal-border/60">
              <div>
                <label className="block text-beige mb-1.5 font-medium">
                  Accurate Closure Date
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    min={todayIso}
                    disabled={isSyncingToggle}
                    value={settings.scheduledClosureDate || ''}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      persistAvailabilityPatch(
                        {
                          scheduledClosureDate: nextDate,
                          scheduledClosureEnabled: Boolean(nextDate),
                        },
                        nextDate
                          ? `Restaurant closure scheduled for ${nextDate}.`
                          : 'Scheduled restaurant closure cleared.'
                      );
                    }}
                    className="px-3 py-2 rounded-xl bg-charcoal-950 border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                  />
                  {[
                    { days: 0, label: 'Close Today' },
                    { days: 7, label: '+7 Days' },
                    { days: 10, label: '+10 Days' },
                    { days: 15, label: '+15 Days' },
                    { days: 30, label: '+30 Days' },
                  ].map(({ days, label }) => {
                    const targetDate = getFutureDateIso(days);
                    const isSelected =
                      Boolean(settings.scheduledClosureEnabled) &&
                      settings.scheduledClosureDate === targetDate;
                    return (
                      <button
                        key={days}
                        type="button"
                        disabled={isSyncingToggle}
                        onClick={() =>
                          persistAvailabilityPatch(
                            {
                              scheduledClosureEnabled: true,
                              scheduledClosureDate: targetDate,
                            },
                            days === 0
                              ? `Restaurant closed for today (${targetDate}).`
                              : `Restaurant closure scheduled for ${targetDate}.`
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                          isSelected
                            ? days === 0
                              ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                              : 'bg-amber-500/20 border-amber-400 text-amber-300'
                            : 'bg-charcoal-card border-charcoal-border text-beige hover:border-gold/50 hover:text-warmwhite'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                  {(settings.scheduledClosureDate || settings.scheduledClosureEnabled) && (
                    <button
                      type="button"
                      disabled={isSyncingToggle}
                      onClick={() =>
                        persistAvailabilityPatch(
                          {
                            scheduledClosureEnabled: false,
                            scheduledClosureDate: '',
                            scheduledClosureReason: '',
                          },
                          'Scheduled restaurant closure cleared.'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-charcoal-border text-[11px] text-beige-muted hover:text-rose-400 hover:border-rose-400/50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {settings.scheduledClosureEnabled && settings.scheduledClosureDate && (() => {
                  const diff = getDaysUntilClosure(settings.scheduledClosureDate);
                  if (diff === null) return null;
                  if (diff > 0) {
                    return (
                      <span className="text-[11px] text-amber-300 mt-1.5 block font-medium">
                        Scheduled to close in {diff} day{diff === 1 ? '' : 's'} ({settings.scheduledClosureDate})
                      </span>
                    );
                  }
                  if (diff === 0) {
                    return (
                      <span className="text-[11px] text-rose-400 mt-1.5 block font-medium">
                        Closure date is today ({settings.scheduledClosureDate})
                      </span>
                    );
                  }
                  return (
                    <span className="text-[11px] text-rose-400 mt-1.5 block font-medium">
                      Closure date passed ({settings.scheduledClosureDate})
                    </span>
                  );
                })()}
              </div>

              <div>
                <label className="block text-beige mb-1.5 font-medium">
                  Closure Reason / Guest Notice (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Closed for annual maintenance / festival holiday"
                  value={settings.scheduledClosureReason || ''}
                  onChange={(e) =>
                    setSettings({ ...settings, scheduledClosureReason: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-charcoal-950 border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Unified Pricing, Taxes & Delivery Charges (Single Source of Truth) */}
        <div id="pricing" className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
                <DollarSign className="w-5 h-5 text-gold" />
                <span>Pricing, Taxes &amp; Delivery Charges</span>
              </h2>
              <p className="text-[11px] text-beige-muted mt-0.5">
                Single source of truth for checkout quotes, live orders, packaging fees, and distance-based delivery rules.
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-gold/10 text-gold border border-gold/25">
              CGST {((Number(settings.taxRatePercent) || 0) / 2).toFixed(2)}% + SGST {((Number(settings.taxRatePercent) || 0) / 2).toFixed(2)}%
            </span>
          </div>

          {/* Group 1: Taxes & Packaging */}
          <div className="space-y-3">
            <h3 className="text-[11px] uppercase tracking-wider text-gold font-semibold">
              1. Taxes &amp; Packaging
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-beige mb-1 font-medium">GST Tax Rate (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={settings.taxRatePercent}
                  onChange={(e) => setSettings({ ...settings, taxRatePercent: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">Auto-splits into CGST &amp; SGST</span>
              </div>

              <div>
                <label className="block text-beige mb-1 font-medium">Packaging Charge (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={settings.packagingCharge ?? 25}
                  onChange={(e) => setSettings({ ...settings, packagingCharge: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">Applied to Delivery &amp; Pickup quotes</span>
              </div>

              <div>
                <label className="block text-beige mb-1 font-medium">Dine-In Service Charge (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={settings.serviceChargePercent ?? 0}
                  onChange={(e) => setSettings({ ...settings, serviceChargePercent: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">Optional (0% = disabled)</span>
              </div>
            </div>
          </div>

          {/* Group 2: Distance-Based Delivery */}
          <div className="space-y-3 pt-4 border-t border-charcoal-border/60">
            <h3 className="text-[11px] uppercase tracking-wider text-gold font-semibold">
              2. Distance-Based Delivery Rules (GPS Verified)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-beige mb-1 font-medium">Free Delivery Radius (km)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={settings.freeDeliveryRadiusKm ?? 2}
                  onChange={(e) => setSettings({ ...settings, freeDeliveryRadiusKm: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">₹0 delivery within this distance</span>
              </div>

              <div>
                <label className="block text-beige mb-1 font-medium">Per Extra KM Charge (₹/km)</label>
                <input
                  type="number"
                  min="0"
                  value={settings.extraKmDeliveryCharge ?? 10}
                  onChange={(e) => setSettings({ ...settings, extraKmDeliveryCharge: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">Charged beyond free radius</span>
              </div>

              <div>
                <label className="block text-beige mb-1 font-medium">Road Distance Multiplier</label>
                <input
                  type="number"
                  step="0.05"
                  min="1"
                  value={settings.roadDistanceMultiplier ?? 1.25}
                  onChange={(e) => setSettings({ ...settings, roadDistanceMultiplier: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">City road factor (default 1.25×)</span>
              </div>
            </div>
          </div>

          {/* Group 3: Fallback & Order Thresholds */}
          <div className="space-y-3 pt-4 border-t border-charcoal-border/60">
            <h3 className="text-[11px] uppercase tracking-wider text-gold font-semibold">
              3. Fallback Fee &amp; Order Minimum
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-beige mb-1 font-medium">Default Delivery Fee (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={settings.deliveryFee}
                  onChange={(e) => setSettings({ ...settings, deliveryFee: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">Used only when customer doesn&apos;t share GPS location</span>
              </div>

              <div>
                <label className="block text-beige mb-1 font-medium">Minimum Order for Delivery (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={settings.minOrderValue}
                  onChange={(e) => setSettings({ ...settings, minOrderValue: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono"
                />
                <span className="text-[10px] text-beige-muted mt-1 block">Cart threshold required to checkout</span>
              </div>
            </div>
          </div>

          {/* Embedded Live Bill Quote Simulator */}
          <div className="pt-4 border-t border-charcoal-border/60 space-y-3">
            <div className="flex items-center space-x-2 text-xs font-semibold text-warmwhite">
              <Calculator className="w-4 h-4 text-gold" />
              <span>Live Bill Quote Simulator (Uses Saved Settings)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="number"
                min="1"
                value={simSubtotal}
                onChange={(e) => setSimSubtotal(e.target.value)}
                placeholder="Order subtotal (₹)"
                className="px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite font-mono focus:border-gold focus:outline-none"
              />
              <select
                value={simFulfillment}
                onChange={(e) => setSimFulfillment(e.target.value as 'delivery' | 'dine-in' | 'pickup')}
                className="px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none"
              >
                <option value="delivery">Home Delivery</option>
                <option value="pickup">Takeaway Pickup</option>
                <option value="dine-in">Dine-In</option>
              </select>
              <button
                type="button"
                onClick={handleRunSimulation}
                disabled={simLoading}
                className="px-4 py-2 rounded-xl bg-gold hover:bg-gold-light text-charcoal font-semibold transition-colors disabled:opacity-50"
              >
                {simLoading ? 'Calculating...' : 'Calculate Sample Quote'}
              </button>
            </div>
            {simQuote && (
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-[11px] bg-charcoal/60 border border-charcoal-border/60 rounded-2xl p-3">
                <div>
                  <span className="text-beige-muted block">Subtotal</span>
                  <span className="font-bold text-warmwhite font-mono">₹{simQuote.subtotal}</span>
                </div>
                <div>
                  <span className="text-beige-muted block">Packaging</span>
                  <span className="font-bold text-warmwhite font-mono">₹{simQuote.packagingCharge}</span>
                </div>
                <div>
                  <span className="text-beige-muted block">Delivery</span>
                  <span className="font-bold text-warmwhite font-mono">₹{simQuote.deliveryFee}</span>
                </div>
                <div>
                  <span className="text-beige-muted block">CGST</span>
                  <span className="font-bold text-warmwhite font-mono">₹{simQuote.cgst}</span>
                </div>
                <div>
                  <span className="text-beige-muted block">SGST</span>
                  <span className="font-bold text-warmwhite font-mono">₹{simQuote.sgst}</span>
                </div>
                <div>
                  <span className="text-gold block">Grand Total</span>
                  <span className="font-bold text-gold font-mono">₹{simQuote.grandTotal}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Operating Identity & Timezone */}
        <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md space-y-4">
          <h2 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
            <Clock className="w-5 h-5 text-gold" />
            <span>Timezone, Currency & Business Information</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-beige mb-1 font-medium">Restaurant Legal Name</label>
              <input
                type="text"
                value={settings.restaurantName}
                onChange={(e) => setSettings({ ...settings, restaurantName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-beige mb-1 font-medium">Operational Timezone</label>
              <input
                type="text"
                disabled
                value={settings.timezone}
                className="w-full px-3 py-2 rounded-xl bg-charcoal/50 border border-charcoal-border text-beige-muted font-mono"
              />
              <span className="text-[10px] text-beige-muted mt-1 block">Asia/Kolkata (IST +05:30)</span>
            </div>

            <div>
              <label className="block text-beige mb-1 font-medium">Operating Currency</label>
              <input
                type="text"
                disabled
                value={`${settings.currency} (${settings.currencySymbol})`}
                className="w-full px-3 py-2 rounded-xl bg-charcoal/50 border border-charcoal-border text-beige-muted font-mono"
              />
              <span className="text-[10px] text-beige-muted mt-1 block">Indian Rupee (INR ₹)</span>
            </div>
          </div>
        </div>

        {/* Billing & Statutory Identity */}
        <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md space-y-4">
          <h2 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
            <Receipt className="w-5 h-5 text-gold" />
            <span>Billing &amp; Statutory Identity</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-beige mb-1 font-medium">Invoice Number Prefix</label>
              <input
                type="text"
                placeholder="e.g. HST-INV"
                value={settings.invoicePrefix || ''}
                onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono uppercase"
              />
              <span className="text-[10px] text-beige-muted mt-1 block">Prefix used on generated tax invoices</span>
            </div>

            <div>
              <label className="block text-beige mb-1 font-medium">GSTIN (Optional)</label>
              <input
                type="text"
                placeholder="e.g. 09AABCU9603R1ZM"
                value={settings.gstin || ''}
                onChange={(e) => setSettings({ ...settings, gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none font-mono uppercase"
              />
              <span className="text-[10px] text-beige-muted mt-1 block">15-character Goods &amp; Services Tax ID</span>
            </div>
          </div>
        </div>

        {/* Media & Upload Storage Health */}
        {storageStats && (
          <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md space-y-4">
            <h2 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
              {storageStats.isCloudinaryConfigured ? (
                <Cloud className="w-5 h-5 text-sky-400" />
              ) : (
                <HardDrive className="w-5 h-5 text-gold" />
              )}
              <span>Media Upload &amp; Storage Health</span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-charcoal border border-charcoal-border">
                <span className="text-[10px] text-beige-muted uppercase tracking-wider block">Storage Provider</span>
                <span className="font-semibold text-warmwhite capitalize mt-1 block">
                  {storageStats.isCloudinaryConfigured ? 'Cloudinary CDN' : 'Local Disk'}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-charcoal border border-charcoal-border">
                <span className="text-[10px] text-beige-muted uppercase tracking-wider block">Local Files</span>
                <span className="font-mono font-bold text-gold mt-1 block">{storageStats.localFileCount}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-charcoal border border-charcoal-border">
                <span className="text-[10px] text-beige-muted uppercase tracking-wider block">Local Disk Used</span>
                <span className="font-mono font-bold text-warmwhite mt-1 block">
                  {storageStats.localTotalMegabytes} MB
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-charcoal border border-charcoal-border">
                <span className="text-[10px] text-beige-muted uppercase tracking-wider block">Max Upload Limit</span>
                <span className="font-mono font-bold text-emerald-300 mt-1 block">
                  {storageStats.maxFileSizeMB} MB
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Submit */}
        <div className="flex items-center justify-end space-x-3 pt-3">
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-2.5 rounded-xl bg-gold hover:bg-gold-dark text-charcoal-950 font-bold uppercase tracking-wider text-xs shadow-gold-sm flex items-center space-x-2 transition-all"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Saving Changes...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
