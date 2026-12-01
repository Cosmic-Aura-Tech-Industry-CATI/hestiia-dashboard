'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  CalendarDays,
  Plus,
  Search,
  MapPin,
  Users,
  Edit2,
  Trash2,
  Image as ImageIcon,
  Star,
  ArrowUp,
  ArrowDown,
  Upload,
  X,
  CheckCircle2,
  Archive,
  FileEdit,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { adminApi, ApiError } from '../services/adminApi';
import { AdminEvent, EventMediaItem, EventServiceItem, EventStatus } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useToast } from '../components/common/ToastContext';

const STATUS_BADGE_MAP: Record<EventStatus, { label: string; cls: string }> = {
  published: { label: 'Published', cls: 'bg-emerald-950/50 text-emerald-300 border-emerald-600/40' },
  draft: { label: 'Draft', cls: 'bg-amber-950/50 text-amber-300 border-amber-600/40' },
  archived: { label: 'Archived', cls: 'bg-slate-800/80 text-slate-300 border-slate-600/50' },
};

interface EventFormState {
  event_name: string;
  description: string;
  event_date: string;
  attendee_count: number;
  location: string;
  status: EventStatus;
  services_provided: EventServiceItem[];
}

const INITIAL_FORM: EventFormState = {
  event_name: '',
  description: '',
  event_date: new Date().toISOString().split('T')[0],
  attendee_count: 50,
  location: 'Hestiia Banquet & Lawn, Kanpur',
  status: 'draft',
  services_provided: [{ name: '', description: '' }],
};

export const EventsManagement: React.FC = () => {
  const { toast } = useToast();
  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, message: string) => toast(message, type, title),
    [toast]
  );

  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 12;

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AdminEvent | null>(null);
  const [form, setForm] = useState<EventFormState>(INITIAL_FORM);
  const [savingForm, setSavingForm] = useState(false);

  // Media Manager Modal
  const [mediaEvent, setMediaEvent] = useState<AdminEvent | null>(null);
  const [mediaList, setMediaList] = useState<EventMediaItem[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  // Delete Confirmation
  const [deleteTarget, setDeleteTarget] = useState<AdminEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getEvents({
        page,
        limit,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: searchQuery || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setEvents(res.events || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      showToast('error', 'Failed to load events', err?.message || 'Could not fetch events.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, searchQuery, startDate, endDate, showToast]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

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

  const openCreateModal = () => {
    setEditingEvent(null);
    setForm(INITIAL_FORM);
    setFormOpen(true);
  };

  const openEditModal = (ev: AdminEvent) => {
    setEditingEvent(ev);
    setForm({
      event_name: ev.event_name,
      description: ev.description,
      event_date: ev.event_date ? new Date(ev.event_date).toISOString().split('T')[0] : '',
      attendee_count: ev.attendee_count || 1,
      location: ev.location || 'Hestiia Banquet & Lawn, Kanpur',
      status: ev.status || 'draft',
      services_provided:
        ev.services_provided && ev.services_provided.length > 0
          ? ev.services_provided.map((s) => ({ name: s.name, description: s.description || '' }))
          : [{ name: '', description: '' }],
    });
    setFormOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.event_name.trim() || !form.description.trim()) {
      showToast('error', 'Missing fields', 'Event name and description are required.');
      return;
    }

    const cleanedServices = form.services_provided
      .map((s) => ({
        name: s.name.trim(),
        ...(s.description?.trim() ? { description: s.description.trim() } : {}),
      }))
      .filter((s) => s.name.length > 0);

    setSavingForm(true);
    try {
      if (editingEvent) {
        await adminApi.updateEvent(editingEvent.id, {
          event_name: form.event_name.trim(),
          description: form.description.trim(),
          event_date: form.event_date,
          attendee_count: Number(form.attendee_count),
          location: form.location.trim(),
          services_provided: cleanedServices,
        });
        showToast('success', 'Event updated', `"${form.event_name}" has been updated.`);
      } else {
        const res = await adminApi.createEvent({
          event_name: form.event_name.trim(),
          description: form.description.trim(),
          event_date: form.event_date,
          attendee_count: Number(form.attendee_count),
          location: form.location.trim(),
          status: form.status,
          services_provided: cleanedServices,
        });
        showToast('success', 'Event created', `"${form.event_name}" created. Upload photos to publish.`);
        if (res.event) {
          setFormOpen(false);
          await fetchEvents();
          openMediaManager(res.event);
          return;
        }
      }
      setFormOpen(false);
      fetchEvents();
    } catch (err: any) {
      showToast('error', 'Save failed', err?.message || 'Could not save event.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleStatusChange = async (ev: AdminEvent, nextStatus: EventStatus) => {
    try {
      await adminApi.updateEventStatus(ev.id, nextStatus);
      showToast('success', 'Status updated', `"${ev.event_name}" is now ${nextStatus}.`);
      fetchEvents();
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : err?.message || 'Could not update status.';
      showToast('error', 'Cannot update status', msg);
    }
  };

  const handleDeleteEvent = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteEvent(deleteTarget.id);
      showToast('success', 'Event deleted', `"${deleteTarget.event_name}" and its media were removed.`);
      setDeleteTarget(null);
      fetchEvents();
    } catch (err: any) {
      showToast('error', 'Delete failed', err?.message || 'Could not delete event.');
    } finally {
      setDeleting(false);
    }
  };

  // Media Manager handlers
  const openMediaManager = async (ev: AdminEvent) => {
    setMediaEvent(ev);
    setMediaLoading(true);
    try {
      const res = await adminApi.getEventPhotos(ev.id);
      setMediaList(res.media || []);
    } catch (err: any) {
      showToast('error', 'Media load failed', err?.message || 'Could not load event photographs.');
      setMediaList([]);
    } finally {
      setMediaLoading(false);
    }
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!mediaEvent || !files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      await adminApi.uploadEventPhotos(mediaEvent.id, Array.from(files));
      showToast('success', 'Photos uploaded', `${files.length} photograph(s) added.`);
      const res = await adminApi.getEventPhotos(mediaEvent.id);
      setMediaList(res.media || []);
      fetchEvents();
    } catch (err: any) {
      showToast('error', 'Upload failed', err?.message || 'Could not upload photographs.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleSetCover = async (mediaId: string) => {
    if (!mediaEvent) return;
    try {
      await adminApi.setEventCoverPhoto(mediaEvent.id, mediaId);
      showToast('success', 'Cover updated', 'Event cover photograph updated.');
      const res = await adminApi.getEventPhotos(mediaEvent.id);
      setMediaList(res.media || []);
      fetchEvents();
    } catch (err: any) {
      showToast('error', 'Failed', err?.message || 'Could not set cover image.');
    }
  };

  const handleDeletePhoto = async (mediaId: string) => {
    if (!mediaEvent) return;
    try {
      await adminApi.deleteEventPhoto(mediaEvent.id, mediaId);
      showToast('success', 'Photo removed', 'Photograph deleted.');
      const res = await adminApi.getEventPhotos(mediaEvent.id);
      setMediaList(res.media || []);
      fetchEvents();
    } catch (err: any) {
      showToast('error', 'Delete failed', err?.message || 'Could not delete photograph.');
    }
  };

  const handleMovePhoto = async (index: number, direction: -1 | 1) => {
    if (!mediaEvent) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= mediaList.length) return;

    const reordered = [...mediaList];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setMediaList(reordered);

    try {
      await adminApi.reorderEventPhotos(
        mediaEvent.id,
        reordered.map((m) => m.id)
      );
      showToast('success', 'Order saved', 'Photograph display order updated.');
    } catch (err: any) {
      showToast('error', 'Reorder failed', err?.message || 'Could not save order.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="Events Showcase & Media"
        subtitle="Manage curated events, services provided, and photo galleries shown on the customer website."
        action={
          <button
            onClick={openCreateModal}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-gold hover:bg-gold-light text-charcoal font-semibold text-sm rounded-xl transition-colors shadow-lg shadow-gold/10"
          >
            <Plus className="w-4 h-4" />
            <span>Create Event</span>
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-beige-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search event name or description..."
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
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
            title="Start Date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
            title="End Date"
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

      {/* Events List */}
      {loading ? (
        <LoadingState message="Loading curated events..." />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-7 h-7" />}
          title="No events found"
          description="Create your first showcased event and upload photographs to display it on the public website."
          action={
            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-gold text-charcoal font-semibold text-sm rounded-xl"
            >
              + Create Event
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {events.map((ev) => {
            const badge = STATUS_BADGE_MAP[ev.status] || STATUS_BADGE_MAP.draft;
            return (
              <div
                key={ev.id}
                className="bg-charcoal-card border border-charcoal-border rounded-2xl overflow-hidden flex flex-col justify-between hover:border-gold/40 transition-colors"
              >
                <div>
                  {/* Cover Image */}
                  <div className="relative h-48 bg-charcoal flex items-center justify-center overflow-hidden border-b border-charcoal-border">
                    {ev.cover_image ? (
                      <img
                        src={ev.cover_image}
                        alt={ev.event_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center text-beige-muted text-xs gap-1.5">
                        <ImageIcon className="w-8 h-8 opacity-40" />
                        <span>No Cover Photograph</span>
                      </div>
                    )}
                    <span
                      className={`absolute top-3 right-3 px-2.5 py-1 text-[11px] font-semibold rounded-full border ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Body */}
                  <div className="p-5 space-y-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-warmwhite line-clamp-1">
                        {ev.event_name}
                      </h3>
                      <p className="text-xs text-beige-muted mt-1 line-clamp-2">{ev.description}</p>
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs text-beige-muted">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5 text-gold" />
                        {new Date(ev.event_date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-gold" />
                        {ev.attendee_count} Guests
                      </span>
                    </div>

                    {ev.location && (
                      <div className="flex items-center gap-1.5 text-xs text-beige-muted">
                        <MapPin className="w-3.5 h-3.5 text-gold shrink-0" />
                        <span className="truncate">{ev.location}</span>
                      </div>
                    )}

                    {ev.services_provided && ev.services_provided.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {ev.services_provided.slice(0, 3).map((srv, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 text-[11px] bg-charcoal border border-charcoal-border rounded-md text-warmwhite/90"
                          >
                            {srv.name}
                          </span>
                        ))}
                        {ev.services_provided.length > 3 && (
                          <span className="px-2 py-0.5 text-[11px] text-gold">
                            +{ev.services_provided.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="px-5 py-3.5 border-t border-charcoal-border bg-charcoal/40 flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={() => openMediaManager(ev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-charcoal border border-charcoal-border hover:border-gold text-warmwhite rounded-lg transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-gold" />
                    <span>Photos</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {ev.status !== 'published' && (
                      <button
                        onClick={() => handleStatusChange(ev, 'published')}
                        title="Publish Event"
                        className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-950/50 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                    {ev.status === 'published' && (
                      <button
                        onClick={() => handleStatusChange(ev, 'draft')}
                        title="Move to Draft"
                        className="p-1.5 rounded-lg text-amber-400 hover:bg-amber-950/50 transition-colors"
                      >
                        <FileEdit className="w-4 h-4" />
                      </button>
                    )}
                    {ev.status !== 'archived' && (
                      <button
                        onClick={() => handleStatusChange(ev, 'archived')}
                        title="Archive Event"
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 transition-colors"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => openEditModal(ev)}
                      title="Edit Event"
                      className="p-1.5 rounded-lg text-beige-muted hover:text-gold hover:bg-charcoal transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(ev)}
                      title="Delete Event"
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-beige-muted">
          <span>
            Showing page {page} of {totalPages} ({total} total events)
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

      {/* Create / Edit Event Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-gold" />
                <h2 className="font-serif text-xl font-semibold text-warmwhite">
                  {editingEvent ? 'Edit Event Details' : 'Create New Event'}
                </h2>
              </div>
              <button onClick={() => setFormOpen(false)} className="text-beige-muted hover:text-warmwhite">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-beige-muted mb-1.5">Event Name *</label>
                <input
                  type="text"
                  required
                  value={form.event_name}
                  onChange={(e) => setForm({ ...form, event_name: e.target.value })}
                  placeholder="e.g., Royal Awadhi Wedding Reception"
                  className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-beige-muted mb-1.5">Event Date *</label>
                  <input
                    type="date"
                    required
                    value={form.event_date}
                    onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-beige-muted mb-1.5">Attendee Count *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.attendee_count}
                    onChange={(e) => setForm({ ...form, attendee_count: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-beige-muted mb-1.5">Venue / Location</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-beige-muted mb-1.5">Description *</label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe the celebration, culinary highlights, and ambiance..."
                  className="w-full px-3.5 py-2.5 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite focus:outline-none focus:border-gold"
                />
              </div>

              {/* Services Provided Builder */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-beige-muted">Services Provided</label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        services_provided: [...form.services_provided, { name: '', description: '' }],
                      })
                    }
                    className="text-xs text-gold hover:underline"
                  >
                    + Add Service
                  </button>
                </div>

                <div className="space-y-2">
                  {form.services_provided.map((srv, idx) => (
                    <div key={idx} className="flex gap-2 items-start">
                      <input
                        type="text"
                        placeholder="Service name (e.g., Live Chaat Counter)"
                        value={srv.name}
                        onChange={(e) => {
                          const next = [...form.services_provided];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setForm({ ...form, services_provided: next });
                        }}
                        className="flex-1 px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite focus:outline-none focus:border-gold"
                      />
                      <input
                        type="text"
                        placeholder="Short note (optional)"
                        value={srv.description || ''}
                        onChange={(e) => {
                          const next = [...form.services_provided];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setForm({ ...form, services_provided: next });
                        }}
                        className="flex-1 px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite focus:outline-none focus:border-gold"
                      />
                      {form.services_provided.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              services_provided: form.services_provided.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-2 text-rose-400 hover:bg-rose-950/40 rounded-lg"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-charcoal-border">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm text-beige-muted hover:text-warmwhite border border-charcoal-border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="px-5 py-2 bg-gold hover:bg-gold-light text-charcoal font-semibold text-sm rounded-xl disabled:opacity-50"
                >
                  {savingForm ? 'Saving...' : editingEvent ? 'Update Event' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Event Media Manager Modal */}
      {mediaEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-warmwhite">
                  Event Photographs — {mediaEvent.event_name}
                </h2>
                <p className="text-xs text-beige-muted mt-0.5">
                  Upload photos, set the cover image, and arrange display order. At least 1 photo is required before publishing.
                </p>
              </div>
              <button onClick={() => setMediaEvent(null)} className="text-beige-muted hover:text-warmwhite">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Upload Area */}
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-charcoal-border hover:border-gold/60 rounded-2xl p-6 cursor-pointer bg-charcoal/40 transition-colors">
              <Upload className="w-7 h-7 text-gold mb-2" />
              <span className="text-sm font-medium text-warmwhite">
                {uploadingPhotos ? 'Uploading photographs...' : 'Click to select photographs (multiple allowed)'}
              </span>
              <span className="text-xs text-beige-muted mt-1">JPG, PNG, WEBP supported</span>
              <input
                type="file"
                multiple
                accept="image/*"
                disabled={uploadingPhotos}
                onChange={(e) => handlePhotoUpload(e.target.files)}
                className="hidden"
              />
            </label>

            {/* Media Grid */}
            {mediaLoading ? (
              <LoadingState message="Loading photographs..." />
            ) : mediaList.length === 0 ? (
              <p className="text-center text-sm text-beige-muted py-6">
                No photographs uploaded yet for this event.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {mediaList.map((m, idx) => (
                  <div
                    key={m.id}
                    className={`rounded-xl overflow-hidden border ${
                      m.is_cover ? 'border-gold ring-1 ring-gold/40' : 'border-charcoal-border'
                    } bg-charcoal flex flex-col`}
                  >
                    <div className="relative h-36 bg-black">
                      <img src={m.image_url} alt={m.caption || 'Event photo'} className="w-full h-full object-cover" />
                      {m.is_cover && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 bg-gold text-charcoal text-[10px] font-bold rounded-full inline-flex items-center gap-1">
                          <Star className="w-3 h-3 fill-current" /> Cover
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleMovePhoto(idx, -1)}
                          disabled={idx === 0}
                          title="Move Earlier"
                          className="p-1 text-beige-muted hover:text-warmwhite disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleMovePhoto(idx, 1)}
                          disabled={idx === mediaList.length - 1}
                          title="Move Later"
                          className="p-1 text-beige-muted hover:text-warmwhite disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!m.is_cover && (
                          <button
                            onClick={() => handleSetCover(m.id)}
                            className="px-2 py-1 text-[11px] bg-charcoal-card border border-charcoal-border hover:border-gold text-warmwhite rounded-lg"
                          >
                            Set Cover
                          </button>
                        )}
                        <button
                          onClick={() => handleDeletePhoto(m.id)}
                          title="Delete Photo"
                          className="p-1 text-rose-400 hover:bg-rose-950/40 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Event"
        message={`Are you sure you want to delete "${deleteTarget?.event_name}"? This will permanently remove the event and all associated photographs.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete Event'}
        isDestructive
        isLoading={deleting}
        onConfirm={handleDeleteEvent}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
