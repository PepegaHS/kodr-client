import { useState } from 'react'
import { Camera, KeyRound, UserRound } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { errorMessage, listAll } from '../api'
import { useSession } from '../contexts'
import { LANGUAGES, safeUrl } from '../domain'
import { useAction, useResource } from '../hooks'
import { Field, Heading, LanguageIcon, Loading, Notice, PasswordField, ProblemPage, RequestProblem } from '../ui'

const loadAccount = async (api, signal) => {
  try { return await api('/api/users/me', { signal }) }
  catch (error) {
    if (error.status === 404) return null
    throw error
  }
}

async function loadStatistics(api, signal, language) {
  const courses = (await listAll(api, `/api/courses?language=${language}`, 100, signal)).filter(item => item.published)
  const results = []
  for (let i = 0; i < courses.length; i += 8) {
    results.push(...await Promise.all(courses.slice(i, i + 8).map(course => api(`/api/progress/courses/${course.id}`, { signal }))))
  }
  return results
}

export function ProfilePage() {
  const { username } = useParams()
  const { identity, account } = useSession()
  const own = !username || username.toLowerCase() === identity.username?.toLowerCase()
  const shouldLoad = own && (account === undefined || (account === null && identity.roles.includes('admin')))
  const profile = useResource(shouldLoad ? 'me' : null, loadAccount)
  const current = shouldLoad ? profile.data : account
  if (!own) return <ProblemPage code={403} />
  if (current === undefined) return <RequestProblem resource={profile} />

  return <>
    <Heading eyebrow="Рабочая область" title="Мой профиль" />
    <div className="profile-layout">
      <div className="stack">
        <ProfileForm account={current} />
        {current && <><AvatarForm account={current} /><SettingsForm account={current} /></>}
        <PasswordSettings />
      </div>
      {identity.roles.includes('student') && <section>
        <div className="section-title"><h2>Статистика обучения</h2></div>
        <div className="stack"><Statistics language="JAVA" /><Statistics language="RUST" /></div>
      </section>}
    </div>
  </>
}

function ProfileForm({ account }) {
  const { api, identity, setAccount } = useSession()
  const [displayName, setDisplayName] = useState(account?.profile?.displayName || identity.username || '')
  const [bio, setBio] = useState(account?.profile?.bio || '')
  const [saved, setSaved] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const action = useAction()
  const avatar = safeUrl(account?.profile?.avatarUrl)
  const storedName = account?.profile?.displayName || identity.username || ''
  const initials = storedName.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()

  function submit(event) {
    event.preventDefault()
    if (!displayName.trim()) { setInvalid(true); return }
    action.run(async () => {
      setSaved(false)
      const result = await api('/api/users/me', { method: 'PUT', body: { displayName: displayName.trim(), bio } })
      setAccount(previous => previous
        ? { ...previous, profile: { ...previous.profile, displayName: result.profile.displayName, bio: result.profile.bio } }
        : result)
      setDisplayName(result.profile.displayName)
      setBio(result.profile.bio)
      setSaved(true)
    })
  }

  return <form className="panel card-padding stack" noValidate onSubmit={submit}>
    <div className="profile-header"><Avatar key={avatar} url={avatar} initials={initials} />
      <div><h2>{account ? 'Личные данные' : 'Создание профиля'}</h2><p className="muted">{identity.username && `@${identity.username}`}</p></div>
    </div>
    <Field label="Отображаемое имя" value={displayName} required maxLength={100} error={invalid ? 'Введите отображаемое имя.' : undefined}
      onChange={event => { setDisplayName(event.target.value); setInvalid(false); setSaved(false) }} />
    <Field label="О себе" as="textarea" rows={4} value={bio} maxLength={2000}
      onChange={event => { setBio(event.target.value); setSaved(false) }} />
    <button className="button button--primary self-start" type="submit" disabled={action.blocked}>{action.busy ? 'Сохраняем…' : account ? 'Сохранить профиль' : 'Создать профиль'}</button>
    <Notice tone="error">{action.error}</Notice>
    {saved && <Notice tone="success">Профиль сохранён.</Notice>}
  </form>
}

function Avatar({ url, initials }) {
  const [failed, setFailed] = useState(false)
  return <div className="avatar">{url && !failed
    ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    : initials || <UserRound size={30} />}</div>
}

function AvatarForm({ account }) {
  const { api, setAccount } = useSession()
  const [url, setUrl] = useState(account.profile.avatarUrl || '')
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const action = useAction()

  function save(value) {
    setSaved(false)
    if (value && !safeUrl(value)) { setError('Укажите безопасный URL изображения.'); return }
    setError(null)
    action.run(async () => {
      const result = await api('/api/users/me/avatar', { method: 'PUT', body: { url: value || null } })
      setAccount(previous => previous
        ? { ...previous, profile: { ...previous.profile, avatarUrl: result.profile.avatarUrl } }
        : result)
      setUrl(result.profile.avatarUrl || '')
      setSaved(true)
    })
  }

  return <form className="panel card-padding stack" noValidate onSubmit={event => { event.preventDefault(); save(url.trim()) }}>
    <h2 className="flex items-center gap-2"><Camera size={19} /> Аватар</h2>
    <Field label="URL изображения" type="url" value={url} maxLength={2048} error={error}
      onChange={event => { setUrl(event.target.value); setError(null); setSaved(false) }} />
    <div className="actions">
      <button className="button button--primary" type="submit" disabled={action.blocked}>{action.busy ? 'Сохраняем…' : 'Сохранить аватар'}</button>
      {account.profile.avatarUrl && <button className="button button--secondary" type="button" disabled={action.blocked} onClick={() => save('')}>Удалить аватар</button>}
    </div>
    <Notice tone="error">{action.error}</Notice>{saved && <Notice tone="success">Аватар обновлён.</Notice>}
  </form>
}

function SettingsForm({ account }) {
  const { api, setAccount } = useSession()
  const [enabled, setEnabled] = useState(account.settings.emailNotifications)
  const [saved, setSaved] = useState(false)
  const action = useAction()

  return <form className="panel card-padding stack" onSubmit={event => {
    event.preventDefault()
    action.run(async () => {
      const result = await api('/api/users/me/settings', { method: 'PUT', body: { ...account.settings, emailNotifications: enabled } })
      setAccount(previous => previous ? { ...previous, settings: result.settings } : result)
      setSaved(true)
    })
  }}>
    <h2>Настройки профиля</h2>
    <label className="check-label"><input type="checkbox" checked={enabled} onChange={event => { setEnabled(event.target.checked); setSaved(false) }} /> Уведомления по электронной почте</label>
    <button className="button button--secondary self-start" type="submit" disabled={action.blocked}>{action.busy ? 'Сохраняем…' : 'Сохранить настройки'}</button>
    <Notice tone="error">{action.error}</Notice>{saved && <Notice tone="success">Настройки сохранены.</Notice>}
  </form>
}

function PasswordSettings() {
  const { api, endSession, identity } = useSession()
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmation: '' })
  const [errors, setErrors] = useState({})
  const action = useAction()

  function change(name) {
    return event => {
      setValues({ ...values, [name]: event.target.value })
      setErrors({ ...errors, [name]: undefined })
      action.clear()
    }
  }

  function submit(event) {
    event.preventDefault()
    const { currentPassword, newPassword, confirmation } = values
    const next = {}
    if (!currentPassword.trim()) next.currentPassword = 'Введите текущий пароль.'
    if (!newPassword.trim() || newPassword.length < 12 || newPassword.length > 128) {
      next.newPassword = 'Пароль должен содержать от 12 до 128 символов.'
    } else if (newPassword === currentPassword) {
      next.newPassword = 'Новый пароль должен отличаться от текущего.'
    }
    if (!confirmation) next.confirmation = 'Подтвердите новый пароль.'
    else if (confirmation !== newPassword) next.confirmation = 'Пароли не совпадают.'
    setErrors(next)
    action.clear()
    if (Object.keys(next).length) return

    action.run(async () => {
      await api('/api/auth/password', { method: 'POST', body: { currentPassword, newPassword } })
      endSession('passwordChanged', identity)
    }, error => {
      if (error.status === 422) {
        setErrors({ currentPassword: 'Неверный текущий пароль.' })
        return null
      }
      return errorMessage(error)
    })
  }

  return <details className="panel card-padding profile-password">
    <summary><KeyRound size={17} /> Изменить пароль</summary>
    <form className="stack" noValidate onSubmit={submit}>
      <fieldset className="stack" disabled={action.blocked}>
        <PasswordField label="Текущий пароль" value={values.currentPassword} onChange={change('currentPassword')}
          error={errors.currentPassword} required maxLength={1024} autoComplete="current-password" />
        <PasswordField label="Новый пароль" value={values.newPassword} onChange={change('newPassword')}
          error={errors.newPassword} required minLength={12} maxLength={128} autoComplete="new-password" />
        <PasswordField label="Подтверждение нового пароля" value={values.confirmation} onChange={change('confirmation')}
          error={errors.confirmation} required minLength={12} maxLength={128} autoComplete="new-password" />
        <button className="button button--primary self-start" type="submit" disabled={action.blocked}>
          {action.busy ? 'Сохраняем…' : 'Изменить пароль'}
        </button>
      </fieldset>
      <Notice tone="error">{action.error}</Notice>
    </form>
  </details>
}

function Statistics({ language }) {
  const stats = useResource(language, loadStatistics)
  const { progress } = useSession()
  const totals = { lessons: 0, completed: 0, tasks: 0, solved: 0 }
  for (const course of stats.data || []) {
    totals.lessons += course.totalLessons
    totals.tasks += course.publishedTasks
    totals.completed += new Set([...course.completedLessons, ...(progress[course.courseId]?.completedLessons || [])]).size
    totals.solved += new Set([...course.solvedTasks, ...(progress[course.courseId]?.solvedTasks || [])]).size
  }
  return <article className="panel card-padding stack">
    <h3 className="flex items-center gap-2"><LanguageIcon language={language} /> {LANGUAGES[language].name}</h3>
    {stats.loading && !stats.data && <Loading>Загружаем статистику…</Loading>}
    {stats.error && <Notice tone="warning">Статистика временно недоступна. <button type="button" className="text-button" onClick={stats.reload}>Повторить</button></Notice>}
    {stats.data && <dl className="stats">
      <div><dt>Пройдено уроков</dt><dd>{totals.completed} / {totals.lessons}</dd></div>
      <div><dt>Зачтено заданий</dt><dd>{totals.solved} / {totals.tasks}</dd></div>
    </dl>}
  </article>
}
