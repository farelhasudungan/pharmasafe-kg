// Formularium: bahan aturan obat RS.
//  - Paket terapi per kombinasi penyakit (Q7, Faisal)
//  - Zat yang wajib diawasi (Q4a Cypher + Q4b GDS, Farrel)
//  - Audit penggantian se-RS (Q3b, Farrel)
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { catLabel, formatNumber } from '../components/format'
import { Combobox, Empty, Meter, PageHeader, QueryState, Section, Tabs } from '../components/ui'
import { useEndpoint } from '../hooks/api'

function Select({ label, value, onChange, options }) {
  return (
    <label className="row tight small">
      <span className="muted">{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  )
}

function Seg({ value, onChange, options, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, t]) => (
        <button key={v} type="button" aria-pressed={value === v} className={value === v ? 'active' : undefined} onClick={() => onChange(v)}>
          {t}
        </button>
      ))}
    </div>
  )
}

function PairRecommendations() {
  const [minSupport, setMinSupport] = useState(2)
  const q7 = useEndpoint('q7', '/queries/q7', { min_support: minSupport, per_pair: 3, limit: 40 })
  const [disease, setDisease] = useState('')

  const options = useMemo(() => {
    const m = new Map()
    q7.rows.forEach((r) => {
      m.set(r.kodeUtama, r.penyakitUtama)
      m.set(r.kodePenyerta, r.penyakitPenyerta)
    })
    return [...m.entries()].map(([value, label]) => ({ value, label: label ?? value, sub: value }))
  }, [q7.rows])
  const shown = disease ? q7.rows.filter((r) => r.kodeUtama === disease || r.kodePenyerta === disease) : q7.rows

  return (
    <Section
      title="Acuan terapi untuk kombinasi penyakit"
      desc="Pasangan penyakit utama + penyerta yang sering muncul, dan zat yang paling aman untuk penyakit utamanya (tidak UNSAFE_FOR penyerta, tidak bentrok Major)."
      tech={[q7]}
      actions={<Select label="Minimal kunjungan" value={minSupport} onChange={setMinSupport} options={[[1, '1'], [2, '2'], [3, '3'], [5, '5']]} />}
    >
      <QueryState q={q7} empty="Belum ada pasangan penyakit yang memenuhi syarat. Coba turunkan minimal kunjungan." skeletonRows={6}>
        {() => (
          <div className="stack">
            <div className="picker">
              <Combobox options={options} value={disease} onChange={setDisease} placeholder="Cari penyakit (utama atau penyerta)" />
              {disease && (
                <button type="button" className="btn btn-ghost" onClick={() => setDisease('')}>
                  Tampilkan semua
                </button>
              )}
            </div>
            <div className="disease-grid">
              {shown.map((r) => (
                <article key={`${r.kodeUtama}-${r.kodePenyerta}`} className="disease-card">
                  <header className="pair-head">
                    <div>
                      <h3>{r.penyakitUtama ?? r.kodeUtama}</h3>
                      <p className="muted small">dengan penyerta {r.penyakitPenyerta ?? r.kodePenyerta}</p>
                    </div>
                    <span className="tag">{r.jumlahKunjungan} kunjungan</span>
                  </header>
                  <ol className="rec-list">
                    {(r.rekomendasi ?? []).map((o, i) => (
                      <li key={`${o.idObat}-${i}`}>
                        <div className="rec-main">
                          <strong>{o.zat}</strong>
                          <span className="muted small">
                            {o.obat}
                            {o.dosisMg != null ? ` ${formatNumber(o.dosisMg)} mg` : ''}, stok {o.stok}
                          </span>
                        </div>
                        <div className="rec-tags">
                          {o.penaltiBentrok === 0 ? (
                            <span className="tag tag-good">Tanpa bentrok</span>
                          ) : (
                            <span className="tag tag-warn">
                              {o.bentrokModerate > 0 ? `${o.bentrokModerate} Moderate` : `${o.bentrokMinor} Minor`}
                            </span>
                          )}
                          {o.dipakaiKunjungan > 0 && (
                            <span className="tag">
                              dipakai {o.dipakaiKunjungan}/{r.jumlahKunjungan}
                            </span>
                          )}
                          {!o.ditanggung && <span className="tag tag-warn">luar tanggungan</span>}
                          {o.leadTimeDays != null && <span className="tag">{o.leadTimeDays} hari kirim</span>}
                        </div>
                      </li>
                    ))}
                  </ol>
                  {r.jumlahDihindari > 0 && (
                    <p className="avoid">
                      <span>Hindari:</span> {r.zatDihindari.join(', ')}
                      {r.jumlahDihindari > r.zatDihindari.length ? ` +${r.jumlahDihindari - r.zatDihindari.length} lainnya` : ''}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </QueryState>
    </Section>
  )
}

function NetworkTab() {
  const [order, setOrder] = useState('weighted_degree')
  const q4a = useEndpoint('q4a', '/queries/q4a', { order_by: order, limit: 15 })
  const gds = useEndpoint('q4b-gds', '/queries/q4b-gds', { limit: 10 }, { auto: false, pick: (r) => r.data?.weightedDegreeCentrality ?? r.weightedDegreeCentrality ?? [] })
  const between = gds.raw ? gds.raw.data?.betweennessCentrality ?? gds.raw.betweennessCentrality ?? [] : []
  const max = Math.max(1, ...q4a.rows.map((r) => r.weightedDegreeCentrality || 0))

  return (
    <div className="stack-lg">
      <Section
        title="Zat pemicu bentrok"
        desc="Weighted degree: jumlah bentrok tiap zat dikali bobot level (Major 3, Moderate 2, Minor 1). Skor tinggi berarti resepnya perlu selalu dicek."
        tech={[q4a]}
        actions={<Seg label="Urutkan" value={order} onChange={setOrder} options={[['weighted_degree', 'Bobot bentrok'], ['hospital_priority', 'Prioritas RS']]} />}
      >
        <QueryState q={q4a} skeletonRows={8}>
          {(rows) => (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="rank">#</th>
                    <th>Zat aktif</th>
                    <th>Weighted degree</th>
                    <th className="num">Major / Mod / Min</th>
                    <th className="num">Kunjungan terpapar</th>
                    <th className="num">Skor prioritas</th>
                    <th>Status kebijakan</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.idZat}>
                      <td className="rank">{i + 1}</td>
                      <td>
                        <strong>{r.kandunganObat}</strong>
                        <div className="muted small">{catLabel(r.kategoriObat)}</div>
                      </td>
                      <td>
                        <span className="score-cell">
                          <span className="score">{formatNumber(r.weightedDegreeCentrality)}</span>
                          <Meter value={r.weightedDegreeCentrality} max={max} />
                        </span>
                      </td>
                      <td className="num">
                        {r.jumlahMajor} / {r.jumlahModerate} / {r.jumlahMinor}
                      </td>
                      <td className="num">{r.jumlahKunjunganTerpapar}</td>
                      <td className="num">{formatNumber(r.skorPrioritasRS)}</td>
                      <td className="wrap small">{r.statusKebijakanRS}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryState>
      </Section>

      <Section
        title="Analisis Neo4j GDS"
        desc="Weighted degree dan betweenness centrality dari Graph Data Science. Query ini menulis property riskWeight, jadi hanya jalan kalau tombolnya diklik."
        tech={gds.raw ? [gds] : []}
        actions={
          <button type="button" className="btn btn-primary" onClick={gds.run} disabled={gds.loading}>
            {gds.loading ? 'Menjalankan…' : gds.raw ? 'Jalankan ulang' : 'Jalankan GDS'}
          </button>
        }
      >
        {!gds.raw && !gds.loading && !gds.error ? (
          <Empty>Belum dijalankan. Pastikan plugin GDS sudah terpasang di Neo4j.</Empty>
        ) : (
          <QueryState q={gds} skeletonRows={5}>
            {(rows) => (
              <div className="grid-2 align-start">
                <div>
                  <p className="subhead">Weighted degree (GDS)</p>
                  <ul className="bars">
                    {rows.map((r) => (
                      <li key={r.idZat}>
                        <span className="bar-label">{r.kandunganObat}</span>
                        <Meter value={r.gdsWeightedDegree} max={rows[0]?.gdsWeightedDegree || 1} />
                        <span className="bar-value">{formatNumber(r.gdsWeightedDegree)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="subhead">Betweenness centrality</p>
                  <ul className="bars">
                    {between.map((r) => (
                      <li key={r.idZat}>
                        <span className="bar-label">{r.kandunganObat}</span>
                        <Meter value={r.gdsBetweennessCentrality} max={between[0]?.gdsBetweennessCentrality || 1} tone="warn" />
                        <span className="bar-value">{formatNumber(r.gdsBetweennessCentrality)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </QueryState>
        )}
      </Section>
    </div>
  )
}

function AuditTab() {
  const q3b = useEndpoint('q3b', '/queries/q3b', { limit: 20 })
  return (
    <Section title="Resep yang perlu diganti obatnya" desc="Resep dengan obat bentrok Major atau stok habis, dan tiga pengganti terbaiknya." tech={[q3b]}>
      <QueryState q={q3b} empty="Tidak ada resep bermasalah." emptyTone="good" skeletonRows={6}>
        {(rows) => (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Kunjungan</th>
                  <th>Obat bermasalah</th>
                  <th>Alasan</th>
                  <th>Tiga pengganti terbaik</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.kunjungan}</td>
                    <td className="wrap">
                      <strong>{r.obatBermasalah}</strong>
                      <div className="muted small">{r.zatBermasalah}</div>
                    </td>
                    <td className="wrap">
                      <span className={`tag ${String(r.alasanGanti).toLowerCase().includes('major') ? 'tag-danger' : 'tag-warn'}`}>{r.alasanGanti}</span>
                    </td>
                    <td className="wrap">
                      <ol className="ol-compact">
                        {(r.top3Rekomendasi ?? []).map((o, j) => (
                          <li key={j}>
                            <strong>{o.obatPengganti}</strong> <span className="muted small">({o.zatPengganti}), bobot {formatNumber(o.totalBobot)}{o.pemasok ? `, ${o.pemasok}` : ''}</span>
                          </li>
                        ))}
                      </ol>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
    </Section>
  )
}

export default function FormularyPage() {
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') ?? 'paket'
  return (
    <div className="page">
      <PageHeader title="Formularium" desc="Bahan untuk menyusun aturan obat RS: acuan terapi, zat yang perlu diawasi, dan resep yang perlu diganti." />
      <Tabs
        label="Bagian"
        value={tab}
        onChange={(t) => setSp({ tab: t })}
        tabs={[
          ['paket', 'Acuan terapi'],
          ['awasi', 'Zat yang perlu diawasi'],
          ['audit', 'Resep perlu diganti'],
        ]}
      />
      {tab === 'paket' && <PairRecommendations />}
      {tab === 'awasi' && <NetworkTab />}
      {tab === 'audit' && <AuditTab />}
    </div>
  )
}
