// Review pasien: daftar MASALAH di resep satu kunjungan + keputusan apoteker per masalah.
// Data: /api/queries/kunjungan/{id}/masalah (pasangan bentrok + diagnosis), /api/visits/{id}/drugs (stok),
//       Q5 (pantangan penyerta, Mathias), Q6 (hemat generik per kunjungan, Mathias),
//       Q3a (pengganti, Farrel), /api/graph/visit/{id} (graf).
// Keputusan disimpan di browser (hooks/store.js), tidak ditulis ke Neo4j.
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import GraphView from '../components/GraphView'
import { formatNumber } from '../components/format'
import { Empty, LevelBadge, QueryState, Section, Tabs } from '../components/ui'
import { useEndpoint } from '../hooks/api'
import { useReviews } from '../hooks/store'

const pickList = (r) => (Array.isArray(r) ? r : r.data)
const uniqBy = (arr, key) => [...new Map(arr.map((x) => [key(x), x])).values()]

function adaptGraph(raw) {
  if (!raw) return null
  return {
    nodes: (raw.nodes ?? []).map((n) => ({ id: String(n.id), labels: [n.label], properties: { ...(n.properties ?? {}), name: n.title } })),
    edges: (raw.edges ?? []).map((e, i) => ({ id: `e${i}`, source: String(e.source), target: String(e.target), type: e.type, properties: e.properties ?? {} })),
  }
}

// Panel samping: pengganti dari Q3a untuk satu obat
function SubstitutePanel({ visitId, drug, onPick, onClose }) {
  const [strict, setStrict] = useState(false)
  const [tie, setTie] = useState('lead_time')
  const q3a = useEndpoint('q3a', '/queries/q3a', { visit_id: visitId, drug_id: drug.idObat, strict_zero_clash: strict, tie_breaker: tie, limit: 5 })
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer-panel" role="dialog" aria-modal="true" aria-label={`Pengganti ${drug.obat}`}>
        <header className="drawer-head">
          <div>
            <p className="drawer-kicker">Cari pengganti</p>
            <h2>{drug.obat}</h2>
            {drug.reason && <p className="muted small">{drug.reason}</p>}
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="drawer-body stack">
          <div className="row wrap-row">
            <label className="check">
              <input type="checkbox" checked={strict} onChange={(e) => setStrict(e.target.checked)} />
              Hanya yang tanpa bentrok sama sekali
            </label>
            <div className="seg" role="group" aria-label="Jika bobot sama">
              {[
                ['lead_time', 'Pasokan tercepat'],
                ['price', 'Harga termurah'],
              ].map(([v, t]) => (
                <button key={v} type="button" className={tie === v ? 'active' : undefined} aria-pressed={tie === v} onClick={() => setTie(v)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <QueryState q={q3a} empty="Tidak ada pengganti yang cocok. Coba matikan filter tanpa bentrok." skeletonRows={4}>
            {(rows) => (
              <ol className="sub-list">
                {rows.map((r, i) => (
                  <li key={`${r.idPengganti}-${i}`} className={i === 0 ? 'best' : undefined}>
                    <div className="sub-main">
                      <strong>{r.obatPengganti}</strong>
                      <span className="muted small">
                        {r.zatPengganti}
                        {r.dosisPenggantiMg != null ? ` ${formatNumber(r.dosisPenggantiMg)} mg` : ''}, stok {r.stokRS ?? '-'}
                      </span>
                      <span className="rec-tags">
                        {r.penaltiBentrok === 0 ? <span className="tag tag-good">Tanpa bentrok</span> : <span className="tag tag-warn">{[r.bentrokModerate > 0 && `${r.bentrokModerate} Moderate`, r.bentrokMinor > 0 && `${r.bentrokMinor} Minor`].filter(Boolean).join(', ') || `Penalti ${formatNumber(r.penaltiBentrok)}`}</span>}
                        <span className="tag">Jarak kategori {formatNumber(r.jarakKategori)}</span>
                        {r.pemasokTerbaik && (
                          <span className="tag">
                            {r.pemasokTerbaik}, {r.leadTimeDays} hari
                          </span>
                        )}
                      </span>
                    </div>
                    <button type="button" className={`btn btn-small${i === 0 ? ' btn-primary' : ''}`} onClick={() => onPick(r)}>
                      Pakai
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </QueryState>
          <p className="footnote">Diurutkan dari total bobot jalur terkecil (Q3a): jarak kategori + penalti bentrok dengan obat lain pasien ini.</p>
        </div>
      </aside>
    </div>
  )
}

function Decision({ d, onUndo }) {
  return (
    <div className="decision">
      {d.action === 'replace' ? (
        <span>
          <span className="tag tag-good">Diganti</span> dengan <strong>{d.toName}</strong>
        </span>
      ) : (
        <span>
          <span className="tag">Tetap diberikan</span> {d.note}
        </span>
      )}
      <button type="button" className="link-btn" onClick={onUndo}>
        Ubah
      </button>
    </div>
  )
}

function ProblemCard({ title, badge, children, decision, actions, onUndo }) {
  return (
    <article className={`problem${decision ? ' resolved' : ''}`}>
      <div className="problem-main">
        <div className="problem-title">
          {badge}
          <strong>{title}</strong>
        </div>
        <div className="problem-body">{children}</div>
      </div>
      <div className="problem-actions">{decision ? <Decision d={decision} onUndo={onUndo} /> : actions}</div>
    </article>
  )
}

export default function ReviewPage() {
  const { visitId } = useParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState('masalah')
  const [panel, setPanel] = useState(null) // { key, idObat, obat, reason }
  const [reviews, setReviews] = useReviews()
  const review = reviews[visitId] ?? { decisions: {} }

  const visits = useEndpoint(null, '/visits', { limit: 300 }, { pick: pickList })
  const masalah = useEndpoint('masalah', `/queries/kunjungan/${visitId}/masalah`, {}, { pick: (r) => r.bentrok })
  const drugs = useEndpoint(null, `/visits/${visitId}/drugs`, {}, { pick: pickList })
  const q5 = useEndpoint('q5', '/queries/q5', { visit_id: visitId })
  const q6 = useEndpoint('q6', '/queries/q6', { visit_id: visitId, limit: 5 })
  const graph = useEndpoint(null, `/graph/visit/${visitId}`, {}, { auto: tab === 'graf', pick: (r) => r.nodes })
  const q1 = useEndpoint('q1', '/queries/q1', { limit: 50 })

  const visit = visits.rows.find((v) => String(v.visitId) === String(visitId))
  const diagnosis = masalah.raw?.diagnosis ?? []
  const major = masalah.rows.filter((r) => r.level === 'Major')
  const moderate = masalah.rows.filter((r) => r.level === 'Moderate')
  const stockOut = uniqBy(drugs.rows.filter((d) => Number(d.stock) === 0), (d) => d.drugId)
  const contra = q5.rows

  const keys = [
    ...major.map((r) => `clash:${r.idZatA}-${r.idZatB}`),
    ...stockOut.map((d) => `stock:${d.drugId}`),
    ...contra.map((r) => `q5:${r.drugId}-${r.penyakitTerganggu}`),
  ]
  const decided = keys.filter((k) => review.decisions?.[k]).length
  const ready = masalah.raw && drugs.raw && (q5.raw || q5.error)
  const allDone = ready && decided === keys.length

  const decide = (key, value) =>
    setReviews((all) => {
      const cur = all[visitId] ?? { decisions: {} }
      const decisions = { ...cur.decisions }
      if (value) decisions[key] = { ...value, at: Date.now() }
      else delete decisions[key]
      return { ...all, [visitId]: { ...cur, decisions, done: value ? cur.done : false, updatedAt: Date.now() } }
    })
  const setDone = (done) => setReviews((all) => ({ ...all, [visitId]: { ...(all[visitId] ?? { decisions: {} }), done, updatedAt: Date.now() } }))

  const next = q1.rows.find((r) => String(r.kunjungan) !== String(visitId) && !reviews[r.kunjungan]?.done)
  const icdForChecker = diagnosis.filter((d) => d.adaDataObat).slice(0, 4).map((d) => d.kode)
  const g = useMemo(() => adaptGraph(graph.raw), [graph.raw])

  const findActions = (key, options) => (
    <>
      {options.map((o) => (
        <button key={o.idObat} type="button" className="btn btn-small" onClick={() => setPanel({ key, ...o })}>
          Cari pengganti {o.label}
        </button>
      ))}
      <button type="button" className="btn btn-small" onClick={() => decide(key, { action: 'keep', note: '(dikonfirmasi dokter)' })}>
        Tetap, sudah dikonfirmasi
      </button>
    </>
  )

  return (
    <div className="page">
      <Link to="/verifikasi" className="back-link">
        ← Antrean verifikasi
      </Link>

      <header className="patient-head card">
        <div className="patient-id">
          <h1>Pasien {visit?.patientId ?? '…'}</h1>
          <p className="muted">
            Kunjungan {visitId}
            {visit ? `, ${visit.gender ?? '-'}, ${visit.age ?? '-'} th${visit.isElderly ? ' (lansia)' : ''}, ${visit.roomName ?? '-'}, penjamin ${visit.insurance ?? '-'}` : ''}
          </p>
          <div className="dx-chips">
            {diagnosis.slice(0, 6).map((d) => (
              <span key={d.kode} className={`dx-chip${d.utama ? ' primary' : ''}`} title={d.kode}>
                {d.utama && <b>Utama</b>} {d.penyakit}
              </span>
            ))}
            {diagnosis.length > 6 && <span className="muted small">+{diagnosis.length - 6} diagnosis lain</span>}
          </div>
        </div>
        <div className="patient-status">
          <span className="progress-label">
            {ready ? (keys.length ? `${decided} dari ${keys.length} masalah sudah diputuskan` : 'Tidak ada masalah di resep ini') : 'Sedang memeriksa resep…'}
          </span>
          <span className="progress">
            <span style={{ width: keys.length ? `${(decided / keys.length) * 100}%` : ready ? '100%' : '0%' }} />
          </span>
          {review.done ? (
            <div className="row tight">
              <span className="tag tag-good">Selesai</span>
              <button type="button" className="link-btn" onClick={() => setDone(false)}>
                Buka lagi
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-primary" disabled={!allDone} onClick={() => setDone(true)}>
              Tandai selesai
            </button>
          )}
          {review.done && next && (
            <button type="button" className="btn" onClick={() => navigate(`/verifikasi/${next.kunjungan}`)}>
              Pasien berikutnya →
            </button>
          )}
        </div>
      </header>

      <Tabs
        label="Bagian"
        value={tab}
        onChange={setTab}
        tabs={[
          ['masalah', `Masalah${ready ? ` (${keys.length})` : ''}`],
          ['obat', `Semua obat${drugs.raw ? ` (${uniqBy(drugs.rows, (d) => d.drugId).length})` : ''}`],
          ['graf', 'Graf resep'],
        ]}
      />

      {tab === 'masalah' && (
        <div className="review-grid">
          <div className="stack-lg">
            <Section title="Bentrok Major" desc="Pasangan zat dengan level Major yang diberikan ke pasien ini. Ganti salah satunya, atau pilih Tetap kalau dokter sudah konfirmasi." tech={[masalah]}>
              <QueryState q={masalah} empty="Tidak ada bentrok Major." emptyTone="good" skeletonRows={3}>
                {() =>
                  major.length ? (
                    <div className="problem-list">
                      {major.map((r) => {
                        const key = `clash:${r.idZatA}-${r.idZatB}`
                        const a = r.obatA[0]
                        const b = r.obatB[0]
                        return (
                          <ProblemCard
                            key={key}
                            badge={<LevelBadge level="Major" />}
                            title={`${r.zatA} + ${r.zatB}`}
                            decision={review.decisions?.[key]}
                            onUndo={() => decide(key, null)}
                            actions={findActions(key, [
                              { idObat: a.idObat, obat: a.obat, label: r.zatA, reason: `Bentrok Major dengan ${r.zatB}` },
                              { idObat: b.idObat, obat: b.obat, label: r.zatB, reason: `Bentrok Major dengan ${r.zatA}` },
                            ])}
                          >
                            Pasien menerima {r.obatA.map((o) => o.obat).join(', ')} dan {r.obatB.map((o) => o.obat).join(', ')}.
                          </ProblemCard>
                        )
                      })}
                    </div>
                  ) : (
                    <Empty tone="good">Tidak ada bentrok Major.</Empty>
                  )
                }
              </QueryState>
            </Section>

            <Section title="Stok habis" desc="Obat di resep ini yang stoknya 0.">
              <QueryState q={drugs} skeletonRows={2}>
                {() =>
                  stockOut.length ? (
                    <div className="problem-list">
                      {stockOut.map((d) => {
                        const key = `stock:${d.drugId}`
                        return (
                          <ProblemCard
                            key={key}
                            badge={<span className="tag tag-warn">Stok habis</span>}
                            title={d.drugName}
                            decision={review.decisions?.[key]}
                            onUndo={() => decide(key, null)}
                            actions={
                              <>
                                <button type="button" className="btn btn-small" onClick={() => setPanel({ key, idObat: d.drugId, obat: d.drugName, label: '', reason: 'Stoknya habis' })}>
                                  Cari pengganti
                                </button>
                                <button type="button" className="btn btn-small" onClick={() => decide(key, { action: 'keep', note: '(menunggu pasokan)' })}>
                                  Tunggu kiriman
                                </button>
                              </>
                            }
                          >
                            {d.ingredientName}
                            {d.strengthMg != null ? ` ${formatNumber(d.strengthMg)} mg` : ''}
                            {d.isCovered === false ? ', luar tanggungan' : ''}.
                          </ProblemCard>
                        )
                      })}
                    </div>
                  ) : (
                    <Empty tone="good">Semua obat pasien ini tersedia.</Empty>
                  )
                }
              </QueryState>
            </Section>

            <Section title="Pantangan penyakit penyerta" desc="Obat untuk penyakit utama yang jadi pantangan (UNSAFE_FOR) untuk penyakit lain pasien." tech={[q5]}>
              <QueryState q={q5} empty="Tidak ada obat yang menjadi pantangan." emptyTone="good" skeletonRows={2}>
                {(rows) => (
                  <div className="problem-list">
                    {rows.map((r) => {
                      const key = `q5:${r.drugId}-${r.penyakitTerganggu}`
                      return (
                        <ProblemCard
                          key={key}
                          badge={<span className="tag tag-danger">Pantangan</span>}
                          title={r.obat}
                          decision={review.decisions?.[key]}
                          onUndo={() => decide(key, null)}
                          actions={findActions(key, [{ idObat: r.drugId, obat: r.obat, label: '', reason: `Pantangan untuk ${r.penyakitTerganggu}` }])}
                        >
                          Pantangan untuk {r.penyakitTerganggu}
                          {r.kronis ? ' (kronis)' : ''}.
                          <div className="muted small">
                            Diberikan untuk penyakit utama ({r.penyakitUtama}) selama {formatNumber(r.durasiHari)} hari, skor konflik{' '}
                            <b>{formatNumber(r.skorKonflik)}</b>
                            {r.kronis ? ' (dikali bobot kronis)' : ''}
                          </div>
                        </ProblemCard>
                      )
                    })}
                  </div>
                )}
              </QueryState>
            </Section>

            {moderate.length > 0 && (
              <details className="card more">
                <summary>
                  <strong>{moderate.length} bentrok Moderate</strong>
                  <span className="muted">, cukup dipantau</span>
                </summary>
                <ul className="pair-list">
                  {moderate.map((r) => (
                    <li key={`${r.idZatA}-${r.idZatB}`}>
                      {r.zatA} + {r.zatB}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          <aside className="stack-lg">
            <Section title="Cari obat untuk penyakit pasien" desc="Rekomendasi obat berdasarkan semua diagnosis pasien.">
              {icdForChecker.length ? (
                <div className="stack">
                  <ul className="plain-list">
                    {diagnosis
                      .filter((d) => d.adaDataObat)
                      .slice(0, 4)
                      .map((d) => (
                        <li key={d.kode}>
                          {d.penyakit}
                          {d.utama && <span className="tag">Utama</span>}
                        </li>
                      ))}
                  </ul>
                  <Link className="btn btn-primary" to={`/cek-interaksi?${icdForChecker.map((c) => `icd=${encodeURIComponent(c)}`).join('&')}`}>
                    Buka di Cek interaksi
                  </Link>
                </div>
              ) : (
                <p className="muted small">{masalah.raw ? 'Belum ada data obat untuk penyakit pasien ini.' : 'Memuat diagnosis…'}</p>
              )}
            </Section>
            <Section title="Hemat dengan obat generik" desc="Obat luar tanggungan di resep ini yang punya pengganti generik tertanggung dengan takaran setara." tech={[q6]}>
              <QueryState q={q6} empty="Tidak ada obat yang bisa diganti generik." emptyTone="good" skeletonRows={2}>
                {(rows) => (
                  <ul className="plain-list">
                    {rows.map((r) => (
                      <li key={`${r.obatLuarTanggungan}-${r.penggantiGenerik}`}>
                        <strong>{r.obatLuarTanggungan}</strong> → {r.penggantiGenerik}
                        {r.unitPerDosis > 1 ? ` (${r.unitPerDosis} unit)` : ''}
                        <div className="muted small">
                          Hemat <span className="good">{formatNumber(r.potensiHemat, 'potensiHemat')}</span> selama {formatNumber(r.totalHariPemakaian)} hari
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </QueryState>
            </Section>
            <Section title="Langkahnya">
              <ol className="howto">
                <li>Untuk tiap masalah, pilih <b>Cari pengganti</b> atau <b>Tetap</b>.</li>
                <li>Pengganti paling atas adalah yang bobotnya paling kecil.</li>
                <li>Setelah semua diputuskan, klik <b>Tandai selesai</b>.</li>
              </ol>
              <p className="footnote">Keputusan disimpan di browser, tidak ditulis ke database.</p>
            </Section>
          </aside>
        </div>
      )}

      {tab === 'obat' && (
        <Section title="Semua obat yang diberikan selama dirawat" desc="Jumlah bentrok dihitung terhadap obat lain yang juga diberikan ke pasien ini.">
          <QueryState q={drugs} empty="Pasien ini tidak mendapat obat." skeletonRows={6}>
            {(rows) => (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Obat</th>
                      <th>Zat aktif</th>
                      <th>Kategori</th>
                      <th className="num">Lama</th>
                      <th className="num">Stok</th>
                      <th>Bentrok</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uniqBy(rows, (d) => `${d.drugId}-${d.ingrId}`).map((d) => (
                      <tr key={`${d.drugId}-${d.ingrId}`}>
                        <td>
                          <strong>{d.drugName}</strong>
                          <div className="muted small">
                            {d.drugId}
                            {d.isCovered === false ? ', luar tanggungan' : ''}
                          </div>
                        </td>
                        <td>
                          {d.ingredientName}
                          {d.strengthMg != null && <span className="muted"> {formatNumber(d.strengthMg)} mg</span>}
                        </td>
                        <td className="wrap small">{d.catName ?? '-'}</td>
                        <td className="num">{d.durationDays != null ? `${formatNumber(d.durationDays)} hr` : '-'}</td>
                        <td className={`num${Number(d.stock) === 0 ? ' danger' : ''}`}>{d.stock}</td>
                        <td>
                          <span className="row tight">
                            {d.majorClashes > 0 && <span className="level level-major">{d.majorClashes} Major</span>}
                            {d.moderateClashes > 0 && <span className="level level-moderate">{d.moderateClashes} Moderate</span>}
                            {!d.majorClashes && !d.moderateClashes && <span className="muted small">-</span>}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </QueryState>
        </Section>
      )}

      {tab === 'graf' && (
        <Section title="Graf resep" desc="Patient, Visit, Disease, Drug, Ingredient, dan relasi CLASHES_WITH di antaranya (maksimal 25 obat). Klik titik atau garis untuk melihat property.">
          <QueryState q={graph} empty="Belum ada yang bisa digambar." skeletonRows={6}>
            {() => <GraphView graph={g} height={520} />}
          </QueryState>
        </Section>
      )}

      {panel && (
        <SubstitutePanel
          visitId={visitId}
          drug={panel}
          onClose={() => setPanel(null)}
          onPick={(r) => {
            decide(panel.key, { action: 'replace', fromId: panel.idObat, fromName: panel.obat, toId: r.idPengganti, toName: r.obatPengganti })
            setPanel(null)
          }}
        />
      )}
    </div>
  )
}
