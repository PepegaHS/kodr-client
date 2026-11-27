import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import { PreferencesProvider, SessionProvider } from './Providers'
import { useSession } from './contexts'
import { ROLES, safeReturn } from './domain'
import { Shell } from './Shell'
import { AuthPage } from './pages/Auth'
import { Loading, ProblemPage } from './ui'

function Providers() {
  return <PreferencesProvider><SessionProvider><Outlet /></SessionProvider></PreferencesProvider>
}

function Home() {
  const { identity } = useSession()
  return <Navigate to={identity ? '/learn' : '/login'} replace />
}

function Guest({ register }) {
  const { identity } = useSession()
  const { state } = useLocation()
  return identity ? <Navigate to={safeReturn(state?.returnTo, identity) || "/learn"} replace /> : <AuthPage key={register ? 'register' : 'login'} register={register} />
}

function RequireSession() {
  const { identity, signedOut } = useSession()
  const location = useLocation()
  if (!identity) {
    const state = signedOut?.fromKey === location.key
      ? signedOut
      : { returnTo: safeReturn(location.pathname + location.search + location.hash) }
    return <Navigate to="/login" replace state={state} />
  }
  return <Shell key={identity.subject} />
}

function RequireRole({ roles }) {
  const { identity } = useSession()
  return roles.some(role => identity.roles.includes(role)) ? <Outlet /> : <ProblemPage code={403} />
}

function PublicProblem({ code }) {
  const { identity } = useSession()
  return identity
    ? <Shell />
    : <main className="public-problem"><ProblemPage code={code} /></main>
}

const page = (load, name) => async () => ({ Component: (await load())[name] })
const learn = () => import('./pages/Learn')
const history = () => import('./pages/History')
const teacher = () => import('./pages/Teacher')
const admin = () => import('./pages/Admin')

const router = createBrowserRouter([{
  element: <Providers />,
  HydrateFallback: () => <main className="public-problem"><Loading /></main>,
  children: [
    { index: true, element: <Home /> },
    { path: '/login', element: <Guest /> },
    { path: '/register', element: <Guest register /> },
    {
      element: <RequireSession />,
      children: [
        {
          path: '/learn', element: <RequireRole roles={Object.keys(ROLES)} />,
          children: [
            { index: true, lazy: page(learn, 'Catalog') },
            {
              path: 'courses/:courseId', lazy: page(learn, 'Study'),
              children: [
                { index: true, lazy: page(learn, 'CourseOutline') },
                { path: 'lessons/:lessonId', lazy: page(learn, 'Lesson') },
                { path: 'tasks/:taskId', lazy: page(() => import('./pages/Tasks'), 'Task') },
              ],
            },
            {
              path: 'history', element: <RequireRole roles={['student']} />,
              children: [
                { index: true, lazy: page(history, 'HistoryPage') },
                { path: ':submissionId', lazy: page(history, 'AttemptPage') },
              ],
            },
          ],
        },
        { path: '/profile/:username?', lazy: page(() => import('./pages/Profile'), 'ProfilePage') },
        {
          path: '/teacher', element: <RequireRole roles={['teacher']} />,
          children: [
            { index: true, lazy: page(teacher, 'TeacherPage') },
            { path: 'courses/:courseId', lazy: page(teacher, 'TeacherCoursePage') },
            { path: 'courses/:courseId/tasks/:taskId', lazy: page(teacher, 'TeacherTaskPage') },
          ],
        },
        {
          path: '/admin', element: <RequireRole roles={['admin']} />,
          children: [
            { index: true, lazy: page(admin, 'AdminPage') },
            { path: 'audit', lazy: async () => {
              const { AdminPage } = await admin()
              return { Component: () => <AdminPage audit /> }
            } },
            { path: 'users/:userId', lazy: page(admin, 'AdminPage') },
          ],
        },
      ],
    },
    ...['/403', '/404', '*'].map(path => {
      const code = path === '/403' ? 403 : 404
      return { path, element: <PublicProblem code={code} />, children: [{ index: true, element: <ProblemPage code={code} /> }] }
    }),
  ],
}])

export default function App() {
  return <RouterProvider router={router} />
}
