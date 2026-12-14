// Detail satu query: pertanyaan, properti relasi, form parameter, hasil, dan Cypher.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ResultTable from '../components/ResultTable'
import { Empty, QueryState, Section, Tabs } from '../components/ui'
import { buildUrl } from '../api/client'
import { useEndpoint } from '../hooks/api'
import { cypherText, defaultParams, QUERIES } from '../queries'

function ParamField({ p, value, onChange }) {
  if (p.type === 'bool')
    return (
      <label className="check">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        {p.label}
      </label>
    )
  return (
    <div className="field">
      <label htmlFor={`p-${p.key}`}>{p.label}</label>
      {p.type === 'select' ? (
        <select id={`p-${p.key}`} value={value} onChange={(e) => onChange(e.target.value)}>
          {p.options.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={`p-${p.key}`}
          type={p.type === 'number' ? 'number' : 'text'}
          min={p.min}
          max={p.max}
          value={value ?? ''}
          onChange={(e) => onChange(p.type === 'number' ? Number(e.target.value) : e.target.value)}
        />
      )}
    </div>
  )
}

function AnalysisDetail({ id }) {
  const meta = QUERIES[id]
  const [draft, setDraft] = useState(() => defaultParams(id))
  const [params, setParams] = useState(() => defaultParams(id))
  const [tab, setTab] = useState('hasil')
  const q = useEndpoint(id, meta?.path ?? '', params, { auto: Boolean(meta) && !meta.writes, pick: meta?.pick })

  if (!meta) return <Empty title="Query tidak ditemukan">Kembali ke daftar query.</Empty>
  const cypher = cypherText(meta.file)

  return (
    <div className="page">
      <Link to="/analisis" className="back-link">
        ← Semua query
      </Link>
      <header className="page-head">
        <div>
          <p className="kicker">
            {id.toUpperCase()}, oleh {meta.owner}
          </p>
          <h1>{meta.title}</h1>
          <p className="page-desc">{meta.question}</p>
        </div>
      </header>

      <div className="review-grid">
        <div className="stack-lg">
          <Section>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                if (JSON.stringify(draft) === JSON.stringify(params)) q.run()
                else setParams(draft)
              }}
            >
              {meta.params.length ? (
                <div className="param-form">
                  {meta.params.map((p) => (
                    <ParamField key={p.key} p={p} value={draft[p.key]} onChange={(v) => setDraft((d) => ({ ...d, [p.key]: v }))} />
                  ))}
                </div>
              ) : (
                <p className="muted small">Query ini tidak punya parameter.</p>
              )}
              <div className="row wrap-row">
                <code className="endpoint">GET {buildUrl(meta.path, params)}</code>
                <button type="submit" className="btn btn-primary" disabled={q.loading}>
                  {q.loading ? 'Menjalankan…' : 'Jalankan'}
                </button>
              </div>
              {meta.writes && <p className="footnote">Query ini menulis ke database, jadi tidak dijalankan otomatis.</p>}
            </form>
          </Section>

        </div>

        <aside className="stack-lg">
          <Section title="Cara kerja">
            <p className="small">{meta.why}</p>
          </Section>
          <Section title="Properti relasi yang dipakai">
            <div className="chips">
              {meta.relProps.map((p) => (
                <code key={p}>{p}</code>
              ))}
            </div>
          </Section>
          <Section title="Dipakai di aplikasi">
            <p className="small">{meta.usedIn}</p>
          </Section>
        </aside>
      </div>

      <Tabs
        label="Bagian"
        value={tab}
        onChange={setTab}
        tabs={[
          ['hasil', `Hasil${q.raw ? ` (${q.rows.length} baris)` : ''}`],
          ['cypher', 'Cypher'],
        ]}
      />
      {tab === 'hasil' && (
        <Section>
          {!q.raw && !q.loading && !q.error ? (
            <Empty>Klik Jalankan untuk melihat hasilnya.</Empty>
          ) : (
            <QueryState q={q} empty="Tidak ada baris yang cocok. Coba ubah parameternya." skeletonRows={6}>
              {(rows) => <ResultTable result={{ columns: [], rows }} />}
            </QueryState>
          )}
        </Section>
      )}
      {tab === 'cypher' && (
        <Section>{cypher ? <pre className="code">{cypher}</pre> : <p className="muted">File Cypher untuk query ini belum ada di folder cypher/.</p>}</Section>
      )}
    </div>
  )
}

export default function AnalysisDetailPage() {
  const { id } = useParams()
  return <AnalysisDetail key={id} id={id} />
}
