'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Percent,
  Plus,
  Edit2,
  Trash2,
  Power,
  Calculator,
  X,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { AUTH_STORAGE_KEYS, isStaffRole } from '../services/apiClient';
import { PricingRule, PricingRuleType, BillQuoteBreakdown } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useToast } from '../components/common/ToastContext';

const RULE_TYPE_LABELS: Record<PricingRuleType, string> = {
  tax: 'Tax (GST)',
  packaging: 'Packaging Fee',
  service_charge: 'Service Charge',
  surge: 'Surge Pricing',
  happy_hour: 'Happy Hour',
};

interface RuleFormState {
  name: string;
  ruleType: PricingRuleType;
  description: string;
  rate: number;
  isPercentage: boolean;
  applicableFulfillment: Array<'delivery' | 'dine-in' | 'pickup'>;
  minOrderValue: number;
  priority: number;
  isActive: boolean;
}

const INITIAL_RULE_FORM: RuleFormState = {
  name: '',
  ruleType: 'tax',
  description: '',
  rate: 5,
  isPercentage: true,
  applicableFulfillment: ['delivery', 'dine-in', 'pickup'],
  minOrderValue: 0,
  priority: 10,
  isActive: true,
};

export const PricingManagement: React.FC = () => {
  const { toast } = useToast();

  const [rules, setRules] = useState<PricingRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [isStaff, setIsStaff] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<PricingRule | null>(null);
  const [form, setForm] = useState<RuleFormState>(INITIAL_RULE_FORM);
  const [saving, setSaving] = useState(false);

  // Delete Confirmation
  const [deleteTarget, setDeleteTarget] = useState<PricingRule | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Bill Quote Simulator
  const [simSubtotal, setSimSubtotal] = useState('500');
  const [simFulfillment, setSimFulfillment] = useState<'delivery' | 'dine-in' | 'pickup'>('delivery');
  const [simCoupon, setSimCoupon] = useState('');
  const [simPincode, setSimPincode] = useState('');
  const [simQuote, setSimQuote] = useState<BillQuoteBreakdown | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEYS.USER);
      if (raw) {
        const parsed = JSON.parse(raw);
        setIsStaff(isStaffRole(parsed?.role));
        setIsSuperAdmin(['ADMIN', 'SUPERADMIN'].includes(String(parsed?.role || '').toUpperCase()));
      }
    } catch {
      setIsStaff(true);
    }
  }, []);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getPricingRules();
      setRules(res.rules || []);
    } catch (err: any) {
      toast(err?.message || 'Could not load pricing rules.', 'error', 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  const openCreateModal = () => {
    setEditingRule(null);
    setForm(INITIAL_RULE_FORM);
    setModalOpen(true);
  };

  const openEditModal = (rule: PricingRule) => {
    setEditingRule(rule);
    setForm({
      name: rule.name,
      ruleType: rule.ruleType,
      description: rule.description || '',
      rate: rule.rate,
      isPercentage: rule.isPercentage,
      applicableFulfillment: rule.applicableFulfillment || ['delivery'],
      minOrderValue: rule.minOrderValue || 0,
      priority: rule.priority || 10,
      isActive: rule.isActive,
    });
    setModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast('Rule name is required.', 'error', 'Missing field');
      return;
    }
    setSaving(true);
    try {
      if (editingRule) {
        await adminApi.updatePricingRule(editingRule.id, form);
        toast(`"${form.name}" updated.`, 'success', 'Rule Updated');
      } else {
        await adminApi.createPricingRule(form);
        toast(`"${form.name}" created.`, 'success', 'Rule Created');
      }
      setModalOpen(false);
      fetchRules();
    } catch (err: any) {
      toast(err?.message || 'Could not save pricing rule.', 'error', 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (rule: PricingRule) => {
    try {
      await adminApi.updatePricingRule(rule.id, { isActive: !rule.isActive });
      toast(`"${rule.name}" ${!rule.isActive ? 'activated' : 'paused'}.`, 'success', 'Status Updated');
      fetchRules();
    } catch (err: any) {
      toast(err?.message || 'Could not toggle rule.', 'error', 'Update failed');
    }
  };

  const handleDeleteRule = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deletePricingRule(deleteTarget.id);
      toast(`"${deleteTarget.name}" deleted.`, 'success', 'Rule Deleted');
      setDeleteTarget(null);
      fetchRules();
    } catch (err: any) {
      toast(err?.message || 'Could not delete rule.', 'error', 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Math.max(1, Number(simSubtotal) || 500);
    setSimLoading(true);
    try {
      const res = await adminApi.calculatePricingQuote({
        items: [{ name: 'Sample Order', price, quantity: 1 }],
        fulfillmentType: simFulfillment,
        couponCode: simCoupon.trim() || undefined,
        pincode: simPincode.trim() || undefined,
      });
      setSimQuote(res);
    } catch (err: any) {
      toast(err?.message || 'Quote simulation failed.', 'error', 'Simulation error');
    } finally {
      setSimLoading(false);
    }
  };

  const toggleFulfillment = (ft: 'delivery' | 'dine-in' | 'pickup') => {
    setForm((prev) => {
      const exists = prev.applicableFulfillment.includes(ft);
      const next = exists
        ? prev.applicableFulfillment.filter((f) => f !== ft)
        : [...prev.applicableFulfillment, ft];
      return { ...prev, applicableFulfillment: next.length ? next : [ft] };
    });
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="Dynamic Pricing &amp; Tax Rules"
        subtitle="Manage GST slabs, packaging charges, service charges, surge/happy-hour rules, and simulate live bill quotes."
        action={
          !isStaff ? (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-gold hover:bg-gold-light text-charcoal font-semibold text-sm rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Pricing Rule</span>
            </button>
          ) : undefined
        }
      />

      {/* Rules Table */}
      {loading ? (
        <LoadingState message="Loading pricing & tax rules..." />
      ) : rules.length === 0 ? (
        <EmptyState
          icon={<Percent className="w-7 h-7" />}
          title="No pricing rules configured"
          description="Create tax, packaging, or service charge rules for orders."
        />
      ) : (
        <div className="bg-charcoal-card border border-charcoal-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-charcoal-border bg-charcoal/60 text-[11px] uppercase tracking-wider text-beige-muted">
                  <th className="py-3.5 px-4">Rule Name</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Rate</th>
                  <th className="py-3.5 px-4">Fulfillment</th>
                  <th className="py-3.5 px-4">Priority</th>
                  <th className="py-3.5 px-4">Status</th>
                  {!isStaff && <th className="py-3.5 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-border">
                {rules.map((r) => (
                  <tr key={r.id} className="hover:bg-charcoal/30">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-warmwhite">{r.name}</div>
                      {r.description && <div className="text-xs text-beige-muted">{r.description}</div>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-beige">{RULE_TYPE_LABELS[r.ruleType] || r.ruleType}</td>
                    <td className="py-3.5 px-4 font-semibold text-gold">
                      {r.isPercentage ? `${r.rate}%` : `₹${r.rate}`}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        {(r.applicableFulfillment || []).map((f) => (
                          <span
                            key={f}
                            className="px-2 py-0.5 text-[10px] uppercase bg-charcoal border border-charcoal-border rounded-md text-warmwhite/90"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-beige-muted">{r.priority}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${
                          r.isActive
                            ? 'bg-emerald-950/50 text-emerald-300 border-emerald-600/40'
                            : 'bg-slate-800/80 text-slate-300 border-slate-600/50'
                        }`}
                      >
                        {r.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {!isStaff && (
                      <td className="py-3.5 px-4 text-right space-x-1.5">
                        <button
                          onClick={() => handleToggleActive(r)}
                          title={r.isActive ? 'Deactivate' : 'Activate'}
                          className="p-1.5 rounded-lg text-beige-muted hover:text-gold hover:bg-charcoal"
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditModal(r)}
                          title="Edit Rule"
                          className="p-1.5 rounded-lg text-beige-muted hover:text-gold hover:bg-charcoal"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {isSuperAdmin && (
                          <button
                            onClick={() => setDeleteTarget(r)}
                            title="Delete Rule"
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bill Quote Simulator */}
      <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-gold" />
          <h3 className="font-serif text-lg font-semibold text-warmwhite">Live Bill Quote Simulator</h3>
        </div>

        <form onSubmit={handleRunSimulation} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="number"
            min={1}
            value={simSubtotal}
            onChange={(e) => setSimSubtotal(e.target.value)}
            placeholder="Subtotal (₹)"
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
          />
          <select
            value={simFulfillment}
            onChange={(e) => setSimFulfillment(e.target.value as any)}
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
          >
            <option value="delivery">Delivery</option>
            <option value="dine-in">Dine-In</option>
            <option value="pickup">Pickup</option>
          </select>
          <input
            type="text"
            value={simPincode}
            onChange={(e) => setSimPincode(e.target.value)}
            placeholder="Pincode (optional)"
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
          />
          <input
            type="text"
            value={simCoupon}
            onChange={(e) => setSimCoupon(e.target.value)}
            placeholder="Coupon code (optional)"
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
          />
          <button
            type="submit"
            disabled={simLoading}
            className="px-4 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-sm rounded-xl disabled:opacity-50"
          >
            {simLoading ? 'Calculating...' : 'Calculate Quote'}
          </button>
        </form>

        {simQuote && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2 text-xs">
            <div className="p-3 rounded-xl bg-charcoal border border-charcoal-border">
              <div className="text-beige-muted">Subtotal</div>
              <div className="text-sm font-bold text-warmwhite mt-1">₹{simQuote.subtotal}</div>
            </div>
            <div className="p-3 rounded-xl bg-charcoal border border-charcoal-border">
              <div className="text-beige-muted">Packaging</div>
              <div className="text-sm font-bold text-warmwhite mt-1">₹{simQuote.packagingCharge}</div>
            </div>
            <div className="p-3 rounded-xl bg-charcoal border border-charcoal-border">
              <div className="text-beige-muted">Delivery Fee</div>
              <div className="text-sm font-bold text-warmwhite mt-1">₹{simQuote.deliveryFee}</div>
            </div>
            <div className="p-3 rounded-xl bg-charcoal border border-charcoal-border">
              <div className="text-beige-muted">Discount</div>
              <div className="text-sm font-bold text-emerald-300 mt-1">-₹{simQuote.discount}</div>
            </div>
            <div className="p-3 rounded-xl bg-charcoal border border-charcoal-border">
              <div className="text-beige-muted">CGST + SGST</div>
              <div className="text-sm font-bold text-warmwhite mt-1">
                ₹{simQuote.cgst} + ₹{simQuote.sgst}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-charcoal border border-charcoal-border">
              <div className="text-beige-muted">Service Charge</div>
              <div className="text-sm font-bold text-warmwhite mt-1">₹{simQuote.serviceCharge}</div>
            </div>
            <div className="p-3 rounded-xl bg-gold/10 border border-gold/40">
              <div className="text-gold">Grand Total</div>
              <div className="text-base font-bold text-gold mt-1">₹{simQuote.grandTotal}</div>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Rule Modal */}
      {modalOpen && !isStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">
                {editingRule ? 'Edit Pricing Rule' : 'Create Pricing Rule'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-beige-muted hover:text-warmwhite">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="space-y-4">
              <div>
                <label className="block text-xs text-beige-muted mb-1">Rule Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-beige-muted mb-1">Rule Type</label>
                  <select
                    value={form.ruleType}
                    onChange={(e) => setForm({ ...form, ruleType: e.target.value as PricingRuleType })}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                  >
                    {Object.entries(RULE_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-beige-muted mb-1">Rate *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.rate}
                    onChange={(e) => setForm({ ...form, rate: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <label className="inline-flex items-center gap-2 text-xs text-warmwhite cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPercentage}
                    onChange={(e) => setForm({ ...form, isPercentage: e.target.checked })}
                  />
                  <span>Percentage (%) instead of Flat (₹)</span>
                </label>
                <div>
                  <label className="block text-xs text-beige-muted mb-1">Priority</label>
                  <input
                    type="number"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-beige-muted mb-1.5">Applicable Fulfillment</label>
                <div className="flex gap-3 text-xs">
                  {(['delivery', 'dine-in', 'pickup'] as const).map((ft) => (
                    <label key={ft} className="inline-flex items-center gap-1.5 cursor-pointer text-warmwhite">
                      <input
                        type="checkbox"
                        checked={form.applicableFulfillment.includes(ft)}
                        onChange={() => toggleFulfillment(ft)}
                      />
                      <span className="capitalize">{ft}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-beige-muted mb-1">Description</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-charcoal-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs text-beige-muted border border-charcoal-border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingRule ? 'Update Rule' : 'Create Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Pricing Rule"
        message={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete Rule'}
        isDestructive
        isLoading={deleting}
        onConfirm={handleDeleteRule}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
