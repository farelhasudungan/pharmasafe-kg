import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { apiGet } from '../api/client'

export const PAGES = [
  { path: '/', name: 'Beranda', end: true, icon: 'M3 10.5 10 4l7 6.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z' },
  { path: '/verifikasi', name: 'Verifikasi resep', icon: 'M6 3h6l3 3v11H6zM8.5 11.5l1.5 1.5 3-3.5M12 3v3h3' },
  { path: '/cek-interaksi', name: 'Cek interaksi', icon: 'M7 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM13 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z' },
  { path: '/stok', name: 'Stok & pengadaan', icon: 'M3 7l7-4 7 4v8l-7 4-7-4zM3 7l7 4 7-4M10 11v8' },
  { path: '/formularium', name: 'Formularium', icon: 'M4 4h9a2 2 0 0 1 2 2v11H6a2 2 0 0 1-2-2zM4 15a2 2 0 0 1 2-2h9M8 7h4' },
  { path: '/analisis', name: 'Analisis query', icon: 'M3 15h3V9H3zM8.5 15h3V5h-3zM14 15h3v-8h-3z' },
]

function Icon({ d }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Connection() {
  const [health, setHealth] = useState(null)
  useEffect(() => {
    apiGet('/health')
      .then(setHealth)
      .catch((e) => setHealth({ status: 'down', error: e }))
  }, [])
  if (!health) return <p className="conn">Memeriksa koneksi…</p>
  if (health.status !== 'ok') return <p className="conn conn-down">{health.error?.status === 0 ? 'Server belum tersambung' : 'Database belum tersambung'}</p>
  return (
    <p className="conn conn-ok">
      Neo4j {health.neo4j?.neo4jVersion ?? ''}
      {health.gdsVersion ? `, GDS ${health.gdsVersion}` : ''}
    </p>
  )
}

export default function Layout() {
  return (
    <div className="shell">
      <a href="#main" className="skip">
        Lewati ke konten
      </a>
      <nav className="sidebar" aria-label="Navigasi utama">
        <NavLink to="/" className="brand" end>
          <span className="brand-mark" aria-hidden="true" />
          <span>
            PharmaSafe<span className="brand-kg">KG</span>
          </span>
        </NavLink>
        <ul>
          {PAGES.map((p) => (
            <li key={p.path}>
              <NavLink to={p.path} end={p.end}>
                <Icon d={p.icon} />
                {p.name}
              </NavLink>
            </li>
          ))}
        </ul>
        <ul className="nav-bottom">
          <li>
            <a href="/docs" onClick={(e) => { e.preventDefault(); window.open('http://127.0.0.1:8000/docs', '_blank') }}>
              <Icon d="M7 5 3 10l4 5M13 5l4 5-4 5" />
              API (Swagger)
            </a>
          </li>
        </ul>
        <Connection />
      </nav>
      <main id="main" className="content">
        <Outlet />
      </main>
    </div>
  )
}
