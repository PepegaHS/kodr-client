import { useState } from 'react'
import { ArrowRight, Code2, Terminal } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { request, errorMessage } from '../api'
import { safeReturn } from '../domain'
import { useSession } from '../contexts'
import { useAction } from '../hooks'
import { Brand, ThemeButton } from '../Shell'
import { Field, Notice, PasswordField } from '../ui'

export function AuthPage({ register = false }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { login, signedOut } = useSession()
  const action = useAction()
  const [values, setValues] = useState({ username: '', email: location.state?.email || '', password: '', confirmation: '' })
  const [errors, setErrors] = useState({})
  const sessionState = location.state?.reason ? location.state : signedOut
  const returnTo = safeReturn(location.state?.returnTo || sessionState?.returnTo)
  const change = name => event => {
    setValues({ ...values, [name]: event.target.value })
    setErrors({ ...errors, [name]: undefined })
  }

  function submit(event) {
    event.preventDefault()
    const username = values.username.trim()
    const email = values.email.trim()
    const { password, confirmation } = values
    const next = {}
    if (register && !username) next.username = 'Введите имя пользователя.'
    else if (register && !/^[a-zA-Z0-9_.-]{3,64}$/.test(username)) next.username = 'От 3 до 64 символов. Допустимы латиница, цифры, точка, дефис и подчёркивание.'
    if (!password.trim()) next.password = 'Введите пароль.'
    else if (register && (password.length < 12 || password.length > 128)) next.password = 'Пароль должен содержать от 12 до 128 символов.'
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) next.email = 'Введите корректный email.'
    if (register) {
      if (!confirmation) next.confirmation = 'Подтвердите пароль.'
      else if (confirmation !== password) next.confirmation = 'Пароли не совпадают.'
    }
    setErrors(next)
    action.clear()
    if (Object.keys(next).length) return

    action.run(async () => {
      if (register) {
        await request('/api/auth/register', { method: 'POST', body: { username, email, password } })
        navigate('/login', { replace: true, state: { returnTo, email, registered: true } })
      } else {
        const session = await login(email, password)
        navigate(safeReturn(returnTo, session) || '/learn', { replace: true })
      }
    }, error => {
      if (!register && [400, 401, 403].includes(error.status)) return 'Неверные данные для входа'
      if (register && error.status === 409) return 'Имя пользователя или email уже используются.'
      return errorMessage(error)
    })
  }

  const expired = sessionState?.reason === 'expired'

  return <div className="auth">
    <div className="auth-toolbar"><Brand /><ThemeButton /></div>
    <main className="auth-layout">
      <section className="auth-form-area">
        <div className="auth-form">
          {register && <div className="eyebrow"><Terminal size={15} aria-hidden="true" /> Платформа обучения</div>}
          <h1 className={register ? undefined : 'auth-login-title'}>{register ? 'Создать аккаунт' : 'Войти в Kodr'}</h1>
          {register && <p className="muted auth-description">Зарегистрируйтесь, чтобы начать изучать Java и Rust.</p>}
          {expired && <Notice tone="warning">Сеанс истёк. Войдите снова.{sessionState.lostDraft && ' Несохранённое решение было удалено при завершении сеанса.'}</Notice>}
          {!register && sessionState?.reason === 'passwordChanged' &&
            <Notice tone="success">Пароль изменён. Войдите с новым паролем.</Notice>}
          {location.state?.registered && <Notice tone="success">Аккаунт создан. Теперь можно войти.</Notice>}
          <form noValidate onSubmit={submit} className="stack">
            {register && <Field label="Имя пользователя" value={values.username} onChange={change('username')} autoComplete="username" maxLength={64} required error={errors.username} />}
            <Field label="Email" type="email" value={values.email} onChange={change('email')} autoComplete={register ? 'email' : 'username'} maxLength={254} required error={errors.email} />
            <PasswordField label="Пароль" value={values.password} onChange={change('password')} autoComplete={register ? 'new-password' : 'current-password'}
              maxLength={register ? 128 : 1024} required error={errors.password} />
            {register && <PasswordField label="Подтверждение пароля" value={values.confirmation} onChange={change('confirmation')}
              autoComplete="new-password" maxLength={128} required error={errors.confirmation} />}
            <Notice tone="error">{action.error}</Notice>
            <button type="submit" className="button button--primary auth-submit" disabled={action.blocked}>
              {action.busy ? 'Отправляем…' : register ? 'Зарегистрироваться' : 'Войти'} <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
          <p className="auth-switch">{register ? 'Уже есть аккаунт?' : 'Первый раз в Kodr?'} <Link to={register ? '/login' : '/register'} state={{ returnTo }}>{register ? 'Войти' : 'Зарегистрироваться'}</Link></p>
        </div>
      </section>
      <aside className="auth-visual" aria-label="Пример кода на Rust">
        <div className="terminal-art">
          <div className="terminal-bar"><span /><span /><span /><span className="terminal-file">main.rs</span><Code2 size={17} /></div>
          <div className="art-code"><span className="line-no">1</span> <span className="syntax-purple">fn</span> <span className="syntax-blue">main</span>() {'{'}<br />
            <span className="line-no">2</span> {'    '}<span className="syntax-green">println!</span>(<span className="syntax-gold">"Привет, Kodr!"</span>);<br />
            <span className="line-no">3</span> {'}'}
          </div>
          <div className="art-output"><span>›</span> Привет, Kodr!</div>
        </div>
      </aside>
    </main>
  </div>
}
