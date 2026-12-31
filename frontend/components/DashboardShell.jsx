'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bot,
  CalendarDays,
  FileText,
  Globe,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareReply,
  PenSquare,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { PwaInstallBanner, PwaSidebarInstallButton } from '@/components/PwaManager';
import { api } from '@/services/api';

const NAV_ITEMS = [
  { href: '/app', label: 'Overview', icon: LayoutDashboard },
  { href: '/app/calendar', label: 'Content Calendar', icon: CalendarDays },
  { href: '/app/studio', label: 'Content Studio', icon: PenSquare },
  { href: '/app/research', label: 'AI Research', icon: Sparkles },
  { href: '/app/queue', label: 'Publishing Queue', icon: ListChecks },
  { href: '/app/engagement', label: 'Comment Replies', icon: MessageSquareReply },
  { href: '/app/accounts', label: 'Social Accounts', icon: Users },
  { href: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/app/brands', label: 'Brand Settings', icon: Layers },
  { href: '/app/blog-autopilot', label: 'Personal Blog', icon: FileText },
  { href: '/app/seo', label: 'SEO & AI Visibility', icon: Globe },
  { href: '/app/logs', label: 'Activity Logs', icon: Activity },
  { href: '/app/settings', label: 'Settings', icon: Settings },
];

export default function DashboardShell({ title, subtitle, actions, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await api.logout().catch(() => {});
    router.replace('/login');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
          <Bot className="h-5 w-5 animate-pulse text-[#0a66c2]" />
          <span className="text-sm font-medium text-slate-600">Loading LinkedIn Autopilot...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div>
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0a66c2] text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">LinkedIn Autopilot</p>
            <p className="text-xs text-slate-500">Personal & Hawkative</p>
          </div>
        </div>

        <nav className="space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-blue-50 text-[#0a66c2]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4">
        <PwaSidebarInstallButton />
        <div className="mb-3">
          <p className="truncate text-sm font-medium text-slate-900">{user.name || 'Owner'}</p>
          <p className="truncate text-xs text-slate-500">{user.email}</p>
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <button
            onClick={() => setMobileOpen(false)}
            className="absolute right-4 top-4 rounded-lg bg-white p-2 text-slate-700 shadow"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-slate-900 sm:text-xl">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <PwaInstallBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
