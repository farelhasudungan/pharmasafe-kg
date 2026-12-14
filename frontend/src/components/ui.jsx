// Komponen UI kecil yang dipakai di semua halaman.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import TechDrawer from './TechDrawer'

export function PageHeader({ title, desc, children }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {desc && <p className="page-desc">{desc}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  )
}

// Kartu satu bagian. `tech` = daftar hasil useSectionQuery untuk panel "Detail teknis".
export function Section({ title, desc, tech = [], actions, children, className = '' }) {
  const [open, setOpen] = useState(false)
  return (
    <section className={`card ${className}`}>
      {(title || actions || tech.length > 0) && (
        <header className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {desc && <p className="card-desc">{desc}</p>}
          </div>
          <div className="card-actions">
            {actions}
            {tech.length > 0 && (
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setOpen(true)} aria-label={`Detail teknis: ${title ?? ''}`} title="Detail teknis">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M5.5 4 2 8l3.5 4M10.5 4 14 8l-3.5 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
        </header>
      )}
      {children}
      {open && <TechDrawer title={title} queries={tech} onClose={() => setOpen(false)} />}
    </section>
  )
}

export function StatTile({ label, value, tone, hint, text = false }) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}${text ? ' stat-text' : ''}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value ?? '–'}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  )
}

export function Empty({ title, children, tone }) {
  return (
    <div className={`empty${tone ? ` empty-${tone}` : ''}`}>
      {title && <strong>{title}</strong>}
      {children && <p>{children}</p>}
    </div>
  )
}

export function Skeleton({ rows = 4 }) {
  return (
    <div className="skeleton" role="status" aria-label="Memuat data">
      <p className="skeleton-note">Memuat data dari database…</p>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} />
      ))}
    </div>
  )
}

// Menangani status memuat / belum tersedia / error / kosong untuk satu endpoint.
export function QueryState({ q, empty, emptyTone, children, skeletonRows }) {
  if (q.error) {
    if (q.error.status === 404) {
      return (
        <Empty title="Data belum tersedia">
          Menunggu endpoint {q.id ? q.id.toUpperCase() : q.path} dibuat.
        </Empty>
      )
    }
    return (
      <div className="notice notice-error" role="alert">
        Data gagal dimuat. {q.error.message}
      </div>
    )
  }
  if (!q.raw) return q.loading ? <Skeleton rows={skeletonRows} /> : null
  if (!q.rows.length) return <Empty tone={emptyTone}>{empty ?? 'Tidak ada data.'}</Empty>
  return <div className={q.loading ? 'is-loading' : undefined}>{children(q.rows, q.raw)}</div>
}

export function LevelBadge({ level }) {
  if (!level) return null
  return <span className={`level level-${String(level).toLowerCase()}`}>{level}</span>
}

export function Meter({ value, max, tone = 'accent' }) {
  const pct = max > 0 ? Math.max(2, Math.min(100, (value / max) * 100)) : 0
  return (
    <span className={`meter meter-${tone}`} aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </span>
  )
}

export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map(([key, text]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  )
}

// Kolom pencarian dengan daftar pilihan (kunjungan, obat, penyakit).
export function Combobox({ label, options, value, onChange, placeholder, emptyText = 'Tidak ditemukan', maxResults = 8 }) {
  const id = useId()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrap = useRef(null)
  const selected = options.find((o) => o.value === value)

  useEffect(() => {
    setText(selected ? selected.label : value ?? '')
  }, [value, selected?.label]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const close = (e) => wrap.current && !wrap.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const filtered = useMemo(() => {
    const t = text.trim().toLowerCase()
    const list = !t || (selected && text === selected.label) ? options : options.filter((o) => t.split(/\s+/).every((w) => `${o.label} ${o.sub ?? ''} ${o.value} ${o.search ?? ''}`.toLowerCase().includes(w)))
    return list.slice(0, maxResults)
  }, [text, options, selected, maxResults])

  const pick = (o) => {
    onChange(o.value)
    setText(o.label)
    setOpen(false)
  }

  return (
    <div className="combo" ref={wrap}>
      {label && (
        <label htmlFor={id} className="field-label">
          {label}
        </label>
      )}
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        value={text}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, filtered.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && open && filtered[active]) {
            e.preventDefault()
            pick(filtered[active])
          } else if (e.key === 'Escape') setOpen(false)
        }}
      />
      {open && (
        <ul className="combo-list" id={`${id}-list`} role="listbox">
          {filtered.length ? (
            filtered.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'active' : undefined}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(o)
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span>{o.label}</span>
                {o.sub && <small>{o.sub}</small>}
              </li>
            ))
          ) : (
            <li className="combo-empty">{emptyText}</li>
          )}
        </ul>
      )}
    </div>
  )
}
