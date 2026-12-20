'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { fetchWithAuthRedirect } from 'lib/fetch-client';

type SiteInfo = {
  db: string;
  label: string;
  url: string;
  status: string;
  availableCollections: string[];
  collections: Array<{ name: string; label: string; count: number; managed: boolean }>;
  lastSeen: string;
};

export default function SiteOverviewPage() {
  const params = useParams();
  const router = useRouter();
  const siteName = params?.site ?? '';
  const [site, setSite] = useState<SiteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!siteName) return;

    async function loadSiteInfo() {
      try {
        const response = await fetchWithAuthRedirect(router, `/api/dashboard/websites/${siteName}`);
        if (response.status === 401) return;
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message ?? 'Unable to load website details');
        }
        setSite(data.site);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
      }
    }

    loadSiteInfo();
  }, [siteName, router]);

  const collectionCount = (name: string) => site?.collections.find((collection) => collection.name === name)?.count ?? 0;
  const categoryCount = ['productCategories', 'serviceCategories', 'boutiqueCategories', 'newsCategories']
    .reduce((total, name) => total + collectionCount(name), 0);
  const contentRecordCount = site?.collections
    .filter((collection) => collection.managed)
    .reduce((total, collection) => total + collection.count, 0) ?? 0;
  const summaryStats = [
    { label: 'Content records', value: contentRecordCount, detail: 'Across managed collections' },
    { label: 'Content collections', value: site?.collections.filter((collection) => collection.managed).length ?? 0, detail: 'Discovered in this database' },
    { label: 'Site content sections', value: collectionCount('siteContent'), detail: 'Reusable page content' },
    { label: 'Products', value: collectionCount('products'), detail: `${collectionCount('productCategories')} product categories` },
    { label: 'Services', value: collectionCount('services'), detail: `${collectionCount('serviceCategories')} service categories` },
    { label: 'Boutique items', value: collectionCount('boutique'), detail: `${collectionCount('boutiqueCategories')} boutique categories` },
    { label: 'News articles', value: collectionCount('news'), detail: `${collectionCount('newsCategories')} news categories` },
    { label: 'Total categories', value: categoryCount, detail: 'Across all content families' },
  ];

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-xl border border-rose-200/60 bg-rose-50 p-6 text-rose-700 shadow-sm">
          <div className="flex items-center gap-3">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="font-medium">Error: {error}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-brand-200 bg-gradient-to-br from-white to-brand-50 p-8 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="mb-2 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-brand-500 to-brand-600 px-3 py-1 text-xs font-semibold tracking-wide text-white shadow-sm">
                  Website Overview
                </div>
                <h1 className="text-3xl font-semibold text-brand-900">{site?.label ?? params.site}</h1>
                <p className="mt-2 text-sm text-brand-700">Manage collections and administration tools</p>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200/60 bg-emerald-50 px-4 py-2 shadow-sm">
                <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
                <span className="text-sm font-medium text-emerald-700">{site?.status ?? 'Loading...'}</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {summaryStats.map((stat) => (
              <div key={stat.label} className="rounded-xl border border-brand-200 bg-white p-6 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wider text-brand-700">{stat.label}</p>
                <p className="mt-3 text-4xl font-semibold text-brand-900">{stat.value}</p>
                <p className="mt-2 text-xs text-brand-600">{stat.detail}</p>
              </div>
            ))}
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-slate-900">Database collections</h2>
                <p className="mt-1 text-sm text-slate-500">Collections are discovered from this website's database.</p>
              </div>
              {site?.collections?.length ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {site.collections.map((collection) => (
                    <div key={collection.name} className="rounded-lg border border-slate-200 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-medium text-slate-900">{collection.label}</h3>
                          <p className="mt-1 text-xs text-slate-500">{collection.name}</p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                          {collection.count} records
                        </span>
                      </div>
                      {collection.managed ? (
                        <Link
                          href={`/dashboard/websites/${encodeURIComponent(String(siteName))}/collections/${encodeURIComponent(collection.name)}`}
                          className="mt-3 inline-flex text-sm font-medium text-brand-600 hover:text-brand-700"
                        >
                          Manage records
                        </Link>
                      ) : (
                        <p className="mt-3 text-xs text-slate-500">Managed through dedicated dashboard tools.</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No collections found in this database.</p>
              )}
          </section>
        </div>
      )}
    </div>
  );
}
