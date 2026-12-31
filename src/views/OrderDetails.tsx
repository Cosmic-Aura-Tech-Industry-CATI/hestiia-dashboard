'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Printer,
  Phone,
  Mail,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  User,
  ShoppingBag,
  FileText,
  Calendar,
  Send,
  Sparkles,
  X,
  AlertTriangle,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { Order, Payment, Invoice, RestaurantSettings, DeliveryAssignment } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingState } from '../components/common/LoadingState';
import { useToast } from '../components/common/ToastContext';
import { AssignSavedRiderModal } from '../components/delivery/AssignSavedRiderModal';

export const OrderDetails: React.FC = () => {
  const params = useParams();
  const id = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';
  const [order, setOrder] = useState<Order | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [deliveryTracking, setDeliveryTracking] = useState<DeliveryAssignment | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [statusNote, setStatusNote] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Cancellation Modal States
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReasonPreset, setCancelReasonPreset] = useState('Customer requested cancellation');
  const [customReason, setCustomReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);

  const { success, error } = useToast();
  const router = useRouter();

  const fetchOrderData = async () => {
    if (!id) return;
    try {
      setIsLoading(true);
      const [res, settingsRes] = await Promise.all([
        adminApi.getOrderDetails(id),
        adminApi.getSettings().catch(() => null),
      ]);
      if (res.success) {
        setOrder(res.order);
        setPayment(res.payment || null);
        setInvoice(res.invoice || null);
        if (res.order.fulfillmentType === 'delivery' && res.order.orderNumber) {
          adminApi
            .trackDeliveryByOrder(res.order.orderNumber)
            .then((dRes) => {
              if (dRes.success && dRes.tracking) setDeliveryTracking(dRes.tracking);
            })
            .catch(() => {});
        }
      }
      if (settingsRes && settingsRes.success) {
        setSettings(settingsRes.settings);
      }
    } catch (err: any) {
      error(err.message || 'Failed to fetch order details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrderData();
  }, [id]);

  const handleUpdateStatus = async (newStatus: string) => {
    if (!order) return;
    try {
      setIsUpdating(true);
      const res = await adminApi.updateOrderStatus(order.id, newStatus, statusNote);
      if (res.success) {
        setOrder(res.order);
        setStatusNote('');
        success(`Order status updated to ${newStatus.toUpperCase()}`);
      }
    } catch (err: any) {
      error(err.message || 'Failed to update order status.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!order) return;
    const finalReason = cancelReasonPreset === 'Other' ? (customReason.trim() || 'Staff voided order') : cancelReasonPreset;
    try {
      setIsCancelling(true);
      const res = await adminApi.cancelOrder(order.id, finalReason);
      if (res.success) {
        setOrder(res.order);
        setIsCancelModalOpen(false);
        success('Order cancelled successfully.');
      }
    } catch (err: any) {
      error(err.message || 'Failed to cancel order.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleMarkPaymentPaid = async () => {
    if (!order) return;
    try {
      setIsUpdating(true);
      const res = await adminApi.updateOrderPayment(order.id, 'paid', 'Staff Counter');
      if (res.success) {
        setOrder(res.order);
        if (payment) setPayment({ ...payment, paymentStatus: 'paid' });
        success('Payment recorded as Paid in full.');
      }
    } catch (err: any) {
      error(err.message || 'Failed to record payment.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handlePrintReceipt = () => {
    if (!order) return;

    const esc = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const storeName = esc(settings?.restaurantName || 'HESTIIA RESTAURANT');
    const storeAddress = esc(settings?.address || 'PAC Road, Shyam Nagar, Kanpur, UP 208013');
    const storePhone = esc(settings?.phone || '+91 78808 40622');
    const gstin = settings?.gstin ? `<div>GSTIN: ${esc(settings.gstin)}</div>` : '';
    const orderDate = new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    const itemsRows = order.items
      .map(
        (item) => `
        <tr>
          <td class="item-name">${esc(item.name)}</td>
          <td class="num">${item.quantity}</td>
          <td class="num">₹${Number(item.price).toFixed(2)}</td>
          <td class="num">₹${Number(item.total).toFixed(2)}</td>
        </tr>`
      )
      .join('');

    const receiptHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt - ${esc(order.orderNumber)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace;
      color: #111;
      background: #fff;
      width: 72mm;
      margin: 0 auto;
      padding: 8px 4px;
      font-size: 12px;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .title { font-size: 15px; font-weight: 700; letter-spacing: 0.5px; }
    .sub { font-size: 10px; color: #333; }
    .divider { border-top: 1px dashed #333; margin: 8px 0; }
    .meta { font-size: 11px; }
    .meta div { display: flex; justify-content: space-between; gap: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { text-align: left; border-bottom: 1px dashed #333; padding: 4px 0; }
    td { padding: 4px 0; vertical-align: top; }
    .num { text-align: right; white-space: nowrap; }
    .item-name { padding-right: 6px; word-break: break-word; }
    .totals { font-size: 11px; }
    .totals div { display: flex; justify-content: space-between; margin: 2px 0; }
    .grand { font-size: 14px; font-weight: 700; border-top: 1px dashed #333; border-bottom: 1px dashed #333; padding: 5px 0; margin-top: 4px; }
    .notes { font-size: 10px; margin-top: 6px; padding: 4px; border: 1px dashed #666; }
    .footer { margin-top: 10px; font-size: 10px; text-align: center; }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">${storeName}</div>
    <div class="sub">${storeAddress}</div>
    <div class="sub">Tel: ${storePhone}</div>
    ${gstin}
  </div>
  <div class="divider"></div>
  <div class="meta">
    <div><span>Order #:</span><span class="bold">${esc(order.orderNumber)}</span></div>
    <div><span>Invoice #:</span><span>${esc(invoice?.invoiceNumber || order.invoiceNumber || `INV-${order.orderNumber}`)}</span></div>
    <div><span>Date:</span><span>${esc(orderDate)}</span></div>
    <div><span>Type:</span><span style="text-transform:uppercase">${esc(order.fulfillmentType)}</span></div>
    <div><span>Customer:</span><span>${esc(order.customerName)}</span></div>
    <div><span>Phone:</span><span>${esc(order.customerPhone)}</span></div>
    ${order.deliveryAddress ? `<div><span>Address:</span><span style="text-align:right;max-width:44mm">${esc(order.deliveryAddress)}</span></div>` : ''}
  </div>
  <div class="divider"></div>
  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th class="num">Qty</th>
        <th class="num">Rate</th>
        <th class="num">Amt</th>
      </tr>
    </thead>
    <tbody>
      ${itemsRows}
    </tbody>
  </table>
  <div class="divider"></div>
  <div class="totals">
    <div><span>Subtotal</span><span>₹${Number(order.subtotal).toFixed(2)}</span></div>
    <div><span>GST (${settings?.taxRatePercent ?? 5}%)</span><span>₹${Number(order.taxAmount).toFixed(2)}</span></div>
    ${Number(order.deliveryCharge) > 0 ? `<div><span>Delivery Fee</span><span>₹${Number(order.deliveryCharge).toFixed(2)}</span></div>` : ''}
    ${Number(order.discountAmount) > 0 ? `<div><span>Discount</span><span>-₹${Number(order.discountAmount).toFixed(2)}</span></div>` : ''}
    <div class="grand"><span>GRAND TOTAL</span><span>₹${Number(order.grandTotal).toFixed(2)}</span></div>
    <div style="margin-top:4px"><span>Payment:</span><span style="text-transform:uppercase">${esc(order.paymentMethod)} (${esc(order.paymentStatus)})</span></div>
  </div>
  ${order.notes ? `<div class="notes"><span class="bold">Note:</span> ${esc(order.notes)}</div>` : ''}
  <div class="divider"></div>
  <div class="footer">
    <div class="bold">Thank you for dining with Hestiia!</div>
    <div>Pure Vegetarian Culinary Sanctuary</div>
  </div>
  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=420,height=680');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(receiptHtml);
      printWin.document.close();
    } else {
      // Fallback if popup is blocked: open the built-in invoice modal
      setShowPrintModal(true);
    }
  };

  if (isLoading) {
    return <LoadingState message="Fetching comprehensive order profile..." />;
  }

  if (!order) {
    return (
      <div className="p-8 text-center bg-charcoal-card border border-charcoal-border rounded-3xl">
        <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
        <h2 className="font-serif text-xl font-bold text-warmwhite">Order Not Found</h2>
        <p className="text-xs text-beige my-2">The requested order number could not be retrieved.</p>
        <Link
          href="/admin/orders"
          className="mt-3 inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-gold text-charcoal-950 font-bold text-xs uppercase"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Orders List</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-charcoal-border">
        <div className="flex items-center space-x-3">
          <button
            onClick={() => router.push('/admin/orders')}
            className="p-2 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold text-beige hover:text-warmwhite transition-colors"
            title="Back to Orders"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="font-serif text-2xl font-bold text-warmwhite">{order.orderNumber}</h1>
              <StatusBadge status={order.orderStatus} type="order" />
              <StatusBadge status={order.paymentStatus} type="payment" />
            </div>
            <p className="text-xs text-beige mt-0.5">
              Placed on {new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => setShowPrintModal(true)}
            className="px-3.5 py-2 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold/40 text-gold text-xs font-semibold flex items-center space-x-1.5 transition-all shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Print Tax Invoice</span>
          </button>
        </div>
      </div>

      {/* Cancellation Banner if Order is Cancelled */}
      {order.orderStatus === 'cancelled' && (
        <div className="mb-6 p-4 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-200 flex items-start space-x-3 shadow-lg backdrop-blur-md">
          <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <h4 className="font-serif font-bold text-sm text-rose-300">Order Voided / Cancelled</h4>
            <p className="mt-1 text-rose-200/90">
              <strong>Reason:</strong> {order.cancellationReason || 'No specific reason provided.'}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-rose-300/70">
              {order.cancelledAt && (
                <span>Cancelled On: {new Date(order.cancelledAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
              )}
              {order.cancelledBy && (
                <span>Cancelled By: <strong className="text-rose-200">{order.cancelledBy}</strong></span>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Ordered Items & Financial Totals */}
        <div className="lg:col-span-2 space-y-6">
          {/* Ordered Dishes Card */}
          <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md">
            <h2 className="font-serif text-lg font-semibold text-warmwhite mb-4 flex items-center space-x-2">
              <ShoppingBag className="w-5 h-5 text-gold" />
              <span>Itemized Culinary Order Snapshot</span>
            </h2>

            <div className="divide-y divide-charcoal-border/60">
              {order.items.map((item, idx) => (
                <div key={idx} className="py-3.5 flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-12 h-12 rounded-xl bg-charcoal overflow-hidden border border-charcoal-border flex-shrink-0">
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <h4 className="font-serif font-bold text-warmwhite text-sm">{item.name}</h4>
                      <p className="text-xs text-beige-muted">
                        ₹{item.price} x {item.quantity} unit(s)
                      </p>
                    </div>
                  </div>
                  <div className="font-serif font-bold text-warmwhite text-base">
                    ₹{item.total}
                  </div>
                </div>
              ))}
            </div>

            {/* Billing Calculation Breakdown */}
            <div className="pt-4 mt-4 border-t border-charcoal-border space-y-2 text-xs">
              <div className="flex items-center justify-between text-beige">
                <span>Subtotal (Items)</span>
                <span className="font-medium text-warmwhite">₹{order.subtotal}</span>
              </div>
              <div className="flex items-center justify-between text-beige">
                <span>GST (5.0% Restaurant Services)</span>
                <span className="font-medium text-warmwhite">₹{order.taxAmount}</span>
              </div>
              {order.deliveryCharge > 0 && (
                <div className="flex items-center justify-between text-beige">
                  <span>Home Delivery Surcharge</span>
                  <span className="font-medium text-warmwhite">₹{order.deliveryCharge}</span>
                </div>
              )}
              {order.discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-400">
                  <span>Promotional Discount</span>
                  <span className="font-medium">-₹{order.discountAmount}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm font-bold text-warmwhite pt-2 border-t border-charcoal-border/70 font-serif">
                <span>Total Chargeable (INR)</span>
                <span className="text-xl text-gold">₹{order.grandTotal}</span>
              </div>
            </div>
          </div>

          {/* Customer & Delivery Information Card */}
          <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md">
            <h2 className="font-serif text-lg font-semibold text-warmwhite mb-4 flex items-center space-x-2">
              <User className="w-5 h-5 text-gold" />
              <span>Customer & Fulfillment Information</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-beige-muted block mb-1">Customer Name</span>
                <span className="font-semibold text-warmwhite text-sm">{order.customerName}</span>
              </div>

              <div>
                <span className="text-beige-muted block mb-1">Contact Phone</span>
                <a
                  href={`tel:${order.customerPhone}`}
                  className="font-semibold text-gold hover:underline flex items-center space-x-1"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{order.customerPhone}</span>
                </a>
              </div>

              <div>
                <span className="text-beige-muted block mb-1">Fulfillment Channel</span>
                <span className="capitalize px-2.5 py-1 rounded-lg bg-charcoal border border-charcoal-border text-warmwhite font-medium inline-block">
                  {order.fulfillmentType}
                </span>
              </div>

              <div>
                <span className="text-beige-muted block mb-1">Delivery / Table Address</span>
                <span className="text-warmwhite flex items-start space-x-1">
                  <MapPin className="w-3.5 h-3.5 text-gold mt-0.5 flex-shrink-0" />
                  <span>{order.deliveryAddress || 'Pickup Counter'}</span>
                </span>
              </div>

              {order.notes && (
                <div className="sm:col-span-2 p-3 rounded-2xl bg-charcoal border border-charcoal-border">
                  <span className="text-gold font-semibold block mb-0.5">Kitchen / Chef Notes from Patron:</span>
                  <p className="text-warmwhite italic">"{order.notes}"</p>
                </div>
              )}
            </div>
          </div>

          {/* Status Timeline History */}
          <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md">
            <h2 className="font-serif text-lg font-semibold text-warmwhite mb-4 flex items-center space-x-2">
              <Clock className="w-5 h-5 text-gold" />
              <span>Order Transition Audit Trail</span>
            </h2>

            <div className="space-y-4">
              {order.statusHistory.map((item, idx) => (
                <div key={idx} className="flex items-start space-x-3 text-xs">
                  <div className="w-2 h-2 rounded-full bg-gold mt-1.5 flex-shrink-0 ring-4 ring-gold/20" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-warmwhite capitalize">{item.status.replace(/_/g, ' ')}</span>
                      <span className="text-[10px] text-beige-muted">
                        {new Date(item.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </span>
                    </div>
                    <p className="text-beige mt-0.5">{item.note}</p>
                    <span className="text-[10px] text-gold font-medium">Logged by: {item.actor}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Workflow Action Console */}
        <div className="space-y-6">
          {/* Status Transition Control */}
          {(() => {
            const hasRiderAssigned = Boolean(
              deliveryTracking?.riderName?.trim() && deliveryTracking?.riderPhone?.trim()
            );
            const canAssignRider = ['pending', 'confirmed', 'preparing', 'ready_for_pickup'].includes(order.orderStatus);
            const canDispatchDelivery =
              order.fulfillmentType === 'delivery' &&
              ['confirmed', 'preparing', 'ready_for_pickup'].includes(order.orderStatus) &&
              hasRiderAssigned;

            return (
              <>
                {order.fulfillmentType === 'delivery' && (
                  <div className="p-5 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif text-base font-semibold text-warmwhite flex items-center space-x-2">
                        <Truck className="w-4 h-4 text-gold" />
                        <span>Delivery Dispatch</span>
                      </h3>
                      {canAssignRider && !hasRiderAssigned ? (
                        <button
                          type="button"
                          onClick={() => setIsAssignModalOpen(true)}
                          className="text-[11px] font-semibold text-gold hover:underline cursor-pointer"
                        >
                          Assign Rider →
                        </button>
                      ) : (
                        <Link
                          href="/admin/delivery"
                          className="text-[11px] font-semibold text-gold hover:underline"
                        >
                          Open Dispatch Console →
                        </Link>
                      )}
                    </div>
                    {hasRiderAssigned && deliveryTracking ? (
                      <div className="p-3 rounded-2xl bg-charcoal border border-charcoal-border space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-warmwhite">{deliveryTracking.riderName}</span>
                          <span className="text-[10px] uppercase font-bold text-gold">
                            {deliveryTracking.trackingStatus.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-beige">
                          {deliveryTracking.riderPhone}
                          {deliveryTracking.vehicleNumber ? ` • ${deliveryTracking.vehicleNumber}` : ''}
                        </div>
                        {deliveryTracking.otp && (
                          <div className="text-[11px] text-emerald-300 font-mono">
                            Delivery OTP: {deliveryTracking.otp}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-beige-muted">
                        No rider assigned yet for {order.orderNumber}. Assign a saved rider to enable dispatch.
                      </p>
                    )}
                  </div>
                )}

                <div className="p-6 rounded-3xl bg-charcoal-card border border-gold/40 shadow-xl space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-gold" />
                    <span>Kitchen Stage Progression</span>
                  </h3>

                  <p className="text-xs text-beige leading-relaxed">
                    Advance this order through official fulfillment milestones.
                  </p>

                  <div className="space-y-2">
                    {order.orderStatus === 'pending' && (
                      <button
                        disabled={isUpdating}
                        onClick={() => handleUpdateStatus('confirmed')}
                        className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50"
                      >
                        Accept & Confirm Order
                      </button>
                    )}

                    {order.fulfillmentType === 'delivery' &&
                      ['confirmed', 'preparing', 'ready_for_pickup'].includes(order.orderStatus) && (
                        <>
                          <button
                            disabled={isUpdating || !canDispatchDelivery}
                            onClick={() => handleUpdateStatus('out_for_delivery')}
                            title={!hasRiderAssigned ? 'Assign a delivery rider first' : 'Dispatch order'}
                            className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-md ${
                              canDispatchDelivery
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                                : 'bg-charcoal border border-charcoal-border text-beige-muted cursor-not-allowed opacity-60'
                            }`}
                          >
                            Dispatch with Delivery Partner
                          </button>
                          {!hasRiderAssigned && (
                            <p className="text-[11px] text-amber-300/90 text-center">
                              Assign a delivery rider first to enable dispatch.{' '}
                              <button
                                type="button"
                                onClick={() => setIsAssignModalOpen(true)}
                                className="underline font-semibold text-gold cursor-pointer"
                              >
                                Assign Rider →
                              </button>
                            </p>
                          )}
                        </>
                      )}

                    {order.fulfillmentType !== 'delivery' &&
                      ['confirmed', 'preparing'].includes(order.orderStatus) && (
                        <button
                          disabled={isUpdating}
                          onClick={() => handleUpdateStatus('ready_for_pickup')}
                          className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-50"
                        >
                          Mark Ready for Pickup
                        </button>
                      )}

                    {order.orderStatus === 'out_for_delivery' && (
                      <div className="w-full py-2.5 px-3 rounded-xl bg-indigo-950/50 border border-indigo-500/40 text-indigo-300 font-semibold text-xs text-center">
                        Out for Delivery — Track in Dispatch Console
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handlePrintReceipt}
                      className="w-full py-2.5 px-3 rounded-xl bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Receipt</span>
                    </button>
                  </div>

                  {/* Note input */}
                  <div className="pt-2">
                    <label className="block text-[11px] text-beige-muted mb-1 font-medium">Add Optional Milestone Note</label>
                    <input
                      type="text"
                      placeholder="e.g. Assigned to delivery captain Ramesh"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-charcoal border border-charcoal-border text-xs text-warmwhite focus:border-gold focus:outline-none"
                    />
                  </div>
                </div>
              </>
            );
          })()}

          {/* Payment Reconciliation Card */}
          <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md space-y-4 text-xs">
            <h3 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
              <CreditCard className="w-5 h-5 text-gold" />
              <span>Payment Details</span>
            </h3>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-beige-muted">Payment Method</span>
                <span className="uppercase font-semibold text-warmwhite">{order.paymentMethod}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-beige-muted">Payment Status</span>
                <StatusBadge status={order.paymentStatus} type="payment" />
              </div>

              {payment?.gatewayTransactionReference && (
                <div className="flex items-center justify-between">
                  <span className="text-beige-muted">Gateway Ref</span>
                  <span className="font-mono text-gold text-[11px]">{payment.gatewayTransactionReference}</span>
                </div>
              )}

              {order.paymentStatus !== 'paid' && (
                <div className="pt-2">
                  <button
                    disabled={isUpdating}
                    onClick={handleMarkPaymentPaid}
                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider transition-all"
                  >
                    Confirm Cash Received (Mark Paid)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Quick WhatsApp Notification Action */}
          <div className="p-6 rounded-3xl bg-charcoal-card border border-charcoal-border shadow-md space-y-3 text-xs">
            <h3 className="font-serif text-lg font-semibold text-warmwhite flex items-center space-x-2">
              <Send className="w-4 h-4 text-emerald-400" />
              <span>WhatsApp Patron Update</span>
            </h3>

            <p className="text-beige text-[11px] leading-relaxed">
              Send immediate order update receipt directly to customer's WhatsApp ({order.customerPhone}).
            </p>

            <a
              href={`https://wa.me/${order.customerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
                `Namaste ${order.customerName}! 🍽️ Your Hestiia Restaurant order *${order.orderNumber}* is currently *${order.orderStatus.toUpperCase()}*.\nTotal Amount: ₹${order.grandTotal}.\nThank you for choosing Hestiia!`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2 px-3 rounded-xl bg-forest hover:bg-green-600 text-white font-semibold text-xs flex items-center justify-center space-x-2 transition-all shadow-md"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Message Patron on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      {/* Cancellation Reason Modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal-950/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-charcoal-900 border border-rose-500/40 text-warmwhite p-6 rounded-3xl max-w-md w-full shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <div className="flex items-center space-x-2 text-rose-400">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-serif font-bold text-base text-warmwhite">Cancel / Void Order</h3>
              </div>
              <button
                onClick={() => setIsCancelModalOpen(false)}
                className="text-beige-muted hover:text-warmwhite transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-beige leading-relaxed">
              Are you sure you want to cancel order <strong className="text-gold">{order.orderNumber}</strong>? This action updates the kitchen board and records an audit event.
            </p>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-beige-muted">Select Cancellation Reason:</label>
              {[
                'Customer requested cancellation',
                'Out of stock / kitchen unavailable',
                'Payment verification failed / rejected',
                'Customer unreachable for delivery confirmation',
                'Other',
              ].map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center space-x-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                    cancelReasonPreset === reason
                      ? 'border-gold bg-gold/10 text-warmwhite font-medium'
                      : 'border-charcoal-border bg-charcoal text-beige hover:border-charcoal-border/80'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancelReason"
                    value={reason}
                    checked={cancelReasonPreset === reason}
                    onChange={() => setCancelReasonPreset(reason)}
                    className="accent-gold"
                  />
                  <span>{reason}</span>
                </label>
              ))}

              {cancelReasonPreset === 'Other' && (
                <div className="pt-2">
                  <label className="block text-[11px] text-beige-muted mb-1 font-medium">Specify Custom Reason:</label>
                  <textarea
                    rows={2}
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    placeholder="Enter detailed reason for cancellation..."
                    className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-xs text-warmwhite focus:border-gold focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-charcoal-border">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-charcoal border border-charcoal-border text-beige hover:text-warmwhite text-xs font-semibold transition-all"
              >
                Go Back
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleConfirmCancel}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md flex items-center space-x-1.5"
              >
                {isCancelling ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                    <span>Cancelling...</span>
                  </>
                ) : (
                  <span>Confirm Cancellation</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tax Invoice Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal-950/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-white text-gray-900 p-8 rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl relative">
            <div className="flex justify-between items-start border-b pb-4 mb-4">
              <div>
                <h2 className="text-xl font-serif font-bold text-gray-950 tracking-wider">
                  {settings?.restaurantName || 'HESTIIYA RESTAURANT'}
                </h2>
                <p className="text-xs text-gray-600">
                  {settings?.address || 'PAC Road, Shyam Nagar, Kanpur, UP 208013'}
                </p>
                <p className="text-xs text-gray-600">
                  Phone: {settings?.phone || '+91 78808 40622'} {settings?.gstin ? `| GSTIN: ${settings.gstin}` : ''}
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 block">TAX INVOICE</span>
                <span className="text-xs font-mono font-bold text-gray-800">
                  {invoice?.invoiceNumber || order.invoiceNumber || `INV-${order.orderNumber}`}
                </span>
                <span className="text-[10px] text-gray-500 block">Date: {new Date(order.createdAt).toLocaleDateString('en-IN')}</span>
              </div>
            </div>

            <div className="border-b pb-3 mb-3 text-xs grid grid-cols-2 gap-2 text-gray-700">
              <div>
                <strong>Billed To:</strong>
                <div>{order.customerName}</div>
                <div>{order.customerPhone}</div>
              </div>
              <div className="text-right">
                <strong>Delivery Mode:</strong>
                <div className="capitalize">{order.fulfillmentType}</div>
                <div>Payment: {order.paymentMethod.toUpperCase()} ({order.paymentStatus.toUpperCase()})</div>
              </div>
            </div>

            {/* Table */}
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
                {order.items.map((i, idx) => (
                  <tr key={idx}>
                    <td className="py-2">{i.name}</td>
                    <td className="py-2 text-center">{i.quantity}</td>
                    <td className="py-2 text-right">₹{i.price}</td>
                    <td className="py-2 text-right">₹{i.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="border-t border-gray-300 pt-3 space-y-1 text-xs text-gray-700">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{order.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>GST ({settings?.taxRatePercent ? `${settings.taxRatePercent}%` : '5.0%'})</span>
                <span>₹{order.taxAmount}</span>
              </div>
              {order.deliveryCharge > 0 && (
                <div className="flex justify-between">
                  <span>Delivery Charge</span>
                  <span>₹{order.deliveryCharge}</span>
                </div>
              )}
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-green-700 font-medium">
                  <span>Discount</span>
                  <span>-₹{order.discountAmount}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-gray-950 pt-2 border-t">
                <span>Total Due</span>
                <span>₹{order.grandTotal}</span>
              </div>
            </div>

            <div className="mt-6 text-center text-[10px] text-gray-500 italic">
              Thank you for dining with {settings?.restaurantName || 'Hestiia Restaurant'}! Powered by DIMISI Technologies.
            </div>

            <div className="mt-6 flex justify-end space-x-3 print:hidden">
              <button
                onClick={() => setShowPrintModal(false)}
                className="px-4 py-2 border rounded-xl text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                onClick={handlePrint}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md"
              >
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Assign Saved Rider Modal (no redirect to /admin/delivery) */}
      <AssignSavedRiderModal
        isOpen={isAssignModalOpen}
        orderNumber={order.orderNumber}
        onClose={() => setIsAssignModalOpen(false)}
        onAssigned={(assignment) => {
          setDeliveryTracking(assignment);
        }}
      />
    </div>
  );
};
