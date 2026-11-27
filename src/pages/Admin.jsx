import { ClipboardList, ShieldCheck, UsersRound } from 'lucide-react'
import { NavLink, useParams } from 'react-router-dom'
import { isUuid } from '../domain'
import { Heading, Notice, ProblemPage } from '../ui'

export function AdminPage({ audit = false }) {
  const { userId } = useParams()
  if (userId && !isUuid(userId)) return <ProblemPage code={404} />
  return <>
    <Heading eyebrow="Рабочая область" title="Администрирование">
      <span className="badge"><ShieldCheck size={16} /> Администратор</span>
    </Heading>
    <div className="admin-layout">
      <nav className="panel admin-nav" aria-label="Администрирование">
        <NavLink className={`side-link ${userId ? 'active' : ''}`} to="/admin" end><UsersRound size={18} /> Пользователи</NavLink>
        <NavLink className="side-link" to="/admin/audit"><ClipboardList size={18} /> Журнал действий</NavLink>
      </nav>
      <section className="panel card-padding stack">
        <h2>{userId ? 'Учётная запись' : audit ? 'Журнал действий' : 'Пользователи'}</h2>
        <Notice>{audit ? 'Журнал станет доступен после подключения серверного API аудита.' : 'Управление пользователями станет доступно после подключения серверного API.'}</Notice>
      </section>
    </div>
  </>
}
