'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Crown,
  Search,
  Users,
  Sparkles,
  TrendingUp,
  Gift,
  PlusCircle,
  X,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { AUTH_STORAGE_KEYS, isStaffRole } from '../services/apiClient';
import { LoyaltyStats, LoyaltyProfileResponse, LoyaltyTier } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { useToast } from '../components/common/ToastContext';

const TIER_STYLES: Record<LoyaltyTier, { label: string; cls: string }> = {
  bronze: { label: 'Bronze', cls: 'bg-amber-950/40 text-amber-300 border-amber-700/40' },
  silver: { label: 'Silver', cls: 'bg-slate-800/80 text-slate-200 border-slate-500/50' },
  gold: { label: 'Gold', cls: 'bg-yellow-950/50 text-yellow-300 border-yellow-500/50' },
  platinum: { label: 'Platinum', cls: 'bg-purple-950/50 text-purple-200 border-purple-500/50' },
};

export const LoyaltyManagement: React.FC = () => {
  const { toast } = useToast();

  const [stats, setStats] = useState<LoyaltyStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [isStaff, setIsStaff] = useState(true);

  // Customer Lookup
  const [searchInput, setSearchInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [profile, setProfile] = useState<LoyaltyProfileResponse | null>(null);

  // Manual Adjustment Modal (SUPERADMIN / MANAGER only)
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustCustomerName, setAdjustCustomerName] = useState('');
  const [adjustPhone, setAdjustPhone] = useState('');
  const [adjustPoints, setAdjustPoints] = useState<string>('100');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSaving, setAdjustSaving] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEYS.USER);
      if (raw) {
        const parsed = JSON.parse(raw);
        setIsStaff(isStaffRole(parsed?.role));
      }
    } catch {
      setIsStaff(true);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const res = await adminApi.getLoyaltyStats();
      setStats(res.stats || null);
    } catch (err: any) {
      toast(err?.message || 'Could not load loyalty statistics.', 'error', 'Load failed');
    } finally {
      setLoadingStats(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const lookupCustomer = async (phoneOrId: string) => {
    const clean = phoneOrId.trim();
    if (!clean) return;
    setLookupLoading(true);
    try {
      let res: LoyaltyProfileResponse | null = null;
      let matchedCustomerName = '';

      const isPhoneLike = /^[\d+\-\s()]{7,}$/.test(clean);
      try {
        res = await adminApi.getCustomerLoyaltyProfile(clean);
      } catch (primaryErr: any) {
        if (!isPhoneLike && !isStaff) {
          const custRes = await adminApi.getCustomers({ search: clean, limit: 1 }).catch(() => null);
          const matched = custRes?.customers?.[0];
          if (matched?.phone) {
            matchedCustomerName = matched.name || '';
            res = await adminApi.getCustomerLoyaltyProfile(matched.phone);
          } else {
            throw primaryErr;
          }
        } else {
          throw primaryErr;
        }
      }

      if (res && res.account) {
        if ((!res.account.customerName || res.account.customerName === 'Valued Guest') && !matchedCustomerName && !isStaff) {
          const custRes = await adminApi.getCustomers({ search: res.account.phone, limit: 1 }).catch(() => null);
          const matched = custRes?.customers?.[0];
          if (matched?.name) matchedCustomerName = matched.name;
        }
        if (matchedCustomerName && (!res.account.customerName || res.account.customerName === 'Valued Guest')) {
          res = {
            ...res,
            account: { ...res.account, customerName: matchedCustomerName },
          };
        }
        setProfile(res);
        setAdjustPhone(res.account.phone || clean);
        setAdjustCustomerName(
          res.account.customerName && res.account.customerName !== 'Valued Guest'
            ? res.account.customerName
            : ''
        );
      }
    } catch (err: any) {
      toast(err?.message || 'Customer loyalty profile not found.', 'error', 'Lookup failed');
      setProfile(null);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookupCustomer(searchInput);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pts = Number(adjustPoints);
    if (!adjustPhone.trim() || !pts || isNaN(pts) || !adjustReason.trim()) {
      toast('Phone, non-zero points, and reason are required.', 'error', 'Invalid input');
      return;
    }

    setAdjustSaving(true);
    try {
      const res = await adminApi.adjustLoyaltyPoints({
        phone: adjustPhone.trim(),
        points: pts,
        reason: adjustReason.trim(),
        customerName: adjustCustomerName.trim() || undefined,
      });
      toast(
        `Balance updated to ${res.newBalance} pts (${res.tier.toUpperCase()}).`,
        'success',
        'Points Adjusted'
      );
      setAdjustOpen(false);
      setAdjustReason('');
      await fetchStats();
      if (profile?.account?.phone === res.phone) {
        await lookupCustomer(res.phone);
      }
    } catch (err: any) {
      toast(err?.message || 'Could not adjust loyalty points.', 'error', 'Adjustment failed');
    } finally {
      setAdjustSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="Hestiia Loyalty Club &amp; CRM"
        subtitle="Track diner tiers, points issued vs redeemed, member ledgers, and manual bonus adjustments."
        action={
          !isStaff ? (
            <button
              onClick={() => {
                setAdjustPhone(profile?.account?.phone || '');
                setAdjustCustomerName(
                  profile?.account?.customerName && profile.account.customerName !== 'Valued Guest'
                    ? profile.account.customerName
                    : ''
                );
                setAdjustOpen(true);
              }}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-gold hover:bg-gold-light text-charcoal font-semibold text-sm rounded-xl transition-colors shadow-lg shadow-gold/10"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Adjust Points</span>
            </button>
          ) : undefined
        }
      />

      {/* Stats Strip */}
      {loadingStats ? (
        <LoadingState message="Loading loyalty analytics..." />
      ) : stats ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
              <div className="flex items-center justify-between text-xs text-beige-muted">
                <span>Enrolled Members</span>
                <Users className="w-4 h-4 text-gold" />
              </div>
              <div className="font-serif text-3xl font-bold text-warmwhite mt-2">
                {stats.totalEnrolled.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
              <div className="flex items-center justify-between text-xs text-beige-muted">
                <span>Total Points Issued</span>
                <Sparkles className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="font-serif text-3xl font-bold text-emerald-300 mt-2">
                {stats.totalPointsIssued.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
              <div className="flex items-center justify-between text-xs text-beige-muted">
                <span>Total Points Redeemed</span>
                <Gift className="w-4 h-4 text-gold" />
              </div>
              <div className="font-serif text-3xl font-bold text-gold mt-2">
                {stats.totalPointsRedeemed.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
              <div className="flex items-center justify-between text-xs text-beige-muted mb-2">
                <span>Tier Breakdown</span>
                <TrendingUp className="w-4 h-4 text-gold" />
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {(['bronze', 'silver', 'gold', 'platinum'] as LoyaltyTier[]).map((t) => (
                  <div key={t} className="flex items-center justify-between px-2 py-1 rounded-lg bg-charcoal">
                    <span className="capitalize text-beige-muted">{t}</span>
                    <span className="font-semibold text-warmwhite">{stats.tierBreakdown[t] || 0}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top 5 Members */}
          {stats.topLoyalMembers && stats.topLoyalMembers.length > 0 && (
            <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-5">
              <h3 className="font-serif text-lg font-semibold text-warmwhite mb-3 flex items-center gap-2">
                <Crown className="w-4 h-4 text-gold" />
                <span>Top Loyal Diners</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                {stats.topLoyalMembers.map((member, idx) => {
                  const tStyle = TIER_STYLES[member.tier] || TIER_STYLES.bronze;
                  const memberKey =
                    member.id ||
                    member._id ||
                    (member.phone ? `${member.phone}-${idx}` : `top-member-${idx}`);
                  const lookupTarget = member.phone || member.id || member._id || '';
                  return (
                    <button
                      key={memberKey}
                      onClick={() => {
                        if (lookupTarget) {
                          setSearchInput(lookupTarget);
                          lookupCustomer(lookupTarget);
                        }
                      }}
                      className="text-left p-3.5 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold/50 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-warmwhite truncate">
                          {member.customerName || member.phone || 'Loyal Guest'}
                        </span>
                        <span className={`px-2 py-0.5 text-[10px] rounded-full border ${tStyle.cls}`}>
                          {tStyle.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-beige-muted">{member.phone || '—'}</div>
                      <div className="text-xs text-gold font-semibold">
                        {(member.currentPoints ?? 0).toLocaleString('en-IN')} pts available
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Customer Lookup */}
      <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg font-semibold text-warmwhite">Customer Loyalty Lookup</h3>
            <p className="text-xs text-beige-muted">
              Search by customer name, phone number, or ID to inspect balance, tier perks, and point transactions.
            </p>
          </div>
          <form onSubmit={handleLookupSubmit} className="flex gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-beige-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Enter name or phone number..."
                className="w-full pl-9 pr-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
              />
            </div>
            <button
              type="submit"
              disabled={lookupLoading}
              className="px-4 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-sm rounded-xl disabled:opacity-50"
            >
              {lookupLoading ? 'Searching...' : 'Lookup'}
            </button>
          </form>
        </div>

        {profile && (
          <div className="space-y-4 pt-3 border-t border-charcoal-border">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-charcoal border border-charcoal-border">
                <span className="text-[11px] text-beige-muted">Member</span>
                <div className="text-sm font-semibold text-warmwhite mt-1">
                  {profile.account.customerName || profile.account.phone}
                </div>
                <div className="text-xs text-beige-muted">{profile.account.phone}</div>
              </div>

              <div className="p-4 rounded-xl bg-charcoal border border-charcoal-border">
                <span className="text-[11px] text-beige-muted">Current Tier</span>
                <div className="mt-1">
                  <span
                    className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                      (TIER_STYLES[profile.account.tier] || TIER_STYLES.bronze).cls
                    }`}
                  >
                    {(TIER_STYLES[profile.account.tier] || TIER_STYLES.bronze).label}
                  </span>
                </div>
                {profile.tierInfo.nextTier && (
                  <div className="text-[11px] text-beige-muted mt-1">
                    {profile.tierInfo.pointsNeededForNextTier} pts to {profile.tierInfo.nextTier}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl bg-charcoal border border-charcoal-border">
                <span className="text-[11px] text-beige-muted">Available Points</span>
                <div className="text-xl font-bold text-gold mt-1">
                  {profile.account.currentPoints.toLocaleString('en-IN')} pts
                </div>
                <div className="text-[11px] text-emerald-300">
                  Cash Value: ₹{profile.tierInfo.cashValueInRupees}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-charcoal border border-charcoal-border flex flex-col justify-between">
                <div>
                  <span className="text-[11px] text-beige-muted">Referral Code</span>
                  <div className="text-sm font-mono text-warmwhite mt-1">
                    {profile.account.referralCode || '—'}
                  </div>
                </div>
                {!isStaff && (
                  <button
                    onClick={() => {
                      setAdjustPhone(profile.account.phone);
                      setAdjustCustomerName(
                        profile.account.customerName && profile.account.customerName !== 'Valued Guest'
                          ? profile.account.customerName
                          : ''
                      );
                      setAdjustOpen(true);
                    }}
                    className="mt-2 text-xs text-gold hover:underline text-left"
                  >
                    + Adjust Points for this Customer
                  </button>
                )}
              </div>
            </div>

            {/* Transaction Ledger */}
            <div className="overflow-x-auto rounded-xl border border-charcoal-border">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-charcoal text-beige-muted uppercase tracking-wider border-b border-charcoal-border">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Points</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-border">
                  {profile.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-beige-muted">
                        No transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    profile.transactions.map((tx, idx) => (
                      <tr key={tx.id || tx._id || idx} className="hover:bg-charcoal/40">
                        <td className="py-2.5 px-3 text-beige-muted">
                          {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="py-2.5 px-3 capitalize text-warmwhite">{tx.type}</td>
                        <td className="py-2.5 px-3 text-warmwhite/90">{tx.description}</td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold ${
                            tx.points >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          <span className="inline-flex items-center gap-0.5">
                            {tx.points >= 0 ? (
                              <ArrowUpRight className="w-3 h-3" />
                            ) : (
                              <ArrowDownRight className="w-3 h-3" />
                            )}
                            {tx.points >= 0 ? `+${tx.points}` : tx.points}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-warmwhite">{tx.balanceAfter}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Adjust Points Modal */}
      {adjustOpen && !isStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">
                Manual Loyalty Points Adjustment
              </h3>
              <button onClick={() => setAdjustOpen(false)} className="text-beige-muted hover:text-warmwhite">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-beige-muted mb-1">Customer Name (Optional)</label>
                <input
                  type="text"
                  value={adjustCustomerName}
                  onChange={(e) => setAdjustCustomerName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-beige-muted mb-1">Customer Phone *</label>
                <input
                  type="text"
                  required
                  value={adjustPhone}
                  onChange={(e) => setAdjustPhone(e.target.value)}
                  placeholder="10-digit phone number"
                  className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-beige-muted mb-1">
                  Points Delta (use negative e.g. -50 to deduct) *
                </label>
                <input
                  type="number"
                  required
                  value={adjustPoints}
                  onChange={(e) => setAdjustPoints(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-beige-muted mb-1">Reason *</label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g., Birthday Bonus, Goodwill Credit"
                  className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-charcoal-border">
                <button
                  type="button"
                  onClick={() => setAdjustOpen(false)}
                  className="px-4 py-2 text-xs text-beige-muted border border-charcoal-border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustSaving}
                  className="px-4 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl disabled:opacity-50"
                >
                  {adjustSaving ? 'Applying...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
