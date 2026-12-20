'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import DashboardNav from '../../components/dashboard-nav';

type DashboardUser = {
  role: string;
  websites: string[];
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      try {
        const response = await fetch('/api/users/me');
        if (response.status === 401) {
          router.replace('/login');
          return;
        }

        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload?.message || 'Unable to verify dashboard access.');
        }

        if (!cancelled) {
          setUser({
            role: String(payload.user?.role ?? ''),
            websites: Array.isArray(payload.user?.websites) ? payload.user.websites : [],
          });
        }
      } catch (error) {
        if (!cancelled) {
          setAccessError(error instanceof Error ? error.message : 'Unable to verify dashboard access.');
        }
      } finally {
        if (!cancelled) setLoadingUser(false);
      }
    }

    loadUser();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const adminOnlyPath = ['/dashboard/users', '/dashboard/contacts', '/dashboard/settings']
    .some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const requestedSite = pathname.startsWith('/dashboard/websites/')
    ? pathname.split('/')[3]
    : undefined;
  const unauthorizedSite = Boolean(
    requestedSite
    && user
    && user.role !== 'admin'
    && !user.websites.includes(requestedSite),
  );
  const accessDenied = Boolean(user && user.role !== 'admin' && (adminOnlyPath || unauthorizedSite));

  useEffect(() => {
    if (accessDenied) {
      router.replace('/dashboard');
    }
  }, [accessDenied, router]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  if (loadingUser) {
    return <div className="p-8 text-sm text-slate-600">Checking dashboard access...</div>;
  }

  if (accessError) {
    return <div role="alert" className="p-8 text-sm text-rose-700">{accessError}</div>;
  }

  if (!user || accessDenied) {
    return <div className="p-8 text-sm text-slate-600">Redirecting...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="lg:flex lg:items-stretch">
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-72 h-screen transform border-r border-slate-200/60 bg-gradient-to-b from-white to-slate-50/30 p-5 shadow-xl shadow-slate-900/5 transition-transform duration-300 lg:h-screen lg:translate-x-0 lg:block overflow-y-auto ${
            menuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-full flex-col justify-between">
            <div className="space-y-6">
              <div className="space-y-3 border-b border-slate-200/60 pb-5">
                <div className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-brand-500 to-brand-600 px-3 py-2 text-sm font-semibold tracking-wide text-white shadow-sm">
                  <span>MBHUB CMS</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-500">Professional admin experience for Atlantic Dunes client management.</p>
              </div>

              <Suspense fallback={<div className="text-sm text-slate-500">Loading navigation…</div>}>
                <DashboardNav role={user.role} />
              </Suspense>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-brand-400 hover:text-brand-700"
            >
              Logout
            </button>
          </div>
        </aside>

        {menuOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden"
            onClick={() => setMenuOpen(false)}
          />
        )}

        <div className="min-w-0 flex-1 lg:ml-72">
          <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 shadow-sm lg:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen((current) => !current)}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-100 p-2 text-slate-700 transition hover:border-brand-500"
              aria-label="Toggle sidebar"
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <span className="text-sm font-semibold text-slate-900">MBHUB CMS</span>
          </div>

          <main className="min-w-0 p-3 sm:p-4 lg:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
