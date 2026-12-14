// F5 - Visualisasi jalur graf. Klik simpul/garis untuk melihat property-nya.
import cytoscape from 'cytoscape'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LevelBadge } from './LevelText'
import { nodeCaption, plainText } from './format'

export const LABEL_COLORS = {
  Patient: '#14213D',
  Visit: '#3D5A80',
  Prescription: '#7A8BA6',
  Drug: '#0E7C66',
  Ingredient: '#5BA48F',
  Disease: '#8E3B5F',
  DrugCategory: '#B08900',
  Supplier: '#6B4E9B',
  RoomUnit: '#2F7FC1',
  Doctor: '#4A5568',
  // label tampilan khusus (Cek interaksi & Stok)
  ZatAman: '#079455',
  ZatHatiHati: '#F79009',
  ZatDihindari: '#D92D20',
  ObatKritis: '#D92D20',
  ObatAlternatif: '#0E7C66',
}

// Nama yang ditampilkan di legenda
export const LABEL_NAMES = {
  ZatAman: 'Ingredient (aman)',
  ZatHatiHati: 'Ingredient (perhatian)',
  ZatDihindari: 'Ingredient (hindari)',
  ObatKritis: 'Drug (hampir habis)',
  ObatAlternatif: 'Drug (pengganti)',
}
const EDGE_NAMES = {
  TREATS: 'mengobati',
  UNSAFE_FOR: 'pantangan untuk',
  CLASHES_WITH: 'bentrok dengan',
  SUPPLIED_BY: 'dipasok oleh',
  MADE_OF: 'mengandung',
  CONTAINS_DRUG: 'diberi obat',
  DIAGNOSED_WITH: 'didiagnosis',
  HAD_VISIT: 'berkunjung',
  TREATED_AT: 'dirawat di',
}
const EDGE_COLORS = { TREATS: '#079455', UNSAFE_FOR: '#D92D20', SUPPLIED_BY: '#6B4E9B' }
const LEVEL_COLORS = { Major: '#D92D20', Moderate: '#F79009', Minor: '#2E90FA', Unknown: '#98A2B3' }
const PRIMARY_LABELS = Object.keys(LABEL_COLORS)

const mainLabel = (labels = []) => labels.find((l) => PRIMARY_LABELS.includes(l)) ?? labels[0]

function toElements(graph) {
  const ids = new Set(graph.nodes.map((n) => n.id))
  return [
    ...graph.nodes.map((n) => ({
      data: { id: n.id, label: nodeCaption(n), color: LABEL_COLORS[mainLabel(n.labels)] ?? '#4A5568', raw: n },
    })),
    ...graph.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => ({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.type,
          color: e.type === 'CLASHES_WITH' ? LEVEL_COLORS[e.properties?.level] ?? '#C62828' : EDGE_COLORS[e.type] ?? '#A9B4C4',
          width: e.type === 'CLASHES_WITH' ? 4 : e.type === 'UNSAFE_FOR' ? 2.5 : e.properties?.isPrimary ? 3 : 1.5,
          lineStyle: e.type === 'UNSAFE_FOR' ? 'dashed' : 'solid',
          raw: e,
        },
      })),
  ]
}

function PropertyPanel({ item }) {
  if (!item) return <p className="muted">Klik titik atau garis untuk melihat detailnya.</p>
  const isEdge = 'type' in item && 'source' in item
  return (
    <div>
      <h4>{isEdge ? item.type : item.labels.map((l) => LABEL_NAMES[l] ?? l).join(' : ')}</h4>
      <dl className="props">
        {Object.entries(item.properties ?? {}).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{k === 'level' ? <LevelBadge level={v} /> : plainText(v, k) || '-'}</dd>
          </div>
        ))}
        {!Object.keys(item.properties ?? {}).length && <p className="muted">Tidak ada detail tambahan.</p>}
      </dl>
    </div>
  )
}

export default function GraphView({ graph, height = 460, stacked = false, layout = 'cose' }) {
  const container = useRef(null)
  const [selected, setSelected] = useState(null)
  const elements = useMemo(() => toElements(graph), [graph])
  const presentEdges = useMemo(() => [...new Set(graph.edges.map((e) => e.type))], [graph])
  const presentLabels = useMemo(
    () => [...new Set(graph.nodes.map((n) => mainLabel(n.labels)))].filter(Boolean),
    [graph],
  )

  useEffect(() => {
    if (!container.current) return undefined
    const cy = cytoscape({
      container: container.current,
      elements,
      wheelSensitivity: 0.2,
      style: [
        {
          selector: 'node',
          style: {
            'background-color': 'data(color)',
            label: 'data(label)',
            'font-family': 'Plus Jakarta Sans, system-ui, sans-serif',
            'font-size': 11,
            color: '#344054',
            'text-valign': 'bottom',
            'text-margin-y': 4,
            'text-wrap': 'ellipsis',
            'text-max-width': 110,
            width: 26,
            height: 26,
            'border-width': 2,
            'border-color': '#fff',
          },
        },
        {
          selector: 'edge',
          style: {
            'line-color': 'data(color)',
            'target-arrow-color': 'data(color)',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            width: 'data(width)',
            'line-style': 'data(lineStyle)',
            label: 'data(label)',
            'font-size': 9,
            color: '#5B6B82',
            'text-rotation': 'autorotate',
            'text-background-color': '#fff',
            'text-background-opacity': 0.85,
            'text-background-padding': 1,
          },
        },
        { selector: ':selected', style: { 'border-color': '#84CAFF', 'border-width': 4, 'line-color': '#2E90FA' } },
      ],
      // animate: false agar layout selesai sebelum komponen bisa di-unmount
      layout:
        layout === 'concentric'
          ? { name: 'concentric', animate: false, padding: 30, minNodeSpacing: 28, fit: true, concentric: (n) => (n.data('raw')?.labels?.[0] === 'Disease' ? 3 : n.data('raw')?.labels?.[0]?.startsWith('Zat') ? 2 : 1), levelWidth: () => 1 }
          : { name: 'cose', animate: false, padding: 30, nodeRepulsion: 6000, idealEdgeLength: 60, fit: true },
    })
    cy.on('tap', 'node, edge', (evt) => setSelected(evt.target.data('raw')))
    cy.on('tap', (evt) => evt.target === cy && setSelected(null))
    return () => cy.destroy()
  }, [elements, layout])

  if (!graph.nodes.length) {
    return <p className="muted">Belum ada yang bisa digambar.</p>
  }

  return (
    <div className={`graph${stacked ? ' graph-stacked' : ''}`}>
      <div className="graph-canvas" ref={container} style={{ height }} role="img" aria-label="Visualisasi graf hasil kueri" />
      <aside className="graph-side">
        <PropertyPanel item={selected} />
        <ul className="legend">
          {presentLabels.map((l) => (
            <li key={l}>
              <span className="dot" style={{ background: LABEL_COLORS[l] }} />
              {LABEL_NAMES[l] ?? l}
            </li>
          ))}
        </ul>
        <ul className="legend legend-edges">
          {presentEdges.map((t) => (
            <li key={t}>
              <span className={`line${t === 'UNSAFE_FOR' ? ' dashed' : ''}`} style={{ borderColor: t === 'CLASHES_WITH' ? '#D92D20' : EDGE_COLORS[t] ?? '#A9B4C4' }} />
              <code>{t}</code> {EDGE_NAMES[t] ?? ''}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
