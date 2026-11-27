import { useState } from 'react'
import { KeyRound, Mail } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { errorMessage, listAll } from '../api'
import { useSession } from '../contexts'
import { LANGUAGES } from '../domain'
import { useAction, useResource } from '../hooks'
import { AvatarEditor, ProfileAvatar } from './AvatarEditor'
import { Field, Heading, LanguageIcon, Loading, Notice, PasswordField, ProblemPage, RequestProblem } from '../ui'

const loadEmail = (api, signal) => api('/api/auth/email', { signal })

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
  const [editingAvatar, setEditingAvatar] = useState(false)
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
        <ProfileForm account={current} onEditAvatar={() => setEditingAvatar(true)} />
        <EmailSettings />
        {current && <SettingsForm account={current} />}
        <PasswordSettings />
        {editingAvatar && <AvatarEditor profile={current?.profile} onClose={() => setEditingAvatar(false)} />}
      </div>
      {identity.roles.includes('student') && <section>
        <div className="section-title"><h2>Статистика обучения</h2></div>
        <div className="stack"><Statistics language="JAVA" /><Statistics language="RUST" /></div>
      </section>}
    </div>
  </>
}

function ProfileForm({ account, onEditAvatar }) {
  const { api, identity, setAccount } = useSession()
  const [displayName, setDisplayName] = useState(account?.profile?.displayName || identity.username || '')
  const [bio, setBio] = useState(account?.profile?.bio || '')
  const [saved, setSaved] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const action = useAction()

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
    <div className="profile-header">
      <button type="button" className="avatar" onClick={onEditAvatar} aria-label="Изменить аватар" title="Изменить аватар">
        <ProfileAvatar profile={account?.profile} />
      </button>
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

function EmailSettings() {
  const { api } = useSession()
  const resource = useResource('email', loadEmail)
  const [savedEmail, setSavedEmail] = useState(null)
  const [newEmail, setNewEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [validation, setValidation] = useState(null)
  const action = useAction()
  const email = savedEmail ?? resource.data?.email

  function submit(event) {
    event.preventDefault()
    const address = newEmail.trim()
    setValidation(null)
    action.clear()
    if (!/^[^\s@]+@[^\s@]+$/.test(address) || !currentPassword.trim()) {
      setValidation('Укажите новый email и текущий пароль.')
      return
    }
    action.run(async () => {
      const result = await api('/api/auth/email', { method: 'PUT', body: { email: address, currentPassword } })
      setSavedEmail(result.email)
      setNewEmail('')
      setCurrentPassword('')
    }, error => {
      if (error.status === 422) return 'Неверный текущий пароль.'
      if (error.status === 409) return 'Этот адрес уже используется другим аккаунтом.'
      return errorMessage(error)
    })
  }

  return <section className="panel card-padding stack">
    <h2 className="flex items-center gap-2"><Mail size={19} /> Электронная почта</h2>
    {email === undefined ? <RequestProblem resource={resource} /> : <>
      <Field label="Текущий email" type="email" value={email} readOnly />
      <form className="stack" noValidate onSubmit={submit}>
        <Field label="Новый email" type="email" value={newEmail} autoComplete="email" maxLength={254} required
          onChange={event => { setNewEmail(event.target.value); setValidation(null); action.clear() }} />
        <PasswordField label="Текущий пароль" value={currentPassword} autoComplete="current-password"
          maxLength={1024} required onChange={event => {
            setCurrentPassword(event.target.value); setValidation(null); action.clear()
          }} />
        <button type="submit" className="button button--primary self-start" disabled={action.blocked}>
          {action.busy ? 'Сохраняем…' : 'Изменить email'}
        </button>
        <Notice tone="error">{validation || action.error}</Notice>
        {savedEmail && !newEmail && <Notice tone="success">Электронная почта изменена.</Notice>}
      </form>
    </>}
  </section>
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
