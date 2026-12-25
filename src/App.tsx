import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { MainLayout } from './components/layout/MainLayout';
import { Loading } from './components/ui/Page';
import { SessionProvider, useSession } from './context/SessionContext';
import { AccountPage } from './pages/AccountPage';
import { LoginPage, RegisterPage, SetupPage } from './pages/auth/AuthPages';
import { StudentDashboard } from './pages/student/StudentDashboard';

// Students never open these, so they don't download the staff screens or the chart library.
const KitchenPage = lazy(() => import('./pages/admin/KitchenPage'));
const InsightsPage = lazy(() => import('./pages/admin/InsightsPage'));
const MenuPage = lazy(() => import('./pages/admin/MenuPage'));
const PeoplePage = lazy(() => import('./pages/admin/PeoplePage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));

function AppRoutes() {
  const { session, error, refresh } = useSession();

  if (!session) {
    return (
      <main className="bg-canvas flex min-h-screen items-center justify-center p-4">
        <Loading error={error} retry={refresh} />
      </main>
    );
  }

  if (!session.setupDone) return <SetupPage />;

  if (!session.user) {
    return (
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const isStaff = session.user.role === 'admin';
  return (
    <Suspense>
      <Routes>
        <Route element={<MainLayout user={session.user} messName={session.messName} />}>
          {isStaff ? (
            <Route path="admin">
              <Route index element={<KitchenPage />} />
              <Route path="insights" element={<InsightsPage />} />
              <Route path="menu" element={<MenuPage />} />
              <Route path="people" element={<PeoplePage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          ) : (
            <Route path="student" element={<StudentDashboard />} />
          )}
          <Route path="account" element={<AccountPage />} />
          <Route path="*" element={<Navigate to={isStaff ? '/admin' : '/student'} replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </SessionProvider>
  );
}
