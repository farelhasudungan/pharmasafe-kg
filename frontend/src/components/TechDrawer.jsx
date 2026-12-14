// Panel samping "Detail teknis": pertanyaan bisnis, parameter endpoint, hasil mentah, dan isi file Cypher.
// Dipakai saat demo untuk menjelaskan atau mengubah parameter kueri tanpa membuat tampilan utama berantakan.
import { useEffect, useState } from 'react'
import { buildUrl } from '../api/client'
import { QUERIES, cypherText } from '../queries'
import ResultTable from './ResultTable'

function ParamEditor({ q, onApply }) {
  const hidden = Object.keys(q.pageParams ?? {})
  const editable = Object.entries(q.params).filter(([k]) => !hidden.includes(k))
  const [draft, setDraft] = useState(Object.fromEntries(editable))
  useEffect(() => setDraft(Object.fromEntries(editable)), [JSON.stringify(q.params)]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!editable.length) {
    return <p className="muted">Parameter kueri ini diatur oleh halaman. Nilai bawaan lainnya ada di backend (lihat Swagger /docs).</p>
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        onApply(draft)
      }}
    >
      <div className="param-form">
        {Object.entries(draft).map(([k, v]) => (
          <div key={k} className="field">
            <label htmlFor={`p-${k}`}>{k}</label>
            {typeof v === 'boolean' ? (
              <input id={`p-${k}`} type="checkbox" checked={v} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.checked }))} />
            ) : (
              <input
                id={`p-${k}`}
                type={typeof v === 'number' ? 'number' : 'text'}
                value={v ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, [k]: typeof v === 'number' ? Number(e.target.value) : e.target.value }))}
              />
            )}
          </div>
        ))}
      </div>
      <div className="row">
        <button type="submit" className="btn btn-primary">
          Terapkan
        </button>
      </div>
    </form>
  )
}

export default function TechDrawer({ title, queries, onClose }) {
  const [qi, setQi] = useState(0)
  const [tab, setTab] = useState('rows')
  const q = queries[qi]
  const meta = QUERIES[q.id] ?? {}

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const cypher = cypherText(meta.file)
  const url = buildUrl(q.path, q.params)

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer-panel" role="dialog" aria-modal="true" aria-label={`Detail teknis ${title ?? ''}`}>
        <header className="drawer-head">
          <div>
            <p className="drawer-kicker">Detail teknis</p>
            <h2>{title}</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {queries.length > 1 && (
          <div className="query-switch">
            {queries.map((x, i) => (
              <button key={`${x.id}-${i}`} type="button" className={i === qi ? 'active' : undefined} onClick={() => setQi(i)}>
                {(x.id ?? x.path).toUpperCase()}
              </button>
            ))}
          </div>
        )}

        <div className="drawer-intro">
          {meta.question && (
            <p>
              <span className="mono">{q.id?.toUpperCase()}</span> {meta.question}
              {meta.owner && <span className="muted"> ({meta.owner})</span>}
            </p>
          )}
          {meta.relProps && (
            <div className="chips">
              {meta.relProps.map((p) => (
                <code key={p}>{p}</code>
              ))}
            </div>
          )}
          <code className="endpoint">GET {url}</code>
        </div>

        <div className="tabs" role="tablist">
          {[
            ['rows', 'Hasil mentah'],
            ['params', 'Parameter'],
            ['cypher', 'Cypher'],
          ].map(([key, text]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              {text}
            </button>
          ))}
        </div>

        <div className="drawer-body">
          {tab === 'rows' &&
            (q.raw ? (
              q.rows.length ? (
                <ResultTable result={{ columns: [], rows: q.rows }} />
              ) : (
                <pre className="code">{JSON.stringify(q.raw, null, 2)}</pre>
              )
            ) : (
              <p className="muted">{q.error ? q.error.message : 'Belum ada hasil.'}</p>
            ))}
          {tab === 'params' && (
            <ParamEditor
              q={q}
              onApply={(draft) => {
                if (JSON.stringify(draft) === JSON.stringify(q.overrides)) q.run()
                else q.setOverrides(draft)
              }}
            />
          )}
          {tab === 'cypher' &&
            (cypher ? <pre className="code">{cypher}</pre> : <p className="muted">File Cypher untuk endpoint ini belum ada di folder cypher/.</p>)}
        </div>
      </aside>
    </div>
  )
}
