'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  UserCheck,
  Clock,
  Users,
  Plus,
  Edit2,
  Trash2,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { AUTH_STORAGE_KEYS, isStaffRole } from '../services/apiClient';
import {
  StaffMember,
  StaffShift,
  StaffRole,
  StaffDepartment,
  StaffStatus,
  ShiftType,
} from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { LoadingState } from '../components/common/LoadingState';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useToast } from '../components/common/ToastContext';

const ROLES: StaffRole[] = [
  'chef',
  'sous_chef',
  'cook',
  'waiter',
  'captain',
  'bartender',
  'cashier',
  'manager',
  'delivery',
  'staff',
];

const DEPARTMENTS: StaffDepartment[] = ['kitchen', 'front_of_house', 'logistics', 'management'];
const SHIFT_TYPES: ShiftType[] = ['morning', 'evening', 'night', 'full_day'];

export const StaffManagement: React.FC = () => {
  const { toast } = useToast();

  const [isStaff, setIsStaff] = useState(true);
  const [activeTab, setActiveTab] = useState<'shifts' | 'roster' | 'history'>('shifts');

  const [activeShifts, setActiveShifts] = useState<StaffShift[]>([]);
  const [shiftHistory, setShiftHistory] = useState<StaffShift[]>([]);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  // Clock In Modal
  const [clockInOpen, setClockInOpen] = useState(false);
  const [clockInForm, setClockInForm] = useState({
    staffName: '',
    role: 'waiter' as StaffRole,
    department: 'front_of_house' as StaffDepartment,
    shiftType: 'morning' as ShiftType,
    clockInNotes: '',
  });
  const [clockingIn, setClockingIn] = useState(false);

  // Clock Out Modal
  const [clockOutTarget, setClockOutTarget] = useState<StaffShift | null>(null);
  const [breakMins, setBreakMins] = useState('30');
  const [clockOutNotes, setClockOutNotes] = useState('');
  const [clockingOut, setClockingOut] = useState(false);

  // Staff Member Modal
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [memberForm, setMemberForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'waiter' as StaffRole,
    department: 'front_of_house' as StaffDepartment,
    status: 'active' as StaffStatus,
    hourlyRate: '',
    notes: '',
  });
  const [savingMember, setSavingMember] = useState(false);

  const [terminateTarget, setTerminateTarget] = useState<StaffMember | null>(null);
  const [terminating, setTerminating] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEYS.USER);
      if (raw) {
        const parsed = JSON.parse(raw);
        setIsStaff(isStaffRole(parsed?.role));
        setClockInForm((prev) => ({ ...prev, staffName: parsed?.name || parsed?.username || '' }));
      }
    } catch {
      setIsStaff(true);
    }
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'shifts') {
        const res = await adminApi.getActiveShifts();
        setActiveShifts(res.shifts || []);
      } else if (activeTab === 'roster' && !isStaff) {
        const res = await adminApi.getStaffMembers();
        setMembers(res.members || []);
      } else if (activeTab === 'history' && !isStaff) {
        const res = await adminApi.getStaffShifts({ limit: 50 });
        setShiftHistory(res.shifts || []);
      }
    } catch (err: any) {
      toast(err?.message || 'Could not load staff data.', 'error', 'Load Error');
    } finally {
      setLoading(false);
    }
  }, [activeTab, isStaff, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setClockingIn(true);
    try {
      await adminApi.clockInStaff(clockInForm);
      toast('Shift clocked in successfully.', 'success', 'Clocked In');
      setClockInOpen(false);
      fetchData();
    } catch (err: any) {
      toast(err?.message || 'Clock-in failed.', 'error', 'Error');
    } finally {
      setClockingIn(false);
    }
  };

  const handleClockOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clockOutTarget) return;
    setClockingOut(true);
    try {
      await adminApi.clockOutStaff(clockOutTarget.id, {
        breakDurationMinutes: Number(breakMins) || 0,
        clockOutNotes: clockOutNotes.trim() || undefined,
      });
      toast(`Shift ${clockOutTarget.shiftNumber} clocked out.`, 'success', 'Clocked Out');
      setClockOutTarget(null);
      setClockOutNotes('');
      fetchData();
    } catch (err: any) {
      toast(err?.message || 'Clock-out failed.', 'error', 'Error');
    } finally {
      setClockingOut(false);
    }
  };

  const openCreateMember = () => {
    setEditingMember(null);
    setMemberForm({
      name: '',
      email: '',
      phone: '',
      role: 'waiter',
      department: 'front_of_house',
      status: 'active',
      hourlyRate: '',
      notes: '',
    });
    setMemberModalOpen(true);
  };

  const openEditMember = (m: StaffMember) => {
    setEditingMember(m);
    setMemberForm({
      name: m.name,
      email: m.email,
      phone: m.phone,
      role: m.role,
      department: m.department,
      status: m.status,
      hourlyRate: m.hourlyRate ? String(m.hourlyRate) : '',
      notes: m.notes || '',
    });
    setMemberModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMember(true);
    try {
      const payload = {
        ...memberForm,
        hourlyRate: memberForm.hourlyRate ? Number(memberForm.hourlyRate) : undefined,
      };
      if (editingMember) {
        await adminApi.updateStaffMember(editingMember.id, payload);
        toast(`Updated ${memberForm.name}.`, 'success', 'Staff Updated');
      } else {
        await adminApi.createStaffMember(payload);
        toast(`Added ${memberForm.name} to roster.`, 'success', 'Staff Added');
      }
      setMemberModalOpen(false);
      fetchData();
    } catch (err: any) {
      toast(err?.message || 'Failed to save staff member.', 'error', 'Save Error');
    } finally {
      setSavingMember(false);
    }
  };

  const handleTerminate = async () => {
    if (!terminateTarget) return;
    setTerminating(true);
    try {
      await adminApi.deleteStaffMember(terminateTarget.id);
      toast(`${terminateTarget.name} marked terminated.`, 'success', 'Status Updated');
      setTerminateTarget(null);
      fetchData();
    } catch (err: any) {
      toast(err?.message || 'Failed to update staff status.', 'error', 'Error');
    } finally {
      setTerminating(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader
        title="Staff Operations, Shifts &amp; Roster"
        subtitle="Manage live shift attendance clock-in/out, employee directory, and shift logs."
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setClockInOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl"
            >
              <LogIn className="w-4 h-4" />
              <span>Clock In</span>
            </button>
            {!isStaff && (
              <button
                onClick={openCreateMember}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gold hover:bg-gold-light text-charcoal font-semibold text-xs rounded-xl"
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff Member</span>
              </button>
            )}
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex border-b border-charcoal-border">
        <button
          onClick={() => setActiveTab('shifts')}
          className={`py-3 px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all ${
            activeTab === 'shifts'
              ? 'border-gold text-gold bg-gold/5'
              : 'border-transparent text-beige hover:text-warmwhite'
          }`}
        >
          Active Shifts ({activeShifts.length})
        </button>
        {!isStaff && (
          <>
            <button
              onClick={() => setActiveTab('roster')}
              className={`py-3 px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all ${
                activeTab === 'roster'
                  ? 'border-gold text-gold bg-gold/5'
                  : 'border-transparent text-beige hover:text-warmwhite'
              }`}
            >
              Staff Directory
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`py-3 px-5 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all ${
                activeTab === 'history'
                  ? 'border-gold text-gold bg-gold/5'
                  : 'border-transparent text-beige hover:text-warmwhite'
              }`}
            >
              Shift History
            </button>
          </>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <LoadingState message="Loading staff workspace..." />
      ) : activeTab === 'shifts' ? (
        activeShifts.length === 0 ? (
          <EmptyState
            icon={<Clock className="w-7 h-7" />}
            title="No active shifts"
            description="Click Clock In to start a shift."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {activeShifts.map((s) => (
              <div
                key={s.id}
                className="p-5 rounded-2xl bg-charcoal-card border border-charcoal-border flex flex-col justify-between space-y-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-gold">{s.shiftNumber}</span>
                    <span className="px-2 py-0.5 text-[10px] uppercase rounded-full bg-emerald-950/50 text-emerald-300 border border-emerald-600/40">
                      Active · {s.shiftType}
                    </span>
                  </div>
                  <h4 className="font-serif text-lg font-semibold text-warmwhite">{s.staffName}</h4>
                  <div className="text-xs text-beige-muted capitalize">
                    {s.staffRole} · {s.department.replace(/_/g, ' ')}
                  </div>
                  <div className="text-xs text-beige-muted">
                    Started: {new Date(s.startTime).toLocaleString('en-IN')}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setBreakMins('30');
                    setClockOutNotes('');
                    setClockOutTarget(s);
                  }}
                  className="w-full py-2 rounded-xl bg-rose-950/50 border border-rose-600/40 hover:bg-rose-900 text-rose-300 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Clock Out</span>
                </button>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'roster' ? (
        members.length === 0 ? (
          <EmptyState icon={<Users className="w-7 h-7" />} title="No staff members" />
        ) : (
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-charcoal-border bg-charcoal/60 text-[11px] uppercase tracking-wider text-beige-muted">
                    <th className="py-3.5 px-4">Emp ID</th>
                    <th className="py-3.5 px-4">Name</th>
                    <th className="py-3.5 px-4">Role / Dept</th>
                    <th className="py-3.5 px-4">Contact</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-border">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-charcoal/30">
                      <td className="py-3 px-4 font-mono text-xs text-gold">{m.employeeId}</td>
                      <td className="py-3 px-4 font-medium text-warmwhite">{m.name}</td>
                      <td className="py-3 px-4 text-xs text-beige capitalize">
                        {m.role} · {m.department.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4 text-xs text-beige-muted">
                        <div>{m.phone}</div>
                        <div>{m.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 text-[11px] capitalize rounded-full bg-charcoal border border-charcoal-border text-warmwhite">
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        <button
                          onClick={() => openEditMember(m)}
                          className="p-1.5 rounded-lg text-beige-muted hover:text-gold hover:bg-charcoal"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {m.status !== 'terminated' && (
                          <button
                            onClick={() => setTerminateTarget(m)}
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="bg-charcoal-card border border-charcoal-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-charcoal-border bg-charcoal/60 text-beige-muted uppercase tracking-wider">
                  <th className="py-3 px-4">Shift #</th>
                  <th className="py-3 px-4">Staff</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Start</th>
                  <th className="py-3 px-4">End</th>
                  <th className="py-3 px-4">Hours</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-border">
                {shiftHistory.map((s) => (
                  <tr key={s.id} className="hover:bg-charcoal/30">
                    <td className="py-3 px-4 font-mono text-gold">{s.shiftNumber}</td>
                    <td className="py-3 px-4 text-warmwhite">{s.staffName}</td>
                    <td className="py-3 px-4 capitalize text-beige">{s.shiftType}</td>
                    <td className="py-3 px-4 text-beige-muted">{new Date(s.startTime).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 text-beige-muted">
                      {s.endTime ? new Date(s.endTime).toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="py-3 px-4 text-warmwhite">{s.totalHours ? `${s.totalHours}h` : '—'}</td>
                    <td className="py-3 px-4 capitalize text-warmwhite">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Clock In Modal */}
      {clockInOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">Start Shift (Clock In)</h3>
              <button onClick={() => setClockInOpen(false)} className="text-beige-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleClockIn} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Staff Name"
                value={clockInForm.staffName}
                onChange={(e) => setClockInForm({ ...clockInForm, staffName: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={clockInForm.role}
                  onChange={(e) => setClockInForm({ ...clockInForm, role: e.target.value as StaffRole })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={clockInForm.shiftType}
                  onChange={(e) => setClockInForm({ ...clockInForm, shiftType: e.target.value as ShiftType })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                >
                  {SHIFT_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="Clock-in notes (optional)"
                value={clockInForm.clockInNotes}
                onChange={(e) => setClockInForm({ ...clockInForm, clockInNotes: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClockInOpen(false)}
                  className="px-4 py-2 text-xs text-beige-muted border border-charcoal-border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={clockingIn}
                  className="px-4 py-2 bg-emerald-600 text-white font-semibold text-xs rounded-xl"
                >
                  {clockingIn ? 'Clocking In...' : 'Confirm Clock In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clock Out Modal */}
      {clockOutTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">
                Clock Out — {clockOutTarget.staffName}
              </h3>
              <button onClick={() => setClockOutTarget(null)} className="text-beige-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleClockOut} className="space-y-3">
              <div>
                <label className="block text-xs text-beige-muted mb-1">Break Duration (Minutes)</label>
                <input
                  type="number"
                  min={0}
                  value={breakMins}
                  onChange={(e) => setBreakMins(e.target.value)}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
              <div>
                <label className="block text-xs text-beige-muted mb-1">Handover / Clock-Out Notes</label>
                <input
                  type="text"
                  value={clockOutNotes}
                  onChange={(e) => setClockOutNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClockOutTarget(null)}
                  className="px-4 py-2 text-xs text-beige-muted border border-charcoal-border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={clockingOut}
                  className="px-4 py-2 bg-rose-600 text-white font-semibold text-xs rounded-xl"
                >
                  {clockingOut ? 'Clocking Out...' : 'Confirm Clock Out'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Member Add/Edit Modal */}
      {memberModalOpen && !isStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-charcoal-card border border-charcoal-border rounded-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-border pb-3">
              <h3 className="font-serif text-lg font-semibold text-warmwhite">
                {editingMember ? 'Edit Staff Member' : 'Add Staff Member'}
              </h3>
              <button onClick={() => setMemberModalOpen(false)} className="text-beige-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={memberForm.name}
                onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  required
                  placeholder="Email *"
                  value={memberForm.email}
                  onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
                <input
                  type="tel"
                  required
                  placeholder="Phone *"
                  value={memberForm.phone}
                  onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={memberForm.role}
                  onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value as StaffRole })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={memberForm.department}
                  onChange={(e) =>
                    setMemberForm({ ...memberForm, department: e.target.value as StaffDepartment })
                  }
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={memberForm.status}
                  onChange={(e) => setMemberForm({ ...memberForm, status: e.target.value as StaffStatus })}
                  className="px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-xs text-warmwhite"
                >
                  <option value="active">active</option>
                  <option value="on_leave">on_leave</option>
                  <option value="inactive">inactive</option>
                  <option value="terminated">terminated</option>
                </select>
              </div>
              <input
                type="number"
                placeholder="Hourly Rate (₹, optional)"
                value={memberForm.hourlyRate}
                onChange={(e) => setMemberForm({ ...memberForm, hourlyRate: e.target.value })}
                className="w-full px-3 py-2 bg-charcoal border border-charcoal-border rounded-xl text-sm text-warmwhite"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMemberModalOpen(false)}
                  className="px-4 py-2 text-xs text-beige-muted border border-charcoal-border rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="px-4 py-2 bg-gold text-charcoal font-semibold text-xs rounded-xl"
                >
                  {savingMember ? 'Saving...' : editingMember ? 'Update Staff' : 'Add Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(terminateTarget)}
        title="Terminate Staff Member"
        message={`Mark "${terminateTarget?.name}" as terminated?`}
        confirmLabel={terminating ? 'Updating...' : 'Confirm'}
        isDestructive
        isLoading={terminating}
        onConfirm={handleTerminate}
        onCancel={() => setTerminateTarget(null)}
      />
    </div>
  );
};
