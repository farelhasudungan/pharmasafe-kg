// Pemanggil API backend FastAPI (lihat backend/app/routers).
// Semua endpoint memakai GET + query string, contoh: /api/queries/q3a?visit_id=...&drug_id=...
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function buildUrl(path, params = {}) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (Array.isArray(v)) v.forEach((x) => qs.append(k, String(x)))
    else if (v !== undefined && v !== null) qs.set(k, String(v))
  })
  const s = qs.toString()
  return `/api${path}${s ? `?${s}` : ''}`
}

export async function apiGet(path, params) {
  let res
  try {
    res = await fetch(buildUrl(path, params))
  } catch {
    throw new ApiError(0, 'Server belum tersambung. Pastikan backend (uvicorn) sudah jalan di port 8000.')
  }
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      /* bukan JSON */
    }
    throw new ApiError(res.status, detail)
  }
  return res.json()
}
