'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { X, Sparkles } from 'lucide-react';
import { adminApi } from '../../services/adminApi';
import { invalidateApiCache } from '../../services/apiClient';
import { DeliveryAssignment, DeliveryRider } from '../../types';
import { useToast } from '../common/ToastContext';

interface AssignSavedRiderModalProps {
  isOpen: boolean;
  orderNumber: string;
  /** Optional preloaded saved riders list. If omitted, modal fetches them automatically when opened. */
  riders?: DeliveryRider[];
  /** Optional shortcut handler to open the Add Rider modal (used on Delivery Dispatch page). */
  onAddRiderClick?: () => void;
  /** Allow hiding the "+ Add Rider First" button for Manager accounts if needed. */
  canAddRider?: boolean;
  onClose: () => void;
  onAssigned: (assignment: DeliveryAssignment) => void;
}

/**
 * Reusable modal that strictly assigns one of the saved delivery riders to a locked order number.
 * Used inline on both Order Details (/admin/orders/[id]) and Delivery Dispatch (/admin/delivery).
 */
export const AssignSavedRiderModal: React.FC<AssignSavedRiderModalProps> = ({
  isOpen,
  orderNumber,
  riders: externalRiders,
  onAddRiderClick,
  canAddRider = true,
  onClose,
  onAssigned,
}) => {
  const { success, error } = useToast();
  const [fetchedRiders, setFetchedRiders] = useState<DeliveryRider[]>([]);
  const [isLoadingRiders, setIsLoadingRiders] = useState(false);
  const [selectedRiderId, setSelectedRiderId] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(35);
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  const riders = externalRiders ?? fetchedRiders;

  useEffect(() => {
    if (!isOpen) return;
    setEstimatedMinutes(35);
    setDeliveryNotes('');

    if (externalRiders) {
      setSelectedRiderId(externalRiders[0]?.id || '');
      return;
    }

    setIsLoadingRiders(true);
    adminApi
      .getDeliveryRiders()
      .then((res) => {
        if (res.success && Array.isArray(res.riders)) {
          setFetchedRiders(res.riders);
          setSelectedRiderId(res.riders[0]?.id || '');
        }
      })
      .catch((err: any) => {
        error(err?.message || 'Could not load saved delivery riders.');
      })
      .finally(() => {
        setIsLoadingRiders(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, orderNumber, externalRiders]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderNumber.trim()) {
      error('Order number is missing.');
      return;
    }
    const chosenRider = riders.find((r) => r.id === selectedRiderId);
    if (!chosenRider) {
      error('Please select a saved delivery rider.');
      return;
    }

    try {
      setIsAssigning(true);
      const res = await adminApi.assignDeliveryRider(orderNumber.trim(), {
        riderName: chosenRider.name,
        riderPhone: chosenRider.phone,
        vehicleNumber: chosenRider.vehicleNumber || undefined,
        estimatedMinutes: Number(estimatedMinutes) || 35,
        deliveryNotes: deliveryNotes.trim() || undefined,
      });
      if (res.success) {
        success(res.message || `${chosenRider.name} assigned to ${orderNumber}.`);
        invalidateApiCache('/delivery');
        onAssigned(res.assignment);
        onClose();
      }
    } catch (err: any) {
      error(err?.message || 'Failed to assign delivery rider.');
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative w-full max-w-md bg-charcoal-card border border-gold/40 rounded-3xl p-6 shadow-2xl z-10 text-xs space-y-4">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-beige hover:text-warmwhite cursor-pointer"
          aria-label="Close assign rider modal"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 className="font-serif text-xl font-bold text-warmwhite">Assign Saved Rider</h2>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-beige mb-1 font-medium">Order Number</label>
            <div className="w-full px-3 py-2.5 rounded-xl bg-gold/10 border border-gold/40 text-gold font-mono font-bold text-xs flex items-center justify-between">
              <span>{orderNumber}</span>
              <span className="text-[10px] font-sans uppercase tracking-wider text-beige-muted">Locked</span>
            </div>
          </div>

          {isLoadingRiders ? (
            <div className="p-4 rounded-xl bg-charcoal border border-charcoal-border text-beige-muted text-center">
              Loading saved riders...
            </div>
          ) : riders.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 text-amber-200 space-y-2">
              <p>No saved delivery riders found. Add a rider first to assign this order.</p>
              {canAddRider &&
                (onAddRiderClick ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAddRiderClick();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-gold text-charcoal-950 font-bold text-[11px] uppercase cursor-pointer"
                  >
                    + Add Rider First
                  </button>
                ) : (
                  <Link
                    href="/admin/delivery"
                    onClick={onClose}
                    className="inline-block px-3 py-1.5 rounded-lg bg-gold text-charcoal-950 font-bold text-[11px] uppercase"
                  >
                    Open Delivery Dispatch →
                  </Link>
                ))}
            </div>
          ) : (
            <div>
              <label className="block text-beige mb-1 font-medium">Select Saved Rider *</label>
              <select
                required
                value={selectedRiderId}
                onChange={(e) => setSelectedRiderId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-charcoal border border-gold/40 text-warmwhite focus:border-gold focus:outline-none"
              >
                <option value="">-- Choose a saved rider --</option>
                {riders.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} — {r.phone}
                    {r.vehicleNumber ? ` (${r.vehicleNumber})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-beige mb-1 font-medium">Est. Minutes</label>
            <input
              type="number"
              min="5"
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-beige mb-1 font-medium">Dispatch Notes</label>
            <input
              type="text"
              placeholder="Call customer at gate..."
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-charcoal border border-charcoal-border text-warmwhite focus:border-gold focus:outline-none"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-3 border-t border-charcoal-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-charcoal-border text-beige hover:text-warmwhite cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isAssigning || isLoadingRiders || riders.length === 0 || !selectedRiderId}
              className="px-5 py-2 rounded-xl bg-gold hover:bg-gold-light text-charcoal-950 font-bold uppercase tracking-wider inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAssigning ? 'Assigning...' : 'Assign Rider'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
