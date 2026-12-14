import { useMemo, useState } from 'react'
import LevelText from './LevelText'
import { columnLabel, isGraphish, plainText } from './format'

const PAGE = 10
const ALWAYS_HIDDEN = ['jalur']

function Cell({ value, column }) {
  if (value === null || value === undefined || value === '') return <span className="muted">-</span>
  if (typeof value === 'boolean') return <span className={value ? 'pill pill-warn' : 'muted'}>{value ? 'Ya' : 'Tidak'}</span>
  if (typeof value === 'number') return plainText(value, column)
  if (Array.isArray(value)) {
    if (value.length && value.every(isGraphish)) return <span className="muted">{value.length} jalur</span>
    return (
      <ul className="cell-list">
        {value.map((v, i) => (
          <li key={i}>
            {v && typeof v === 'object' && !isGraphish(v) ? <ObjectLine obj={v} /> : <LevelText text={plainText(v, column)} />}
          </li>
        ))}
      </ul>
    )
  }
  if (typeof value === 'object') return isGraphish(value) ? plainText(value) : <ObjectLine obj={value} />
  return <LevelText text={value} column={column} />
}

function ObjectLine({ obj }) {
  const [first, ...rest] = Object.entries(obj)
  return (
    <span className="obj-line">
      <strong>{plainText(first?.[1], first?.[0])}</strong>
      {rest.length > 0 && (
        <span className="muted">
          {rest.map(([k, v]) => `${columnLabel(k)}: ${plainText(v, k) || '-'}`).join(', ')}
        </span>
      )}
    </span>
  )
}

export default function ResultTable({ result, onRowClick, rowAction, hiddenColumns = [], emptyText }) {
  const [sort, setSort] = useState({ key: null, dir: 1 })
  const [showAll, setShowAll] = useState(false)
  const hidden = [...ALWAYS_HIDDEN, ...hiddenColumns]
  const columns = (result.columns?.length ? result.columns : Object.keys(result.rows[0] ?? {})).filter(
    (c) => !hidden.includes(c),
  )

  const rows = useMemo(() => {
    if (!sort.key) return result.rows
    return [...result.rows].sort((a, b) => {
      const x = a[sort.key]
      const y = b[sort.key]
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * sort.dir
      return String(x ?? '').localeCompare(String(y ?? '')) * sort.dir
    })
  }, [result.rows, sort])

  if (!result.rows.length) return <p className="empty">{emptyText ?? 'Tidak ada data yang cocok. Coba ubah parameternya.'}</p>

  const visible = showAll ? rows : rows.slice(0, PAGE)
  const numeric = (c) => typeof result.rows.find((r) => r[c] != null)?.[c] === 'number'
  const toggle = (key) => setSort((s) => ({ key, dir: s.key === key ? -s.dir : -1 }))

  return (
    <div className="table-block">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} className={numeric(c) ? 'num' : undefined} aria-sort={sort.key === c ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" onClick={() => toggle(c)}>
                    {columnLabel(c)}
                    <span className="sort-mark" aria-hidden="true">{sort.key === c ? (sort.dir > 0 ? '↑' : '↓') : ''}</span>
                  </button>
                </th>
              ))}
              {rowAction && <th aria-label="Aksi" />}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr
                key={i}
                className={onRowClick ? 'clickable' : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(row) : undefined}
              >
                {columns.map((c) => (
                  <td key={c} className={numeric(c) ? 'num' : undefined}>
                    <Cell value={row[c]} column={c} />
                  </td>
                ))}
                {rowAction && (
                  <td className="action">
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={(e) => {
                        e.stopPropagation()
                        rowAction.onClick(row)
                      }}
                    >
                      {rowAction.label}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > PAGE && (
        <button type="button" className="btn btn-ghost show-all" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Tampilkan lebih sedikit' : `Tampilkan semua ${rows.length} baris`}
        </button>
      )}
    </div>
  )
}
