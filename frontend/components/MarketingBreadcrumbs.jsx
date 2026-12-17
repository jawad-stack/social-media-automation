import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { JsonLd } from './JsonLd';
import { breadcrumbSchema } from '@/lib/schema';

export function MarketingBreadcrumbs({ crumbs }) {
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <span key={crumb.path} className="inline-flex items-center gap-1.5">
              {index > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
              {isLast ? (
                <span className="font-medium text-slate-900" aria-current="page">
                  {crumb.name}
                </span>
              ) : (
                <Link href={crumb.path} className="hover:text-[#0a66c2] hover:underline">
                  {crumb.name}
                </Link>
              )}
            </span>
          );
        })}
      </nav>
      <JsonLd data={breadcrumbSchema(crumbs)} />
    </>
  );
}
