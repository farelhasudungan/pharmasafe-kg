// Hook untuk memanggil satu endpoint. Dipakai semua halaman.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiGet } from '../api/client'

// id        = kunci di QUERIES (untuk panel Detail teknis), atau null untuk endpoint bantu
// path      = path endpoint tanpa /api, mis. '/queries/q1'
// params    = query string dari halaman (mis. visit_id)
// pick      = ambil baris dari respons (default: respons.data)
export function useEndpoint(id, path, params = {}, { auto = true, pick } = {}) {
  const [overrides, setOverrides] = useState({})
  const [state, setState] = useState({ raw: null, loading: false, error: null })
  const seq = useRef(0)
  const pageKey = JSON.stringify(params)
  const overKey = JSON.stringify(overrides)
  const merged = useMemo(() => ({ ...overrides, ...params }), [pageKey, overKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const key = `${path}|${JSON.stringify(merged)}`

  const run = useCallback(async () => {
    const mine = ++seq.current
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const raw = await apiGet(path, merged)
      if (mine === seq.current) setState({ raw, loading: false, error: null })
    } catch (error) {
      if (mine === seq.current) setState({ raw: null, loading: false, error })
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (auto && path) run()
  }, [auto, key]) // eslint-disable-line react-hooks/exhaustive-deps

  const rows = state.raw ? (pick ? pick(state.raw) : state.raw.data) ?? [] : []
  return { id, path, params: merged, pageParams: params, overrides, setOverrides, ...state, rows, run }
}
