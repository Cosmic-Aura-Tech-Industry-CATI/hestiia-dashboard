'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Menu, Plus, ShoppingBag, ExternalLink, Bell, CheckCheck, Check, ArrowRight, VolumeX, Volume2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAutoRefresh } from '../../hooks/useAutoRefresh';
import {
  initNotificationAudioUnlock,
  isNotificationAudioUnlocked,
  playNotificationAlertSound,
  startContinuousAlarm,
  stopContinuousAlarm,
} from '../../utils/notificationSound';
import { AdminUser, NotificationItem, RestaurantSettings } from '../../types';
import { getAuthToken, getRoleDisplayLabel, isManagerRole } from '../../services/apiClient';
import { adminApi } from '../../services/adminApi';

const ALARM_CATEGORIES = new Set(['order', 'booking_inquiry', 'party_inquiry']);

function isAlarmWorthy(item: NotificationItem): boolean {
  if (!item || item.isRead) return false;
  const cat = String(item.category || item.metadata?.notificationType || '').toLowerCase();
  if (ALARM_CATEGORIES.has(cat)) return true;
  if (item.metadata?.orderId || item.metadata?.bookingId || item.metadata?.partyInquiryId) return true;
  return false;
}

function getNotificationRoute(item: NotificationItem): string | null {
  const cat = String(item.category || item.metadata?.notificationType || '');
  if (cat === 'order' || item.metadata?.orderId) {
    return item.metadata?.orderId ? `/admin/orders/${item.metadata.orderId}` : '/admin/orders';
  }
  if (cat === 'booking_inquiry' || item.metadata?.bookingId) {
    return '/admin/bookings';
  }
  if (cat === 'party_inquiry' || item.metadata?.partyInquiryId) {
    return '/admin/party-inquiries';
  }
  if (cat === 'contact_inquiry' || item.metadata?.contactId) {
    return '/admin/contact';
  }
  return null;
}

function getAlarmLabel(item: NotificationItem): string {
  const cat = String(item.category || item.metadata?.notificationType || '');
  if (cat === 'order') return 'New Online Order';
  if (cat === 'booking_inquiry') return 'New Table Inquiry';
  if (cat === 'party_inquiry') return 'New Party Inquiry';
  return 'New Alert';
}

interface AdminHeaderProps {
  user: AdminUser | null;
  settings: RestaurantSettings | null;
  onToggleSidebar: () => void;
}

function formatTimeAgo(dateStr?: string): string {
  if (!dateStr) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({ user, settings, onToggleSidebar }) => {
  const isStaff = isManagerRole(user?.role);
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [activeAlarmItems, setActiveAlarmItems] = useState<NotificationItem[]>([]);
  const [alarmMuted, setAlarmMuted] = useState(false);
  const [soundReady, setSoundReady] = useState(false);
  const alarmMutedRef = useRef(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedNotificationsRef = useRef(false);

  useEffect(() => {
    alarmMutedRef.current = alarmMuted;
  }, [alarmMuted]);

  useEffect(() => {
    initNotificationAudioUnlock();
    const checkUnlock = () => setSoundReady(isNotificationAudioUnlocked());
    window.addEventListener('pointerdown', checkUnlock, { passive: true });
    const handleRemoteStop = () => {
      alarmMutedRef.current = true;
      setAlarmMuted(true);
      setActiveAlarmItems([]);
    };
    window.addEventListener('hestiia:alarm-stopped', handleRemoteStop);
    return () => {
      window.removeEventListener('pointerdown', checkUnlock);
      window.removeEventListener('hestiia:alarm-stopped', handleRemoteStop);
      // Do NOT stop alarm on unmount/StrictMode remount; alarm only stops on explicit read/mute/logout
    };
  }, []);

  const syncAlarmState = useCallback((items: NotificationItem[], muted: boolean) => {
    const urgentUnread = items.filter(isAlarmWorthy);
    setActiveAlarmItems(urgentUnread);
    if (urgentUnread.length > 0 && !muted) {
      startContinuousAlarm();
    } else {
      stopContinuousAlarm(false);
    }
  }, []);

  const fetchHeaderNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await adminApi.getNotifications({
        recipientType: isStaff ? 'staff' : undefined,
        limit: 12,
        skip: 0,
      });
      if (res.success) {
        const incoming = res.notifications || [];
        let shouldUnmuteForNew = false;
        if (!hasInitializedNotificationsRef.current) {
          incoming.forEach((n) => seenNotificationIdsRef.current.add(n.id));
          hasInitializedNotificationsRef.current = true;
        } else {
          const newUnread = incoming.filter(
            (n) => !n.isRead && !seenNotificationIdsRef.current.has(n.id)
          );
          incoming.forEach((n) => seenNotificationIdsRef.current.add(n.id));
          if (newUnread.length > 0) {
            if (newUnread.some(isAlarmWorthy)) {
              shouldUnmuteForNew = true;
              alarmMutedRef.current = false;
              setAlarmMuted(false);
            } else {
              playNotificationAlertSound(1);
            }
            window.dispatchEvent(new Event('hestiia:notifications-arrived'));
          }
        }
        setNotifications(incoming);
        setUnreadCount(res.unreadCount || 0);
        // Merge unread SSE alarm items with polled results so a slightly delayed poll never cuts the alarm short
        const effectiveMuted = shouldUnmuteForNew ? false : alarmMutedRef.current;
        setActiveAlarmItems((prevAlarms) => {
          const incomingById = new Map(incoming.map((n) => [n.id, n]));
          const preserved = prevAlarms.filter((a) => {
            const matched = incomingById.get(a.id);
            return matched ? isAlarmWorthy(matched) : !a.isRead;
          });
          const mergedMap = new Map<string, NotificationItem>();
          for (const item of [...incoming.filter(isAlarmWorthy), ...preserved]) {
            mergedMap.set(item.id, item);
          }
          const merged = Array.from(mergedMap.values());
          if (merged.length > 0 && !effectiveMuted) {
            startContinuousAlarm();
          } else if (merged.length === 0) {
            stopContinuousAlarm(false);
          }
          return merged;
        });
      }
    } catch {
      // Silent background poll failure
    }
  }, [user, isStaff]);

  // Real-time SSE stream for <1s instant bell on online orders, table inquiries & party inquiries
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    let isCancelled = false;
    let abortCtrl: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connectSse = async () => {
      if (isCancelled) return;
      const token = getAuthToken();
      if (!token) return;
      abortCtrl = new AbortController();

      try {
        const baseURL = process.env.NEXT_PUBLIC_API_URL || '/api';
        const res = await fetch(`${baseURL}/notifications/stream`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: abortCtrl.signal,
        });

        if (!res.ok || !res.body) throw new Error('SSE unavailable');

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!isCancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() || '';

          for (const chunk of chunks) {
            const dataLine = chunk
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const incoming: NotificationItem = JSON.parse(dataLine.slice(6));
              const normalizedId = incoming.id || incoming._id || '';
              const normalized: NotificationItem = { ...incoming, id: normalizedId };
              if (!normalizedId || seenNotificationIdsRef.current.has(normalizedId)) continue;
              seenNotificationIdsRef.current.add(normalizedId);

              setNotifications((prev) => [normalized, ...prev].slice(0, 12));
              setUnreadCount((c) => c + 1);

              if (isAlarmWorthy(normalized)) {
                alarmMutedRef.current = false;
                setAlarmMuted(false);
                setActiveAlarmItems((prev) =>
                  prev.some((a) => a.id === normalized.id) ? prev : [normalized, ...prev]
                );
                startContinuousAlarm();
              } else {
                playNotificationAlertSound(1);
              }
              window.dispatchEvent(new Event('hestiia:notifications-arrived'));
            } catch {}
          }
        }
      } catch {
        // Fallback polling continues; reconnect SSE quietly
      } finally {
        if (!isCancelled) {
          reconnectTimer = setTimeout(connectSse, 5000);
        }
      }
    };

    connectSse();
    return () => {
      isCancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      abortCtrl?.abort();
    };
  }, [user]);

  useEffect(() => {
    fetchHeaderNotifications();
    const handleSync = () => fetchHeaderNotifications();
    window.addEventListener('hestiia:notifications-updated', handleSync);
    return () => {
      window.removeEventListener('hestiia:notifications-updated', handleSync);
    };
  }, [fetchHeaderNotifications]);

  // Safety fallback polling (every 10s) in case SSE stream is temporarily disconnected
  useAutoRefresh(fetchHeaderNotifications, 10000, Boolean(user), true);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  const handleMarkRead = async (item: NotificationItem) => {
    try {
      if (!item.isRead) {
        await adminApi.markNotificationAsRead(item.id);
        setNotifications((prev) => {
          const next = prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n));
          syncAlarmState(next, alarmMuted);
          return next;
        });
        setUnreadCount((c) => Math.max(0, c - 1));
        window.dispatchEvent(new Event('hestiia:notifications-updated'));
      }
      const route = getNotificationRoute(item);
      if (route) {
        setIsOpen(false);
        router.push(route);
      }
    } catch {
      // ignore
    }
  };

  const handleStopAlarm = () => {
    alarmMutedRef.current = true;
    setAlarmMuted(true);
    stopContinuousAlarm(true);
  };

  const handleMarkAllRead = async () => {
    try {
      setIsMarkingAll(true);
      if (isStaff) {
        await adminApi.markAllNotificationsAsRead('staff');
      } else {
        await Promise.all([
          adminApi.markAllNotificationsAsRead('admin'),
          adminApi.markAllNotificationsAsRead('staff'),
        ]);
      }
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setActiveAlarmItems([]);
      setUnreadCount(0);
      stopContinuousAlarm(true);
      window.dispatchEvent(new Event('hestiia:notifications-updated'));
    } catch {
      // ignore
    } finally {
      setIsMarkingAll(false);
    }
  };

  const leadAlarm = activeAlarmItems[0];

  return (
    <>
    <header className="sticky top-0 z-30 h-16 bg-charcoal-card/90 backdrop-blur-md border-b border-charcoal-border px-4 sm:px-6 flex items-center justify-between">
      {/* Left: Mobile Toggle & Status */}
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-xl bg-charcoal border border-charcoal-border text-beige hover:text-warmwhite transition-colors"
          title="Open Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="hidden sm:flex items-center space-x-2">
          {(() => {
            const todayIso = new Intl.DateTimeFormat('en-CA', {
              timeZone: settings?.timezone || 'Asia/Kolkata',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(new Date());
            const isClosedToday = Boolean(
              settings?.scheduledClosureEnabled &&
              settings?.scheduledClosureDate?.trim() === todayIso
            );
            return (
              <>
                <span
                  className={`w-2 h-2 rounded-full ${
                    isClosedToday
                      ? 'bg-rose-500 animate-pulse'
                      : settings?.orderAcceptanceEnabled
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-amber-400'
                  }`}
                />
                <span className={`text-xs font-medium ${isClosedToday ? 'text-rose-300' : 'text-beige'}`}>
                  {isClosedToday
                    ? 'Closed Today (Scheduled)'
                    : settings?.orderAcceptanceEnabled
                    ? 'Live & Accepting Orders'
                    : 'Online Orders Paused'}
                </span>
              </>
            );
          })()}
          <span className="text-charcoal-border">|</span>
          <span className="text-xs text-beige-muted">
            {settings?.address || 'PAC Road, Shyam Nagar, Kanpur'}
          </span>
        </div>
      </div>

      {/* Right: Quick actions & user info */}
      <div className="flex items-center space-x-2.5">
        <Link
          href="/admin/orders"
          className="p-2 rounded-xl bg-charcoal hover:bg-charcoal/80 border border-charcoal-border text-beige hover:text-gold text-xs transition-colors relative"
          title="Orders"
        >
          <ShoppingBag className="w-4 h-4" />
        </Link>

        {/* Notification Bell & Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => {
              setIsOpen((prev) => !prev);
              if (!isOpen) fetchHeaderNotifications();
            }}
            className="p-2 rounded-xl bg-charcoal hover:bg-charcoal/80 border border-charcoal-border text-beige hover:text-gold text-xs transition-colors relative cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-gold text-charcoal-950 font-bold text-[10px] flex items-center justify-center shadow-md">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {isOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-charcoal-card border border-gold/40 shadow-2xl overflow-hidden z-50 animate-scaleUp">
              <div className="px-4 py-3 border-b border-charcoal-border flex items-center justify-between bg-charcoal/70">
                <div className="flex items-center space-x-2">
                  <Bell className="w-4 h-4 text-gold" />
                  <span className="font-serif font-bold text-sm text-warmwhite">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold text-[10px] font-bold">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={isMarkingAll}
                    onClick={handleMarkAllRead}
                    className="text-[11px] text-gold hover:text-gold-light font-semibold inline-flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-charcoal-border/60">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-beige-muted">
                    No notifications yet. New orders &amp; bookings will appear here.
                  </div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleMarkRead(item)}
                      className={`w-full text-left px-4 py-3 hover:bg-charcoal/60 transition-colors flex items-start gap-2.5 cursor-pointer ${
                        !item.isRead ? 'bg-gold/5' : ''
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                          !item.isRead ? 'bg-gold' : 'bg-charcoal-border'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-warmwhite truncate">{item.title}</span>
                          <span className="text-[10px] text-beige-muted shrink-0">
                            {formatTimeAgo(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-beige line-clamp-2 mt-0.5">{item.message}</p>
                      </div>
                      {!item.isRead && (
                        <Check className="w-3.5 h-3.5 text-gold/70 shrink-0 mt-1" />
                      )}
                    </button>
                  ))
                )}
              </div>

              <Link
                href="/admin/notifications"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2.5 border-t border-charcoal-border bg-charcoal/70 text-xs font-semibold text-gold hover:text-gold-light flex items-center justify-center space-x-1.5 transition-colors"
              >
                <span>View All Notifications</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        {!isStaff && (
          <Link
            href="/admin/menu?new=true"
            className="hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-gold text-charcoal-950 font-bold text-xs uppercase tracking-wider shadow-gold-sm hover:bg-gold-dark transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Dish</span>
          </Link>
        )}

        <a
          href={process.env.NEXT_PUBLIC_SITE_URL || '/'}
          target="_blank"
          rel="noreferrer"
          className="hidden md:inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-charcoal border border-charcoal-border hover:border-gold/30 text-beige hover:text-warmwhite text-xs transition-all"
        >
          <span>Live Site</span>
          <ExternalLink className="w-3.5 h-3.5 text-gold" />
        </a>

        {/* User Pill */}
        <div className="flex items-center space-x-2 pl-2 border-l border-charcoal-border">
          <div className="w-8 h-8 rounded-full bg-gold/15 border border-gold/40 text-gold flex items-center justify-center font-bold text-xs">
            {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
          </div>
          <div className="hidden xl:block text-left text-xs">
            <span className="block font-medium text-warmwhite leading-tight">{user?.name}</span>
            <span className="text-[10px] text-gold uppercase tracking-wider font-semibold">
              {getRoleDisplayLabel(user?.role)}
            </span>
          </div>
        </div>
      </div>
    </header>

    {/* Sticky Pulsing Alert Banner for unread Orders, Table Inquiries & Party Inquiries */}
    {leadAlarm && (
      <div className="sticky top-16 z-20 px-4 sm:px-6 py-2.5 bg-amber-950/95 border-b border-gold/50 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-xs shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex w-2.5 h-2.5 rounded-full bg-gold animate-ping shrink-0" />
          <span className="font-bold text-gold uppercase tracking-wider shrink-0">
            {getAlarmLabel(leadAlarm)}
          </span>
          <span className="text-warmwhite truncate">{leadAlarm.title}</span>
          {activeAlarmItems.length > 1 && (
            <span className="px-2 py-0.5 rounded-full bg-gold/20 border border-gold/40 text-gold text-[10px] font-bold shrink-0">
              +{activeAlarmItems.length - 1} more
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!soundReady && (
            <button
              type="button"
              onClick={() => {
                setSoundReady(true);
                startContinuousAlarm();
              }}
              className="px-2.5 py-1 rounded-lg bg-charcoal border border-gold/40 text-gold text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Enable Sound</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleMarkRead(leadAlarm)}
            className="px-3 py-1 rounded-lg bg-gold hover:bg-gold-light text-charcoal-950 font-bold text-[11px] uppercase tracking-wider cursor-pointer"
          >
            Review Now
          </button>
          <button
            type="button"
            onClick={handleStopAlarm}
            className="px-2.5 py-1 rounded-lg bg-charcoal border border-charcoal-border hover:border-rose-500/40 text-beige hover:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            title="Mute alarm sound"
          >
            <VolumeX className="w-3.5 h-3.5" />
            <span>Stop Alarm</span>
          </button>
        </div>
      </div>
    )}
    </>
  );
};
