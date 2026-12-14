// Beranda: apa yang harus dikerjakan apoteker hari ini.
// Data: Q1 (antrean verifikasi), Q8 (obat kritis), status verifikasi & pesanan dari browser.
import { Link, useNavigate } from 'react-router-dom'
import { formatNumber } from '../components/format'
import { LevelBadge, PageHeader, QueryState, Section } from '../components/ui'
import { useEndpoint } from '../hooks/api'
import { useOrders, useReviews } from '../hooks/store'

function TaskCard({ to, count, unit, title, desc, tone, action }) {
  return (
    <Link to={to} className={`task-card task-${tone}`}>
      {unit !== '' && (
        <span className="task-count">
          {count ?? '…'}
          <small>{unit}</small>
        </span>
      )}
      <span className="task-title">{title}</span>
      <span className="task-desc">{desc}</span>
      <span className="task-action">{action}</span>
    </Link>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const q1 = useEndpoint('q1', '/queries/q1', { limit: 50 })
  const q8 = useEndpoint('q8', '/queries/q8', { limit: 50 })
  const [reviews] = useReviews()
  const [orders] = useOrders()

  const pending = q1.rows.filter((r) => !reviews[r.kunjungan]?.done)
  const toOrder = q8.rows.filter((r) => !orders[r.idObat])
  const doneCount = q1.rows.length - pending.length

  return (
    <div className="page">
      <PageHeader title="Beranda" desc="Tugas hari ini. Mulai dari resep yang paling berisiko." />

      <div className="task-grid">
        <TaskCard
          to="/verifikasi"
          tone="danger"
          count={q1.raw ? pending.length : null}
          unit="resep"
          title="Resep menunggu dicek"
          desc={q1.raw ? `${doneCount} dari ${q1.rows.length} sudah beres` : 'Memuat antrean…'}
          action="Buka antrean"
        />
        <TaskCard
          to="/stok"
          tone="warn"
          count={q8.raw ? toOrder.length : null}
          unit="obat"
          title="Obat yang perlu dipesan"
          desc={q8.raw ? `${q8.rows.filter((r) => r.stok === 0).length} di antaranya sudah habis` : 'Memuat stok…'}
          action="Lihat pengadaan"
        />
        <TaskCard
          to="/cek-interaksi"
          tone="accent"
          count={null}
          unit=""
          title="Cek interaksi"
          desc="Pilih penyakit pasien, lihat obat yang aman dan yang perlu dihindari."
          action="Buka"
        />
      </div>

      <div className="grid-2 align-start">
        <Section title="Resep berikutnya" desc="Lima resep paling berisiko yang belum dicek." tech={[q1]} actions={<Link to="/verifikasi" className="link">Semua antrean</Link>}>
          <QueryState q={q1} empty="Tidak ada resep berisiko." emptyTone="good">
            {() =>
              pending.length ? (
                <ul className="list">
                  {pending.slice(0, 5).map((r) => (
                    <li key={r.kunjungan}>
                      <button type="button" className="list-row" onClick={() => navigate(`/verifikasi/${r.kunjungan}`)}>
                        <span className="list-main">
                          <strong>Pasien {r.pasien}</strong>
                          <span className="muted">{r.penyakitUtama ?? 'Penyakit utama tidak tercatat'}</span>
                        </span>
                        <span className="list-side">
                          {r.pasanganMajor > 0 && <LevelBadge level="Major" />}
                          <span className="score">{formatNumber(r.skorRisiko)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="good">Semua resep di antrean sudah dicek.</p>
              )
            }
          </QueryState>
        </Section>

        <Section title="Perlu segera dipesan" desc="Stok menipis, banyak dipakai, dan pemasoknya cuma satu." tech={[q8]} actions={<Link to="/stok" className="link">Semua obat</Link>}>
          <QueryState q={q8} empty="Tidak ada obat yang perlu dipesan." emptyTone="good">
            {() => (
              <ul className="list">
                {toOrder.slice(0, 5).map((r) => (
                  <li key={r.idObat} className="list-static">
                    <span className="list-main">
                      <strong>{r.obat}</strong>
                      <span className="muted">
                        Dipakai {r.jumlahKunjungan} kunjungan, {r.pemasokTunggal} ({r.leadTimeDays} hari)
                      </span>
                    </span>
                    <span className={`tag ${r.stok === 0 ? 'tag-danger' : 'tag-warn'}`}>{r.stok === 0 ? 'Habis' : `Sisa ${r.stok}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </Section>
      </div>
    </div>
  )
}
