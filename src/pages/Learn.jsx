import { useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, ClipboardCheck, Flag, Layers3 } from 'lucide-react'
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom'
import { listAll } from '../api'
import javaCourseLogo from '../assets/java-course-logo.png'
import javaWordmark from '../assets/java-wordmark.png'
import rustCourseLogo from '../assets/rust-course-logo.png'
import { usePreferences, useSession } from '../contexts'
import { byPosition, courseDescription, courseUrl, isUuid, LANGUAGES, lessonText, lessonUrl, TASK_TYPES, taskUrl } from '../domain'
import { Material } from '../Material'
import { useAction, useResource } from '../hooks'
import { Empty, Failure, Field, Heading, LanguageIcon, Loading, Notice, ProblemPage, RequestProblem } from '../ui'

const loadCatalog = (api, signal, language) => listAll(api, `/api/courses?language=${language}`, 100, signal)
const loadCourse = (api, signal, id) => api(`/api/courses/${id}`, { signal })
const loadTasks = (api, signal, id) => listAll(api, `/api/tasks?courseId=${id}`, 100, signal)
const loadProgress = (api, signal, id) => api(`/api/progress/courses/${id}`, { signal })

export function Catalog() {
  const { language } = usePreferences()
  const catalog = useResource(language, loadCatalog)
  const courses = catalog.data?.filter(course => course.published) || []

  return <>
    <Heading eyebrow="Обучение" title="Каталог курсов" description="Выберите курс и переходите от теории к практике." />
    <section className={`catalog-banner lang-${language.toLowerCase()}`} aria-label={`Курсы по ${LANGUAGES[language].name}`}>
      <h2 className="catalog-language">
        {language === 'JAVA'
          ? <>
            <svg className="absolute" width="0" height="0" aria-hidden="true">
              <filter id="java-dark-wordmark" colorInterpolationFilters="sRGB">
                <feColorMatrix type="matrix" values="
                  0 0 -1.016807 0 1.016807
                  0 0 -0.117647 0 0.576471
                  0 0  0.529412 0 0.031373
                  0 0  0        1 0" />
              </filter>
            </svg>
            <img className="java-wordmark" src={javaWordmark} alt="Java" width={424} height={224} />
          </>
          : <><LanguageIcon language="RUST" size={104} /><span>Rust</span></>}
      </h2>
    </section>
    <div className="section-title"><h2>Доступные курсы</h2>{catalog.data && <span className="count">{courses.length}</span>}</div>
    <RequestProblem resource={catalog} />
    {catalog.data && (courses.length
      ? <div className="catalog-grid">{courses.map(course => <CourseCard key={course.id} course={course} />)}</div>
      : <Empty title="Пока нет опубликованных курсов" />)}
  </>
}

function CourseCard({ course }) {
  const { identity, progress } = useSession()
  const student = identity.roles.includes('student')
  const resource = useResource(student ? course.id : null, loadProgress)
  const data = resource.data
  const done = new Set([...(data?.completedLessons || []), ...(progress[course.id]?.completedLessons || [])]).size
  const solved = new Set([...(data?.solvedTasks || []), ...(progress[course.id]?.solvedTasks || [])]).size

  return <article className="course-card panel">
    <div className={`course-icon lang-${course.language.toLowerCase()}`}>
      <img src={course.language === 'RUST' ? rustCourseLogo : javaCourseLogo} width={45} height={45} alt="" />
    </div>
    <div><h3><Link to={courseUrl(course.id)}>{course.title}</Link></h3><p className="course-description">{courseDescription(course)}</p></div>
    {student && (data ? <div className="course-progress">
      <div><span>Уроки</span><span>{done} / {data.totalLessons}</span></div>
      <progress aria-label="Пройденные уроки" value={done} max={data.totalLessons || 1} />
      <div><span>Задания</span><span>{solved} / {data.publishedTasks}</span></div>
      <progress aria-label="Зачтённые задания" value={solved} max={data.publishedTasks || 1} />
    </div> : resource.error
      ? <div className="progress-unavailable"><small className="muted">Прогресс временно недоступен</small><button className="text-button" type="button" onClick={resource.reload}>Повторить</button></div>
      : <small className="muted" role="status">Загрузка прогресса…</small>)}
    <Link className="button button--secondary course-link" to={courseUrl(course.id)}>Открыть курс <ArrowRight size={16} /></Link>
  </article>
}

export function Study() {
  const { courseId } = useParams()
  const { identity, progress } = useSession()
  const key = isUuid(courseId) ? courseId.toLowerCase() : null
  const course = useResource(key, loadCourse)
  const tasks = useResource(course.data?.published ? key : null, loadTasks)
  const student = identity.roles.includes('student')
  const progressResource = useResource(student && course.data?.published ? key : null, loadProgress)

  if (!key) return <ProblemPage code={404} />
  if (!course.data) return <RequestProblem resource={course} />
  if (!course.data.published || course.data.id !== key) return <ProblemPage code={404} />

  const modules = [...course.data.modules].sort(byPosition)
    .map(module => ({ ...module, lessons: [...module.lessons].sort(byPosition) }))
  const lessons = modules.flatMap(module => module.lessons.map(lesson => ({ ...lesson, module: module.title })))
  const completed = new Set([...(progressResource.data?.completedLessons || []), ...(progress[key]?.completedLessons || [])])
  const solved = new Set([...(progressResource.data?.solvedTasks || []), ...(progress[key]?.solvedTasks || [])])
  const context = { course: course.data, modules, lessons, completed, solved, student, tasks, progressResource }

  return <Outlet context={context} />
}

export function CourseOutline() {
  const { course, modules, lessons, completed, solved, student, tasks, progressResource } = useOutletContext()
  const first = student ? progressResource.data && lessons.find(lesson => !completed.has(lesson.id)) : lessons[0]
  const publishedTasks = tasks.data?.filter(task => task.published && task.courseId === course.id) || []

  return <>
    <Link className="back-link" to="/learn"><ArrowLeft size={16} /> Каталог курсов</Link>
    <Heading eyebrow={LANGUAGES[course.language].name} title={course.title} description={courseDescription(course)}>
      {first && <Link className="button button--primary" to={lessonUrl(course.id, first.id)}>{student ? 'Продолжить' : 'Открыть первый урок'} <ArrowRight size={17} /></Link>}
    </Heading>
    {student && <ProgressAvailability resource={progressResource} />}
    <div className="course-outline">
      <section>
        <div className="section-title"><h2><Layers3 size={20} /> Модули и уроки</h2><span className="count">{student && progressResource.data ? `${completed.size} / ${lessons.length}` : lessons.length}</span></div>
        {modules.length ? modules.map(module => <div className="panel module" key={module.id}>
          <h3>{module.title}</h3>
          {module.lessons.length
            ? <ul>{module.lessons.map(lesson => <li key={lesson.id}><LessonLink courseId={course.id} lesson={lesson} completed={completed} student={student} /></li>)}</ul>
            : <p className="muted module-empty">Уроки пока не добавлены.</p>}
        </div>) : <Empty title="Модули пока не добавлены" />}
      </section>
      <section>
        <div className="section-title"><h2><ClipboardCheck size={20} /> Задания</h2></div>
        {tasks.loading && !tasks.data && <Loading>Загружаем задания…</Loading>}
        {tasks.error && <Failure error={tasks.error} retry={tasks.reload} />}
        {tasks.data && (publishedTasks.length ? <ul className="panel course-tasks">
          {publishedTasks.map(task => <li key={task.id}><Link className="material-link" to={taskUrl(course.id, task.id)}>
            <span><strong>{task.title}</strong><small>{TASK_TYPES[task.type]}{student && (solved.has(task.id) ? ' · Зачтено' : progressResource.data ? ' · Не зачтено' : '')}</small></span>
            {solved.has(task.id) ? <Check size={17} className="success-text" /> : <ChevronRight size={17} />}
          </Link></li>)}
        </ul> : <Empty title="Опубликованных заданий пока нет" />)}
      </section>
    </div>
  </>
}

function LessonLink({ courseId, lesson, completed, student, compact }) {
  const done = completed.has(lesson.id)
  return <NavLink end className="material-link" to={lessonUrl(courseId, lesson.id)}>
    {done ? <Check size={16} className="success-text" /> : <BookOpen size={16} />}
    <span>{lesson.title}{student && !compact && <small>{done ? 'Пройден' : 'Не пройден'}</small>}
      {student && compact && <span className="sr-only">{done ? ' — пройден' : ' — не пройден'}</span>}</span>
    {!compact && <ChevronRight size={16} />}
  </NavLink>
}

function ProgressAvailability({ resource }) {
  if (resource.loading && !resource.data) return <Loading>Загружаем прогресс…</Loading>
  if (!resource.error) return null
  return <Notice tone="warning">Прогресс временно недоступен. <button className="text-button" type="button" onClick={resource.reload}>Повторить</button></Notice>
}

export function CourseTrail({ course, children }) {
  return <nav aria-label="Путь к материалу" className="breadcrumbs">
    <Link to="/learn">Каталог</Link><ChevronRight size={15} /><Link to={courseUrl(course.id)}>{course.title}</Link>
    {children && <><ChevronRight size={15} /><span>{children}</span></>}
  </nav>
}

export function Lesson() {
  const { lessonId } = useParams()
  return <LessonContent key={lessonId} lessonId={lessonId.toLowerCase()} />
}

function LessonContent({ lessonId }) {
  const { course, lessons, modules, completed, student, progressResource } = useOutletContext()
  const { api, markProgress } = useSession()
  const action = useAction()
  const index = lessons.findIndex(lesson => lesson.id === lessonId)
  if (index === -1) return <ProblemPage code={404} />
  const lesson = lessons[index]
  const done = completed.has(lesson.id)

  function complete() {
    action.run(async () => {
      await api(`/api/progress/courses/${course.id}/lessons/${lesson.id}`, { method: 'PUT' })
      markProgress(course.id, 'completedLessons', lesson.id)
      progressResource.reload()
    })
  }

  return <>
    <CourseTrail course={course}>{lesson.module}</CourseTrail>
    <Heading title={lesson.title}>{student && <span className={`badge ${done ? 'badge--success' : ''}`}>{done ? 'Пройден' : progressResource.data ? 'Не пройден' : 'Статус уточняется'}</span>}</Heading>
    <div className="lesson-layout">
      <div>
        <article className="panel reading"><Material>{lessonText(course, lesson)}</Material></article>
        <div className="lesson-actions">
          {student && <button type="button" className="button button--primary" disabled={action.blocked || done} onClick={complete}><Check size={17} />{done ? 'Урок пройден' : action.busy ? 'Сохраняем…' : 'Отметить пройденным'}</button>}
          <MaterialReport key={lesson.id} title={lesson.title} />
        </div>
        <Notice tone="error">{action.error}</Notice>
        <nav className="lesson-pagination" aria-label="Соседние уроки">
          {index > 0 && <Link className="button button--secondary" to={lessonUrl(course.id, lessons[index - 1].id)}><ArrowLeft size={16} /> Предыдущий урок</Link>}
          {index < lessons.length - 1 && <Link className="button button--secondary" to={lessonUrl(course.id, lessons[index + 1].id)}>Следующий урок <ArrowRight size={16} /></Link>}
        </nav>
      </div>
      <aside className="panel lesson-outline" aria-label="План курса">
        <h2>План курса</h2>
        {modules.map(module => <details key={module.id} open={module.lessons.some(lesson => lesson.id === lessonId) || undefined}>
          <summary>{module.title}</summary>
          <ul>{module.lessons.map(item => <li key={item.id}><LessonLink courseId={course.id} lesson={item} completed={completed} student={student} compact /></li>)}</ul>
        </details>)}
      </aside>
    </div>
  </>
}

export function MaterialReport({ title }) {
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState('')
  return <div className="report">
    <button type="button" className="button button--quiet" onClick={() => setOpen(!open)} aria-expanded={open}><Flag size={16} /> Сообщить об ошибке</button>
    {open && <section className="panel report-form" aria-label="Сообщение об ошибке">
      <strong>{title}</strong>
      <Field label="Описание проблемы" as="textarea" rows={3} required value={description} onChange={event => setDescription(event.target.value)} />
      <Notice>Отправка сообщений станет доступна после подключения серверного API.</Notice>
      <button className="button button--primary" type="button" disabled>Отправить</button>
    </section>}
  </div>
}
