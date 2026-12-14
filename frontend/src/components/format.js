// Format nilai sel tabel & properti graf.
const RUPIAH_COLUMNS = /^(harga|hargaAsli|hargaGenerik|potensiHemat|supplyPrice|price)$/i
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })

export const LEVELS = ['Major', 'Moderate', 'Minor', 'Unknown']

export function formatNumber(value, column = '') {
  if (RUPIAH_COLUMNS.test(column)) return `Rp ${nf.format(Math.round(value))}`
  return nf.format(value)
}

export function isGraphish(value) {
  return value && typeof value === 'object' && ('labels' in value || 'type' in value || 'nodes' in value)
}

// Label singkat untuk node graf (dipakai GraphView & tabel).
export function nodeCaption(node) {
  const p = node.properties ?? {}
  return (
    p.name ?? p.genericName ?? p.diseaseName ?? p.roomName ?? p.company ?? p.catName ??
    (p.visitId && `Kunjungan ${p.visitId}`) ?? (p.patientId && `Pasien ${p.patientId}`) ??
    (p.prescId && `Resep ${p.prescId}`) ?? p.icdCode ?? node.labels?.[0] ?? node.id
  )
}

export function plainText(value, column) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  if (typeof value === 'number') return formatNumber(value, column)
  if (Array.isArray(value)) return value.map((v) => plainText(v, column)).join(', ')
  if (typeof value === 'object') return isGraphish(value) ? nodeCaption(value) : Object.entries(value).map(([k, v]) => `${columnLabel(k)}: ${plainText(v, k)}`).join(', ')
  return String(value)
}

// Nama kolom hasil kueri -> label yang mudah dibaca.
const COLUMN_LABELS = {
  pasien: 'Pasien', kunjungan: 'Kunjungan', jumlahZatAktif: 'Zat aktif', skorRisiko: 'Skor risiko',
  pasanganMajor: 'Pasangan Major', penyakitUtama: 'Penyakit utama', contohPasangan: 'Contoh pasangan bentrok',
  ruang: 'Ruang', totalKunjungan: 'Total kunjungan', kunjunganMajor: 'Kunjungan Major',
  kunjunganModerate: 'Kunjungan Moderate', persenMajor: '% Major', indeksRisiko: 'Indeks risiko',
  pasanganTeratas: 'Pasangan teratas', frekuensi: 'Frekuensi', opsiPengganti: 'Opsi pengganti',
  pengganti: 'Pengganti', zatAktif: 'Zat aktif', kategori: 'Kategori', jarakKategori: 'Jarak kategori',
  penaltiBentrok: 'Penalti bentrok', totalBiaya: 'Total biaya', pemasok: 'Pemasok',
  leadTimeDays: 'Lead time (hari)', supplyPrice: 'Harga pasok', zat: 'Zat aktif', jumlahBentrok: 'Jumlah bentrok',
  skorBentrokBerbobot: 'Skor bentrok berbobot', paparanHari: 'Paparan (hari)', skorPengawasan: 'Skor pengawasan',
  drugId: 'ID obat', obat: 'Obat', penyakitTerganggu: 'Penyakit yang terganggu', kronis: 'Kronis',
  durasiHari: 'Durasi (hari)', skorKonflik: 'Skor konflik', obatA: 'Obat A', obatB: 'Obat B', zatSama: 'Zat sama',
  overlapHari: 'Tumpang tindih (hari)', totalMg: 'Total takaran (mg)', obatLuarTanggungan: 'Obat luar tanggungan',
  hargaAsli: 'Harga asli', penggantiGenerik: 'Pengganti generik', hargaGenerik: 'Harga generik',
  unitPerDosis: 'Unit per dosis', totalHariPemakaian: 'Total hari pemakaian', potensiHemat: 'Potensi hemat',
  jumlahKunjungan: 'Jumlah kunjungan', rataOverlapHari: 'Rata-rata tumpang tindih (hari)', adaIndikasi: 'Ada indikasi',
  kelasSama: 'Kelas sama',
}

export function columnLabel(key) {
  if (COLUMN_LABELS[key]) return COLUMN_LABELS[key]
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// Kategori placeholder hasil ETL ("Unclassified ...") ditampilkan sebagai "Belum terpetakan".
export function catLabel(name) {
  if (!name) return '-'
  return String(name)
}
