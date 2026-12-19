'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Landmark,
  FileSpreadsheet,
  Calculator,
  Save,
  Download,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { TaxRateConfig, Gstr3bSummary, TaxCalculationResult } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { useToast } from '../components/common/ToastContext';

export const TaxCompliance: React.FC = () => {
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'gstr3b' | 'config' | 'calculator'>('gstr3b');
  const [period, setPeriod] = useState<'current_month' | 'last_month'>('current_month');
  const [gstr3b, setGstr3b] = useState<Gstr3bSummary | null>(null);
  const [config, setConfig] = useState<TaxRateConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  // Calculator state
  const [calcSubtotal, setCalcSubtotal] = useState('1000');
  const [calcPackaging, setCalcPackaging] = useState('25');
  const [calcDiscount, setCalcDiscount] = useState('0');
  const [calcInterstate, setCalcInterstate] = useState(false);
  const [calcResult, setCalcResult] = useState<TaxCalculationResult | null>(null);
  const [calculating, setCalculating] = useState(false);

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
      toast('Statutory GST configuration saved & synced.', 'success', 'Config Updated');
    } catch (err: any) {
      toast(err?.message || 'Could not update tax config.', 'error', 'Save Failed');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalculating(true);
    try {
      const res = await adminApi.calculateTaxBreakdown({
        subtotal: Number(calcSubtotal) || 0,
        packagingFee: Number(calcPackaging) || 0,
        discountAmount: Number(calcDiscount) || 0,
        isInterstate: calcInterstate,
      });
      setCalcResult(res);
    } catch (err: any) {
      toast(err?.message || 'Tax calculation failed.', 'error', 'Calculation Error');
    } finally {
      setCalculating(false);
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
      <PageHeader
        title="GST Statutory Compliance &amp; GSTR-3B"
        subtitle="Manage GSTIN, SAC code, tax slabs, and generate monthly GSTR-3B outward supply summaries."
      />

      {/* Tabs */}
      <div className="flex flex-wrap sm:flex-nowrap gap-1 overflow-x-auto border-b border-charcoal-border">
        <button
          onClick={() => setActiveTab('gstr3b')}
          className={`py-3 px-3 sm:px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'gstr3b'
              ? 'border-gold text-gold bg-gold/5'
              : 'border-transparent text-beige hover:text-warmwhite'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
          <span>GSTR-3B Summary</span>
        </button>
        <button
          onClick={() => setActiveTab('config')}
          className={`py-3 px-3 sm:px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'config'
              ? 'border-gold text-gold bg-gold/5'
              : 'border-transparent text-beige hover:text-warmwhite'
          }`}
        >
          <Landmark className="w-3.5 h-3.5 shrink-0" />
          <span>GST Configuration</span>
        </button>
        <button
          onClick={() => setActiveTab('calculator')}
          className={`py-3 px-3 sm:px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'calculator'
              ? 'border-gold text-gold bg-gold/5'
              : 'border-transparent text-beige hover:text-warmwhite'
          }`}
        >
          <Calculator className="w-3.5 h-3.5 shrink-0" />
          <span>Tax Calculator</span>
        </button>
      </div>

      {loading ? (
        <LoadingState message="Loading GST & GSTR-3B data..." />
      ) : activeTab === 'gstr3b' ? (
        gstr3b && (
          <div className="space-y-5">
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
                  onChange={(e) => setPeriod(e.target.value as any)}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite"
                >
                  <option value="current_month">Current Month</option>
                  <option value="last_month">Previous Month</option>
                </select>
                <button
                  onClick={handleDownloadGstrJson}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
              <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
                <div className="text-xs text-beige-muted">Exempt / Discounts</div>
                <div className="font-serif text-2xl font-bold text-warmwhite mt-1">
                  ₹{Number(gstr3b.exemptOrDiscounts || 0).toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>
        )
      ) : activeTab === 'config' ? (
        config && (
          <form
            onSubmit={handleSaveConfig}
            className="bg-charcoal-card border border-charcoal-border rounded-2xl p-6 max-w-2xl space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-beige-muted mb-1">GSTIN *</label>
                <input
                  type="text"
                  required
                  value={config.gstin}
                  onChange={(e) => setConfig({ ...config, gstin: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-beige-muted mb-1">SAC Code *</label>
                <input
                  type="text"
                  required
                  value={config.sacCode}
                  onChange={(e) => setConfig({ ...config, sacCode: e.target.value })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-beige-muted mb-1">Legal Entity Name</label>
                <input
                  type="text"
                  value={config.legalName}
                  onChange={(e) => setConfig({ ...config, legalName: e.target.value })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
              <div>
                <label className="block text-xs text-beige-muted mb-1">Trade Name</label>
                <input
                  type="text"
                  value={config.tradeName}
                  onChange={(e) => setConfig({ ...config, tradeName: e.target.value })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
              <div>
                <label className="block text-xs text-beige-muted mb-1">State Code</label>
                <input
                  type="text"
                  value={config.stateCode}
                  onChange={(e) => setConfig({ ...config, stateCode: e.target.value })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
              <div>
                <label className="block text-xs text-beige-muted mb-1">State Name</label>
                <input
                  type="text"
                  value={config.stateName}
                  onChange={(e) => setConfig({ ...config, stateName: e.target.value })}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
            </div>

            <div className="text-xs text-beige-muted">
              Auto-split: CGST {config.cgstPercent}% + SGST {config.sgstPercent}% (Interstate IGST: {config.igstPercent}%)
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingConfig ? 'Saving...' : 'Save GST Configuration'}</span>
              </button>
            </div>
          </form>
        )
      ) : (
        <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-6 max-w-2xl space-y-4">
          <form onSubmit={handleCalculate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-beige-muted mb-1">Subtotal (₹)</label>
              <input
                type="number"
                value={calcSubtotal}
                onChange={(e) => setCalcSubtotal(e.target.value)}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
            </div>
            <div>
              <label className="block text-xs text-beige-muted mb-1">Packaging Fee (₹)</label>
              <input
                type="number"
                value={calcPackaging}
                onChange={(e) => setCalcPackaging(e.target.value)}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
            </div>
            <div>
              <label className="block text-xs text-beige-muted mb-1">Discount (₹)</label>
              <input
                type="number"
                value={calcDiscount}
                onChange={(e) => setCalcDiscount(e.target.value)}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs text-warmwhite cursor-pointer">
                <input
                  type="checkbox"
                  checked={calcInterstate}
                  onChange={(e) => setCalcInterstate(e.target.checked)}
                />
                <span>Interstate Supply (Apply IGST)</span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={calculating}
                className="px-5 py-2.5 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl"
              >
                {calculating ? 'Calculating...' : 'Calculate GST'}
              </button>
            </div>
          </form>

          {calcResult && (
            <div className="p-4 rounded-xl bg-charcoal border border-charcoal-border space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-beige-muted">Taxable Amount (SAC {calcResult.sacCode}):</span>
                <span className="font-semibold text-warmwhite">₹{calcResult.taxableAmount}</span>
              </div>
              {calcResult.isInterstate ? (
                <div className="flex justify-between">
                  <span className="text-beige-muted">IGST ({calcResult.effectiveRatePercent}%):</span>
                  <span className="font-semibold text-gold">₹{calcResult.igst}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span className="text-beige-muted">CGST:</span>
                    <span className="font-semibold text-gold">₹{calcResult.cgst}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-beige-muted">SGST:</span>
                    <span className="font-semibold text-gold">₹{calcResult.sgst}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between pt-2 border-t border-charcoal-border font-bold text-sm text-emerald-300">
                <span>Total GST:</span>
                <span>₹{calcResult.totalTax}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
