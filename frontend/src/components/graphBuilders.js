// Mengubah hasil query menjadi {nodes, edges} untuk GraphView (tanpa endpoint tambahan).

function builder() {
  const nodes = new Map()
  const edges = new Map()
  const rank = { Disease: 9, ZatDihindari: 4, ZatHatiHati: 3, ZatAman: 2, Ingredient: 1 }
  return {
    node(id, label, name, properties = {}) {
      const cur = nodes.get(id)
      if (!cur || (rank[label] ?? 0) > (rank[cur.labels[0]] ?? 0)) {
        nodes.set(id, { id, labels: [label], properties: { ...(cur?.properties ?? {}), ...properties, name } })
      }
    },
    edge(source, target, type, properties = {}) {
      const key = `${source}|${target}|${type}`
      if (!edges.has(key)) edges.set(key, { id: `e${edges.size}`, source, target, type, properties })
    },
    done() {
      return { nodes: [...nodes.values()], edges: [...edges.values()] }
    },
  }
}

// Cek interaksi: penyakit di tengah, zat aman/hati-hati/dihindari di sekelilingnya.
export function checkerGraph(rows) {
  const g = builder()
  const byName = new Map(rows.map((r) => [r.penyakit, `D:${r.kode}`]))
  rows.forEach((r) => g.node(`D:${r.kode}`, 'Disease', r.penyakit, { icdCode: r.kode, peran: r.urutan === 0 ? 'utama' : 'penyerta' }))
  rows.forEach((r) => {
    const d = `D:${r.kode}`
    ;(r.rekomendasi ?? []).forEach((o) => {
      const z = `I:${o.zat}`
      g.node(z, o.status === 'Aman' ? 'ZatAman' : 'ZatHatiHati', o.zat, { obat: o.obat, stok: o.stok, pemasok: o.pemasok })
      g.edge(z, d, 'TREATS')
      ;(o.bentrokDengan ?? []).forEach((b) => {
        const other = `I:${b.zat}`
        g.node(other, 'Ingredient', b.zat)
        const [a, c] = [z, other].sort()
        g.edge(a, c, 'CLASHES_WITH', { level: b.level })
        if (byName.has(b.untuk)) g.edge(other, byName.get(b.untuk), 'TREATS')
      })
    })
    ;(r.hindari ?? []).forEach((h) => {
      const z = `I:${h.zat}`
      g.node(z, 'ZatDihindari', h.zat)
      g.edge(z, d, 'TREATS')
      h.karena.forEach((nama) => byName.has(nama) && g.edge(z, byName.get(nama), 'UNSAFE_FOR'))
    })
  })
  return g.done()
}

// Stok: obat hampir habis -> pemasok tunggalnya, zat aktifnya, dan obat pengganti + pemasoknya.
export function stockGraph(rows) {
  const g = builder()
  rows.forEach((r) => {
    const d = `Dr:${r.idObat}`
    g.node(d, 'ObatKritis', r.obat, { stok: r.stok, dipakaiKunjungan: r.jumlahKunjungan, skorRisiko: r.skorRisiko })
    const s = `S:${r.pemasokTunggal}`
    g.node(s, 'Supplier', r.pemasokTunggal, { kota: r.kotaPemasok })
    g.edge(d, s, 'SUPPLIED_BY', { leadTimeDays: r.leadTimeDays, supplyPrice: r.supplyPrice })
    ;(r.zatAktif ?? []).forEach((zat) => {
      const z = `I:${zat}`
      g.node(z, 'Ingredient', zat)
      g.edge(d, z, 'MADE_OF')
      ;(r.alternatif ?? []).forEach((a) => {
        const ad = `Dr:${a.idObat}`
        g.node(ad, 'ObatAlternatif', a.obat, { stok: a.stok, ditanggung: a.ditanggung })
        g.edge(ad, z, 'MADE_OF', { strengthMg: a.dosisMg })
        const as = `S:${a.pemasok}`
        g.node(as, 'Supplier', a.pemasok, { kota: a.kota })
        g.edge(ad, as, 'SUPPLIED_BY', { leadTimeDays: a.leadTimeDays, supplyPrice: a.supplyPrice })
      })
    })
  })
  return g.done()
}
