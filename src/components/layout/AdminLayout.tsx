'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { adminApi } from '../../services/adminApi';
import {
  clearAuthSession,
  getAuthToken,
  getCachedAuthUser,
  isStaffRole,
  saveAuthSession,
} from '../../services/apiClient';
import { AdminUser, RestaurantSettings } from '../../types';
import { LoadingState } from '../common/LoadingState';

const STAFF_RESTRICTED_PREFIXES = [
  '/admin/menu',
  '/admin/categories',
  '/admin/customers',
  '/admin/tax',
  '/admin/website-content',
  '/admin/promotions',
  '/admin/gallery',
  '/admin/reviews',
  '/admin/reports',
  '/admin/audit',
  '/admin/settings',
];

export const AdminLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.replace('/login');
      return;
    }

    const cachedUser = getCachedAuthUser<AdminUser>();
    if (cachedUser) {
      setUser(cachedUser);
      setIsLoading(false);
    }

    try {
      const cachedSettings = sessionStorage.getItem('hestiia_settings_cache');
      if (cachedSettings) {
        setSettings(JSON.parse(cachedSettings));
      }
    } catch {}

    const lastVerified = Number(sessionStorage.getItem('hestiia_session_verified_at') || '0');
    const recentlyVerified = Boolean(cachedUser && Date.now() - lastVerified < 60_000);

    const fetchRoleSettings = (role?: string) =>
      isStaffRole(role)
        ? adminApi.getPublicSettings().catch(() => null)
        : adminApi.getSettings().catch(() => null);

    if (!recentlyVerified) {
      // Verify session and fetch settings in parallel
      const meRequest = isStaffRole(cachedUser?.role) ? adminApi.staffGetMe() : adminApi.getMe();
      Promise.all([meRequest, fetchRoleSettings(cachedUser?.role)])
        .then(([meRes, settingsRes]) => {
          if (meRes.success && meRes.user) {
            setUser(meRes.user);
            saveAuthSession({ token, user: meRes.user });
            try {
              sessionStorage.setItem('hestiia_session_verified_at', String(Date.now()));
            } catch {}

            if (settingsRes && settingsRes.success) {
              setSettings(settingsRes.settings);
              try {
                sessionStorage.setItem('hestiia_settings_cache', JSON.stringify(settingsRes.settings));
              } catch {}
            } else if (!cachedUser) {
              fetchRoleSettings(meRes.user.role).then((roleSettings) => {
                if (roleSettings && roleSettings.success) {
                  setSettings(roleSettings.settings);
                  try {
                    sessionStorage.setItem('hestiia_settings_cache', JSON.stringify(roleSettings.settings));
                  } catch {}
                }
              });
            }
          }
        })
        .catch(() => {
          clearAuthSession();
          router.replace('/login');
        })
        .finally(() => {
          setIsLoading(false);
        });
    }

    const handleSettingsUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<RestaurantSettings>;
      if (customEvent.detail) {
        setSettings(customEvent.detail);
        try {
          sessionStorage.setItem('hestiia_settings_cache', JSON.stringify(customEvent.detail));
        } catch {}
      }
    };
    window.addEventListener('hestiia:settings-updated', handleSettingsUpdated);
    return () => {
      window.removeEventListener('hestiia:settings-updated', handleSettingsUpdated);
    };
  }, [router]);

  useEffect(() => {
    if (isStaffRole(user?.role) && pathname && STAFF_RESTRICTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      router.replace('/admin/dashboard');
    }
  }, [user?.role, pathname, router]);

  const handleLogout = async () => {
    try {
      if (isStaffRole(user?.role)) {
        await adminApi.staffLogout();
      } else {
        await adminApi.logout();
      }
    } catch {
      // Proceed with client logout even if network fails
    }
    clearAuthSession();
    router.replace('/login');
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-charcoal text-warmwhite flex items-center justify-center">
        <LoadingState message="Authenticating Hestiia Administration Session..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-charcoal text-warmwhite font-sans selection:bg-gold/30 selection:text-gold-light">
      {/* Sidebar */}
      <AdminSidebar
        user={user}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top Header */}
        <AdminHeader
          user={user}
          settings={settings}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        />

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fadeIn">
          {children}
        </main>
      </div>
    </div>
  );
};
