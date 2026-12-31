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
  isManagerRole,
  isTokenExpiringSoon,
  refreshAuthToken,
  saveAuthSession,
  AUTH_STORAGE_KEYS,
} from '../../services/apiClient';
import { AdminUser, RestaurantSettings } from '../../types';
import { LoadingState } from '../common/LoadingState';

const STAFF_RESTRICTED_PREFIXES = [
  '/admin/menu',
  '/admin/categories',
  '/admin/customers',
  '/admin/payments',
  '/admin/tax',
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
    const hasRefreshToken =
      typeof window !== 'undefined' && Boolean(localStorage.getItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN));

    if (!token && !hasRefreshToken) {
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
    const recentlyVerified = Boolean(cachedUser && token && !isTokenExpiringSoon(token, 60_000) && Date.now() - lastVerified < 60_000);

    const fetchRoleSettings = (role?: string) =>
      isManagerRole(role)
        ? adminApi.getPublicSettings().catch(() => null)
        : adminApi.getSettings().catch(() => null);

    if (!recentlyVerified) {
      // If access token is missing/expired but refreshToken exists, silently restore session first
      const ensureToken =
        !token || isTokenExpiringSoon(token, 60_000)
          ? refreshAuthToken().catch(() => token)
          : Promise.resolve(token);

      ensureToken
        .then((activeToken) => {
          if (!activeToken) {
            throw new Error('No active session');
          }
          const meRequest = isManagerRole(cachedUser?.role) ? adminApi.staffGetMe() : adminApi.getMe();
          return Promise.all([meRequest, fetchRoleSettings(cachedUser?.role)]);
        })
        .then(([meRes, settingsRes]) => {
          if (meRes.success && meRes.user) {
            setUser(meRes.user);
            // Always read the latest token from storage so a background refresh is never overwritten
            const latestToken = getAuthToken() || token || '';
            if (latestToken) {
              saveAuthSession({ token: latestToken, user: meRes.user });
            }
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
        .catch((err: any) => {
          // Only expire session on explicit 401 Unauthorized — never log out on transient timeout/network/5xx errors
          if (err?.status === 401 || (!getAuthToken() && !localStorage.getItem(AUTH_STORAGE_KEYS.REFRESH_TOKEN))) {
            clearAuthSession();
            router.replace('/login?expired=true');
          }
        })
        .finally(() => {
          setIsLoading(false);
        });
    }

    // Proactively refresh token when user switches back to this browser tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const currentToken = getAuthToken();
        if (currentToken && isTokenExpiringSoon(currentToken)) {
          refreshAuthToken().catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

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
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('hestiia:settings-updated', handleSettingsUpdated);
    };
  }, [router]);

  useEffect(() => {
    if (isManagerRole(user?.role) && pathname && STAFF_RESTRICTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      router.replace('/admin/dashboard');
    }
  }, [user?.role, pathname, router]);

  const handleLogout = async () => {
    try {
      if (isManagerRole(user?.role)) {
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
