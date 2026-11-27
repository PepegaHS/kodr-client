import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ApiError, errorMessage, request } from './api'
import { PreferencesContext, SessionContext } from './contexts'
import { Loading, Notice } from './ui'
import { clearDrafts, hasStoredDraft, LANGUAGES, preference, safeReturn, writeStorage } from './domain'

export function PreferencesProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = preference('theme')
    return ['dark', 'light'].includes(saved) ? saved : null
  })
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const [language, setLanguage] = useState(() => {
    const saved = preference('language')
    return Object.hasOwn(LANGUAGES, saved) ? saved : 'JAVA'
  })
  const currentTheme = theme || (systemDark ? 'dark' : 'light')

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)')
    const sync = event => setSystemDark(event.matches)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = currentTheme
  }, [currentTheme])

  function toggleTheme() {
    const next = currentTheme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    writeStorage('kodr:theme', next)
  }

  function selectLanguage(next) {
    setLanguage(next)
    writeStorage('kodr:language', next)
  }

  return <PreferencesContext.Provider value={{ theme: currentTheme, toggleTheme, language, selectLanguage }}>
    {children}
  </PreferencesContext.Provider>
}

function readIdentity(response) {
  try {
    const token = response.access_token
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), char => char.charCodeAt(0))))
    const expiresAt = Math.min(claims.exp * 1000, Date.now() + response.expires_in * 1000)
    if (!claims.sub || !Array.isArray(claims.roles) || !(expiresAt > Date.now())) throw new Error()
    return { token, subject: claims.sub, roles: claims.roles, username: claims.preferred_username, expiresAt }
  } catch {
    throw new ApiError(0)
  }
}

async function loadSession(response, signal) {
  const session = { ...readIdentity(response), controller: new AbortController() }
  let profile
  try {
    profile = await request('/api/users/me', { token: session.token, signal })
    if (profile.profile?.subject !== session.subject) throw new ApiError(403)
    session.username = profile.username || session.username
    if (Array.isArray(profile.roles)) session.roles = profile.roles
  } catch (error) {
    if (error.status === 404) profile = null
    else if (error.status !== 0 && error.status !== 429 && !(error.status >= 500)) throw error
  }
  return { session, profile }
}

export function SessionProvider({ children }) {
  const [{ identity, signedOut }, setSession] = useState({ identity: null, signedOut: null })
  const [restoring, setRestoring] = useState(true)
  const [restoreError, setRestoreError] = useState(null)
  const [restoreAttempt, setRestoreAttempt] = useState(0)
  const [account, setAccount] = useState(undefined)
  const [progress, setProgress] = useState({})
  const activeSession = useRef(null)
  const dirty = useRef(new Set())
  const navigate = useNavigate()
  const location = useLocation()
  const route = useRef(location)

  useEffect(() => { route.current = location }, [location])

  const endSession = useCallback((reason = 'logout', expected) => {
    if (expected && activeSession.current !== expected) return
    const where = route.current
    const returnTo = reason === 'expired' ? safeReturn(where.pathname + where.search + where.hash) : null
    const lostDraft = dirty.current.size > 0 || hasStoredDraft(activeSession.current?.subject)
    activeSession.current?.controller.abort()
    activeSession.current = null
    dirty.current.clear()
    clearDrafts()
    const redirect = { returnTo, reason, lostDraft, fromKey: where.key }
    setSession({ identity: null, signedOut: redirect })
    setAccount(undefined)
    setProgress({})
    navigate('/login', { replace: true, state: redirect })
  }, [navigate])

  const api = useCallback(async (path, options = {}) => {
    const session = activeSession.current
    if (!session) throw new ApiError(401)
    if (session.expiresAt <= Date.now()) {
      endSession('expired', session)
      throw new ApiError(401)
    }
    const signal = options.signal
      ? AbortSignal.any([options.signal, session.controller.signal])
      : session.controller.signal
    try {
      const result = await request(path, { ...options, signal, token: session.token })
      signal.throwIfAborted()
      return result
    } catch (error) {
      if (error.status === 401 && !signal.aborted) endSession('expired', session)
      throw error
    }
  }, [endSession])

  useEffect(() => {
    if (!identity) return undefined
    const timeout = setTimeout(() => endSession('expired', identity), identity.expiresAt - Date.now())
    return () => clearTimeout(timeout)
  }, [identity, endSession])

  async function login(email, password) {
    const response = await request('/api/auth/login', {
      method: 'POST', body: { email, password }, withSession: true,
    })
    const { session, profile } = await loadSession(response)
    activeSession.current?.controller.abort()
    activeSession.current = session
    setAccount(profile)
    setSession({ identity: session, signedOut: null })
    return session
  }

  async function logout() {
    const session = activeSession.current
    await request('/api/auth/logout', { method: 'POST', body: {}, withSession: true })
    endSession('logout', session)
  }

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    request('/api/auth/session', { method: 'POST', body: {}, withSession: true, signal })
      .then(response => loadSession(response, signal))
      .then(({ session, profile }) => {
        if (signal.aborted) return
        activeSession.current = session
        setAccount(profile)
        setSession({ identity: session, signedOut: null })
      })
      .catch(error => {
        if (!signal.aborted && error.status !== 401) setRestoreError(error)
      })
      .finally(() => {
        if (!signal.aborted) setRestoring(false)
      })
    return () => controller.abort()
  }, [restoreAttempt])

  const trackDraft = useCallback((key, edited) => {
    if (edited) dirty.current.add(key)
    else dirty.current.delete(key)
  }, [])

  const markProgress = useCallback((courseId, kind, id) => {
    setProgress(current => ({
      ...current,
      [courseId]: {
        ...current[courseId],
        [kind]: [...new Set([...(current[courseId]?.[kind] || []), id])],
      },
    }))
  }, [])

  if (restoring) return <main className="public-problem"><Loading>Восстанавливаем сеанс…</Loading></main>
  if (restoreError) return <main className="public-problem">
    <Notice tone="error">{errorMessage(restoreError)}
      <button type="button" className="button button--secondary mt-3" onClick={() => {
        setRestoring(true)
        setRestoreError(null)
        setRestoreAttempt(attempt => attempt + 1)
      }}>Повторить</button>
    </Notice>
  </main>

  return <SessionContext.Provider value={{
    identity, signedOut, account, setAccount, login, logout, api, endSession, progress, markProgress,
    trackDraft, hasDraft: () => dirty.current.size > 0 || hasStoredDraft(identity?.subject),
  }}>
    {children}
  </SessionContext.Provider>
}
