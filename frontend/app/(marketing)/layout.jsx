import Link from 'next/link';
import { Bot } from 'lucide-react';
import { site } from '@/lib/site';

export default function MarketingLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0a66c2] text-white">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">{site.name}</span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex">
            <Link href="/features" className="hover:text-[#0a66c2]">
              Features
            </Link>
            <Link href="/how-it-works" className="hover:text-[#0a66c2]">
              How it works
            </Link>
            <Link href="/pricing" className="hover:text-[#0a66c2]">
              Pricing
            </Link>
            <Link href="/tools/linkedin-hook-generator" className="hover:text-[#0a66c2]">
              Hook Generator
            </Link>
            <Link href="/blog" className="hover:text-[#0a66c2]">
              Blog
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign in
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-lg bg-[#0a66c2] px-4 text-sm font-semibold text-white transition hover:bg-[#004182]"
            >
              Start free
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-base font-bold text-slate-900">{site.name}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {site.name} is an AI tool by {site.company.legalName} that helps founders,
                engineers, and B2B teams plan, write, schedule, and review LinkedIn posts safely.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Product</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li>
                  <Link href="/features" className="hover:text-[#0a66c2]">
                    Features
                  </Link>
                </li>
                <li>
                  <Link href="/how-it-works" className="hover:text-[#0a66c2]">
                    How it works
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-[#0a66c2]">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/linkedin-safety" className="hover:text-[#0a66c2]">
                    LinkedIn safety
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Resources</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li>
                  <Link href="/blog" className="hover:text-[#0a66c2]">
                    LinkedIn growth blog
                  </Link>
                </li>
                <li>
                  <Link href="/tools/linkedin-hook-generator" className="hover:text-[#0a66c2]">
                    Free Hook Generator
                  </Link>
                </li>
                <li>
                  <Link href="/compare/postcadence-vs-taplio" className="hover:text-[#0a66c2]">
                    Compare vs Taplio
                  </Link>
                </li>
                <li>
                  <Link href="/compare/postcadence-vs-buffer" className="hover:text-[#0a66c2]">
                    Compare vs Buffer
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="hover:text-[#0a66c2]">
                    FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Company</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li>
                  <Link href="/about" className="hover:text-[#0a66c2]">
                    About {site.company.legalName}
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-[#0a66c2]">
                    Contact
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-[#0a66c2]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-[#0a66c2]">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} {site.company.legalName}. All rights reserved.</p>
            <div className="flex flex-wrap items-center gap-4">
              {site.sameAs.map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#0a66c2]"
                >
                  {new URL(url).hostname}
                </a>
              ))}
              <a href={`mailto:${site.company.email}`} className="hover:text-[#0a66c2]">
                {site.company.email}
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
