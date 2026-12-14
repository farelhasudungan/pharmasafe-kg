// Verifikasi resep: antrean kunjungan yang harus dicek apoteker, urut dari yang paling berisiko.
// Data: Q1 (skor risiko), Q2a (risiko per ruang, dipakai sebagai filter), /api/visits (ruang & data pasien).
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatNumber } from '../components/format'
import { Meter, PageHeader, QueryState, Section } from '../components/ui'
import { useEndpoint } from '../hooks/api'
import { useReviews } from '../hooks/store'

const pickList = (r) => (Array.isArray(r) ? r : r.data)

export default function QueuePage() {
  const navigate = useNavigate()
  const q1 = useEndpoint('q1', '/queries/q1', { limit: 50 })
  const q2a = useEndpoint('q2a', '/queries/q2a')
  const visits = useEndpoint(null, '/visits', { limit: 300 }, { pick: pickList })
  const [reviews] = useReviews()
  const [status, setStatus] = useState('pending')
  const [room, setRoom] = useState('')
  const [text, setText] = useState('')

  const visitMap = useMemo(() => new Map(visits.rows.map((v) => [String(v.visitId), v])), [visits.rows])
  const rows = useMemo(
    () =>
      q1.rows.map((r) => ({ ...r, visit: visitMap.get(String(r.kunjungan)), review: reviews[r.kunjungan] })),
    [q1.rows, visitMap, reviews],
  )
  const rooms = [...q2a.rows].filter((r) => r.totalKunjungan >= 3).sort((a, b) => b.persenMajor - a.persenMajor)
  const filtered = rows.filter((r) => {
    if (status === 'pending' && r.review?.done) return false
    if (status === 'done' && !r.review?.done) return false
    if (room && r.visit?.roomName !== room) return false
    const t = text.trim().toLowerCase()
    return !t || `${r.pasien} ${r.kunjungan} ${r.penyakitUtama ?? ''}`.toLowerCase().includes(t)
  })
  const counts = { pending: rows.filter((r) => !r.review?.done).length, done: rows.filter((r) => r.review?.done).length, all: rows.length }
  const max = Math.max(1, ...rows.map((r) => r.skorRisiko || 0))

  return (
    <div className="page">
      <PageHeader
        title="Verifikasi resep"
        desc="Pasien rawat inap yang resepnya perlu dicek, urut dari skor risiko tertinggi. Klik pasien untuk melihat masalahnya."
      />

      <Section title="Antrean pasien" tech={[q1, q2a]}>
        <div className="toolbar">
          <div className="seg" role="group" aria-label="Status">
            {[
              ['pending', `Belum dicek (${counts.pending})`],
              ['done', `Selesai (${counts.done})`],
              ['all', `Semua (${counts.all})`],
            ].map(([v, t]) => (
              <button key={v} type="button" className={status === v ? 'active' : undefined} aria-pressed={status === v} onClick={() => setStatus(v)}>
                {t}
              </button>
            ))}
          </div>
          <input className="search" type="search" placeholder="Cari pasien, kunjungan, atau penyakit" value={text} onChange={(e) => setText(e.target.value)} />
          <label className="row tight small">
            <span className="muted">Ruang</span>
            <select value={room} onChange={(e) => setRoom(e.target.value)}>
              <option value="">Semua ruang</option>
              {rooms.map((r) => (
                <option key={r.ruang} value={r.ruang}>
                  {r.ruang} ({formatNumber(r.persenMajor)}% Major)
                </option>
              ))}
            </select>
          </label>
        </div>

        <QueryState q={q1} empty="Tidak ada resep yang berisiko." emptyTone="good" skeletonRows={8}>
          {() =>
            filtered.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Pasien</th>
                      <th>Penyakit utama</th>
                      <th>Ruang</th>
                      <th className="num">Jumlah zat</th>
                      <th className="num">Bentrok Major</th>
                      <th>Skor risiko</th>
                      <th>Status</th>
                      <th aria-label="Aksi" />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={r.kunjungan} className="clickable" tabIndex={0} onClick={() => navigate(`/verifikasi/${r.kunjungan}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/verifikasi/${r.kunjungan}`)}>
                        <td>
                          <strong>{r.pasien}</strong>
                          <div className="muted small">
                            {r.visit ? `${r.visit.gender ?? '-'}, ${r.visit.age ?? '-'} th${r.visit.isElderly ? ', lansia' : ''}` : `Kunjungan ${r.kunjungan}`}
                          </div>
                        </td>
                        <td className="wrap">{r.penyakitUtama ?? '-'}</td>
                        <td className="wrap small">{r.visit?.roomName ?? '-'}</td>
                        <td className="num">{r.jumlahZatAktif}</td>
                        <td className="num">{r.pasanganMajor > 0 ? <span className="level level-major">{r.pasanganMajor}</span> : '0'}</td>
                        <td>
                          <span className="score-cell">
                            <span className="score">{formatNumber(r.skorRisiko)}</span>
                            <Meter value={r.skorRisiko} max={max} tone="danger" />
                          </span>
                        </td>
                        <td>{r.review?.done ? <span className="tag tag-good">Selesai</span> : <span className="tag">Belum dicek</span>}</td>
                        <td className="action">
                          <span className="btn btn-small">{r.review?.done ? 'Lihat' : 'Review'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty">Tidak ada pasien yang cocok dengan filter ini.</p>
            )
          }
        </QueryState>
        <p className="footnote">
          Angka dihitung dari semua obat selama pasien dirawat, bukan satu lembar resep. Bentrok Major = jumlah pasangan zat dengan level Major.
        </p>
      </Section>
    </div>
  )
}
