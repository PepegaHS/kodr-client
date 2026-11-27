export const LANGUAGES = {
  JAVA: { name: 'Java' },
  RUST: { name: 'Rust' },
}

export const ROLES = { student: 'Ученик', teacher: 'Преподаватель', admin: 'Администратор' }
export const TASK_TYPES = { PRACTICAL: 'Практика', QUIZ: 'Тест' }

export const VERDICTS = {
  ACCEPTED: 'Зачтено',
  WRONG_ANSWER: 'Ответ неверный',
  COMPILATION_ERROR: 'Ошибка компиляции',
  TIME_LIMIT_EXCEEDED: 'Превышен лимит времени',
  MEMORY_LIMIT_EXCEEDED: 'Превышен лимит памяти',
  RUNTIME_ERROR: 'Ошибка выполнения',
  SYSTEM_ERROR: 'Сбой проверки',
}

export const courseUrl = id => `/learn/courses/${id}`
export const lessonUrl = (courseId, lessonId) => `${courseUrl(courseId)}/lessons/${lessonId}`
export const taskUrl = (courseId, taskId) => `${courseUrl(courseId)}/tasks/${taskId}`
export const profileUrl = username => username ? `/profile/${encodeURIComponent(username)}` : '/profile'
export const isUuid = value => /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
export const byPosition = (a, b) => a.position - b.position

export function courseDescription(course) {
  if (course.owner !== 'kodr-catalog') return course.description
  return course.description
    .replace(/ В каждом уроке есть ссылка на соответствующую страницу учебника Metanit\.$/, '')
    .replace(/ со ссылками на учебник Metanit(?=\.$)/, '')
}

export function lessonText(course, lesson) {
  if (course.owner !== 'kodr-catalog') return lesson.content
  return lesson.content.replace(/\r?\n\r?\n\[Metanit — оригинальный урок\]\(https:\/\/metanit\.com\/(?:java|rust)\/tutorial\/[\d.]+\.php\)\s*$/, '')
}
export const isPending = item => Boolean(item && !item.verdict && ['QUEUED', 'RUNNING', 'PENDING'].includes(item.status))

export function attemptPhase(attempt) {
  if (attempt.status === 'RUNNING') return 'Проверяется'
  return isPending(attempt) ? 'В очереди' : 'Проверено'
}

export function safeReturn(path, identity) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || /[\\\s]/.test(path)) return null
  const url = new URL(path, window.location.origin)
  if (url.origin !== window.location.origin) return null
  const parts = url.pathname.replace(/\/$/, '').slice(1).split('/')
  const [area, section, id, kind, item] = parts
  const has = role => !identity || identity.roles.includes(role)
  let allowed = false
  if (area === 'learn' && (!identity || identity.roles.some(role => role in ROLES))) {
    allowed = parts.length === 1
      || (section === 'courses' && isUuid(id) && (parts.length === 3
        || (parts.length === 5 && ['lessons', 'tasks'].includes(kind) && isUuid(item))))
      || (section === 'history' && has('student') && (parts.length === 2 || (parts.length === 3 && isUuid(id))))
  }
  if (area === 'profile') {
    allowed = parts.length === 1 || (parts.length === 2 && /^[a-z0-9_.-]{3,64}$/i.test(section)
      && (!identity || identity.username?.toLowerCase() === section.toLowerCase()))
  }
  if (area === 'teacher') allowed = has('teacher') && (parts.length === 1
    || (section === 'courses' && isUuid(id) && (parts.length === 3
      || (parts.length === 5 && kind === 'tasks' && (item === 'new' || isUuid(item))))))
  if (area === 'admin') allowed = has('admin') && (parts.length === 1
    || (parts.length === 2 && section === 'audit')
    || (parts.length === 3 && section === 'users' && isUuid(id)))
  return allowed ? url.pathname + url.search + url.hash : null
}

export function safeUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined
  try {
    const url = new URL(value)
    if (url.username || url.password) return undefined
    if (url.protocol === 'https:' || (import.meta.env.DEV && url.protocol === 'http:')) return url.href
  } catch {
    return undefined
  }
}

function readStorage(key) {
  try { return localStorage.getItem(key) } catch { return null }
}

export function writeStorage(key, value) {
  try { localStorage.setItem(key, value) } catch { /* Storage can be disabled by the browser. */ }
}

export const preference = name => readStorage(`kodr:${name}`)
const draftPrefix = 'kodr:draft:'
export const draftKey = (subject, task, language) => `${draftPrefix}${subject}:${task}:${language}`

export function readDraft(key) {
  try {
    const draft = JSON.parse(readStorage(key))
    return typeof draft?.source === 'string' ? draft : null
  } catch {
    return null
  }
}

export function hasStoredDraft(subject) {
  try {
    return Object.keys(localStorage).some(key => {
      if (!key.startsWith(`${draftPrefix}${subject}:`)) return false
      const draft = readDraft(key)
      return draft && draft.source !== draft.baseline
    })
  } catch {
    return false
  }
}

export function clearDrafts() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(draftPrefix)) localStorage.removeItem(key)
    }
  } catch { /* Storage can be disabled by the browser. */ }
}
