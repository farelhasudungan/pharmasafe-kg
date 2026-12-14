// Analisis query: daftar Q1–Q8 untuk menjelaskan penalaran graf ke dosen.
// Satu kartu per query; klik -> halaman detail (AnalysisDetailPage).
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/ui'
import { ANALYSIS_ORDER, QUERIES } from '../queries'

export default function AnalysisPage() {
  return (
    <div className="page">
      <PageHeader
        title="Analisis query"
        desc="Query di balik setiap fitur. Buka satu query untuk melihat pertanyaannya, mengubah parameter, menjalankan, dan membaca Cypher-nya."
      />
      <div className="query-grid">
        {ANALYSIS_ORDER.map((id) => {
          const q = QUERIES[id]
          const pending = !q.file
          return (
            <Link key={id} to={`/analisis/${id}`} className={`query-card${pending ? ' pending' : ''}`}>
              <span className="query-card-top">
                <span className="query-id">{id.toUpperCase()}</span>
                <span className="muted small">{q.owner}</span>
                {pending && <span className="tag">Belum tersedia</span>}
                {q.writes && <span className="tag tag-warn">Menulis ke DB</span>}
              </span>
              <strong>{q.title}</strong>
              <span className="muted small">{q.question}</span>
              <span className="query-used">Dipakai di: {q.usedIn}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
