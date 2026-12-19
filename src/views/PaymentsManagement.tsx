'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Search,
  CheckCircle2,
  AlertCircle,
  FileText,
  DollarSign,
  ArrowUpRight,
  TrendingUp,
  Receipt,
  X,
  Printer,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { Payment, Invoice, RestaurantSettings, PaymentReconciliationReport } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastContext';

export const PaymentsManagement: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'payments' | 'invoices' | 'reconciliation'>('payments');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [reconciliation, setReconciliation] = useState<PaymentReconciliationReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [selectedInvoice, setSelectedInvoice] = useState<{ invoice: Invoice; restaurant: RestaurantSettings } | null>(null);
  const [gatewayAnalytics, setGatewayAnalytics] = useState<any>(null);

  // UPI Verification & Refund Modals
  const [upiModalPayment, setUpiModalPayment] = useState<Payment | null>(null);
  const [upiRejectReason, setUpiRejectReason] = useState('');
  const [verifyingUpi, setVerifyingUpi] = useState(false);

  const [refundModalPayment, setRefundModalPayment] = useState<Payment | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [processingRefund, setProcessingRefund] = useState(false);

  const { success, error } = useToast();

  useEffect(() => {
    adminApi.getAnalyticsPayments({ preset: 'last30days' })
      .then((res) => {
        if (res.success) setGatewayAnalytics(res.payments);
      })
      .catch(() => {});
  }, []);

  const fetchFinancialData = async () => {
    try {
      setIsLoading(true);
      if (activeTab === 'payments') {
        const res = await adminApi.getPayments({
          search: searchQuery || undefined,
          paymentStatus: paymentStatus !== 'all' ? paymentStatus : undefined,
        });
        if (res.success) setPayments(res.payments);
      } else if (activeTab === 'invoices') {
        const res = await adminApi.getInvoices({
          search: searchQuery || undefined,
        });
        if (res.success) setInvoices(res.invoices);
      } else {
        const res = await adminApi.getPaymentReconciliation();
        if (res.success) setReconciliation(res.report);
      }
    } catch (err: any) {
      error(err.message || 'Failed to load financial data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFinancialData();
  }, [activeTab, paymentStatus]);

  const handleRecordCollection = async (pay: Payment) => {
    try {
      const res = await adminApi.recordPaymentCollection({
        paymentId: pay.id,
        orderNumber: pay.orderNumber,
        collectedBy: 'Floor Cashier Counter',
      });
      if (res.success) {
        success(res.message);
        fetchFinancialData();
      }
    } catch (err: any) {
      error(err.message || 'Failed to record payment collection.');
    }
  };

  const handleOpenInvoice = async (invoiceNumber: string) => {
    try {
      const res = await adminApi.getInvoiceDetails(invoiceNumber);
      if (res.success) {
        setSelectedInvoice({ invoice: res.invoice, restaurant: res.restaurant });
      }
    } catch (err: any) {
      error(err.message || 'Failed to load printable invoice snapshot.');
    }
  };

  const handleVerifyUpi = async (approved: boolean) => {
    if (!upiModalPayment) return;
    setVerifyingUpi(true);
    try {
      const res = await adminApi.verifyManualUpi({
        paymentId: upiModalPayment.id || upiModalPayment._id,
        orderNumber: upiModalPayment.orderNumber,
        approved,
        reason: approved ? undefined : upiRejectReason.trim() || 'UTR could not be verified',
      });
      success(res.message || (approved ? 'UPI payment verified.' : 'UPI payment rejected.'));
      setUpiModalPayment(null);
      setUpiRejectReason('');
      fetchFinancialData();
    } catch (err: any) {
      error(err?.message || 'Failed to verify UPI payment.');
    } finally {
      setVerifyingUpi(false);
    }
  };

  const handleProcessRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModalPayment) return;
    if (!refundReason.trim()) {
      error('Please enter a refund reason.');
      return;
    }
    const amt = Number(refundAmount);
    setProcessingRefund(true);
    try {
      const res = await adminApi.refundPayment(refundModalPayment.id || refundModalPayment._id || '', {
        reason: refundReason.trim(),
        amount: !isNaN(amt) && amt > 0 ? amt : undefined,
      });
      success(res.message || 'Refund processed successfully.');
      setRefundModalPayment(null);
      setRefundAmount('');
      setRefundReason('');
      fetchFinancialData();
    } catch (err: any) {
      error(err?.message || 'Failed to process refund.');
    } finally {
      setProcessingRefund(false);
    }
  };

  const totalCollected = payments
    .filter((p) => p.paymentStatus === 'paid')
    .reduce((sum, p) => sum + p.amount, 0);

  const pendingCollection = payments
    .filter((p) => p.paymentStatus === 'pending')
    .reduce((sum, p) => sum + p.amount, 0);

  const handlePrintInvoice = () => {
    if (!selectedInvoice) return;
    const { invoice, restaurant } = selectedInvoice;
    const esc = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rowsHtml = (invoice.items || [])
      .map(
        (i) => `
        <tr>
          <td>${esc(i.name)}</td>
          <td class="center">${i.quantity}</td>
          <td class="right">₹${Number(i.price).toFixed(2)}</td>
          <td class="right">₹${Number(i.total).toFixed(2)}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Tax Invoice - ${esc(invoice.invoiceNumber)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #111827;
      background: #fff;
      margin: 0;
      padding: 0;
      font-size: 12px;
      line-height: 1.5;
    }
    .sheet { max-width: 720px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #d1d5db; padding-bottom: 14px; margin-bottom: 14px; gap: 16px; }
    .brand { display: flex; align-items: flex-start; gap: 12px; }
    .brand img { width: 46px; height: 46px; object-fit: contain; border-radius: 8px; border: 1px solid #e5e7eb; background: #000; padding: 2px; }
    .brand h1 { margin: 0 0 2px; font-size: 18px; letter-spacing: 0.5px; }
    .muted { color: #4b5563; font-size: 11px; margin: 0; }
    .inv-meta { text-align: right; }
    .inv-badge { color: #b45309; font-weight: 700; font-size: 11px; letter-spacing: 0.8px; text-transform: uppercase; }
    .inv-num { font-family: monospace; font-weight: 700; font-size: 12px; margin-top: 2px; }
    .parties { display: flex; justify-content: space-between; border-bottom: 1px solid #e5e7eb; padding-bottom: 12px; margin-bottom: 12px; font-size: 12px; }
    .parties .right { text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; }
    th { text-align: left; border-bottom: 1px solid #9ca3af; padding: 8px 4px; color: #1f2937; }
    td { border-bottom: 1px solid #f3f4f6; padding: 8px 4px; }
    .center { text-align: center; }
    .right { text-align: right; }
    .totals { border-top: 1px solid #d1d5db; padding-top: 10px; font-size: 12px; }
    .totals .row { display: flex; justify-content: space-between; margin: 4px 0; }
    .totals .grand { font-size: 15px; font-weight: 700; border-top: 1px solid #d1d5db; padding-top: 8px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <img src="${window.location.origin}/brand-icon.jpg" alt="Hestiia" />
        <div>
          <h1>${esc(restaurant.restaurantName)}</h1>
          <p class="muted">${esc(restaurant.address)}</p>
          <p class="muted">Phone: ${esc(restaurant.phone)}</p>
        </div>
      </div>
      <div class="inv-meta">
        <div class="inv-badge">TAX INVOICE</div>
        <div class="inv-num">${esc(invoice.invoiceNumber)}</div>
        <div class="muted">Date: ${esc(new Date(invoice.issuedAt).toLocaleDateString('en-IN'))}</div>
      </div>
    </div>
    <div class="parties">
      <div>
        <strong>Billed To:</strong>
        <div>${esc(invoice.customerName)}</div>
        <div>${esc(invoice.customerPhone)}</div>
      </div>
      <div class="right">
        <strong>Order:</strong>
        <div>${esc(invoice.orderNumber)}</div>
        <div>Status: ${esc(String(invoice.paymentStatus || '').toUpperCase())}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Item Description</th>
          <th class="center">Qty</th>
          <th class="right">Price</th>
          <th class="right">Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="totals">
      <div class="row"><span>Subtotal</span><span>₹${invoice.subtotal}</span></div>
      <div class="row"><span>GST (${restaurant.taxRatePercent}%)</span><span>₹${invoice.taxAmount}</span></div>
      ${invoice.deliveryCharge > 0 ? `<div class="row"><span>Delivery Charge</span><span>₹${invoice.deliveryCharge}</span></div>` : ''}
      <div class="row grand"><span>Grand Total (INR)</span><span>₹${invoice.grandTotal}</span></div>
    </div>
  </div>
  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=820,height=900');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
    } else {
      window.print();
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments, Transactions & Tax Invoices"
        subtitle="Audited financial ledger, gateway reconciliations and legal GST tax receipts"
      />

      {/* Metric Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-charcoal-card border border-emerald-600/30">
          <span className="text-xs text-emerald-400 font-medium">Reconciled Verified Collections</span>
          <div className="font-serif text-3xl font-bold text-emerald-300 mt-1">
            ₹{totalCollected.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-emerald-400/80">Online gateway & cash collections</span>
        </div>

        <div className="p-5 rounded-2xl bg-charcoal-card border border-amber-600/30">
          <span className="text-xs text-amber-400 font-medium">Outstanding / Pending Cash</span>
          <div className="font-serif text-3xl font-bold text-amber-300 mt-1">
            ₹{pendingCollection.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-amber-400/80">Awaiting counter delivery collection</span>
        </div>

        <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
          <span className="text-xs text-beige font-medium">Gateway Success Rate</span>
          <div className="font-serif text-3xl font-bold text-warmwhite mt-1">
            {gatewayAnalytics ? `${gatewayAnalytics.paymentSuccessRate}%` : '100%'}
          </div>
          <span className="text-[10px] text-beige-muted">
            {gatewayAnalytics?.successfulPayments ?? payments.length} captured transactions
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
          <span className="text-xs text-beige font-medium">Total Invoices Issued</span>
          <div className="font-serif text-3xl font-bold text-warmwhite mt-1">
            {invoices.length || payments.length}
          </div>
          <span className="text-[10px] text-beige-muted">Unique legal GST invoice snapshots</span>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-charcoal-border">
        <button
          onClick={() => setActiveTab('payments')}
          className={`py-3 px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all ${
            activeTab === 'payments'
              ? 'border-gold text-gold bg-gold/5'
              : 'border-transparent text-beige hover:text-warmwhite'
          }`}
        >
          Payment Transactions
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={`py-3 px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all ${
            activeTab === 'invoices'
              ? 'border-gold text-gold bg-gold/5'
              : 'border-transparent text-beige hover:text-warmwhite'
          }`}
        >
          Generated Tax Invoices
        </button>
        <button
          onClick={() => setActiveTab('reconciliation')}
          className={`py-3 px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all ${
            activeTab === 'reconciliation'
              ? 'border-gold text-gold bg-gold/5'
              : 'border-transparent text-beige hover:text-warmwhite'
          }`}
        >
          Reconciliation Report
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-charcoal-card border border-charcoal-border shadow-sm flex flex-col sm:flex-row gap-3 justify-between items-center">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 text-beige-muted absolute left-3 top-3" />
          <input
            type="text"
            placeholder={activeTab === 'payments' ? 'Search payment ref, order #...' : 'Search invoice number, customer...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-charcoal border border-charcoal-border text-warmwhite placeholder-beige-muted focus:border-gold focus:outline-none"
          />
        </div>

        {activeTab === 'payments' && (
          <select
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none w-full sm:w-auto"
          >
            <option value="all">All Payment Statuses</option>
            <option value="awaiting_verification">Awaiting UPI Verification</option>
            <option value="paid">Paid & Verified</option>
            <option value="pending">Pending Payment</option>
            <option value="refunded">Refunded</option>
            <option value="failed">Failed Transactions</option>
          </select>
        )}
      </div>

      {/* Content Rendering */}
      {isLoading ? (
        <LoadingState message="Fetching ledger records..." />
      ) : activeTab === 'payments' ? (
        payments.length === 0 ? (
          <EmptyState title="No Payment Transactions" description="Payment transactions will appear as orders are processed." />
        ) : (
          <div className="bg-charcoal-card border border-charcoal-border rounded-3xl overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-charcoal-border bg-charcoal/60 text-beige-muted uppercase tracking-wider text-[10px]">
                    <th className="py-3.5 px-4 font-semibold">Reference</th>
                    <th className="py-3.5 px-4 font-semibold">Order Number</th>
                    <th className="py-3.5 px-4 font-semibold">Date & Time</th>
                    <th className="py-3.5 px-4 font-semibold">Amount</th>
                    <th className="py-3.5 px-4 font-semibold">Method</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Reconciliation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-border/60">
                  {payments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-charcoal/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-gold font-medium">{pay.paymentReference}</td>
                      <td className="py-3.5 px-4 font-bold text-warmwhite">
                        <Link href={`/admin/orders/${pay.orderId}`} className="hover:text-gold transition-colors">
                          {pay.orderNumber}
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 text-beige">
                        {new Date(pay.transactionDate).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </td>
                      <td className="py-3.5 px-4 font-serif font-bold text-warmwhite text-sm">
                        ₹{pay.amount}
                      </td>
                      <td className="py-3.5 px-4 uppercase text-beige font-semibold text-[11px]">
                        <div>{pay.paymentMethod}</div>
                        {pay.upiUtr && (
                          <div className="text-[10px] font-mono text-gold lowercase mt-0.5">
                            utr: {pay.upiUtr}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={pay.paymentStatus} type="payment" />
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        {pay.paymentStatus === 'awaiting_verification' ? (
                          <button
                            onClick={() => {
                              setUpiRejectReason('');
                              setUpiModalPayment(pay);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-charcoal font-bold text-[11px] transition-all shadow-sm"
                          >
                            Verify UPI
                          </button>
                        ) : pay.paymentStatus === 'paid' ? (
                          <button
                            onClick={() => {
                              setRefundAmount(String(pay.amount));
                              setRefundReason('');
                              setRefundModalPayment(pay);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-600/40 hover:bg-rose-900 text-rose-300 font-bold text-[11px] transition-all"
                          >
                            Refund
                          </button>
                        ) : pay.paymentStatus !== 'refunded' ? (
                          <button
                            onClick={() => handleRecordCollection(pay)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-all shadow-sm"
                          >
                            Mark Paid
                          </button>
                        ) : (
                          <span className="text-[11px] text-rose-300 font-medium">
                            Refunded {pay.refundAmount ? `(₹${pay.refundAmount})` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : activeTab === 'invoices' ? (
        /* Invoices Tab */
        invoices.length === 0 ? (
          <EmptyState title="No Invoices Issued" description="Invoices are created automatically when orders are submitted." />
        ) : (
          <div className="bg-charcoal-card border border-charcoal-border rounded-3xl overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-charcoal-border bg-charcoal/60 text-beige-muted uppercase tracking-wider text-[10px]">
                    <th className="py-3.5 px-4 font-semibold">Invoice #</th>
                    <th className="py-3.5 px-4 font-semibold">Order Number</th>
                    <th className="py-3.5 px-4 font-semibold">Customer</th>
                    <th className="py-3.5 px-4 font-semibold">Subtotal</th>
                    <th className="py-3.5 px-4 font-semibold">GST (5%)</th>
                    <th className="py-3.5 px-4 font-semibold">Grand Total</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Invoice View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-border/60">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-charcoal/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-gold">{inv.invoiceNumber}</td>
                      <td className="py-3.5 px-4 text-warmwhite font-medium">{inv.orderNumber}</td>
                      <td className="py-3.5 px-4 text-warmwhite">{inv.customerName}</td>
                      <td className="py-3.5 px-4 text-beige">₹{inv.subtotal}</td>
                      <td className="py-3.5 px-4 text-beige">₹{inv.taxAmount}</td>
                      <td className="py-3.5 px-4 font-serif font-bold text-warmwhite text-sm">
                        ₹{inv.grandTotal}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleOpenInvoice(inv.invoiceNumber)}
                          className="px-3 py-1.5 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold text-gold text-xs font-semibold inline-flex items-center space-x-1 transition-all"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>View & Print</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* Reconciliation Tab */
        !reconciliation ? (
          <EmptyState
            title="Reconciliation Unavailable"
            description="Unable to load financial reconciliation summary."
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border">
                <span className="text-xs text-beige-muted">Total Orders Value</span>
                <div className="font-serif text-2xl font-bold text-warmwhite mt-1">
                  ₹{Number(reconciliation.totalOrderValue || 0).toLocaleString('en-IN')}
                </div>
                <span className="text-[11px] text-beige-muted">{reconciliation.totalOrders} orders</span>
              </div>
              <div className="p-5 rounded-2xl bg-charcoal-card border border-emerald-600/30">
                <span className="text-xs text-emerald-400">Total Paid Amount</span>
                <div className="font-serif text-2xl font-bold text-emerald-300 mt-1">
                  ₹{Number(reconciliation.totalPaidAmount || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-charcoal-card border border-amber-600/30">
                <span className="text-xs text-amber-400">Awaiting UPI Verification</span>
                <div className="font-serif text-2xl font-bold text-amber-300 mt-1">
                  {reconciliation.pendingUpiCount ?? 0}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-charcoal-card border border-rose-600/30">
                <span className="text-xs text-rose-400">Discrepancies Found</span>
                <div className="font-serif text-2xl font-bold text-rose-300 mt-1">
                  {Array.isArray(reconciliation.discrepancies) ? reconciliation.discrepancies.length : 0}
                </div>
              </div>
            </div>

            {Array.isArray(reconciliation.discrepancies) && reconciliation.discrepancies.length > 0 && (
              <div className="bg-charcoal-card border border-rose-600/30 rounded-2xl p-5 space-y-3">
                <h3 className="font-serif text-base font-semibold text-rose-300">
                  Order vs Payment Discrepancies
                </h3>
                <div className="space-y-2 text-xs">
                  {reconciliation.discrepancies.map((d: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-charcoal border border-charcoal-border flex flex-wrap justify-between gap-2"
                    >
                      <span className="font-mono font-bold text-gold">{d.orderNumber}</span>
                      <span className="text-warmwhite">{d.issue}</span>
                      <span className="text-beige-muted">Order: ₹{d.orderAmount}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* Invoice Snapshot Modal */}
      {selectedInvoice && (
        <div className="print-invoice-root fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal-950/85 backdrop-blur-md animate-fadeIn">
          <div className="print-invoice-card bg-white text-gray-900 p-8 rounded-3xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl relative">
            <button
              onClick={() => setSelectedInvoice(null)}
              className="absolute top-5 right-5 text-gray-400 hover:text-gray-900 transition-colors print:hidden"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex justify-between items-start border-b pb-4 mb-4">
              <div className="flex items-start space-x-3">
                <img
                  src="/brand-icon.jpg"
                  alt="Hestiia"
                  className="w-12 h-12 object-contain rounded-lg border border-gray-200 bg-black p-0.5"
                />
                <div>
                  <h2 className="text-xl font-serif font-bold text-gray-950 tracking-wider">
                    {selectedInvoice.restaurant.restaurantName}
                  </h2>
                  <p className="text-xs text-gray-600">{selectedInvoice.restaurant.address}</p>
                  <p className="text-xs text-gray-600">Phone: {selectedInvoice.restaurant.phone}</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 block">TAX INVOICE</span>
                <span className="text-xs font-mono font-bold text-gray-800">{selectedInvoice.invoice.invoiceNumber}</span>
                <span className="text-[10px] text-gray-500 block">
                  Date: {new Date(selectedInvoice.invoice.issuedAt).toLocaleDateString('en-IN')}
                </span>
              </div>
            </div>

            <div className="border-b pb-3 mb-3 text-xs grid grid-cols-2 gap-2 text-gray-700">
              <div>
                <strong>Billed To:</strong>
                <div>{selectedInvoice.invoice.customerName}</div>
                <div>{selectedInvoice.invoice.customerPhone}</div>
              </div>
              <div className="text-right">
                <strong>Order:</strong>
                <div>{selectedInvoice.invoice.orderNumber}</div>
                <div>Status: {selectedInvoice.invoice.paymentStatus.toUpperCase()}</div>
              </div>
            </div>

            <table className="w-full text-left text-xs mb-4">
              <thead>
                <tr className="border-b border-gray-300 font-bold text-gray-800">
                  <th className="py-2">Item Description</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {selectedInvoice.invoice.items.map((i, idx) => (
                  <tr key={idx}>
                    <td className="py-2">{i.name}</td>
                    <td className="py-2 text-center">{i.quantity}</td>
                    <td className="py-2 text-right">₹{i.price}</td>
                    <td className="py-2 text-right">₹{i.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t border-gray-300 pt-3 space-y-1 text-xs text-gray-700">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{selectedInvoice.invoice.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>GST ({selectedInvoice.restaurant.taxRatePercent}%)</span>
                <span>₹{selectedInvoice.invoice.taxAmount}</span>
              </div>
              {selectedInvoice.invoice.deliveryCharge > 0 && (
                <div className="flex justify-between">
                  <span>Delivery Charge</span>
                  <span>₹{selectedInvoice.invoice.deliveryCharge}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-gray-950 pt-2 border-t">
                <span>Grand Total (INR)</span>
                <span>₹{selectedInvoice.invoice.grandTotal}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-end space-x-3 print:hidden">
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 border rounded-xl text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                onClick={handlePrintInvoice}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center space-x-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual UPI Verification Modal */}
      {upiModalPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">Verify Manual UPI Payment</h3>
              <button onClick={() => setUpiModalPayment(null)} className="text-beige-muted hover:text-warmwhite">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-charcoal border border-charcoal-border rounded-xl p-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-beige-muted">Order Number:</span>
                <span className="font-mono font-bold text-warmwhite">{upiModalPayment.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-beige-muted">Amount:</span>
                <span className="font-bold text-gold">₹{upiModalPayment.amount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-beige-muted">Submitted UTR:</span>
                <span className="font-mono font-bold text-emerald-300">{upiModalPayment.upiUtr || '—'}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs text-beige-muted mb-1">Rejection Reason (only if rejecting)</label>
              <input
                type="text"
                value={upiRejectReason}
                onChange={(e) => setUpiRejectReason(e.target.value)}
                placeholder="e.g., UTR not matched in bank statement"
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite focus:outline-none focus:border-gold"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-charcoal-border">
              <button
                onClick={() => handleVerifyUpi(false)}
                disabled={verifyingUpi}
                className="px-4 py-2 bg-rose-950/60 border border-rose-600/50 text-rose-300 hover:bg-rose-900 font-semibold text-xs rounded-xl disabled:opacity-50"
              >
                Reject
              </button>
              <button
                onClick={() => handleVerifyUpi(true)}
                disabled={verifyingUpi}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl disabled:opacity-50"
              >
                {verifyingUpi ? 'Processing...' : 'Approve & Mark Paid'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {refundModalPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">
                Process Refund — {refundModalPayment.orderNumber}
              </h3>
              <button onClick={() => setRefundModalPayment(null)} className="text-beige-muted hover:text-warmwhite">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProcessRefund} className="space-y-4">
              <div>
                <label className="block text-xs text-beige-muted mb-1">
                  Refund Amount (₹, max ₹{refundModalPayment.amount})
                </label>
                <input
                  type="number"
                  min={1}
                  max={refundModalPayment.amount}
                  step="0.01"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs text-beige-muted mb-1">Refund Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g., Customer cancelled order, item unavailable"
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-charcoal-border">
                <button
                  type="button"
                  onClick={() => setRefundModalPayment(null)}
                  className="px-4 py-2 text-xs text-beige-muted border border-charcoal-border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingRefund}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl disabled:opacity-50"
                >
                  {processingRefund ? 'Processing...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
