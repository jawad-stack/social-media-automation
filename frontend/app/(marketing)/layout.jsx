import Link from 'next/link';
import { Bot } from 'lucide-react';
import { site } from '@/lib/site';
import { CookiePreferencesTrigger } from '@/components/CookieConsent';

const navLinkClass =
  'inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-slate-700 hover:text-[#0a66c2]';
const footerLinkClass =
  'inline-flex min-h-11 items-center text-sm text-slate-700 hover:text-[#0a66c2]';

export default function MarketingLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0a66c2] text-white">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">{site.name}</span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-3 md:flex">
            <Link href="/features" className={navLinkClass}>
              Features
            </Link>
            <Link href="/how-it-works" className={navLinkClass}>
              How it works
            </Link>
            <Link href="/pricing" className={navLinkClass}>
              Pricing
            </Link>
            <Link href="/tools/linkedin-hook-generator" className={navLinkClass}>
              Hook Generator
            </Link>
            <Link href="/tools/linkedin-post-formatter" className={navLinkClass}>
              Formatter
            </Link>
            <Link href="/blog" className={navLinkClass}>
              Blog
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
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
                {site.name} is an AI tool for LinkedIn built by {site.company.legalName}. It helps
                founders, engineers, and B2B teams plan, write, schedule, and review posts using
                official OAuth permissions.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Independent software product; not affiliated with or endorsed by LinkedIn Corporation.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Product</p>
              <ul className="mt-2 flex flex-col">
                <li>
                  <Link href="/features" className={footerLinkClass}>
                    Features
                  </Link>
                </li>
                <li>
                  <Link href="/how-it-works" className={footerLinkClass}>
                    How it works
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className={footerLinkClass}>
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/linkedin-safety" className={footerLinkClass}>
                    LinkedIn safety
                  </Link>
                </li>
                <li>
                  <Link href="/changelog" className={footerLinkClass}>
                    Changelog
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Resources &amp; Tools
              </p>
              <ul className="mt-2 flex flex-col">
                <li>
                  <Link href="/blog" className={footerLinkClass}>
                    LinkedIn growth blog
                  </Link>
                </li>
                <li>
                  <Link href="/tools/linkedin-hook-generator" className={footerLinkClass}>
                    Free Hook Generator
                  </Link>
                </li>
                <li>
                  <Link href="/tools/linkedin-post-formatter" className={footerLinkClass}>
                    Post Formatter &amp; Preview
                  </Link>
                </li>
                <li>
                  <Link href="/compare/postcadence-vs-taplio" className={footerLinkClass}>
                    Compare vs Taplio
                  </Link>
                </li>
                <li>
                  <Link href="/compare/postcadence-vs-buffer" className={footerLinkClass}>
                    Compare vs Buffer
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className={footerLinkClass}>
                    FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Trust &amp; Company
              </p>
              <ul className="mt-2 flex flex-col">
                <li>
                  <Link href="/about" className={footerLinkClass}>
                    About {site.company.legalName}
                  </Link>
                </li>
                <li>
                  <Link href="/security" className={footerLinkClass}>
                    Security &amp; Data
                  </Link>
                </li>
                <li>
                  <Link href="/status" className={footerLinkClass}>
                    Service Status
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className={footerLinkClass}>
                    Contact
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className={footerLinkClass}>
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className={footerLinkClass}>
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-600 sm:flex-row sm:items-center">
            <p>
              © {new Date().getFullYear()} {site.company.legalName}. All rights reserved.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <CookiePreferencesTrigger />
              {site.sameAs.map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center hover:text-[#0a66c2]"
                >
                  {new URL(url).hostname}
                </a>
              ))}
              <a
                href={`mailto:${site.company.email}`}
                className="inline-flex min-h-11 items-center hover:text-[#0a66c2]"
              >
                {site.company.email}
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
