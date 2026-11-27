import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, BookOpen, Check, ChevronDown, Code2, GraduationCap, History, LogOut, Menu, Moon,
  ShieldCheck, Sun, UserRound, X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { usePreferences, useSession } from './contexts'
import { LANGUAGES, profileUrl } from './domain'
import { useAction } from './hooks'
import { LanguageIcon, Notice } from './ui'

export function Brand() {
  return <Link to="/" className="brand" aria-label="Kodr, главная"><span className="brand-icon"><Code2 size={21} /></span><span>Kodr<span className="brand-dot">.</span></span></Link>
}

export function ThemeButton() {
  const { theme, toggleTheme } = usePreferences()
  const label = theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'
  return <button type="button" className="icon-button outline-button" onClick={toggleTheme} aria-label={label} title={label}>
    {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
  </button>
}

function LanguageMenu() {
  const { language, selectLanguage } = usePreferences()
  const { hasDraft } = useSession()
  const [open, setOpen] = useState(false)
  const wrapper = useRef(null)
  const trigger = useRef(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const languages = Object.keys(LANGUAGES)

  useEffect(() => {
    if (!open) return undefined
    const outside = event => {
      if (!wrapper.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useEffect(() => {
    if (open) wrapper.current?.querySelector('[aria-checked="true"]')?.focus()
  }, [open])

  function choose(next) {
    if (next !== language) {
      if (hasDraft() && !window.confirm('Есть несохранённое решение. Переключить язык обучения?')) return
      selectLanguage(next)
      if (pathname.startsWith('/learn/courses/')) navigate('/learn')
    }
    setOpen(false)
    trigger.current?.focus()
  }

  function keyboard(event) {
    if (!open && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault()
      setOpen(true)
    } else if (open && event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      trigger.current?.focus()
    } else if (open && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      const items = Array.from(wrapper.current.querySelectorAll('[role="menuitemradio"]'))
      const active = items.indexOf(document.activeElement)
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
        : (active + items.length + (event.key === 'ArrowDown' ? 1 : -1)) % items.length
      items[index]?.focus()
    }
  }

  return <div className="language-menu" ref={wrapper} onKeyDown={keyboard}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <button ref={trigger} type="button" className={`button button--secondary language-trigger lang-${language.toLowerCase()}`}
      onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? 'language-menu' : undefined}
      aria-label={`Язык обучения: ${LANGUAGES[language].name}`}>
      <LanguageIcon language={language} /><span>{LANGUAGES[language].name}</span><ChevronDown size={15} />
    </button>
    {open && <div id="language-menu" className="dropdown" role="menu" aria-label="Язык обучения">
      {languages.map(item => <button key={item} type="button" role="menuitemradio" tabIndex={-1}
        aria-checked={item === language} onClick={() => choose(item)}>
        <LanguageIcon language={item} /><span>{LANGUAGES[item].name}</span>{item === language && <Check size={16} />}
      </button>)}
    </div>}
  </div>
}

function SideLink({ icon: Icon, to, children, end, onClick }) {
  return <NavLink className="side-link" to={to} end={end} onClick={onClick}>
    <Icon size={19} aria-hidden="true" /><span>{children}</span>
  </NavLink>
}

export function Shell() {
  const { identity, account, logout, hasDraft } = useSession()
  const location = useLocation()
  const [drawerRoute, setDrawerRoute] = useState(null)
  const drawer = drawerRoute === location.key
  const hide = () => setDrawerRoute(null)
  const menuButton = useRef(null)
  const closeMenuButton = useRef(null)

  useEffect(() => {
    if (drawer) closeMenuButton.current?.focus()
  }, [drawer])
  const displayName = account?.profile?.displayName || identity.username || 'Профиль'
  const canStudy = identity.roles.includes('student')

  const logoutAction = useAction()

  function signOut() {
    if (hasDraft() && !window.confirm('При выходе черновики решений будут удалены. Выйти?')) return
    logoutAction.run(logout)
  }

  return <div className="workspace" onKeyDown={event => {
    if (drawer && event.key === 'Escape') {
      hide()
      menuButton.current?.focus()
    }
  }}>
    <a className="skip-link" href="#main">К содержанию</a>
    <aside id="workspace-navigation" className={`sidebar ${drawer ? 'sidebar--open' : ''}`}>
      <div className="sidebar-brand"><Brand /><button ref={closeMenuButton} className="icon-button mobile-only" type="button" onClick={() => { hide(); menuButton.current?.focus() }} aria-label="Закрыть навигацию"><X size={20} /></button></div>
      <nav aria-label="Основная навигация">
        <div className="side-caption">Обучение</div>
        <NavLink to="/learn" className={({ isActive }) => `side-link ${isActive && !location.pathname.startsWith('/learn/history') ? 'active' : ''}`}
          aria-current={location.pathname.startsWith('/learn/history') ? false : 'page'} onClick={hide}>
          <BookOpen size={19} aria-hidden="true" /><span>Каталог курсов</span>
        </NavLink>
        {canStudy && <SideLink to="/learn/history" icon={History} onClick={hide}>История решений</SideLink>}
        <div className="side-caption side-caption--spaced">Рабочая область</div>
        <SideLink to={profileUrl(identity.username)} icon={UserRound} onClick={hide}>Мой профиль</SideLink>
        {identity.roles.includes('teacher') && <SideLink to="/teacher" icon={GraduationCap} onClick={hide}>Преподавателю</SideLink>}
        {identity.roles.includes('admin') && <SideLink to="/admin" icon={ShieldCheck} onClick={hide}>Администрирование</SideLink>}
      </nav>
    </aside>
    {drawer && <div className="drawer-overlay" onClick={hide} aria-hidden="true" />}
    <div className="workspace-body">
      <header className="topbar">
        <div className="topbar-user">
          <button ref={menuButton} type="button" className="icon-button mobile-only" onClick={() => setDrawerRoute(drawer ? null : location.key)}
            aria-expanded={drawer} aria-controls="workspace-navigation" aria-label="Открыть навигацию"><Menu size={22} /></button>
          <Link className="account-link" to={profileUrl(identity.username)}><UserRound size={17} aria-hidden="true" /><span>{displayName}</span></Link>
        </div>
        <div className="topbar-actions"><ThemeButton /><LanguageMenu /><button type="button" className="button button--secondary logout" onClick={signOut} disabled={logoutAction.blocked} aria-label="Выйти" title="Выйти"><LogOut size={17} /><span>Выйти</span></button></div>
      </header>
      <main className="workspace-main" id="main" tabIndex={-1}>
        <Notice tone="error">{logoutAction.error}</Notice>
        {account === null && !identity.roles.includes('admin') && !location.pathname.startsWith('/profile') && <div className="onboarding panel">
          <div><strong>Настройте свой профиль</strong><p>Укажите имя, которое будет отображаться в Kodr.</p></div>
          <Link className="button button--secondary" to="/profile">Создать профиль <ArrowRight size={16} /></Link>
        </div>}
        <Outlet />
      </main>
    </div>
  </div>
}
