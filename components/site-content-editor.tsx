'use client';

import { useState } from 'react';

type SiteContent = {
  key: string;
  status: string;
  content: Record<string, unknown>;
};

type NestedValueEditorProps = {
  label: string;
  value: unknown;
  path: string[];
  onChange: (value: unknown) => void;
};

const inputClassName = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100';
const textareaClassName = `${inputClassName} min-h-24 resize-y`;

function humanize(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function emptyLike(value: unknown): unknown {
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, emptyLike(child)]));
  }
  if (typeof value === 'boolean') return false;
  if (typeof value === 'number') return 0;
  if (value === null) return null;
  return '';
}

function newArrayItem(path: string[], value: unknown[]) {
  if (value.length) return emptyLike(value[0]);
  const fieldName = path[path.length - 1];
  if (fieldName === 'strengths' || fieldName === 'steps') {
    return { title: '', description: '' };
  }
  if (fieldName === 'offers') {
    return { label: '', title: '', description: '', bullets: [], href: '', linkLabel: '' };
  }
  if (fieldName === 'highlights' && path.some((part) => part === 'references' || part === 'certifications')) {
    return { label: '', value: '' };
  }
  return '';
}

function NestedValueEditor({ label, value, path, onChange }: NestedValueEditorProps) {
  const [newFieldName, setNewFieldName] = useState('');
  const pathName = path.join('.');
  const useTextarea = ['description', 'mission', 'approach', 'expertiseDescription', 'approachDescription'].includes(path[path.length - 1]);

  if (typeof value === 'string') {
    return (
      <div className="space-y-1.5">
        <label htmlFor={pathName} className="block text-sm font-medium text-slate-700">{label}</label>
        {useTextarea ? (
          <textarea id={pathName} value={value} onChange={(event) => onChange(event.target.value)} className={textareaClassName} />
        ) : (
          <input id={pathName} value={value} onChange={(event) => onChange(event.target.value)} className={inputClassName} />
        )}
      </div>
    );
  }

  if (typeof value === 'number') {
    return (
      <div className="space-y-1.5">
        <label htmlFor={pathName} className="block text-sm font-medium text-slate-700">{label}</label>
        <input id={pathName} type="number" value={value} onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))} className={inputClassName} />
      </div>
    );
  }

  if (typeof value === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
        {label}
      </label>
    );
  }

  if (Array.isArray(value)) {
    return (
      <fieldset className="min-w-0 w-full space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
        <legend className="text-sm font-semibold text-slate-800">{label}</legend>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{value.length} {value.length === 1 ? 'item' : 'items'}</p>
          <button
            type="button"
            onClick={() => onChange([...value, newArrayItem(path, value)])}
            className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-300 focus:ring-offset-2"
          >
            Add item
          </button>
        </div>
        {value.length ? (
          <div className="space-y-3">
            {value.map((item, index) => {
              const itemPath = [...path, String(index)];
              const itemLabel = `${label} ${index + 1}`;
              const itemSummary = item && typeof item === 'object' && !Array.isArray(item)
                ? String((item as Record<string, unknown>).title ?? (item as Record<string, unknown>).label ?? (item as Record<string, unknown>).value ?? '')
                : '';
              const moveItem = (offset: number) => {
                const targetIndex = index + offset;
                if (targetIndex < 0 || targetIndex >= value.length) return;
                const reordered = [...value];
                [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
                onChange(reordered);
              };
              return (
                <div key={itemPath.join('.')} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="mb-3 flex flex-col items-start gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm font-semibold text-slate-800">{itemLabel}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveItem(-1)}
                        aria-label={`Move ${itemLabel} up`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={index === value.length - 1}
                        onClick={() => moveItem(1)}
                        aria-label={`Move ${itemLabel} down`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => onChange(value.filter((_, currentIndex) => currentIndex !== index))}
                        aria-label={`Remove ${itemLabel}`}
                        className="rounded-lg border border-rose-100 px-3 py-2 text-xs font-medium text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  {item && typeof item === 'object' && !Array.isArray(item) ? (
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 marker:hidden">
                        <span className="truncate">{itemSummary || 'Edit item fields'}</span>
                        <span className="mr-1 inline-block h-2 w-2 rotate-45 border-b border-r border-slate-400 transition-transform group-open:rotate-[225deg]" aria-hidden="true" />
                      </summary>
                      <div className="mt-3 border-l-2 border-brand-200 pl-3 sm:pl-4">
                        <NestedValueEditor
                          label={`${itemLabel} fields`}
                          value={item}
                          path={itemPath}
                          onChange={(updated) => onChange(value.map((current, currentIndex) => currentIndex === index ? updated : current))}
                        />
                      </div>
                    </details>
                  ) : (
                    <NestedValueEditor
                      label={itemLabel}
                      value={item}
                      path={itemPath}
                      onChange={(updated) => onChange(value.map((current, currentIndex) => currentIndex === index ? updated : current))}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No items yet. Add one to start this list.</p>
        )}
      </fieldset>
    );
  }

  if (value && typeof value === 'object') {
    const fields = Object.entries(value);
    return (
      <fieldset className="min-w-0 w-full space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <legend className="rounded-md bg-white px-2 py-1 text-sm font-semibold text-slate-800">{label}</legend>
        {fields.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {fields.map(([fieldName, fieldValue]) => (
              <div key={fieldName} className={fieldValue && typeof fieldValue === 'object' ? 'md:col-span-2' : ''}>
                <NestedValueEditor
                  label={humanize(fieldName)}
                  value={fieldValue}
                  path={[...path, fieldName]}
                  onChange={(updated) => onChange({ ...value, [fieldName]: updated })}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No fields in this object yet.</p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={newFieldName}
            onChange={(event) => setNewFieldName(event.target.value)}
            aria-label={`New field name for ${label}`}
            placeholder="Add a field (for example: subtitle)"
            className={`${inputClassName} sm:max-w-xs`}
          />
          <button
            type="button"
            disabled={!newFieldName.trim() || Object.prototype.hasOwnProperty.call(value, newFieldName.trim())}
            onClick={() => {
              const fieldName = newFieldName.trim();
              if (!fieldName || Object.prototype.hasOwnProperty.call(value, fieldName)) return;
              onChange({ ...value, [fieldName]: '' });
              setNewFieldName('');
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add field
          </button>
        </div>
      </fieldset>
    );
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={pathName} className="block text-sm font-medium text-slate-700">{label}</label>
      <input id={pathName} value="" onChange={() => onChange('')} className={inputClassName} />
    </div>
  );
}

export default function SiteContentEditor({
  value,
  onChange,
}: {
  value: SiteContent;
  onChange: (value: SiteContent) => void;
}) {
  const [expandedFields, setExpandedFields] = useState<Set<string>>(new Set());
  const contentFields = Object.entries(value.content);

  return (
    <div className="min-w-0 space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="site-content-key" className="block text-sm font-medium text-slate-700">Section key</label>
          <input
            id="site-content-key"
            value={value.key}
            onChange={(event) => onChange({ ...value, key: event.target.value })}
            required
            placeholder="e.g. home"
            className={inputClassName}
          />
          <p className="text-xs text-slate-500">This key connects the content to a page section. Avoid changing it unless the website is updated too.</p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="site-content-status" className="block text-sm font-medium text-slate-700">Publishing status</label>
          <select
            id="site-content-status"
            value={value.status}
            onChange={(event) => onChange({ ...value, status: event.target.value })}
            className={inputClassName}
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
          <p className="text-xs text-slate-500">Only published sections are shown on the public website.</p>
        </div>
      </div>

      <section className="min-w-0 space-y-4 border-t border-slate-200 pt-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
          <h4 className="text-base font-semibold text-slate-900">Section content</h4>
          <p className="mt-1 text-sm text-slate-500">Edit the page fields below. Lists support adding, removing, and reordering items.</p>
          </div>
          {contentFields.length ? (
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => setExpandedFields(new Set(contentFields.map(([fieldName]) => fieldName)))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={() => setExpandedFields(new Set())}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Collapse all
              </button>
            </div>
          ) : null}
        </div>
        {contentFields.length ? (
          <div className="space-y-4">
            {contentFields.map(([fieldName, fieldValue]) => (
              <details
                key={fieldName}
                open={expandedFields.has(fieldName)}
                onToggle={(event) => {
                  const isOpen = event.currentTarget.open;
                  setExpandedFields((current) => {
                    const updated = new Set(current);
                    if (isOpen) updated.add(fieldName);
                    else updated.delete(fieldName);
                    return updated;
                  });
                }}
                className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-colors open:border-brand-200 open:bg-brand-50/20"
              >
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 marker:hidden sm:px-5">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="rounded-md bg-brand-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-brand-700 group-open:bg-brand-100">
                      {Array.isArray(fieldValue)
                        ? 'List'
                        : fieldValue === null
                          ? 'Empty'
                          : fieldValue && typeof fieldValue === 'object'
                            ? 'Object'
                            : typeof fieldValue === 'string'
                              ? 'Text'
                              : typeof fieldValue}
                    </span>
                    <span className="truncate">{humanize(fieldName)}</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="max-w-[50vw] truncate rounded-full bg-slate-100 px-3 py-1 text-right text-xs font-normal text-slate-600 group-open:bg-white">
                      {Array.isArray(fieldValue)
                        ? `${fieldValue.length} ${fieldValue.length === 1 ? 'item' : 'items'}`
                        : fieldValue && typeof fieldValue === 'object'
                          ? `${Object.keys(fieldValue).length} fields`
                          : String(fieldValue ?? 'Empty')}
                    </span>
                    <span className="mr-1 inline-block h-2 w-2 rotate-45 border-b border-r border-slate-400 transition-transform group-open:rotate-[225deg]" aria-hidden="true" />
                  </span>
                </summary>
                <div className="border-t border-slate-100 bg-slate-50/50 p-4 sm:p-5">
                  <NestedValueEditor
                    label={humanize(fieldName)}
                    value={fieldValue}
                    path={['content', fieldName]}
                    onChange={(updated) => onChange({
                      ...value,
                      content: { ...value.content, [fieldName]: updated },
                    })}
                  />
                </div>
              </details>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-sm font-medium text-slate-700">This section has no content fields yet</p>
            <p className="mt-1 text-xs text-slate-500">Add the fields required by the website, such as a title or description.</p>
            <div className="mx-auto mt-4 max-w-md">
              <NestedValueEditor
                label="Content"
                value={value.content}
                path={['content']}
                onChange={(content) => onChange({ ...value, content: content as Record<string, unknown> })}
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
