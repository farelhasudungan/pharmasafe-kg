import { LEVELS } from './format'

// Teks "Warfarin + Ibuprofen (Major)" -> label level berwarna. Nilai yang persis
// sama dengan level (mis. kolom level) juga diberi warna.
const LEVEL_RE = new RegExp(`\\((${LEVELS.join('|')})\\)`, 'g')

export function LevelBadge({ level }) {
  return <span className={`level level-${level?.toLowerCase()}`}>{level}</span>
}

export default function LevelText({ text, column }) {
  const value = String(text)
  if (column && /level/i.test(column) && LEVELS.includes(value)) return <LevelBadge level={value} />
  const parts = value.split(LEVEL_RE)
  return parts.map((part, i) => (i % 2 === 1 ? <LevelBadge key={i} level={part} /> : part))
}
