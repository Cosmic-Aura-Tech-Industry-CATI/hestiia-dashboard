'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Landmark,
  Save,
  Download,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { TaxRateConfig, Gstr3bSummary } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { useToast } from '../components/common/ToastContext';

interface TaxComplianceProps {
  /** When embedded inside Payments & GST tab, hides the standalone PageHeader */
  embedded?: boolean;
}

export const TaxCompliance: React.FC<TaxComplianceProps> = ({ embedded = false }) => {
  const { toast } = useToast();

  const [period, setPeriod] = useState<'current_month' | 'last_month'>('current_month');
  const [gstr3b, setGstr3b] = useState<Gstr3bSummary | null>(null);
  const [config, setConfig] = useState<TaxRateConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  const fetchTaxData = useCallback(async () => {
    setLoading(true);
    try {
      const [gstrRes, cfgRes] = await Promise.all([
        adminApi.getGstr3bSummary(period),
        adminApi.getTaxConfig(),
      ]);
      setGstr3b(gstrRes);
      setConfig(cfgRes.config || null);
    } catch (err: any) {
      toast(err?.message || 'Could not load GST compliance data.', 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [period, toast]);

  useEffect(() => {
    fetchTaxData();
  }, [fetchTaxData]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    try {
      const res = await adminApi.updateTaxConfig(config);
      setConfig(res.config);
      toast('GST configuration saved successfully.', 'success', 'Config Updated');
    } catch (err: any) {
      toast(err?.message || 'Could not update tax config.', 'error', 'Save Failed');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDownloadGstrJson = () => {
    if (!gstr3b) return;
    const blob = new Blob([JSON.stringify(gstr3b, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GSTR-3B_${gstr3b.taxPeriodMonth || period}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {!embedded && (
        <PageHeader
          title="GST Statutory Compliance & GSTR-3B"
          subtitle="Monthly GSTR-3B outward supply summary and essential GST settings."
        />
      )}

      {loading ? (
        <LoadingState message="Loading GST & GSTR-3B data..." />
      ) : (
        <div className="space-y-6">
          {/* Monthly GSTR-3B Summary */}
          {gstr3b && (
            <div className="space-y-4">
              <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold text-warmwhite">
                    {gstr3b.legalName} · <span className="font-mono text-gold">GSTIN: {gstr3b.gstin}</span>
                  </div>
                  <div className="text-beige-muted">
                    State Code: {gstr3b.stateCode} · Period: {gstr3b.taxPeriodMonth} ({gstr3b.orderCount} paid orders)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={period}
                    onChange={(e) => setPeriod(e.target.value as 'current_month' | 'last_month')}
                    className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite focus:border-gold focus:outline-none"
                  >
                    <option value="current_month">Current Month</option>
                    <option value="last_month">Previous Month</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleDownloadGstrJson}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gold hover:bg-gold-light text-charcoal-950 font-bold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
                  <div className="text-xs text-beige-muted">Outward Taxable Supplies</div>
                  <div className="font-serif text-2xl font-bold text-warmwhite mt-1">
                    ₹{Number(gstr3b.outwardTaxableSupplies || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
                  <div className="text-xs text-beige-muted">CGST Payable</div>
                  <div className="font-serif text-2xl font-bold text-gold mt-1">
                    ₹{Number(gstr3b.cgstPayable || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
                  <div className="text-xs text-beige-muted">SGST Payable</div>
                  <div className="font-serif text-2xl font-bold text-gold mt-1">
                    ₹{Number(gstr3b.sgstPayable || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-charcoal-card border border-emerald-600/30">
                  <div className="text-xs text-emerald-400">Total GST Payable</div>
                  <div className="font-serif text-2xl font-bold text-emerald-300 mt-1">
                    ₹{Number(gstr3b.totalTaxPayable || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Inline GST Configuration (high-priority fields only) */}
          {config && (
            <form
              onSubmit={handleSaveConfig}
              className="bg-charcoal-card border border-charcoal-border rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-charcoal-border">
                <Landmark className="w-4 h-4 text-gold" />
                <h3 className="font-serif text-base font-semibold text-warmwhite">GST Configuration</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-beige-muted mb-1">GSTIN *</label>
                  <input
                    type="text"
                    required
                    value={config.gstin}
                    onChange={(e) => setConfig({ ...config, gstin: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite font-mono focus:border-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-beige-muted mb-1">SAC Code *</label>
                  <input
                    type="text"
                    required
                    value={config.sacCode}
                    onChange={(e) => setConfig({ ...config, sacCode: e.target.value })}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite font-mono focus:border-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-beige-muted mb-1">Total GST Rate (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step="0.1"
                    value={config.totalTaxPercent}
                    onChange={(e) => {
                      const total = Number(e.target.value);
                      setConfig({
                        ...config,
                        totalTaxPercent: total,
                        cgstPercent: Number((total / 2).toFixed(2)),
                        sgstPercent: Number((total / 2).toFixed(2)),
                        igstPercent: total,
                      });
                    }}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:border-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-beige-muted mb-1">Legal Entity Name</label>
                  <input
                    type="text"
                    value={config.legalName}
                    onChange={(e) => setConfig({ ...config, legalName: e.target.value })}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:border-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-beige-muted mb-1">Trade Name</label>
                  <input
                    type="text"
                    value={config.tradeName}
                    onChange={(e) => setConfig({ ...config, tradeName: e.target.value })}
                    className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:border-gold focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-beige-muted mb-1">State Code</label>
                    <input
                      type="text"
                      value={config.stateCode}
                      onChange={(e) => setConfig({ ...config, stateCode: e.target.value })}
                      className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:border-gold focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-beige-muted mb-1">State Name</label>
                    <input
                      type="text"
                      value={config.stateName}
                      onChange={(e) => setConfig({ ...config, stateName: e.target.value })}
                      className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs text-beige-muted">
                  Auto-split: CGST {config.cgstPercent}% + SGST {config.sgstPercent}% (IGST: {config.igstPercent}%)
                </span>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-gold hover:bg-gold-light text-charcoal-950 font-bold text-xs rounded-xl cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingConfig ? 'Saving...' : 'Save GST Settings'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
