import { useState } from 'react'
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { attemptPhase, isPending, isUuid, LANGUAGES, TASK_TYPES, taskUrl } from '../domain'
import { useResource } from '../hooks'
import { Empty, Failure, Heading, ProblemPage, RequestProblem } from '../ui'
import { AttemptMetrics, AttemptStatus } from './Tasks'

const PAGE_SIZE = 50
const date = new Intl.DateTimeFormat('ru', { dateStyle: 'medium', timeStyle: 'short' })

async function loadHistory(api, signal, page) {
  const attempts = await api(`/api/submissions?offset=${(page - 1) * PAGE_SIZE}`, { signal })
  const names = {}
  const ids = [...new Set(attempts.map(attempt => attempt.taskId))]
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(ids.slice(i, i + 8).map(async id => {
      try {
        names[id] = (await api(`/api/tasks/${id}`, { signal })).title
      } catch (error) {
        if (signal.aborted || error.status === 401) throw error
      }
    }))
  }
  return { attempts, names }
}

const loadAttempt = (api, signal, id) => api(`/api/submissions/${id}`, { signal })
const loadTask = (api, signal, id) => api(`/api/tasks/${id}`, { signal })

export function HistoryPage() {
  const [page, setPage] = useState(1)
  const history = useResource(page, loadHistory)

  return <>
    <Heading eyebrow="Обучение" title="История решений" description="Отправленные работы и результаты проверки." />
    {!history.data && <RequestProblem resource={history} />}
    {history.data && <>
      {history.error && <Failure error={history.error} retry={history.reload} />}
      {history.data.attempts.length ? <div className="panel table-wrap">
        <table>
          <thead><tr><th>Дата</th><th>Задание</th><th>Тип</th><th>Статус</th><th>Вердикт</th></tr></thead>
          <tbody>{history.data.attempts.map(attempt => <tr key={attempt.id}>
            <td><time dateTime={attempt.createdAt}>{date.format(new Date(attempt.createdAt))}</time></td>
            <td><Link to={`/learn/history/${attempt.id}`}>{history.data.names[attempt.taskId] || `Задание ${attempt.taskId.slice(0, 8)}`}</Link></td>
            <td>{TASK_TYPES[attempt.type]}</td>
            <td>{attemptPhase(attempt)}</td>
            <td>{isPending(attempt) ? '—' : <AttemptStatus attempt={attempt} />}</td>
          </tr>)}</tbody>
        </table>
      </div> : <Empty title={page === 1 ? 'Отправленных решений пока нет' : 'На этой странице нет решений'} />}
      <div className="pagination">
        <button type="button" className="button button--secondary" disabled={page === 1} onClick={() => setPage(page - 1)}><ArrowLeft size={16} /> Назад</button>
        <span>Страница {page}</span>
        <button type="button" className="button button--secondary" disabled={history.data.attempts.length < PAGE_SIZE} onClick={() => setPage(page + 1)}>Дальше <ArrowRight size={16} /></button>
      </div>
    </>}
  </>
}

export function AttemptPage() {
  const { submissionId } = useParams()
  const id = isUuid(submissionId) ? submissionId : null
  const result = useResource(id, loadAttempt)
  const task = useResource(result.data?.taskId || null, loadTask)
  if (!id) return <ProblemPage code={404} />
  if (!result.data) return <RequestProblem resource={result} />
  const attempt = result.data
  const title = task.data?.title || 'Отправленное решение'

  return <>
    <Link className="back-link" to="/learn/history"><ArrowLeft size={16} /> История решений</Link>
    <Heading title={title} eyebrow={TASK_TYPES[attempt.type]} description={date.format(new Date(attempt.createdAt))}>
      <AttemptStatus attempt={attempt} />
    </Heading>
    {result.error && <Failure error={result.error} retry={result.reload} />}
    <article className="panel card-padding stack">
      <div className="actions">
        {isPending(attempt) && <button type="button" className="button button--secondary" disabled={result.loading} onClick={result.reload}><RotateCcw size={16} /> Обновить статус</button>}
        {task.data?.published && task.data.courseId === attempt.courseId && <Link className="button button--secondary" to={taskUrl(attempt.courseId, attempt.taskId)}>К заданию <ArrowRight size={16} /></Link>}
      </div>
      {attempt.type === 'QUIZ' ? <div className="stack"><h2>Выбранные варианты</h2>
        <ul className="selected-options">{(attempt.selectedOptionIds || []).map(id => <li key={id}>
          {task.data?.options?.find(option => option.id === id)?.text || id}
        </li>)}</ul>
      </div> : <div className="stack"><h2>Отправленный код {LANGUAGES[attempt.language]?.name || ''}</h2><pre className="code-block">{attempt.sourceCode}</pre></div>}
      <AttemptMetrics attempt={attempt} />
    </article>
  </>
}
