// Cek interaksi: pilih penyakit pasien -> obat yang direkomendasikan & yang harus dihindari per penyakit,
// lalu (opsional) cek kombinasi obat yang dipilih.
// Data: /api/queries/penyakit, /api/queries/rekomendasi (cypher/pendukung_rekomendasi_obat_per_penyakit.cypher),
//       /api/queries/cek-kombinasi.
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatNumber } from '../components/format'
import GraphView from '../components/GraphView'
import { checkerGraph } from '../components/graphBuilders'
import { Combobox, Empty, LevelBadge, PageHeader, QueryState, Section, Tabs } from '../components/ui'
import { istilahIndonesia } from '../components/istilah'
import { useEndpoint } from '../hooks/api'

const EXAMPLES = [
  { label: 'Gagal napas + gangguan cemas', codes: ['J9601', 'F419'] },
  { label: 'Fibrilasi atrium + gagal jantung', codes: ['42731', '4280'] },
  { label: 'Pneumonia + tamponade jantung', codes: ['J189', 'I314'] },
]

function RecItem({ o, checked, onToggle }) {
  return (
    <li className={`rec-item${o.status === 'Perhatian' ? ' warn' : ''}`}>
      <label className="rec-check">
        <input type="checkbox" checked={checked} disabled={!o.idObat} onChange={onToggle} aria-label={`Pilih ${o.obat ?? o.zat}`} />
      </label>
      <div className="rec-main">
        <strong>{o.zat}</strong>
        <span className="muted small">
          {o.obat ? `${o.obat}${o.dosisMg != null ? `, ${formatNumber(o.dosisMg)} mg` : ''}, stok ${o.stok}` : 'Tidak ada produk dengan stok'}
        </span>
        <span className="rec-tags">
          {o.status === 'Aman' ? <span className="tag tag-good">Aman</span> : <span className="tag tag-warn">Perhatian</span>}
          {o.dipakaiKunjungan > 0 && <span className="tag">Dipakai di {o.dipakaiKunjungan} kunjungan</span>}
          {o.ditanggung === false && <span className="tag tag-warn">Luar tanggungan</span>}
          {o.pemasok && (
            <span className="tag">
              {o.pemasok}, {o.leadTimeDays} hari
            </span>
          )}
        </span>
        {o.bentrokDengan?.length > 0 && (
          <span className="small warn-text">
            Bentrok dengan {o.bentrokDengan.map((b) => `${b.zat} (${b.level}, untuk ${b.untuk})`).join(', ')}
          </span>
        )}
      </div>
    </li>
  )
}

function Combination({ drugIds, codes, names }) {
  const q = useEndpoint('cek-kombinasi', '/queries/cek-kombinasi', { drug: drugIds, icd: codes }, { pick: (r) => [...(r.bentrok ?? []), ...(r.pantangan ?? [])] })
  const bentrok = q.raw?.bentrok ?? []
  const pantangan = q.raw?.pantangan ?? []
  const serious = bentrok.filter((b) => b.level === 'Major' || b.level === 'Moderate')
  return (
    <Section title="Hasil cek kombinasi" desc={`Obat dipilih: ${names.join(', ')}.`} tech={[q]}>
      {!q.raw ? (
        <QueryState q={q}>{() => null}</QueryState>
      ) : !serious.length && !pantangan.length ? (
        <div className="callout callout-good">
          <span className="callout-label">Kombinasi aman</span>
          <strong>Tidak ada bentrok Major/Moderate dan tidak ada pantangan untuk penyakit yang dipilih.</strong>
          {bentrok.length > 0 && <span className="muted">{bentrok.length} interaksi Minor/Unknown.</span>}
        </div>
      ) : (
        <ul className="list">
          {serious.map((b, i) => (
            <li key={`b${i}`} className="list-static">
              <span className="list-main">
                <strong>
                  {b.obatA} + {b.obatB}
                </strong>
                <span className="muted">
                  {b.zatA} bentrok dengan {b.zatB}
                </span>
              </span>
              <LevelBadge level={b.level} />
            </li>
          ))}
          {pantangan.map((p, i) => (
            <li key={`p${i}`} className="list-static">
              <span className="list-main">
                <strong>{p.obat}</strong>
                <span className="muted">
                  {p.zat} UNSAFE_FOR {p.penyakit}
                </span>
              </span>
              <span className="tag tag-danger">Pantangan</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

export default function CheckerPage() {
  const [sp, setSp] = useSearchParams()
  const codes = sp.getAll('icd')
  const diseases = useEndpoint(null, '/queries/penyakit')
  const rec = useEndpoint('rekomendasi', '/queries/rekomendasi', { icd: codes, per_disease: 5 }, { auto: codes.length > 0 })
  const [picked, setPicked] = useState({}) // drugId -> name
  const [checkKey, setCheckKey] = useState(null)
  const [view, setView] = useState('daftar')
  const graph = useMemo(() => (rec.rows.length ? checkerGraph(rec.rows) : null), [rec.rows])

  const byCode = useMemo(() => new Map(diseases.rows.map((d) => [d.kode, d])), [diseases.rows])
  const options = useMemo(
    () =>
      diseases.rows
        .filter((d) => !codes.includes(d.kode))
        .map((d) => ({
          value: d.kode,
          label: d.penyakit,
          sub: `${d.kode}, ${d.jumlahZat} zat, ${d.jumlahKunjungan} kunjungan`,
          search: istilahIndonesia(d.penyakit),
        })),
    [diseases.rows, codes.join('|')], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const setCodes = (next) => {
    setPicked({})
    setCheckKey(null)
    setSp(next.map((c) => ['icd', c]))
  }
  const toggle = (o) =>
    setPicked((p) => {
      const n = { ...p }
      if (n[o.idObat]) delete n[o.idObat]
      else n[o.idObat] = o.obat
      return n
    })
  const pickedIds = Object.keys(picked)

  return (
    <div className={`page${Object.keys(picked).length ? ' has-sticky' : ''}`}>
      <PageHeader
        title="Cek interaksi"
        desc="Pilih penyakit pasien. Untuk tiap penyakit muncul obat yang bisa dipakai, dengan mengecek pantangan (UNSAFE_FOR) dan bentrok (CLASHES_WITH) terhadap penyakit lainnya."
      />

      <Section>
        <div className="stack">
          <span className="field-label">Penyakit pasien</span>
          <div className="dx-chips">
            {codes.map((c, i) => (
              <span key={c} className={`dx-chip removable${i === 0 ? ' primary' : ''}`}>
                {i === 0 && <b>Utama</b>} {byCode.get(c)?.penyakit ?? c}
                <button type="button" aria-label={`Hapus ${byCode.get(c)?.penyakit ?? c}`} onClick={() => setCodes(codes.filter((x) => x !== c))}>
                  ×
                </button>
              </span>
            ))}
            {codes.length === 0 && <span className="muted small">Belum ada penyakit yang dipilih.</span>}
          </div>
          {codes.length < 6 && (
            <div className="picker">
              <Combobox
                key={codes.join('|')}
                options={options}
                value=""
                maxResults={Infinity}
                emptyText="Tidak ditemukan. Coba nama Inggris (failure, heart) atau kode ICD."
                onChange={(v) => setCodes([...codes, v])}
                placeholder={diseases.raw ? 'Tambah penyakit (ketik nama atau kode ICD)' : 'Memuat daftar penyakit…'}
              />
            </div>
          )}
          <div className="row wrap-row">
            <span className="muted small">
              {diseases.raw ? diseases.rows.length : '…'} penyakit punya data indikasi obat. Bisa dicari dengan kata Indonesia (gagal jantung, ginjal, paru) atau Inggris. Penyakit pertama dianggap utama.
            </span>
            <span className="row tight">
              <span className="muted small">Contoh:</span>
              {EXAMPLES.map((e) => (
                <button key={e.label} type="button" className="btn btn-small btn-ghost" onClick={() => setCodes(e.codes)}>
                  {e.label}
                </button>
              ))}
            </span>
          </div>
        </div>
      </Section>

      {codes.length === 0 ? (
        <Empty title="Mulai dengan penyakit pasien">Pilih penyakit di kolom di atas, atau klik salah satu contoh.</Empty>
      ) : (
        <QueryState q={rec} empty="Penyakit ini tidak ditemukan di data." skeletonRows={6}>
          {(rows) => (
            <div className="stack-lg">
              {codes.length === 1 && (
                <p className="footnote">Tambahkan penyakit penyerta untuk melihat rekomendasinya berubah karena pantangan dan bentrok.</p>
              )}
              <Tabs
                label="Tampilan"
                value={view}
                onChange={setView}
                tabs={[
                  ['daftar', 'Daftar obat'],
                  ['graf', 'Lihat sebagai graf'],
                ]}
              />
              {view === 'graf' ? (
                <Section
                  title="Graf penyakit dan obat"
                  desc="Hijau = aman, oranye = perhatian, merah = hindari. Garis putus-putus = UNSAFE_FOR. Klik titik atau garis untuk melihat property."
                  tech={[rec]}
                >
                  <GraphView graph={graph} height={560} />
                </Section>
              ) : (
              <div className="checker-grid">
                  {rows.map((r) => (
                    <Section
                      key={r.kode}
                      title={r.penyakit}
                      desc={`${r.urutan === 0 ? 'Penyakit utama' : 'Penyakit penyerta'}${r.kronis ? ' (kronis)' : ''}, ${r.jumlahKandidat} zat, ${r.kunjunganPenyakit} kunjungan di RS`}
                      tech={[rec]}
                    >
                      {r.rekomendasi?.length ? (
                        <ol className="rec-list-check">
                          {r.rekomendasi.map((o) => (
                            <RecItem key={o.idZat} o={o} checked={Boolean(picked[o.idObat])} onToggle={() => toggle(o)} />
                          ))}
                        </ol>
                      ) : (
                        <p className="muted small">Tidak ada zat yang lolos untuk penyakit ini dengan kombinasi penyakit yang dipilih.</p>
                      )}
                      {r.jumlahDihindari > 0 && (
                        <div className="avoid-box">
                          <p className="avoid-title">Hindari ({r.jumlahDihindari})</p>
                          <ul>
                            {r.hindari.map((h) => (
                              <li key={h.zat}>
                                <strong>{h.zat}</strong> <span className="muted">UNSAFE_FOR {h.karena.join(', ')}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </Section>
                  ))}
                </div>
              )}
              {checkKey && <Combination key={checkKey} drugIds={checkKey.split('|')} codes={codes} names={checkKey.split('|').map((id) => picked[id] ?? id)} />}
            </div>
          )}
        </QueryState>
      )}

      {pickedIds.length > 0 && (
        <div className="sticky-bar">
          <span>
            <strong>{pickedIds.length} obat dipilih</strong> <span className="muted">{Object.values(picked).join(', ')}</span>
          </span>
          <span className="row tight">
            <button type="button" className="btn btn-ghost" onClick={() => { setPicked({}); setCheckKey(null) }}>
              Kosongkan
            </button>
            <button type="button" className="btn btn-primary" disabled={pickedIds.length < 2} onClick={() => setCheckKey(pickedIds.join('|'))}>
              Cek kombinasi
            </button>
          </span>
        </div>
      )}
    </div>
  )
}
