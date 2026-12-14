// Stok & pengadaan: obat yang harus segera dipesan (Q8) + penghematan lewat generik (Q6).
// Tombol "Pesan" hanya menandai di browser (hooks/store.js), tidak menulis ke Neo4j.
import { useMemo, useState } from 'react'
import GraphView from '../components/GraphView'
import { stockGraph } from '../components/graphBuilders'
import { formatNumber } from '../components/format'
import { PageHeader, QueryState, Section, StatTile, Tabs } from '../components/ui'
import { useEndpoint } from '../hooks/api'
import { useOrders } from '../hooks/store'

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

function StockGraph({ rows }) {
  const graph = useMemo(() => stockGraph(rows), [rows])
  return (
    <div className="stack">
      <p className="muted small">Merah = obat hampir habis, hijau tua = alternatif dengan zat sama, ungu = Supplier.</p>
      <GraphView graph={graph} height={560} />
    </div>
  )
}

function CriticalStock() {
  const [orders, setOrders] = useOrders()
  const [showOrdered, setShowOrdered] = useState(false)
  const [view, setView] = useState('daftar')
  const [maxStock, setMaxStock] = useState(50)
  const q8 = useEndpoint('q8', '/queries/q8', { max_stock: maxStock, limit: 20 })
  const order = (r, alt) => setOrders((o) => ({ ...o, [r.idObat]: { supplier: alt ? `${alt.pemasok} (${alt.obat})` : r.pemasokTunggal, at: Date.now() } }))
  const undo = (id) => setOrders((o) => { const n = { ...o }; delete n[id]; return n })
  return (
    <Section
      title="Obat yang harus segera dipesan"
      desc="Stok menipis, banyak dipakai, dan pemasoknya cuma satu dengan lead time lama. Skor risiko = kunjungan x lead time / (stok + 1)."
      tech={[q8]}
      actions={
        <span className="row tight">
          <label className="check small">
            <input type="checkbox" checked={showOrdered} onChange={(e) => setShowOrdered(e.target.checked)} />
            Tampilkan yang sudah dipesan
          </label>
          <Select label="Stok maksimal" value={maxStock} onChange={setMaxStock} options={[[0, 'Habis saja'], [20, '20'], [50, '50'], [80, '80']]} />
        </span>
      }
    >
      <QueryState q={q8} empty="Tidak ada obat kritis dengan pemasok tunggal." emptyTone="good" skeletonRows={6}>
        {(rows) => (
          <div className="stack">
            <Tabs
              label="Tampilan"
              value={view}
              onChange={setView}
              tabs={[
                ['daftar', 'Daftar'],
                ['graf', 'Lihat sebagai graf'],
              ]}
            />
            {view === 'graf' ? (
              <StockGraph rows={rows.filter((r) => showOrdered || !orders[r.idObat]).slice(0, 12)} />
            ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="rank">#</th>
                  <th>Obat</th>
                  <th className="num">Stok</th>
                  <th className="num">Dipakai</th>
                  <th>Pemasok tunggal</th>
                  <th className="num">Skor risiko</th>
                  <th>Alternatif (zat sama)</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {rows.filter((r) => showOrdered || !orders[r.idObat]).map((r, i) => (
                  <tr key={r.idObat} className={orders[r.idObat] ? 'row-done' : undefined}>
                    <td className="rank">{i + 1}</td>
                    <td className="wrap">
                      <strong>{r.obat}</strong>
                      <div className="muted small">{(r.zatAktif ?? []).join(', ')}</div>
                    </td>
                    <td className="num">
                      <span className={`tag ${r.stok === 0 ? 'tag-danger' : 'tag-warn'}`}>{r.stok === 0 ? 'Habis' : r.stok}</span>
                    </td>
                    <td className="num">
                      {r.jumlahKunjungan}
                      <div className="muted small">{formatNumber(r.totalHariPemakaian)} hari</div>
                    </td>
                    <td className="wrap">
                      {r.pemasokTunggal}
                      <div className="muted small">
                        {r.leadTimeDays} hari{r.kotaPemasok ? `, ${r.kotaPemasok}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className="score">{formatNumber(r.skorRisiko)}</span>
                    </td>
                    <td className="wrap">
                      {r.alternatif?.length ? (
                        <ul className="ol-compact alt-list">
                          {r.alternatif.map((a, j) => (
                            <li key={j}>
                              <strong>{a.obat}</strong>
                              <span className="muted small">
                                {' '}
                                {a.pemasok}, {a.leadTimeDays} hari{a.dosisSama ? '' : ', dosis beda'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="danger small">Tidak ada alternatif, perlu cari pemasok baru.</span>
                      )}
                    </td>
                    <td className="action">
                      {orders[r.idObat] ? (
                        <span className="stack-xs">
                          <span className="tag tag-good">Dipesan</span>
                          <span className="muted small">{orders[r.idObat].supplier}</span>
                          <button type="button" className="link-btn" onClick={() => undo(r.idObat)}>Batalkan</button>
                        </span>
                      ) : (
                        <span className="stack-xs">
                          {r.alternatif?.[0] && (
                            <button type="button" className="btn btn-small btn-primary" onClick={() => order(r, r.alternatif[0])}>
                              Pesan alternatif
                            </button>
                          )}
                          <button type="button" className="btn btn-small" onClick={() => order(r, null)}>
                            Pesan ke pemasok
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            )}
          </div>
        )}
      </QueryState>
    </Section>
  )
}

function Savings() {
  const q6 = useEndpoint('q6', '/queries/q6', { limit: 200 })
  const [showAll, setShowAll] = useState(false)
  const total = q6.rows.reduce((s, r) => s + (Number(r.potensiHemat) || 0), 0)
  return (
    <Section title="Penghematan lewat obat generik" desc="Obat luar tanggungan yang punya pengganti generik tertanggung dengan dosis sama, beserta potensi hematnya." tech={[q6]}>
      <QueryState q={q6} empty="Belum ada obat yang bisa diganti versi generik." skeletonRows={5}>
        {(rows) => (
          <div className="stack">
            <div className="stats">
              <StatTile label="Total potensi hemat" value={formatNumber(total, 'potensiHemat')} tone="good" />
              <StatTile label="Obat yang bisa diganti" value={new Set(rows.map((r) => r.obatLuarTanggungan)).size} />
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Obat luar tanggungan</th>
                    <th>Pengganti generik</th>
                    <th className="num">Hari pemakaian</th>
                    <th className="num">Potensi hemat</th>
                    <th>Pemasok</th>
                  </tr>
                </thead>
                <tbody>
                  {(showAll ? rows : rows.slice(0, 10)).map((r, i) => (
                    <tr key={i}>
                      <td>
                        <strong>{r.obatLuarTanggungan}</strong>
                        <div className="muted small">{formatNumber(r.hargaAsli, 'hargaAsli')}</div>
                      </td>
                      <td>
                        {r.penggantiGenerik}
                        <div className="muted small">{formatNumber(r.hargaGenerik, 'hargaGenerik')}</div>
                      </td>
                      <td className="num">{formatNumber(r.totalHariPemakaian)}</td>
                      <td className="num good">{formatNumber(r.potensiHemat, 'potensiHemat')}</td>
                      <td className="wrap">
                        {r.pemasok ?? '-'}
                        {r.leadTimeDays != null && <div className="muted small">{r.leadTimeDays} hari</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 10 && (
              <button type="button" className="btn btn-ghost show-all" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Tampilkan 10 teratas' : `Tampilkan semua ${rows.length} obat`}
              </button>
            )}
          </div>
        )}
      </QueryState>
    </Section>
  )
}

export default function StockPage() {
  return (
    <div className="page">
      <PageHeader title="Stok & pengadaan" desc="Obat yang hampir habis dan perlu dipesan, beserta alternatif dengan zat aktif yang sama." />
      <CriticalStock />
      <Savings />
    </div>
  )
}
