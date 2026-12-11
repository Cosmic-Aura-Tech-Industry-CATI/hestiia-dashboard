'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutGrid,
  Plus,
  Search,
  Users,
  Edit2,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { AUTH_STORAGE_KEYS, isStaffRole } from '../services/apiClient';
import {
  DiningTable,
  TableStats,
  TableZoneSummary,
  TableStatus,
  TableShape,
} from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useToast } from '../components/common/ToastContext';

const STATUS_META: Record<TableStatus, { label: string; cls: string }> = {
  available: { label: 'Available', cls: 'bg-emerald-950/50 text-emerald-300 border-emerald-600/40' },
  reserved: { label: 'Reserved', cls: 'bg-amber-950/50 text-amber-300 border-amber-600/40' },
  occupied: { label: 'Occupied', cls: 'bg-rose-950/50 text-rose-300 border-rose-600/40' },
  cleaning: { label: 'Cleaning', cls: 'bg-cyan-950/50 text-cyan-300 border-cyan-600/40' },
  maintenance: { label: 'Maintenance', cls: 'bg-slate-800/80 text-slate-300 border-slate-600/50' },
};

const ALL_STATUSES: TableStatus[] = ['available', 'reserved', 'occupied', 'cleaning', 'maintenance'];
const ALL_SHAPES: TableShape[] = ['square', 'round', 'rectangular', 'booth'];

export const TablesManagement: React.FC = () => {
  const { toast } = useToast();

  const [tables, setTables] = useState<DiningTable[]>([]);
  const [stats, setStats] = useState<TableStats | null>(null);
  const [zones, setZones] = useState<TableZoneSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [isStaff, setIsStaff] = useState(true);
  const [zoneFilter, setZoneFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<DiningTable | null>(null);
  const [form, setForm] = useState({
    tableNumber: '',
    zone: 'Main Dining',
    capacity: 4,
    shape: 'square' as TableShape,
    status: 'available' as TableStatus,
    description: '',
  });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DiningTable | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const fetchFloor = useCallback(async () => {
    setLoading(true);
    try {
      const [tablesRes, statsRes, zonesRes] = await Promise.all([
        adminApi.getTables({
          zone: zoneFilter || undefined,
          status: statusFilter || undefined,
          search: searchInput.trim() || undefined,
        }),
        adminApi.getTableStats(),
        adminApi.getTableZones(),
      ]);
      setTables(tablesRes.tables || []);
      setStats(statsRes);
      setZones(zonesRes.zones || []);
    } catch (err: any) {
      toast(err?.message || 'Could not load floor tables.', 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [zoneFilter, statusFilter, searchInput, toast]);

  useEffect(() => {
    fetchFloor();
  }, [fetchFloor]);

  const handleStatusChange = async (table: DiningTable, nextStatus: TableStatus) => {
    try {
      await adminApi.updateTableStatus(table.id, nextStatus);
      toast(`Table ${table.tableNumber} is now ${nextStatus}.`, 'success', 'Status Updated');
      fetchFloor();
    } catch (err: any) {
      toast(err?.message || 'Could not update table status.', 'error', 'Error');
    }
  };

  const openCreateModal = () => {
    setEditingTable(null);
    setForm({
      tableNumber: '',
      zone: 'Main Dining',
      capacity: 4,
      shape: 'square',
      status: 'available',
      description: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (t: DiningTable) => {
    setEditingTable(t);
    setForm({
      tableNumber: t.tableNumber,
      zone: t.zone,
      capacity: t.capacity,
      shape: t.shape || 'square',
      status: t.status,
      description: t.description || '',
    });
    setModalOpen(true);
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.tableNumber.trim()) {
      toast('Table number is required.', 'error', 'Missing Field');
      return;
    }
    setSaving(true);
    try {
      if (editingTable) {
        await adminApi.updateTable(editingTable.id, form);
        toast(`Table ${form.tableNumber} updated.`, 'success', 'Table Updated');
      } else {
        await adminApi.createTable(form);
        toast(`Table ${form.tableNumber} added to floor.`, 'success', 'Table Created');
      }
      setModalOpen(false);
      fetchFloor();
    } catch (err: any) {
      toast(err?.message || 'Could not save table.', 'error', 'Save Error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTable = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteTable(deleteTarget.id);
      toast(`Table ${deleteTarget.tableNumber} deactivated.`, 'success', 'Table Deactivated');
      setDeleteTarget(null);
      fetchFloor();
    } catch (err: any) {
      toast(err?.message || 'Could not deactivate table.', 'error', 'Error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="Dining Floor &amp; Table Management"
        subtitle="Real-time seating occupancy, zone breakdown, and instant table status transitions."
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={fetchFloor}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-charcoal-border rounded-xl text-xs text-warmwhite hover:border-gold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            {!isStaff && (
              <button
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl"
              >
                <Plus className="w-4 h-4" />
                <span>Add Table</span>
              </button>
            )}
          </div>
        }
      />

      {/* Occupancy Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-4 rounded-2xl bg-charcoal-card border border-charcoal-border">
            <div className="text-[11px] text-beige-muted">Total Tables</div>
            <div className="font-serif text-2xl font-bold text-warmwhite mt-1">{stats.totalTables}</div>
            <div className="text-[10px] text-beige-muted">{stats.totalSeats} seats</div>
          </div>
          <div className="p-4 rounded-2xl bg-charcoal-card border border-emerald-600/30">
            <div className="text-[11px] text-emerald-400">Available</div>
            <div className="font-serif text-2xl font-bold text-emerald-300 mt-1">{stats.availableTables}</div>
          </div>
          <div className="p-4 rounded-2xl bg-charcoal-card border border-amber-600/30">
            <div className="text-[11px] text-amber-400">Reserved</div>
            <div className="font-serif text-2xl font-bold text-amber-300 mt-1">{stats.reservedTables}</div>
          </div>
          <div className="p-4 rounded-2xl bg-charcoal-card border border-rose-600/30">
            <div className="text-[11px] text-rose-400">Occupied</div>
            <div className="font-serif text-2xl font-bold text-rose-300 mt-1">{stats.occupiedTables}</div>
          </div>
          <div className="p-4 rounded-2xl bg-charcoal-card border border-cyan-600/30">
            <div className="text-[11px] text-cyan-400">Cleaning</div>
            <div className="font-serif text-2xl font-bold text-cyan-300 mt-1">{stats.cleaningTables}</div>
          </div>
          <div className="p-4 rounded-2xl bg-charcoal-card border border-gold/40">
            <div className="text-[11px] text-gold">Occupancy</div>
            <div className="font-serif text-2xl font-bold text-gold mt-1">{stats.occupancyPercentage}%</div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-charcoal-card border border-charcoal-border rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-beige-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search table number or description..."
            className="w-full pl-10 pr-4 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
          />
        </div>
        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
        >
          <option value="">All Zones</option>
          {zones.map((z) => (
            <option key={z.zone} value={z.zone}>
              {z.zone} ({z.availableTables}/{z.tableCount} avail)
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
        >
          <option value="">All Statuses</option>
          {ALL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {STATUS_META[st].label}
            </option>
          ))}
        </select>
      </div>

      {/* Floor Grid */}
      {loading ? (
        <LoadingState message="Loading dining floor..." />
      ) : tables.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="w-7 h-7" />}
          title="No tables found"
          description="Adjust filters or add a new dining table."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {tables.map((t) => {
            const meta = STATUS_META[t.status] || STATUS_META.available;
            return (
              <div
                key={t.id}
                className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border flex flex-col justify-between space-y-4 hover:border-gold/40 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-serif text-xl font-bold text-warmwhite">{t.tableNumber}</div>
                      <div className="text-xs text-gold">{t.zone}</div>
                    </div>
                    <span className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${meta.cls}`}>
                      {meta.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-beige-muted">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-gold" />
                      {t.capacity} Seats
                    </span>
                    {t.shape && <span className="capitalize">· {t.shape}</span>}
                  </div>

                  {t.description && <p className="text-xs text-beige-muted line-clamp-2">{t.description}</p>}
                </div>

                <div className="pt-3 border-t border-charcoal-border flex items-center justify-between gap-2">
                  <select
                    value={t.status}
                    onChange={(e) => handleStatusChange(t, e.target.value as TableStatus)}
                    className="flex-1 px-2.5 py-1.5 bg-charcoal border border-charcoal-border rounded-lg text-xs text-warmwhite"
                  >
                    {ALL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {STATUS_META[st].label}
                      </option>
                    ))}
                  </select>

                  {!isStaff && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(t)}
                        title="Edit Table"
                        className="p-1.5 rounded-lg text-beige-muted hover:text-gold hover:bg-charcoal"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(t)}
                        title="Deactivate Table"
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && !isStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">
                {editingTable ? 'Edit Table' : 'Add Dining Table'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-beige-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTable} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Table # (e.g. T-10)"
                  value={form.tableNumber}
                  onChange={(e) => setForm({ ...form, tableNumber: e.target.value })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
                <input
                  type="text"
                  required
                  placeholder="Zone (e.g. Main Dining, Hall)"
                  value={form.zone}
                  onChange={(e) => setForm({ ...form, zone: e.target.value })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Capacity"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
                <select
                  value={form.shape}
                  onChange={(e) => setForm({ ...form, shape: e.target.value as TableShape })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                >
                  {ALL_SHAPES.map((sh) => (
                    <option key={sh} value={sh}>
                      {sh}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="Description (optional)"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
              <div className="flex justify-end gap-2 pt-2">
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
                  className="px-4 py-2 bg-gold text-charcoal font-semibold text-xs rounded-xl"
                >
                  {saving ? 'Saving...' : editingTable ? 'Update Table' : 'Create Table'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Deactivate Table"
        message={`Deactivate table "${deleteTarget?.tableNumber}" from the active floor plan?`}
        confirmLabel={deleting ? 'Deactivating...' : 'Deactivate'}
        isDestructive
        isLoading={deleting}
        onConfirm={handleDeleteTable}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
