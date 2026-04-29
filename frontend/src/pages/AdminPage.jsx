import { useEffect, useState } from 'react'
import { adminAPI } from '../services/api'
import { useToast } from '../context/NotificationContext'
import {
  ShieldCheck, Users, FileText, ToggleLeft, ToggleRight,
  Loader2, Eye, EyeOff, LogOut, ChevronDown, ChevronUp,
  Calendar, CheckCircle2, XCircle, Clock, Wifi
} from 'lucide-react'
import { StatCard, Spinner, PlatformBadge } from '../components/UIComponents'
import { format } from 'date-fns'

// ═══════════════════════════════════════════════════════════════════
// FULL-PAGE ADMIN LOGIN — covers entire viewport (outside app layout)
// ═══════════════════════════════════════════════════════════════════
function AdminLoginScreen({ onSuccess }) {
  const { toast } = useToast()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw]     = useState(false)
  const [loading, setLoading]   = useState(false)

  async function handleLogin(e) {
    e.preventDefault()
    if (!username || !password) { toast('Enter username and password', 'error'); return }
    setLoading(true)
    try {
      const res = await adminAPI.login({ username, password })
      sessionStorage.setItem('adminToken', res.data.token)
      toast('Admin access granted ✅', 'success')
      onSuccess()
    } catch (err) {
      toast(err.response?.data?.error || 'Invalid credentials', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    /* Fixed overlay — covers sidebar + everything */
    <div className="fixed inset-0 z-[9999] flex" style={{ background: '#0f1117' }}>

      {/* LEFT — Login form */}
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center p-10">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-purple-600
            flex items-center justify-center mb-4 shadow-xl shadow-brand-500/30">
            <ShieldCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Admin Login</h1>
          <p className="text-slate-400 text-sm mt-1">PostPilot Admin Dashboard</p>
        </div>

        {/* Card */}
        <form onSubmit={handleLogin}
          className="w-full max-w-sm space-y-5 bg-white/5 border border-white/10
            rounded-2xl p-8 shadow-2xl backdrop-blur-md">

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Admin Username
            </label>
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="input-field"
              placeholder="Enter username"
              autoComplete="off"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Password
            </label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="input-field pr-10"
                placeholder="••••••••"
              />
              <button type="button" onClick={() => setShowPw(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors">
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading}
            className="btn-primary w-full justify-center py-3 text-base mt-2">
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />}
            {loading ? 'Verifying…' : 'Login'}
          </button>
        </form>

        <p className="text-xs text-slate-600 mt-6 text-center">
          This is a restricted area. Unauthorized access is prohibited.
        </p>

        <div className="mt-4 text-center">
          <a href="/login"
            className="text-xs text-slate-500 hover:text-brand-400 transition-colors flex items-center justify-center gap-1.5">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to User Login
          </a>
        </div>
      </div>

      {/* RIGHT — Branding panel */}
      <div className="hidden lg:flex w-1/2 flex-col items-center justify-center
        bg-gradient-to-br from-brand-600/30 via-purple-700/20 to-slate-900
        border-l border-white/5 p-12 text-center relative overflow-hidden">

        {/* Background decoration */}
        <div className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: 'radial-gradient(circle at 30% 40%, #7c3aed 0%, transparent 60%), radial-gradient(circle at 70% 70%, #2563eb 0%, transparent 60%)'
          }} />

        <div className="relative z-10">
          <div className="w-24 h-24 rounded-3xl bg-white/10 border border-white/20
            flex items-center justify-center mx-auto mb-6 shadow-2xl">
            <ShieldCheck className="w-12 h-12 text-brand-400" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-3">Welcome to</h2>
          <h2 className="text-3xl font-bold text-brand-400 mb-6">PostPilot Admin</h2>
          <p className="text-slate-400 text-sm leading-relaxed max-w-xs mx-auto">
            Manage users, monitor post activity, and keep full control over your automation platform.
          </p>

          {/* Feature pills */}
          <div className="flex flex-wrap gap-2 justify-center mt-8">
            {['User Management', 'Post Monitoring', 'API Logs', 'Platform Stats'].map(f => (
              <span key={f} className="px-3 py-1.5 rounded-full bg-white/10 border border-white/10
                text-xs text-slate-300 font-medium">
                {f}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════
// USER ROW — expandable with stats on click
// ═══════════════════════════════════════════════════════════════════
function UserRow({ u, onToggle }) {
  const [open, setOpen]         = useState(false)
  const [stats, setStats]       = useState(null)
  const [loadingStats, setLoadingStats] = useState(false)

  async function handleExpand() {
    setOpen(v => !v)
    if (!stats && !open) {
      setLoadingStats(true)
      try {
        const res = await adminAPI.getUserStats(u.id)
        setStats(res.data)
      } catch { /* silent */ }
      finally { setLoadingStats(false) }
    }
  }

  return (
    <>
      <tr
        className="table-row cursor-pointer hover:bg-white/5 transition-colors"
        onClick={handleExpand}
      >
        <td className="table-cell font-medium text-slate-200">{u.full_name || '—'}</td>
        <td className="table-cell">{u.email}</td>
        <td className="table-cell"><span className="badge badge-blue capitalize">{u.plan}</span></td>
        <td className="table-cell">
          <span className={u.role === 'admin' ? 'badge badge-red' : 'badge badge-gray'}>{u.role}</span>
        </td>
        <td className="table-cell">{format(new Date(u.created_at), 'MMM d, yyyy')}</td>
        <td className="table-cell">
          <button
            onClick={e => { e.stopPropagation(); onToggle(u.id, u.is_active) }}
            className="btn-icon" title={u.is_active ? 'Disable' : 'Enable'}>
            {u.is_active
              ? <ToggleRight className="w-5 h-5 text-emerald-400" />
              : <ToggleLeft  className="w-5 h-5 text-slate-500" />}
          </button>
        </td>
        <td className="table-cell text-slate-500">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </td>
      </tr>

      {/* Expanded stats row */}
      {open && (
        <tr className="bg-white/[0.03]">
          <td colSpan={7} className="px-6 py-4">
            {loadingStats ? (
              <div className="flex justify-center py-4"><Spinner /></div>
            ) : stats ? (
              <div className="space-y-4">
                {/* Post stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Posts',  value: stats.total_posts, icon: Calendar,      color: 'text-slate-300' },
                    { label: 'Posted',       value: stats.posted,      icon: CheckCircle2,  color: 'text-emerald-400' },
                    { label: 'Scheduled',    value: stats.scheduled,   icon: Clock,         color: 'text-blue-400' },
                    { label: 'Failed',       value: stats.failed,      icon: XCircle,       color: 'text-red-400' },
                  ].map(s => (
                    <div key={s.label}
                      className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                      <s.icon className={`w-5 h-5 shrink-0 ${s.color}`} />
                      <div>
                        <p className="text-lg font-bold text-white">{s.value}</p>
                        <p className="text-[11px] text-slate-500">{s.label}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Connected accounts */}
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5" /> Connected Accounts ({stats.social_accounts.length})
                  </p>
                  {stats.social_accounts.length === 0 ? (
                    <p className="text-xs text-slate-600">No connected accounts</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {stats.social_accounts.map(a => (
                        <div key={a.id}
                          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-300">
                          <PlatformBadge platform={a.platform} />
                          {a.account_username || a.platform}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Failed to load stats</p>
            )}
          </td>
        </tr>
      )}
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════
// ADMIN DASHBOARD
// ═══════════════════════════════════════════════════════════════════
function AdminDashboard({ onLogout }) {
  const { toast } = useToast()
  const [users, setUsers]     = useState([])
  const [logs, setLogs]       = useState([])
  const [stats, setStats]     = useState({})
  const [tab, setTab]         = useState('users')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([adminAPI.getStats(), adminAPI.getUsers(), adminAPI.getLogs()])
      .then(([s, u, l]) => {
        setStats(s.data)
        setUsers(u.data || [])
        setLogs(l.data || [])
      })
      .catch(() => toast('Failed to load admin data', 'error'))
      .finally(() => setLoading(false))
  }, [])

  async function toggleUser(id, isActive) {
    try {
      await adminAPI.toggleUser(id, { is_active: !isActive })
      setUsers(prev => prev.map(u => u.id === id ? { ...u, is_active: !isActive } : u))
      toast(`User ${!isActive ? 'enabled' : 'disabled'}`, 'info')
    } catch { toast('Failed', 'error') }
  }

  function logout() {
    sessionStorage.removeItem('adminToken')
    onLogout()
    toast('Logged out of admin panel', 'info')
  }

  if (loading) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>

  return (
    <div>
      {/* Header */}
      <div className="page-header flex items-start justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-red-400" /> Admin Panel
          </h1>
          <p className="page-subtitle">Manage users, view logs, and monitor platform-wide activity.</p>
        </div>
        <button onClick={logout}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/20
            text-red-400 hover:bg-red-500/20 transition-all text-sm font-semibold">
          <LogOut className="w-4 h-4" /> Logout Admin
        </button>
      </div>

      {/* Stats — only Total Users + Total Posts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8 max-w-sm">
        <StatCard icon={Users}    label="Total Users" value={stats.total_users || 0} color="brand" />
        <StatCard icon={FileText} label="Total Posts" value={stats.total_posts || 0} color="green" />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {['users', 'logs'].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize border transition-all
              ${tab === t
                ? 'bg-brand-500/30 border-brand-500/50 text-brand-300'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'}`}>
            {t === 'users' ? `👥 Users (${users.length})` : `📋 API Logs (${logs.length})`}
          </button>
        ))}
      </div>

      {/* Users Table — click row to expand */}
      {tab === 'users' && (
        <div className="table-container">
          <p className="text-xs text-slate-500 px-1 mb-3">💡 Click a user row to see their details</p>
          <table className="w-full">
            <thead className="border-b border-white/5">
              <tr>
                {['Name', 'Email', 'Plan', 'Role', 'Joined', 'Status', ''].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <UserRow key={u.id} u={u} onToggle={toggleUser} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Logs Table */}
      {tab === 'logs' && (
        <div className="table-container">
          <table className="w-full">
            <thead className="border-b border-white/5">
              <tr>
                {['Service', 'Endpoint', 'Method', 'Status', 'Duration', 'Time'].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 && (
                <tr><td colSpan={6} className="table-cell text-center text-slate-500">No logs yet</td></tr>
              )}
              {logs.map(log => (
                <tr key={log.id} className="table-row">
                  <td className="table-cell"><span className="badge badge-purple uppercase text-[10px]">{log.service}</span></td>
                  <td className="table-cell font-mono text-xs text-slate-400">{log.endpoint}</td>
                  <td className="table-cell"><span className="badge badge-blue text-[10px]">{log.method}</span></td>
                  <td className="table-cell">
                    <span className={log.status_code < 400 ? 'badge-green' : 'badge-red'}>{log.status_code}</span>
                  </td>
                  <td className="table-cell text-xs">{log.duration_ms}ms</td>
                  <td className="table-cell text-xs">{format(new Date(log.created_at), 'MMM d, h:mm a')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════
// MAIN EXPORT
// ═══════════════════════════════════════════════════════════════════
export default function AdminPage() {
  const [isAuthed, setIsAuthed] = useState(() => {
    const token = sessionStorage.getItem('adminToken')
    if (!token) return false
    try {
      const payload = JSON.parse(atob(token.split('.')[1]))
      return payload.exp * 1000 > Date.now()
    } catch { return false }
  })

  if (!isAuthed) {
    return <AdminLoginScreen onSuccess={() => setIsAuthed(true)} />
  }

  return <AdminDashboard onLogout={() => setIsAuthed(false)} />
}
