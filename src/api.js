const gateway = new URL(import.meta.env.VITE_GATEWAY_URL || '/', window.location.origin)
const localGateway = ['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname)
const validGateway = gateway.protocol === 'https:' || (localGateway && gateway.protocol === 'http:')

export class ApiError extends Error {
  constructor(status, body, retryAfter) {
    super('Ошибка запроса')
    this.status = status
    this.body = body
    this.retryAfter = retryAfter
  }
}

export async function request(path, { method = 'GET', body, token, signal, withSession = false } = {}) {
  if (!validGateway || !path.startsWith('/api/')) throw new ApiError(0)
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  let response
  try {
    response = await fetch(new URL(path, gateway.origin), {
      method, headers, signal, credentials: withSession ? 'include' : 'omit', redirect: 'error', cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0)
  }

  const payload = response.headers.get('Content-Type')?.includes('json')
    ? await response.json().catch(() => null)
    : null
  signal?.throwIfAborted()
  if (!response.ok) throw new ApiError(response.status, payload, response.headers.get('Retry-After'))
  if (payload === null && response.status !== 204) throw new ApiError(0)
  return payload
}

export function retryDelay(value) {
  if (!value) return 0
  const milliseconds = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now()
  return Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : 0
}

export function errorMessage(error) {
  switch (error?.status) {
    case 0: return 'Не удалось подключиться к серверу. Попробуйте ещё раз.'
    case 400: return 'Проверьте введённые данные и попробуйте ещё раз.'
    case 401: return 'Войдите снова, чтобы продолжить.'
    case 403: return 'У вашей учётной записи нет доступа к этому действию.'
    case 404: return 'Запрошенный ресурс не найден.'
    case 409: return 'Данные изменились. Обновите страницу и попробуйте ещё раз.'
    case 429: {
      const seconds = Math.ceil(retryDelay(error.retryAfter) / 1000)
      return seconds ? `Слишком много запросов. Повторите через ${seconds} сек.` : 'Слишком много запросов. Попробуйте позже.'
    }
    default: return 'Сервис временно недоступен. Попробуйте ещё раз.'
  }
}

export async function listAll(api, path, pageSize, signal) {
  const items = []
  const separator = path.includes('?') ? '&' : '?'
  for (let offset = 0; ; offset += pageSize) {
    const page = await api(`${path}${separator}offset=${offset}`, { signal })
    items.push(...page)
    if (page.length < pageSize) return items
  }
}
