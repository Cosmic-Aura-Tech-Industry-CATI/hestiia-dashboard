'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  Search,
  Phone,
  Mail,
  Calendar,
  Users,
  X,
  Send,
  RotateCcw,
  ExternalLink,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { EventInquiry, EventInquiryStatus } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastContext';

const STATUS_META: Record<EventInquiryStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-amber-950/50 text-amber-300 border-amber-600/40' },
  contacted: { label: 'Contacted', cls: 'bg-blue-950/50 text-blue-300 border-blue-600/40' },
  confirmed: { label: 'Confirmed', cls: 'bg-emerald-950/50 text-emerald-300 border-emerald-600/40' },
  rejected: { label: 'Rejected', cls: 'bg-rose-950/50 text-rose-300 border-rose-600/40' },
  completed: { label: 'Completed', cls: 'bg-purple-950/50 text-purple-300 border-purple-600/40' },
};

const STATUS_OPTIONS: EventInquiryStatus[] = ['pending', 'contacted', 'confirmed', 'rejected', 'completed'];

function buildWhatsAppLink(inq: EventInquiry): string {
  const cleanPhone = inq.phone.replace(/\D/g, '');
  const dateStr = new Date(inq.preferred_date).toLocaleDateString('en-IN');
  const msg =
    inq.status === 'confirmed'
      ? `Namaste ${inq.customer_name}! Your ${inq.event_type} booking at Hestiia Restaurant for ${inq.expected_attendees} guests on ${dateStr} is CONFIRMED.`
      : `Namaste ${inq.customer_name}! Thank you for your ${inq.event_type} inquiry at Hestiia Restaurant for ${inq.expected_attendees} guests on ${dateStr}. Our events team would love to discuss packages with you.`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
}

export const EventInquiries: React.FC = () => {
  const { toast } = useToast();
  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, message: string) => toast(message, type, title),
    [toast]
  );

  const [inquiries, setInquiries] = useState<EventInquiry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Detail & Action Modal
  const [selected, setSelected] = useState<EventInquiry | null>(null);
  const [nextStatus, setNextStatus] = useState<EventInquiryStatus>('pending');
  const [timeSlot, setTimeSlot] = useState('19:00');
  const [notes, setNotes] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  const fetchInquiries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getEventInquiries({
        page,
        limit,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: searchQuery || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setInquiries(res.inquiries || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      showToast('error', 'Failed to load inquiries', err?.message || 'Could not fetch event inquiries.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, searchQuery, startDate, endDate, showToast]);

  useEffect(() => {
    fetchInquiries();
  }, [fetchInquiries]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  const resetFilters = () => {
    setStatusFilter('all');
    setSearchInput('');
    setSearchQuery('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const openDetailModal = (inq: EventInquiry) => {
    setSelected(inq);
    setNextStatus(inq.status);
    setNotes(inq.admin_notes || '');
    setTimeSlot('19:00');
  };

  const handleUpdateStatus = async () => {
    if (!selected) return;
    setSavingStatus(true);
    try {
      const res = await adminApi.updateEventInquiryStatus(
        selected.id,
        nextStatus,
        nextStatus === 'confirmed' ? { timeSlot } : undefined
      );
      setSelected(res.inquiry);
      showToast(
        'success',
        'Status updated',
        res.inquiry.booking_id
          ? `Inquiry confirmed and synced with Table Booking (${res.inquiry.booking_id}).`
          : `Inquiry status updated to ${nextStatus}.`
      );
      fetchInquiries();
    } catch (err: any) {
      showToast('error', 'Update failed', err?.message || 'Could not update status.');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selected) return;
    setSavingNotes(true);
    try {
      const res = await adminApi.updateEventInquiryNotes(selected.id, notes);
      setSelected(res.inquiry);
      showToast('success', 'Notes saved', 'Internal staff notes updated.');
      fetchInquiries();
    } catch (err: any) {
      showToast('error', 'Save failed', err?.message || 'Could not save notes.');
    } finally {
      setSavingNotes(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="Event Booking Inquiries"
        subtitle="Review customer event requests, update status, add internal notes, and sync confirmed events with Table Bookings."
      />

      {/* Filter Bar */}
      <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-beige-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search customer name, phone, or event type..."
            className="w-full pl-10 pr-4 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite placeholder:text-beige-muted focus:outline-none focus:border-gold"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {STATUS_META[st].label}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
          />

          {(statusFilter !== 'all' || searchQuery || startDate || endDate) && (
            <button
              onClick={resetFilters}
              className="inline-flex items-center space-x-1.5 px-3 py-2 text-xs text-beige-muted hover:text-warmwhite border border-charcoal-border rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Inquiries Table */}
      {loading ? (
        <LoadingState message="Loading event inquiries..." />
      ) : inquiries.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-7 h-7" />}
          title="No event inquiries found"
          description="Customer event booking inquiries submitted from the website will appear here."
        />
      ) : (
        <div className="bg-charcoal-card border border-charcoal-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-charcoal-border text-[11px] uppercase tracking-wider text-beige-muted bg-charcoal/50">
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Event Type</th>
                  <th className="py-3.5 px-4">Preferred Date</th>
                  <th className="py-3.5 px-4">Attendees</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Linked Booking</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-border text-sm">
                {inquiries.map((inq) => {
                  const meta = STATUS_META[inq.status] || STATUS_META.pending;
                  return (
                    <tr key={inq.id} className="hover:bg-charcoal/30 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-warmwhite">{inq.customer_name}</div>
                        <div className="text-xs text-beige-muted flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-gold" />
                            {inq.phone}
                          </span>
                          {inq.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3 text-gold" />
                              {inq.email}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-warmwhite">{inq.event_type}</td>
                      <td className="py-3.5 px-4 text-beige-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-gold" />
                          {new Date(inq.preferred_date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-warmwhite">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-gold" />
                          {inq.expected_attendees}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {inq.booking_id ? (
                          <Link
                            href="/admin/bookings"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-emerald-950/40 text-emerald-300 border border-emerald-600/30 rounded-lg hover:border-emerald-400"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Synced</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          <span className="text-xs text-beige-muted">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        <a
                          href={buildWhatsAppLink(inq)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-emerald-950/40 border border-emerald-600/40 text-emerald-300 rounded-lg hover:bg-emerald-900/50"
                        >
                          <Send className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          onClick={() => openDetailModal(inq)}
                          className="px-3 py-1.5 text-xs font-medium bg-gold/15 border border-gold/40 text-gold rounded-lg hover:bg-gold hover:text-charcoal transition-colors"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-beige-muted">
          <span>
            Showing page {page} of {totalPages} ({total} total inquiries)
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 border border-charcoal-border rounded-lg disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 border border-charcoal-border rounded-lg disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Manage Inquiry Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-warmwhite">{selected.customer_name}</h2>
                <p className="text-xs text-beige-muted mt-0.5">
                  {selected.event_type} • {selected.expected_attendees} Guests •{' '}
                  {new Date(selected.preferred_date).toLocaleDateString('en-IN')}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="text-beige-muted hover:text-warmwhite">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer Details */}
            <div className="bg-charcoal/60 border border-charcoal-border rounded-xl p-4 space-y-2 text-xs">
              <div className="flex flex-wrap gap-4 text-warmwhite">
                <span>
                  <strong className="text-gold">Phone:</strong> {selected.phone}
                </span>
                {selected.email && (
                  <span>
                    <strong className="text-gold">Email:</strong> {selected.email}
                  </span>
                )}
              </div>
              {selected.requirements && (
                <p className="text-beige-muted">
                  <strong className="text-warmwhite">Requirements:</strong> {selected.requirements}
                </p>
              )}
              {selected.message && (
                <p className="text-beige-muted">
                  <strong className="text-warmwhite">Message:</strong> {selected.message}
                </p>
              )}
              {selected.booking_id && (
                <p className="text-emerald-300 pt-1">
                  <strong>Linked Table Booking ID:</strong> {selected.booking_id}
                </p>
              )}
            </div>

            {/* Status Workflow */}
            <div className="space-y-3 border-t border-charcoal-border pt-4">
              <label className="block text-xs font-medium text-beige-muted">Update Inquiry Status</label>
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as EventInquiryStatus)}
                  className="flex-1 px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_META[st].label}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleUpdateStatus}
                  disabled={savingStatus}
                  className="px-4 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-sm rounded-xl disabled:opacity-50"
                >
                  {savingStatus ? 'Updating...' : 'Save Status'}
                </button>
              </div>

              {nextStatus === 'confirmed' && !selected.booking_id && (
                <div className="flex items-center gap-3 bg-emerald-950/30 border border-emerald-700/40 rounded-xl p-3 text-xs">
                  <Clock className="w-4 h-4 text-emerald-300 shrink-0" />
                  <div className="flex-1">
                    <span className="text-emerald-200 block">
                      Confirming will automatically create a linked Table Booking.
                    </span>
                  </div>
                  <input
                    type="time"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="px-2.5 py-1 bg-charcoal border border-charcoal-border rounded-lg text-warmwhite"
                  />
                </div>
              )}
            </div>

            {/* Internal Admin Notes */}
            <div className="space-y-2 border-t border-charcoal-border pt-4">
              <label className="block text-xs font-medium text-beige-muted">Internal Staff Notes</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add follow-up notes, quoted package price, menu preferences..."
                className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
              />
              <div className="flex justify-end">
                <button
                  onClick={handleSaveNotes}
                  disabled={savingNotes}
                  className="px-4 py-2 bg-charcoal border border-gold/50 text-gold hover:bg-gold hover:text-charcoal font-semibold text-xs rounded-xl transition-colors disabled:opacity-50"
                >
                  {savingNotes ? 'Saving...' : 'Save Notes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
