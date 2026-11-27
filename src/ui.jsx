import { useId, useState } from 'react'
import { AlertCircle, ArrowLeft, Check, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { errorMessage } from './api'
import javaMark from './assets/java-mark.png'
import rustMark from './assets/rust-mark.svg'

export function LanguageIcon({ language, size = 19 }) {
  const rust = language === 'RUST'
  return <img className={rust ? 'language-icon language-icon--rust' : 'language-icon'}
    src={rust ? rustMark : javaMark} width={size} height={size} alt="" />
}

export function Heading({ title, description, children, eyebrow }) {
  return <header className="page-heading">
    <div>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {children}
  </header>
}

export function Notice({ children, tone = 'info' }) {
  if (!children) return null
  const Icon = tone === 'success' ? Check : AlertCircle
  return <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
    <Icon size={18} aria-hidden="true" />
    <div>{children}</div>
  </div>
}

export function Loading({ children = 'Загрузка…' }) {
  return <div className="loading" role="status"><LoaderCircle size={18} className="motion-safe:animate-spin" aria-hidden="true" />{children}</div>
}

export function Failure({ error, retry }) {
  return <Notice tone="error">
    <p>{errorMessage(error)}</p>
    {retry && <button type="button" className="button button--secondary mt-3" onClick={retry}>Повторить загрузку</button>}
  </Notice>
}

export function Empty({ title, children }) {
  return <div className="empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>
}

export function Field({ label, error, hint, as: Element = 'input', ...props }) {
  const id = useId()
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <Element {...props} id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-help` : undefined} />
    {(error || hint) && <small id={`${id}-help`} className={error ? 'field-error' : 'muted'}>{error || hint}</small>}
  </div>
}

export function PasswordField({ label, error, ...props }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="password-field">
      <input {...props} id={id} type={shown ? 'text' : 'password'} aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined} />
      <button type="button" className="icon-button" aria-label={shown ? `Скрыть: ${label}` : `Показать: ${label}`}
        aria-pressed={shown} onClick={() => setShown(!shown)}>
        {shown ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
    {error && <small id={`${id}-error`} className="field-error">{error}</small>}
  </div>
}

export function ProblemPage({ code }) {
  return <div className="problem panel">
    <div className="problem-code" aria-hidden="true">{code}</div>
    <h1>{code === 403 ? 'Доступ ограничен' : 'Страница не найдена'}</h1>
    <p>{code === 403 ? 'У вашей учётной записи нет доступа к этому разделу.' : 'Проверьте адрес или вернитесь к каталогу.'}</p>
    <Link className="button button--primary" to="/learn"><ArrowLeft size={17} /> К обучению</Link>
  </div>
}

export function RequestProblem({ resource }) {
  if (resource.loading && resource.data === undefined) return <Loading />
  if (!resource.error) return null
  if (resource.error.status === 403) return <ProblemPage code={403} />
  if (resource.error.status === 404) return <ProblemPage code={404} />
  return <Failure error={resource.error} retry={resource.reload} />
}
