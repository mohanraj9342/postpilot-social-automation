import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { NotificationProvider } from './context/NotificationContext'
import Layout from './components/Layout'

// Pages
import LoginPage     from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import ContentPage   from './pages/ContentPage'
import SchedulerPage from './pages/SchedulerPage'
import AutomationPage from './pages/AutomationPage'
import InboxPage     from './pages/InboxPage'
import AnalyticsPage from './pages/AnalyticsPage'
import NotificationsPage from './pages/NotificationsPage'
import SettingsPage  from './pages/SettingsPage'
import AdminPage     from './pages/AdminPage'
import PrivacyPolicyPage from './pages/PrivacyPolicyPage'
import TermsOfServicePage from './pages/TermsOfServicePage'
import ResetPasswordPage from './pages/ResetPasswordPage'

// Protected route wrapper
function PrivateRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="flex h-screen items-center justify-center text-slate-400">Loading…</div>
  return user ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsOfServicePage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Protected — all wrapped in sidebar layout */}
            <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard"     element={<DashboardPage />} />
              <Route path="content"       element={<ContentPage />} />
              <Route path="scheduler"     element={<SchedulerPage />} />
              <Route path="automation"    element={<AutomationPage />} />
              <Route path="inbox"         element={<InboxPage />} />
              <Route path="analytics"     element={<AnalyticsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings"      element={<SettingsPage />} />
            </Route>

            {/* Admin — standalone, no sidebar, no user auth required */}
            <Route path="/admin" element={<AdminPage />} />
          </Routes>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
