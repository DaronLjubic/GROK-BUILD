import { useState } from 'react'
import { ArrowRight, CheckCircle2, CircleAlert, FilePenLine, RotateCcw } from 'lucide-react'
import type { Project } from './model'
import { changesTo, checks, currentVersion, labels, siteAt, type Site } from './revisions'
import { Modal } from './ui'
import './site-editor.css'

type Props = {
  project: Project
  version: number
  close: () => void
  save: (site: Site) => void
  proposal?: Partial<Site>
}

const fields = Object.keys(labels) as (keyof Site)[]
type TextField = Exclude<keyof Site, 'color' | 'headlineScale' | 'showBooking'>

function display(value: Site[keyof Site]) {
  if (typeof value === 'boolean') return value ? 'Shown' : 'Hidden'
  if (typeof value === 'number') return Math.round(value * 100) + '%'
  return value || 'Empty'
}

export default function SiteEditor({ project, version, close, save, proposal }: Props) {
  // Keep the draft and its comparison point stable if another reviewer saves a revision.
  const [base] = useState(() => ({
    latest: currentVersion(project),
    current: siteAt(project),
    source: siteAt(project, version),
    version,
  }))
  const [draft, setDraft] = useState<Site>(() => ({ ...base.source, ...changesTo(base.source, proposal) }))
  const latest = currentVersion(project)
  const current = siteAt(project)
  const stale = latest !== base.latest || fields.some((k) => current[k] !== base.current[k])
  const copying = base.version !== base.latest
  const normalized = Object.fromEntries(
    fields.map((key) => {
      const value = draft[key]
      return [key, typeof value === 'string' ? value.trim() : value]
    }),
  ) as Site
  normalized.color = normalized.color.toLowerCase()
  const changed = fields.filter((key) => normalized[key] !== base.current[key])
  const results = checks(normalized)
  const markup = fields.some((key) => /<\/?[a-z!][^>]*>/i.test(String(normalized[key])))
  const valid = !markup && results.every((r) => r.valid)
  const canSave = !stale && valid && changed.length > 0

  function update<K extends keyof Site>(key: K, value: Site[K]) {
    setDraft((old) => ({ ...old, [key]: value }))
  }
  function textField(key: TextField) {
    const props = {
      value: draft[key],
      'aria-label': labels[key],
      maxLength: key === 'story' ? 950 : key === 'tagline' ? 170 : 55,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(key, e.target.value),
    }
    return (
      <label className={'editor-field editor-' + key}>
        {labels[key]}
        {key === 'story' || key === 'tagline' ? (
          <textarea {...props} rows={key === 'story' ? 4 : 2} />
        ) : (
          <input
            {...props}
            type="text"
            placeholder={key === 'sunday' ? '09:00 – 14:00 or Closed' : undefined}
            disabled={key === 'button' && !draft.showBooking}
          />
        )}
      </label>
    )
  }
  return (
    <Modal title={proposal ? 'Review proposed changes' : 'Edit website'} close={close}>
      <form
        className="site-editor"
        onSubmit={(e) => {
          e.preventDefault()
          if (canSave) save(normalized)
        }}
      >
        <p className="editor-explainer">
          {copying ? 'Editing a copy of v' + base.version + '. ' : 'Editing v' + base.version + '. '}
          Saving creates a new revision for review. Earlier versions stay available.
        </p>
        <div className="editor-columns">
          <div className="editor-fields">
            {textField('title')}
            {textField('location')}
            {textField('tagline')}
            <label className="editor-field">
              <span>
                {labels.headlineScale}
                <b>{display(draft.headlineScale)}</b>
              </span>
              <input
                aria-label={labels.headlineScale}
                type="range"
                min="0.65"
                max="1.35"
                step="0.01"
                value={draft.headlineScale}
                onChange={(e) => update('headlineScale', e.target.valueAsNumber)}
              />
            </label>
            <div className="editor-field">
              <label htmlFor="brand-hex">{labels.color}</label>
              <div className="editor-color">
                <input
                  type="color"
                  aria-label="Pick brand color"
                  value={/^#[0-9a-f]{6}$/.test(normalized.color) ? normalized.color : base.current.color}
                  onChange={(e) => update('color', e.target.value)}
                />
                <input
                  id="brand-hex"
                  type="text"
                  spellCheck={false}
                  maxLength={7}
                  value={draft.color}
                  onChange={(e) => update('color', e.target.value)}
                />
              </div>
            </div>
            {textField('sunday')}
            {textField('menuLabel')}
            <label className="editor-switch">
              <input
                type="checkbox"
                checked={draft.showBooking}
                onChange={(e) => update('showBooking', e.target.checked)}
              />
              {labels.showBooking}
            </label>
            {textField('button')}
            {textField('story')}
          </div>
          <aside className="editor-review" aria-label="Revision review">
            <h3>Checks</h3>
            <div className="editor-checks" aria-live="polite">
              {results.map((r) => (
                <div key={r.section} className={r.valid ? '' : 'invalid'}>
                  {r.valid ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}
                  {r.valid ? r.label : r.error}
                </div>
              ))}
              {markup && (
                <div className="invalid">
                  <CircleAlert size={15} />
                  Use plain text without HTML tags.
                </div>
              )}
            </div>
            <h3>
              Changes from v{base.latest}
              <span>{changed.length}</span>
            </h3>
            {changed.length === 0 && (
              <p className="editor-empty">
                <FilePenLine size={17} />
                Edit a field to compare it with the current page.
              </p>
            )}
            <div className="editor-diff">
              {changed.map((key) => (
                <div key={key}>
                  <strong>
                    {labels[key]}
                    <button
                      type="button"
                      onClick={() => update(key, base.current[key])}
                      aria-label={'Undo ' + labels[key]}
                      title="Restore current value"
                    >
                      <RotateCcw size={14} />
                    </button>
                  </strong>
                  <del>{display(base.current[key])}</del>
                  <ins>
                    <ArrowRight size={13} />
                    {display(normalized[key])}
                  </ins>
                </div>
              ))}
            </div>
          </aside>
        </div>
        <div className="editor-actions">
          {stale && (
            <div role="alert">
              This page changed while you were editing. Close and reopen the editor to review v{latest}.
            </div>
          )}
          {!stale && !valid && <div role="alert">Fix the highlighted checks before saving.</div>}
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" type="submit" disabled={!canSave}>
            Save as v{base.latest + 1}
          </button>
        </div>
      </form>
    </Modal>
  )
}
