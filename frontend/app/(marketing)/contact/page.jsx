import Link from 'next/link';
import { MarketingBreadcrumbs } from '@/components/MarketingBreadcrumbs';
import { ContactForm } from './ContactForm';
import { site } from '@/lib/site';

export const metadata = {
  title: 'Contact',
  description: `Get in touch with ${site.company.legalName} regarding ${site.name}, team setup, LinkedIn API safety, or support questions.`,
  alternates: { canonical: '/contact' },
  openGraph: {
    url: '/contact',
    title: `Contact | ${site.name}`,
    description: `Get in touch with ${site.company.legalName} regarding ${site.name}, team setup, LinkedIn API safety, or support questions.`,
  },
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <MarketingBreadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Contact', path: '/contact' },
        ]}
      />

      <header>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">
          Contact {site.company.legalName}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          Questions about onboarding, team plans, or self-hosted configuration? Send us a note
          below or email{' '}
          <a href={`mailto:${site.company.email}`} className="font-semibold text-[#0a66c2] hover:underline">
            {site.company.email}
          </a>
          . We typically reply within 1–2 business days.
        </p>
      </header>

      <div className="mt-10 grid gap-8 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 md:col-span-2">
          <h2 className="mb-4 text-xl font-bold text-slate-900">Send a message</h2>
          <ContactForm />
        </div>

        <aside className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-700">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Direct email</h2>
            <p className="mt-1">
              <a href={`mailto:${site.company.email}`} className="text-[#0a66c2] hover:underline">
                {site.company.email}
              </a>
            </p>
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Company</h2>
            <p className="mt-1">{site.company.legalName}</p>
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Helpful pages</h2>
            <ul className="mt-2 space-y-1.5">
              <li>
                <Link href="/faq" className="text-[#0a66c2] hover:underline">
                  Frequently asked questions
                </Link>
              </li>
              <li>
                <Link href="/linkedin-safety" className="text-[#0a66c2] hover:underline">
                  LinkedIn API safety
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="text-[#0a66c2] hover:underline">
                  Plan overview
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
