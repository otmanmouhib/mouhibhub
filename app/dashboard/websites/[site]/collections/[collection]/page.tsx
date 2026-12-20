'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { fetchWithAuthRedirect } from 'lib/fetch-client';
import SiteContentEditor from 'components/site-content-editor';

type CollectionDocument = Record<string, unknown> & { _id: string };
type SiteContentRecord = { key: string; status: string; content: Record<string, unknown> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export default function CollectionDocumentsPage() {
  const params = useParams();
  const router = useRouter();
  const siteName = Array.isArray(params?.site) ? params.site[0] : params?.site ?? '';
  const collectionName = Array.isArray(params?.collection) ? params.collection[0] : params?.collection ?? '';
  const [documents, setDocuments] = useState<CollectionDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creatingNewSection, setCreatingNewSection] = useState(false);
  const [editorText, setEditorText] = useState('{}');
  const [siteContentDraft, setSiteContentDraft] = useState<SiteContentRecord>({
    key: '',
    status: 'draft',
    content: {},
  });
  const [label, setLabel] = useState(collectionName);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSiteContentCollection = String(collectionName).toLowerCase() === 'sitecontent';
  const endpoint = `/api/${encodeURIComponent(String(siteName))}/${encodeURIComponent(String(collectionName))}`;
  const selectDocument = (document: CollectionDocument) => {
    setSelectedId(document._id);
    setCreatingNewSection(false);
    setEditorText(JSON.stringify(document, null, 2));
    setSiteContentDraft({
      key: String(document.key ?? ''),
      status: String(document.status ?? 'draft'),
      content: isRecord(document.content) ? document.content : {},
    });
    setError(null);
  };

  const createSection = () => {
    setSelectedId(null);
    setCreatingNewSection(true);
    setEditorText('{}');
    setSiteContentDraft({ key: '', status: 'draft', content: {} });
    setError(null);
  };

  const loadDocuments = useCallback(async (requestedSelectedId: string | null = selectedId) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchWithAuthRedirect(router, endpoint);
      if (response.status === 401) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Unable to load collection records.');
      const items = Array.isArray(data.items) ? data.items : [];
      setDocuments(items);
      setLabel(isSiteContentCollection ? 'Site content' : data.label ?? collectionName);
      const selected = items.find((item: CollectionDocument) => item._id === requestedSelectedId)
        ?? (isSiteContentCollection && !creatingNewSection ? items[0] : undefined);
      if (selected) {
        setSelectedId(selected._id);
        setEditorText(JSON.stringify(selected, null, 2));
        if (isSiteContentCollection) {
          setSiteContentDraft({
            key: String(selected.key ?? ''),
            status: String(selected.status ?? 'draft'),
            content: isRecord(selected.content) ? selected.content : {},
          });
        }
      } else if (requestedSelectedId) {
        setSelectedId(null);
        setEditorText('{}');
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load collection records.');
    } finally {
      setLoading(false);
    }
  }, [collectionName, creatingNewSection, endpoint, isSiteContentCollection, router, selectedId]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  async function saveDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      let document: unknown;
      if (isSiteContentCollection) {
        document = {
          key: siteContentDraft.key.trim(),
          status: siteContentDraft.status,
          content: siteContentDraft.content,
        };
        if (!siteContentDraft.key.trim()) throw new Error('A section key is required.');
      } else {
        document = JSON.parse(editorText);
      }
      if (!document || typeof document !== 'object' || Array.isArray(document)) {
        throw new Error('A record must be a JSON object.');
      }
      const response = await fetchWithAuthRedirect(
        router,
        selectedId ? `${endpoint}/${encodeURIComponent(selectedId)}` : endpoint,
        {
          method: selectedId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(document),
        },
      );
      if (response.status === 401) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Unable to save this record.');
      const savedId = data.document?._id;
      if (savedId) {
        setSelectedId(String(savedId));
        setCreatingNewSection(false);
      }
      await loadDocuments(savedId ? String(savedId) : selectedId);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this record.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteDocument() {
    if (!selectedId || !window.confirm('Delete this record? This cannot be undone.')) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetchWithAuthRedirect(router, `${endpoint}/${encodeURIComponent(selectedId)}`, {
        method: 'DELETE',
      });
      if (response.status === 401) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Unable to delete this record.');
      setSelectedId(null);
      setCreatingNewSection(false);
      setEditorText('{}');
      setSiteContentDraft({ key: '', status: 'draft', content: {} });
      await loadDocuments(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this record.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link href={`/dashboard/websites/${encodeURIComponent(String(siteName))}`} className="text-sm font-medium text-brand-600 hover:text-brand-700">
          Back to website overview
        </Link>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">{label}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {isSiteContentCollection
                ? 'Manage the page sections that make up this website’s content.'
                : 'Create and edit records using the collection’s native structure.'}
            </p>
          </div>
          <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            {documents.length} {documents.length === 1 ? 'section' : 'sections'}
          </span>
        </div>
      </div>

      {error ? <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div> : null}

      <div className={isSiteContentCollection ? 'min-w-0 space-y-4' : 'grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-6'}>
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="font-semibold text-slate-900">{isSiteContentCollection ? 'Choose a page section' : 'Records'} ({documents.length})</h3>
            <button
              type="button"
              onClick={isSiteContentCollection ? createSection : () => {
                setSelectedId(null);
                setCreatingNewSection(true);
                setEditorText('{}');
                setError(null);
              }}
              className="w-full rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700 sm:w-auto"
            >
              {isSiteContentCollection ? 'Add section' : 'New record'}
            </button>
          </div>
          {isSiteContentCollection ? (
            <>
              <label className="block sm:hidden">
                <span className="sr-only">Select a page section</span>
                <select
                  value={creatingNewSection ? '' : selectedId ?? ''}
                  onChange={(event) => {
                    const selected = documents.find((document) => document._id === event.target.value);
                    if (selected) selectDocument(selected);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                >
                  {creatingNewSection ? <option value="">New section</option> : null}
                  {documents.map((document) => (
                    <option key={document._id} value={document._id}>
                      {String(document.key ?? document.title ?? document.label ?? document.slug ?? document._id)}
                    </option>
                  ))}
                </select>
              </label>
              <div role="tablist" aria-label="Page sections" className="hidden flex-wrap gap-2 sm:flex">
                {documents.map((document) => {
                  const isSelected = selectedId === document._id && !creatingNewSection;
                  return (
                    <button
                      key={document._id}
                      type="button"
                      role="tab"
                      id={`section-tab-${document._id}`}
                      aria-controls="site-content-panel"
                      aria-selected={isSelected}
                      aria-label={`${String(document.key ?? document.title ?? document.label ?? document.slug ?? document._id)}, ${String(document.status ?? 'draft')}`}
                      onClick={() => selectDocument(document)}
                      onKeyDown={(event) => {
                        const tabs = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
                        const currentIndex = tabs.indexOf(event.currentTarget);
                        const nextIndex = event.key === 'ArrowRight'
                          ? (currentIndex + 1) % tabs.length
                          : event.key === 'ArrowLeft'
                            ? (currentIndex - 1 + tabs.length) % tabs.length
                            : event.key === 'Home'
                              ? 0
                              : event.key === 'End'
                                ? tabs.length - 1
                                : -1;
                        if (nextIndex >= 0) {
                          event.preventDefault();
                          tabs[nextIndex]?.focus();
                          const nextDocument = documents.find((item) => item._id === tabs[nextIndex]?.dataset.documentId);
                          if (nextDocument) selectDocument(nextDocument);
                        }
                      }}
                      data-document-id={document._id}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                        isSelected ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {String(document.key ?? document.title ?? document.label ?? document.slug ?? document._id)}
                      {document.status === 'published' ? <span className="ml-2 text-emerald-600" aria-hidden="true">•</span> : null}
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
          {!isSiteContentCollection && loading ? <p className="text-sm text-slate-500">Loading records...</p> : null}
          {!isSiteContentCollection && !loading && documents.length ? (
            <ul className="space-y-2">
              {documents.map((document) => (
                <li key={document._id}>
                  <button
                    type="button"
                    onClick={() => selectDocument(document)}
                    className={`w-full rounded-lg border p-3 text-left text-sm transition-colors ${
                      selectedId === document._id ? 'border-brand-300 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-800">{String(document.key ?? document.title ?? document.label ?? document.slug ?? document._id)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {!isSiteContentCollection && !loading && !documents.length ? <p className="text-sm text-slate-500">No records yet.</p> : null}
        </section>

        <form
          onSubmit={saveDocument}
          id={isSiteContentCollection ? 'site-content-panel' : undefined}
          role={isSiteContentCollection ? 'tabpanel' : undefined}
          aria-labelledby={isSiteContentCollection && selectedId ? `section-tab-${selectedId}` : undefined}
          className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        >
          <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
            <h3 className="font-semibold text-slate-900">
              {isSiteContentCollection ? (selectedId ? `Edit section: ${siteContentDraft.key}` : 'Create section') : selectedId ? 'Edit record' : 'Create record'}
            </h3>
            {selectedId ? (
              <button type="button" onClick={deleteDocument} disabled={saving} className="text-sm font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50">
                Delete
              </button>
            ) : null}
          </div>
          {isSiteContentCollection ? (
            <SiteContentEditor value={siteContentDraft} onChange={setSiteContentDraft} />
          ) : (
            <>
              {loading ? <p className="text-sm text-slate-500">Loading records...</p> : null}
              <label htmlFor="collection-document-json" className="mb-2 block text-sm font-medium text-slate-700">Record JSON</label>
              <textarea
                id="collection-document-json"
                value={editorText}
                onChange={(event) => setEditorText(event.target.value)}
                spellCheck={false}
                rows={24}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </>
          )}
          <div className="mt-4 flex justify-end border-t border-slate-200 bg-white pt-4">
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              {saving ? 'Saving...' : isSiteContentCollection ? (selectedId ? 'Save section' : 'Create section') : selectedId ? 'Save changes' : 'Create record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
