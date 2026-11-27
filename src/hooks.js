import { useEffect, useRef, useState } from 'react'
import { useSession } from './contexts'
import { errorMessage, retryDelay } from './api'

export function useResource(key, loader) {
  const { api, identity } = useSession()
  const scoped = key === null ? null : `${identity?.subject}:${key}`
  const [state, setState] = useState({ key: null, data: undefined })
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (scoped === null) return undefined
    const controller = new AbortController()
    const update = value => {
      // A cancelled request can still settle after the user changes language or route.
      if (!controller.signal.aborted) setState(prev => ({
        key: scoped, data: prev.key === scoped ? prev.data : undefined, ...value,
      }))
    }
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return undefined
      update({ loading: true, error: null })
      return loader(api, controller.signal, key)
    }).then(data => update({ data, loading: false, error: null }))
      .catch(error => update({ error, loading: false }))
    return () => controller.abort()
  }, [scoped, key, loader, revision, api])

  const reload = () => setRevision(value => value + 1)
  if (scoped === null) return { loading: false, reload }
  if (state.key !== scoped) return { loading: true, reload }
  return { ...state, reload }
}

export function useAction() {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [until, setUntil] = useState(0)

  useEffect(() => {
    if (!until) return undefined
    const timeout = setTimeout(() => setUntil(0), Math.min(until - Date.now(), 2_147_483_647))
    return () => clearTimeout(timeout)
  }, [until])

  async function run(operation, describe = errorMessage) {
    if (lock.current || Date.now() < until) return
    lock.current = true
    setBusy(true)
    setError(null)
    try {
      return await operation()
    } catch (error) {
      if (error.name !== 'AbortError') setError(describe(error))
      if (error.status === 429) {
        const wait = retryDelay(error.retryAfter)
        if (wait > 0) setUntil(Date.now() + wait)
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return { busy, blocked: busy || until > 0, error, run, clear: () => setError(null) }
}
