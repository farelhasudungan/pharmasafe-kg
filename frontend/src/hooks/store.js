// Penyimpanan keputusan apoteker di browser (localStorage). Tidak menulis ke Neo4j.
// Kunci: "psk:verifikasi" -> { [visitId]: { done: bool, updatedAt, decisions: { [problemKey]: {...} } } }
//        "psk:pesanan"    -> { [drugId]: { supplier, at } }
import { useCallback, useEffect, useState } from 'react'

const read = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

const listeners = new Map()

export function useStored(key, fallback) {
  const [value, setValue] = useState(() => read(key, fallback))
  useEffect(() => {
    const fn = (v) => setValue(v)
    if (!listeners.has(key)) listeners.set(key, new Set())
    listeners.get(key).add(fn)
    return () => listeners.get(key).delete(fn)
  }, [key])
  const update = useCallback(
    (updater) => {
      const next = typeof updater === 'function' ? updater(read(key, fallback)) : updater
      try {
        window.localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* storage penuh / diblokir: tetap simpan di memori */
      }
      listeners.get(key)?.forEach((fn) => fn(next))
    },
    [key], // eslint-disable-line react-hooks/exhaustive-deps
  )
  return [value, update]
}

export const useReviews = () => useStored('psk:verifikasi', {})
export const useOrders = () => useStored('psk:pesanan', {})
