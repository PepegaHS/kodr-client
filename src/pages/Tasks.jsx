import { useEffect, useState } from 'react'
import { Code2, History, Play, RotateCcw, Send, Terminal } from 'lucide-react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { errorMessage } from '../api'
import { usePreferences, useSession } from '../contexts'
import {
  attemptPhase, draftKey, isPending, isUuid, LANGUAGES, readDraft, TASK_TYPES, VERDICTS, writeStorage,
} from '../domain'
import { Material } from '../Material'
import { useAction, useResource } from '../hooks'
import { Field, Heading, LanguageIcon, Notice, ProblemPage, RequestProblem } from '../ui'
import { CourseTrail, MaterialReport } from './Learn'

const loadTask = (api, signal, id) => api(`/api/tasks/${id}`, { signal })

export function Task() {
  const { taskId } = useParams()
  return <TaskContent key={taskId} id={taskId.toLowerCase()} />
}

function TaskContent({ id }) {
  const { course, student, solved, progressResource } = useOutletContext()
  const resource = useResource(isUuid(id) ? id : null, loadTask)
  if (!isUuid(id)) return <ProblemPage code={404} />
  if (!resource.data) return <RequestProblem resource={resource} />
  const task = resource.data
  if (task.id !== id || task.courseId !== course.id || !task.published) return <ProblemPage code={404} />

  const done = solved.has(task.id)
  const description = <section className="panel task-description">
    <h2>Условие</h2><Material>{task.description}</Material>
    {task.type === 'PRACTICAL' && <dl className="limits">
      <div><dt>Время</dt><dd>{task.cpuSeconds ?? '—'} с</dd></div>
      <div><dt>Память</dt><dd>{task.memoryKb ?? '—'} КБ</dd></div>
    </dl>}
    <MaterialReport title={task.title} />
  </section>

  return <>
    <CourseTrail course={course}>Задания</CourseTrail>
    <Heading eyebrow={TASK_TYPES[task.type]} title={task.title}>
      {student && <span className={`badge ${done ? 'badge--success' : ''}`}>{done ? 'Зачтено' : progressResource.data ? 'Не зачтено' : 'Статус уточняется'}</span>}
    </Heading>
    <div className="task-layout">
      {description}
      {task.type === 'QUIZ' ? <Quiz task={task} student={student} /> : <Practice task={task} student={student} />}
    </div>
  </>
}

function Quiz({ task, student }) {
  const { api, markProgress } = useSession()
  const [selected, setSelected] = useState([])
  const [result, setResult] = useState(null)
  const action = useAction()

  function choose(id) {
    setResult(null)
    action.clear()
    setSelected(current => {
      if (!task.multipleChoice) return [id]
      return current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    })
  }

  function submit(event) {
    event.preventDefault()
    if (!student || !selected.length) return
    action.run(async () => {
      const attempt = await api('/api/submissions', {
        method: 'POST', body: { taskId: task.id, selectedOptionIds: selected },
      })
      setResult(attempt)
      if (attempt.verdict === 'ACCEPTED') markProgress(task.courseId, 'solvedTasks', task.id)
    })
  }

  return <form className="panel task-editor stack" onSubmit={submit}>
    <fieldset className="quiz" disabled={!student || action.busy || result?.verdict === 'ACCEPTED'}>
      <legend>{task.multipleChoice ? 'Выберите один или несколько вариантов' : 'Выберите один вариант'}</legend>
      {(task.options || []).map(option => <label className="quiz-option" key={option.id}>
        <input type={task.multipleChoice ? 'checkbox' : 'radio'} name="answer" checked={selected.includes(option.id)} onChange={() => choose(option.id)} />
        <span>{option.text}</span>
      </label>)}
    </fieldset>
    {student
      ? <button className="button button--primary self-start" type="submit" disabled={!selected.length || action.blocked || result?.verdict === 'ACCEPTED'}><Send size={16} /> {action.busy ? 'Проверяем…' : 'Отправить ответ'}</button>
      : <Notice>Отправка ответов доступна ученикам.</Notice>}
    <Notice tone="error">{action.error}</Notice>
    {result && <Notice tone={result.verdict === 'ACCEPTED' ? 'success' : 'warning'}>{VERDICTS[result.verdict] || 'Проверка завершена'}</Notice>}
  </form>
}

function Practice({ task, student }) {
  const { language: preferred } = usePreferences()
  const languages = Object.keys(LANGUAGES).filter(language => Object.hasOwn(task.templates || {}, language))
  const [language, setLanguage] = useState(() => languages.includes(preferred) ? preferred : languages[0])
  if (!languages.length) return <Notice tone="error">У задания нет доступных шаблонов.</Notice>
  return <PracticeEditor task={task} student={student} language={language} languages={languages} changeLanguage={setLanguage} />
}

function PracticeEditor({ task, student, language, languages, changeLanguage }) {
  const { api, identity, markProgress } = useSession()
  const [attempt, setAttempt] = useState(null)
  const [pollRevision, setPollRevision] = useState(0)
  const [pollNotice, setPollNotice] = useState(null)
  const attemptId = attempt?.id
  const pending = isPending(attempt)

  useEffect(() => {
    if (!attemptId || !pending) return undefined
    const controller = new AbortController()
    const started = Date.now()
    let timer

    async function check() {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
        const result = await api(`/api/submissions/${attemptId}`, { signal })
        if (controller.signal.aborted) return
        setAttempt(result)
        if (result.verdict === 'ACCEPTED') markProgress(task.courseId, 'solvedTasks', task.id)
        if (!isPending(result)) return
        if (Date.now() - started >= 35_000) {
          setPollNotice('Проверка занимает больше времени. Результат можно обновить здесь или открыть в истории.')
          return
        }
        timer = setTimeout(check, 1800)
      } catch (error) {
        if (!controller.signal.aborted) setPollNotice(errorMessage(error))
      }
    }
    timer = setTimeout(check, pollRevision ? 0 : 1000)
    // Navigate away or finish the attempt without leaving a timer or an in-flight request.
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [api, attemptId, pending, pollRevision, task.courseId, task.id, markProgress])

  function refresh() {
    setPollNotice(null)
    setPollRevision(value => value + 1)
  }

  function onSubmit(value) {
    setPollRevision(0)
    setPollNotice(null)
    setAttempt(value)
    if (value.verdict === 'ACCEPTED') markProgress(task.courseId, 'solvedTasks', task.id)
  }

  return <div className="stack">
    <CodeForm key={language} draftId={draftKey(identity.subject, task.id, language)} student={student} task={task}
      language={language} languages={languages} changeLanguage={changeLanguage} onSubmit={onSubmit} waitingForGrade={pending} />
    {attempt && <section className="panel output stack" aria-label="Проверка решения">
      <div className="section-title"><h2><Send size={18} /> Проверка решения</h2><AttemptStatus attempt={attempt} /></div>
      <AttemptMetrics attempt={attempt} />
      {pollNotice && <Notice tone="warning">{pollNotice}</Notice>}
      <div className="actions">
        {pending && pollNotice && <button type="button" className="button button--secondary" onClick={refresh}><RotateCcw size={16} /> Обновить статус</button>}
        <Link className="button button--quiet" to={`/learn/history/${attempt.id}`}><History size={16} /> Открыть попытку</Link>
      </div>
    </section>}
  </div>
}

function CodeForm({ task, draftId, student, language, languages, changeLanguage, onSubmit, waitingForGrade }) {
  const { api, trackDraft } = useSession()
  const template = task.templates[language]
  const [draft, setDraft] = useState(() => {
    const saved = student && readDraft(draftId)
    return { source: saved ? saved.source : template, baseline: typeof saved?.baseline === 'string' ? saved.baseline : template }
  })
  const [stdin, setStdin] = useState('')
  const [output, setOutput] = useState(null)
  const runAction = useAction()
  const submitAction = useAction()
  const dirty = draft.source !== draft.baseline
  const sourceValid = draft.source.trim().length > 0
  const busy = runAction.busy || submitAction.busy

  useEffect(() => {
    if (student) trackDraft(draftId, dirty)
  }, [student, trackDraft, draftId, dirty])

  function update(next) {
    setDraft(next)
    trackDraft(draftId, next.source !== next.baseline)
    writeStorage(draftId, JSON.stringify(next))
  }

  function reset() {
    if (!window.confirm('Восстановить стартовый шаблон? Текущий текст редактора будет заменён.')) return
    update({ source: template, baseline: template })
  }

  function run() {
    runAction.run(async () => {
      const response = await api('/api/execution/runs', {
        method: 'POST', body: { language, stdin, sourceCode: draft.source },
      })
      setOutput(response.result)
    })
  }

  function submit() {
    submitAction.run(async () => {
      const result = await api('/api/submissions', {
        method: 'POST', body: { taskId: task.id, language, sourceCode: draft.source },
      })
      update({ source: draft.source, baseline: draft.source })
      onSubmit(result)
    })
  }

  return <section className="panel editor-panel" aria-label="Редактор кода">
    <div className="editor-toolbar">
      <strong><Code2 size={18} /> Редактор</strong>
      <div className="editor-toolbar-controls">
        <label className="editor-language"><LanguageIcon language={language} size={17} />
          <span className="sr-only">Язык решения</span>
          <select value={language} disabled={busy} onChange={event => changeLanguage(event.target.value)}>
            {languages.map(item => <option value={item} key={item}>{LANGUAGES[item].name}</option>)}
          </select>
        </label>
        {student && <button type="button" className="button button--quiet" disabled={busy || draft.source === template}
          onClick={reset} aria-label="Сбросить код к шаблону" title="Сбросить код к шаблону"><RotateCcw size={16} /></button>}
      </div>
    </div>
    <textarea className="source-code" aria-label="Исходный код" value={draft.source}
      onChange={event => update({ ...draft, source: event.target.value })} spellCheck={false}
      maxLength={65536} readOnly={!student || busy} autoCapitalize="off" autoCorrect="off" wrap="off" />
    <div className="editor-controls stack">
      {student ? <>
        <Field label="Стандартный ввод (stdin)" as="textarea" rows={2} value={stdin} maxLength={8192}
          onChange={event => setStdin(event.target.value)} className="mono" spellCheck={false} />
        <div className="actions">
          <button type="button" className="button button--secondary" disabled={!sourceValid || busy || runAction.blocked} onClick={run}><Play size={16} /> {runAction.busy ? 'Запускаем…' : 'Запустить'}</button>
          <button type="button" className="button button--primary" disabled={!sourceValid || busy || submitAction.blocked || waitingForGrade} onClick={submit}><Send size={16} /> {submitAction.busy ? 'Отправляем…' : 'Отправить на проверку'}</button>
        </div>
        <Notice tone="error">{runAction.error}</Notice>
        <Notice tone="error">{submitAction.error}</Notice>
      </> : <Notice>Запуск и отправка решений доступны ученикам.</Notice>}
    </div>
    {student && <div className="editor-output stack" aria-live="polite">
      <div className="section-title"><h2><Terminal size={18} /> Вывод запуска</h2>{output && <span className={`badge ${output.verdict === 'ACCEPTED' ? 'badge--success' : 'badge--warning'}`}>{output.verdict === 'ACCEPTED' ? 'Запуск завершён' : VERDICTS[output.verdict] || 'Запуск завершён'}</span>}</div>
      {output ? <>
        <pre className="code-block">{output.stdout || 'Стандартный вывод пуст.'}</pre>
        {output.stderr && <><strong>Стандартный поток ошибок</strong><pre className="code-block">{output.stderr}</pre></>}
        <AttemptMetrics attempt={{ ...output, maxTimeSeconds: output.timeSeconds, maxMemoryKb: output.memoryKb }} />
      </> : <p className="muted">Здесь появится результат запуска.</p>}
    </div>}
  </section>
}

export function AttemptStatus({ attempt }) {
  const label = VERDICTS[attempt.verdict] || attemptPhase(attempt)
  const tone = attempt.verdict === 'ACCEPTED' ? 'badge--success' : 'badge--warning'
  return <span role="status" className={`badge ${tone}`}>{label}</span>
}

export function AttemptMetrics({ attempt }) {
  const metrics = [
    ['Время', attempt.maxTimeSeconds == null ? null : `${attempt.maxTimeSeconds} с`],
    ['Память', attempt.maxMemoryKb == null ? null : `${attempt.maxMemoryKb} КБ`],
    ['Проверки', attempt.passedTests == null ? null : `${attempt.passedTests} / ${attempt.totalTests}`],
  ].filter(([, value]) => value !== null)
  return <>
    {metrics.length > 0 && <dl className="limits">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    {attempt.compileOutput && <div className="stack"><strong>Диагностика компилятора</strong><pre className="code-block">{attempt.compileOutput}</pre></div>}
  </>
}
