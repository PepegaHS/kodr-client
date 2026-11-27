import { useState } from 'react'
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { listAll } from '../api'
import { useSession } from '../contexts'
import { byPosition, courseUrl, isUuid, LANGUAGES, TASK_TYPES } from '../domain'
import { useAction, useResource } from '../hooks'
import { Empty, Field, Heading, Notice, ProblemPage, RequestProblem } from '../ui'

const coursesPath = '/api/courses'
const tasksPath = '/api/tasks'
const teacherCourse = id => `/teacher/courses/${id}`
const teacherTask = (course, task) => `${teacherCourse(course)}/tasks/${task}`
const loadCourses = (api, signal) => listAll(api, coursesPath, 100, signal)
const loadCourse = (api, signal, id) => api(`${coursesPath}/${id}`, { signal })
const loadTasks = (api, signal, id) => listAll(api, `${tasksPath}?courseId=${id}`, 100, signal)
const loadTask = (api, signal, id) => api(`${tasksPath}/${id}`, { signal })
const loadTests = (api, signal, id) => api(`${tasksPath}/${id}/tests`, { signal })
const loadKey = (api, signal, id) => api(`${tasksPath}/${id}/answer-key`, { signal })

const courseFields = [
  { id: 'title', label: 'Название', maxLength: 150, required: true },
  { id: 'language', label: 'Язык курса', options: { JAVA: 'Java', RUST: 'Rust' }, required: true },
  { id: 'description', label: 'Описание', as: 'textarea', rows: 3, maxLength: 10000 },
]
const moduleFields = [
  { id: 'title', label: 'Название модуля', maxLength: 150, required: true },
  { id: 'position', label: 'Позиция модуля', type: 'number', min: 0, max: 2147483647, required: true },
]
const lessonFields = [
  { id: 'title', label: 'Название урока', maxLength: 150, required: true },
  { id: 'position', label: 'Позиция урока', type: 'number', min: 0, max: 2147483647, required: true },
  { id: 'content', label: 'Материал урока (Markdown)', as: 'textarea', rows: 9, maxLength: 200000, required: true },
]

function PublicationBadge({ published }) {
  return <span className={`badge ${published ? 'badge--success' : ''}`}>{published ? 'Опубликован' : 'Черновик'}</span>
}

function PublicationButton({ item, path, onChange, description, disabled }) {
  const { api } = useSession()
  const action = useAction()
  const published = item.published
  const next = !published

  function publish() {
    const question = next ? `Опубликовать «${item.title}»? Ученикам станет доступна сохранённая версия. ${description || ''}`
      : `Вернуть «${item.title}» в черновики? Материал станет недоступен ученикам.`
    if (!window.confirm(question)) return
    action.run(async () => {
      const result = await api(`${path}/publication`, { method: 'PUT', body: { published: next } })
      onChange(result)
    })
  }

  return <div className="actions">
    <PublicationBadge published={published} />
    <button type="button" className={`button ${next ? 'button--primary' : 'button--secondary'}`} disabled={disabled || action.blocked}
      onClick={publish}>{action.busy ? 'Сохраняем…' : next ? 'Опубликовать' : 'Вернуть в черновики'}</button>
    <Notice tone="error">{action.error}</Notice>
  </div>
}

function ContentForm({ initial, fields, path, method, submitText, onSaved }) {
  const { api } = useSession()
  const action = useAction()
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(field => [field.id, initial[field.id] ?? ''])))
  const [errors, setErrors] = useState({})
  const [saved, setSaved] = useState(false)

  function submit(event) {
    event.preventDefault()
    const errors = {}
    const payload = {}
    for (const field of fields) {
      const value = values[field.id]
      if (field.required && !String(value).trim()) errors[field.id] = 'Заполните это поле.'
      if (field.type === 'number') {
        const number = Number(value)
        if (!Number.isInteger(number) || number < field.min || number > field.max) errors[field.id] = 'Введите целое число в допустимом диапазоне.'
        payload[field.id] = number
      } else {
        payload[field.id] = field.id === 'title' ? value.trim() : value
      }
    }
    setErrors(errors)
    if (Object.keys(errors).length) return
    action.run(async () => {
      setSaved(false)
      const result = await api(path, { method, body: payload })
      setValues(Object.fromEntries(fields.map(field => [field.id, result[field.id] ?? payload[field.id]])))
      onSaved(result)
      setSaved(true)
    })
  }

  return <form noValidate onSubmit={submit}><fieldset className="stack" disabled={action.busy}>
    {fields.map(({ id, options, as, ...field }) => <Field key={id} {...field} as={options ? 'select' : as}
      value={values[id]} error={errors[id]} onChange={event => {
        setValues({ ...values, [id]: event.target.value })
        setErrors({ ...errors, [id]: undefined })
        setSaved(false)
      }}>{options && Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</Field>)}
    <button className="button button--primary self-start" type="submit" disabled={action.blocked}>{action.busy ? 'Сохраняем…' : submitText}</button>
    <Notice tone="error">{action.error}</Notice>
    {saved && <Notice tone="success">Изменения сохранены.</Notice>}
  </fieldset></form>
}

export function TeacherPage() {
  const { identity } = useSession()
  const navigate = useNavigate()
  const resource = useResource('teacher', loadCourses)
  const courses = resource.data?.filter(course => course.owner === identity.subject)
  const [creating, setCreating] = useState(false)

  return <>
    <Heading eyebrow="Рабочая область" title="Кабинет преподавателя" description="Ваши курсы, уроки и задания.">
      <button className="button button--primary" type="button" onClick={() => setCreating(!creating)} aria-expanded={creating}><Plus size={18} /> Новый курс</button>
    </Heading>
    {creating && <section className="panel card-padding stack mb-6"><h2>Черновик курса</h2>
      <ContentForm initial={{ language: 'JAVA' }} fields={courseFields} path={coursesPath} method="POST" submitText="Создать курс"
        onSaved={course => navigate(teacherCourse(course.id))} />
    </section>}
    <RequestProblem resource={resource} />
    {courses && (courses.length ? <div className="catalog-grid">{courses.map(course => <article className="panel course-card" key={course.id}>
      <div className="actions"><PublicationBadge published={course.published} /><span className="badge">{LANGUAGES[course.language]?.name}</span></div>
      <div><h3><Link to={teacherCourse(course.id)}>{course.title}</Link></h3><p className="course-description">{course.description}</p></div>
      <Link className="button button--secondary course-link" to={teacherCourse(course.id)}>Управлять курсом <ArrowRight size={16} /></Link>
    </article>)}</div> : <Empty title="У вас пока нет курсов">Создайте черновик, чтобы добавить материалы.</Empty>)}
  </>
}

export function TeacherCoursePage() {
  const courseId = useParams().courseId.toLowerCase()
  const { identity } = useSession()
  const resource = useResource(isUuid(courseId) ? courseId : null, loadCourse)
  if (!isUuid(courseId)) return <ProblemPage code={404} />
  if (!resource.data) return <RequestProblem resource={resource} />
  if (resource.data.owner !== identity.subject) return <ProblemPage code={403} />
  return <CourseEditor key={courseId} initial={resource.data} />
}

function CourseEditor({ initial }) {
  const [course, setCourse] = useState(initial)
  const [adding, setAdding] = useState(false)
  const tasks = useResource(course.id, loadTasks)
  const path = `${coursesPath}/${course.id}`
  const modules = [...course.modules].sort(byPosition)

  function saveModule(module) {
    setCourse(current => ({
      ...current,
      modules: current.modules.some(item => item.id === module.id)
        ? current.modules.map(item => item.id === module.id ? { ...module, lessons: item.lessons } : item)
        : [...current.modules, module],
    }))
  }

  function saveLesson(moduleId, lesson) {
    setCourse(current => ({
      ...current,
      modules: current.modules.map(module => {
        if (module.id !== moduleId) return module
        const lessons = module.lessons.some(item => item.id === lesson.id)
          ? module.lessons.map(item => item.id === lesson.id ? lesson : item)
          : [...module.lessons, lesson]
        return { ...module, lessons }
      }),
    }))
  }

  return <>
    <Link className="back-link" to="/teacher"><ArrowLeft size={16} /> Мои курсы</Link>
    <Heading eyebrow="Кабинет преподавателя" title={course.title}>
      <PublicationButton item={course} path={path}
        description={`Модулей: ${modules.length}. Уроков: ${modules.reduce((sum, module) => sum + module.lessons.length, 0)}.`}
        onChange={result => setCourse(current => ({ ...current, published: result.published }))} />
    </Heading>
    <div className="stack">
      <details className="panel card-padding editor-details">
        <summary>Параметры курса</summary>
        <ContentForm initial={course} fields={courseFields} path={path} method="PUT" submitText="Сохранить курс"
          onSaved={({ title, language, description }) => setCourse(current => ({ ...current, title, language, description }))} />
      </details>
      {course.published && <Link className="button button--secondary self-start" to={courseUrl(course.id)}>Открыть опубликованный курс <ArrowRight size={16} /></Link>}
      <div className="section-title"><h2>Модули и уроки</h2><button className="button button--secondary" type="button" onClick={() => setAdding(!adding)} aria-expanded={adding}><Plus size={17} /> Модуль</button></div>
      {adding && <section className="panel card-padding"><ContentForm initial={{ position: nextPosition(modules) }} fields={moduleFields}
        path={`${path}/modules`} method="POST" submitText="Добавить модуль" onSaved={module => { saveModule(module); setAdding(false) }} /></section>}
      {!modules.length && !adding && <Empty title="Модули пока не добавлены" />}
      {modules.map(module => <ModuleEditor key={module.id} module={module} path={`${path}/modules/${module.id}`}
        onModule={saveModule} onLesson={lesson => saveLesson(module.id, lesson)} />)}
      <div className="section-title"><h2>Задания</h2><Link className="button button--secondary" to={teacherTask(course.id, 'new')}><Plus size={17} /> Задание</Link></div>
      <RequestProblem resource={tasks} />
      {tasks.data && (tasks.data.length ? <ul className="panel course-tasks">{tasks.data.map(task => <li key={task.id}>
        <Link className="material-link" to={teacherTask(course.id, task.id)}>
          <span><strong>{task.title}</strong><small>{TASK_TYPES[task.type]}</small></span><PublicationBadge published={task.published} />
        </Link>
      </li>)}</ul> : <Empty title="Задания пока не добавлены" />)}
    </div>
  </>
}

function nextPosition(items) {
  return items.length ? Math.min(2147483647, Math.max(...items.map(item => item.position)) + 1) : 0
}

function ModuleEditor({ module, path, onModule, onLesson }) {
  const [adding, setAdding] = useState(false)
  const lessons = [...module.lessons].sort(byPosition)
  return <details className="panel card-padding editor-details">
    <summary>{module.title}</summary>
    <div className="stack">
      <ContentForm initial={module} fields={moduleFields} path={path} method="PUT" submitText="Сохранить модуль"
        onSaved={onModule} />
      <div className="section-title"><h3>Уроки</h3><button className="button button--secondary" type="button" onClick={() => setAdding(!adding)} aria-expanded={adding}><Plus size={17} /> Урок</button></div>
      {adding && <div className="nested-form"><ContentForm initial={{ position: nextPosition(lessons) }} fields={lessonFields} path={`${path}/lessons`}
        method="POST" submitText="Добавить урок" onSaved={result => { onLesson(result); setAdding(false) }} /></div>}
      {lessons.map(lesson => <details className="nested-form editor-details" key={lesson.id}>
        <summary>{lesson.title}</summary>
        <ContentForm initial={lesson} fields={lessonFields} path={`${path}/lessons/${lesson.id}`} method="PUT"
          submitText="Сохранить урок" onSaved={onLesson} />
      </details>)}
    </div>
  </details>
}

export function TeacherTaskPage() {
  const params = useParams()
  const courseId = params.courseId.toLowerCase()
  const taskId = params.taskId.toLowerCase()
  const { identity } = useSession()
  const isNew = taskId === 'new'
  const valid = isUuid(courseId) && (isNew || isUuid(taskId))
  const course = useResource(valid ? courseId : null, loadCourse)
  const ownedCourse = course.data?.owner === identity.subject
  const task = useResource(valid && !isNew && ownedCourse ? taskId : null, loadTask)
  const belongs = task.data?.courseId === courseId
  const tests = useResource(belongs && task.data?.type === 'PRACTICAL' ? taskId : null, loadTests)
  const answer = useResource(belongs && task.data?.type === 'QUIZ' ? taskId : null, loadKey)
  if (!valid) return <ProblemPage code={404} />
  if (!course.data) return <RequestProblem resource={course} />
  if (!ownedCourse) return <ProblemPage code={403} />
  if (!isNew && !task.data) return <RequestProblem resource={task} />
  if (!isNew && (!belongs || task.data.id !== taskId)) return <ProblemPage code={404} />
  if (task.data?.type === 'PRACTICAL' && !tests.data) return <RequestProblem resource={tests} />
  if (task.data?.type === 'QUIZ' && !answer.data) return <RequestProblem resource={answer} />

  return <TaskEditor key={taskId} course={course.data} task={task.data} tests={tests.data} correct={answer.data?.correctOptionIds} />
}

const startingTest = () => ({ key: crypto.randomUUID(), stdin: '', expectedOutput: '' })
const startingOption = () => ({ id: crypto.randomUUID(), text: '', correct: false })

function TaskEditor({ course, task, tests, correct }) {
  const { api } = useSession()
  const navigate = useNavigate()
  const action = useAction()
  const [published, setPublished] = useState(Boolean(task?.published))
  const [type, setType] = useState(task?.type || 'PRACTICAL')
  const [title, setTitle] = useState(task?.title || '')
  const [description, setDescription] = useState(task?.description || '')
  const [templates, setTemplates] = useState(task?.templates || { [course.language]: '' })
  const [checks, setChecks] = useState(() => tests?.map(test => ({ ...test, key: crypto.randomUUID() })) || [startingTest()])
  const [cpu, setCpu] = useState(task?.cpuSeconds ?? 2)
  const [memory, setMemory] = useState(task?.memoryKb ?? 128000)
  const [options, setOptions] = useState(() => task?.options?.map(option => ({ ...option, correct: correct?.includes(option.id) }))
    || [startingOption(), startingOption()])
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [errors, setErrors] = useState({})
  const path = task ? `${tasksPath}/${task.id}` : tasksPath
  const quiz = type === 'QUIZ'

  function change() {
    setDirty(true)
    setSaved(false)
  }

  function submit(event) {
    event.preventDefault()
    const errors = {}
    if (!title.trim()) errors.title = 'Введите название задания.'
    if (!description.trim()) errors.description = 'Введите условие.'
    const data = { title: title.trim(), description, type }
    if (quiz) {
      if (options.length < 2 || options.some(option => !option.text.trim())) errors.options = 'Заполните текст хотя бы двух вариантов.'
      if (!options.some(option => option.correct)) errors.correct = 'Отметьте хотя бы один правильный вариант.'
      data.options = options.map(({ id, text }) => ({ id, text }))
      data.correctOptionIds = options.filter(option => option.correct).map(option => option.id)
    } else {
      if (!Object.keys(templates).length) errors.templates = 'Добавьте шаблон хотя бы для одного языка.'
      if (!checks.length) errors.tests = 'Добавьте хотя бы одну скрытую проверку.'
      if (!cpu || Number(cpu) < 0.1 || Number(cpu) > 5) errors.cpu = 'Укажите от 0,1 до 5 секунд.'
      if (!memory || !Number.isInteger(Number(memory)) || Number(memory) < 32000 || Number(memory) > 256000) errors.memory = 'Укажите целое число от 32 000 до 256 000 КБ.'
      data.templates = templates
      data.tests = checks.map(({ stdin, expectedOutput }) => ({ stdin, expectedOutput }))
      data.cpuSeconds = Number(cpu)
      data.memoryKb = Number(memory)
    }
    setErrors(errors)
    if (Object.keys(errors).length) return
    if (published && !window.confirm(`Сохранить новую версию «${title.trim()}»? Изменения сразу станут доступны ученикам.`)) return
    action.run(async () => {
      const result = await api(path, task
        ? { method: 'PUT', body: data }
        : { method: 'POST', body: { courseId: course.id, data } })
      if (!task) navigate(teacherTask(course.id, result.id), { replace: true })
      setDirty(false)
      setSaved(true)
    })
  }

  return <>
    <Link className="back-link" to={teacherCourse(course.id)}><ArrowLeft size={16} /> {course.title}</Link>
    <Heading eyebrow="Задания курса" title={task ? 'Редактирование задания' : 'Новое задание'}>
      {task && <PublicationButton item={{ ...task, title, published }} path={path} disabled={dirty || action.busy} onChange={item => setPublished(item.published)}
        description={quiz ? `Вариантов ответа: ${options.length}.` : `Шаблоны: ${Object.keys(templates).map(language => LANGUAGES[language]?.name).join(', ')}.`} />}
    </Heading>
    <form className="panel card-padding task-author" noValidate onSubmit={submit} onChange={change}><fieldset className="stack" disabled={action.busy}>
      <Field label="Тип задания" as="select" value={type} disabled={Boolean(task)} onChange={event => setType(event.target.value)}>
        {Object.entries(TASK_TYPES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </Field>
      <Field label="Название задания" value={title} required maxLength={150} error={errors.title} onChange={event => setTitle(event.target.value)} />
      <Field label="Условие (Markdown)" as="textarea" rows={6} value={description} required maxLength={20000} error={errors.description}
        onChange={event => setDescription(event.target.value)} />
      {quiz ? <fieldset className="stack">
        <legend>Варианты ответа</legend>
        {options.map((option, index) => <div className="nested-form stack" key={option.id}>
          <Field label={`Вариант ${index + 1}`} value={option.text} required maxLength={500} onChange={event => setOptions(options.map(item => item.id === option.id ? { ...item, text: event.target.value } : item))} />
          <label className="check-label"><input type="checkbox" checked={Boolean(option.correct)}
            onChange={event => setOptions(options.map(item => item.id === option.id ? { ...item, correct: event.target.checked } : item))} /> Правильный ответ</label>
          <button className="button button--quiet self-start" type="button" disabled={options.length <= 2}
            onClick={() => { setOptions(options.filter(item => item.id !== option.id)); change() }}>Удалить вариант</button>
        </div>)}
        <button className="button button--secondary self-start" type="button" disabled={options.length >= 10}
          onClick={() => { setOptions([...options, startingOption()]); change() }}><Plus size={16} /> Добавить вариант</button>
        <Notice tone="error">{errors.options || errors.correct}</Notice>
      </fieldset> : <>
        <fieldset className="stack"><legend>Стартовые шаблоны</legend>
          {Object.entries(LANGUAGES).map(([language, { name }]) => {
            const enabled = Object.hasOwn(templates, language)
            return <div className="nested-form stack" key={language}>
              <label className="check-label"><input type="checkbox" checked={enabled} onChange={() => {
                const next = { ...templates }
                if (enabled) delete next[language]
                else next[language] = ''
                setTemplates(next)
              }} /> Шаблон {name}</label>
              {enabled && <Field label={`Стартовый код ${name}`} value={templates[language]} as="textarea" rows={5} className="mono"
                spellCheck={false} maxLength={20000} onChange={event => setTemplates({ ...templates, [language]: event.target.value })} />}
            </div>
          })}
          <Notice tone="error">{errors.templates}</Notice>
        </fieldset>
        <div className="form-split">
          <Field label="Лимит времени (с)" type="number" step="any" value={cpu} error={errors.cpu} onChange={event => setCpu(event.target.value)} />
          <Field label="Лимит памяти (КБ)" type="number" value={memory} error={errors.memory} onChange={event => setMemory(event.target.value)} />
        </div>
        <fieldset className="stack"><legend>Скрытые проверки</legend>
          {checks.map((test, index) => <div className="nested-form stack" key={test.key}>
            <strong>Проверка {index + 1}</strong>
            <Field label="Входные данные" as="textarea" rows={2} value={test.stdin} maxLength={8192} className="mono"
              onChange={event => setChecks(checks.map(item => item.key === test.key ? { ...item, stdin: event.target.value } : item))} />
            <Field label="Ожидаемый вывод" as="textarea" rows={2} value={test.expectedOutput} maxLength={8192} className="mono"
              onChange={event => setChecks(checks.map(item => item.key === test.key ? { ...item, expectedOutput: event.target.value } : item))} />
            <button className="button button--quiet self-start" type="button" disabled={checks.length <= 1}
              onClick={() => { setChecks(checks.filter(item => item.key !== test.key)); change() }}>Удалить проверку</button>
          </div>)}
          <button className="button button--secondary self-start" type="button" disabled={checks.length >= 10}
            onClick={() => { setChecks([...checks, startingTest()]); change() }}><Plus size={16} /> Добавить проверку</button>
          <Notice tone="error">{errors.tests}</Notice>
        </fieldset>
      </>}
      <button className="button button--primary self-start" type="submit" disabled={action.blocked}>{action.busy ? 'Сохраняем…' : task ? 'Сохранить задание' : 'Создать черновик'}</button>
      <Notice tone="error">{action.error}</Notice>{saved && <Notice tone="success">Задание сохранено.</Notice>}
    </fieldset></form>
  </>
}

