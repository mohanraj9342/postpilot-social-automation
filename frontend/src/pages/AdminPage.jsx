import { useEffect, useState, useMemo } from 'react'
import { adminAPI } from '../services/api'
import { useToast } from '../context/NotificationContext'
import {
  ShieldCheck, Users, FileText, ToggleLeft, ToggleRight,
  Loader2, Eye, EyeOff, LogOut, ChevronDown, ChevronUp,
  Calendar, CheckCircle2, XCircle, Clock, Wifi, Search,
  RefreshCw, Share2, Activity, BarChart3, Send, Layers, Mail
} from 'lucide-react'
import { StatCard, PlatformBadge, StatusBadge, Spinner, EmptyState } from '../components/UIComponents'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  Tooltip, Cell, PieChart, Pie
} from 'recharts'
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
    <div className="fixed inset-0 z-[9999] flex" style={{ background: '#0f1117' }}>
      {/* LEFT — Login form */}
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center p-10">
        <div className="mb-8 flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center mb-4 shadow-xl shadow-brand-500/30">
            <ShieldCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Admin Login</h1>
          <p className="text-slate-400 text-sm mt-1">PostPilot Admin Dashboard</p>
        </div>

        <form onSubmit={handleLogin}
          className="w-full max-w-sm space-y-5 bg-white/5 border border-white/10 rounded-2xl p-8 shadow-2xl backdrop-blur-md">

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
      <div className="hidden lg:flex w-1/2 flex-col items-center justify-center bg-gradient-to-br from-brand-600/30 via-purple-700/20 to-slate-900 border-l border-white/5 p-12 text-center relative overflow-hidden">
        <div className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: 'radial-gradient(circle at 30% 40%, #7c3aed 0%, transparent 60%), radial-gradient(circle at 70% 70%, #2563eb 0%, transparent 60%)'
          }} />

        <div className="relative z-10">
          <div className="w-24 h-24 rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-6 shadow-2xl">
            <ShieldCheck className="w-12 h-12 text-brand-400" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-3">Welcome to</h2>
          <h2 className="text-3xl font-bold text-brand-400 mb-6">PostPilot Admin</h2>
          <p className="text-slate-400 text-sm leading-relaxed max-w-xs mx-auto">
            Manage users, monitor post activity, and keep full control over your automation platform.
          </p>

          <div className="flex flex-wrap gap-2 justify-center mt-8">
            {['User Management', 'Post Monitoring', 'API Logs', 'Platform Stats'].map(f => (
              <span key={f} className="px-3 py-1.5 rounded-full bg-white/10 border border-white/10 text-xs text-slate-300 font-medium">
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
// CUSTOM RECHARTS TOOLTIP
// ═══════════════════════════════════════════════════════════════════
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="glass-card p-3 text-xs border border-white/15 shadow-2xl backdrop-blur-xl">
      <p className="text-white font-semibold mb-1">{label || payload[0]?.name}</p>
      <p className="text-slate-300 flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: payload[0]?.payload?.color || payload[0]?.color || '#3b82f6' }} />
        <span>Count:</span>
        <strong className="text-white font-bold text-sm">{payload[0]?.value}</strong>
      </p>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════
// USER ROW COMPONENT
// ═══════════════════════════════════════════════════════════════════
function UserRow({ u, onToggle }) {
  const [open, setOpen]                 = useState(false)
  const [stats, setStats]               = useState(null)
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

  const initial = (u.full_name || u.email || 'U')[0].toUpperCase()

  return (
    <>
      <tr
        className="table-row cursor-pointer hover:bg-white/[0.04] transition-colors"
        onClick={handleExpand}
      >
        {/* Name & Avatar */}
        <td className="table-cell">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-500/30 to-purple-500/30 border border-brand-500/40 flex items-center justify-center font-bold text-xs text-brand-300 shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-white truncate text-sm">{u.full_name || 'Anonymous'}</p>
              <p className="text-xs text-slate-500 font-mono truncate">{u.id.slice(0, 8)}...</p>
            </div>
          </div>
        </td>

        {/* Email */}
        <td className="table-cell">
          <span className="text-slate-300 text-sm flex items-center gap-1.5 font-medium truncate">
            <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            {u.email}
          </span>
        </td>

        {/* Plan */}
        <td className="table-cell">
          <span className="badge badge-blue capitalize">{u.plan || 'free'}</span>
        </td>

        {/* Role */}
        <td className="table-cell">
          <span className={u.role === 'admin' ? 'badge badge-red' : 'badge badge-gray'}>
            {u.role || 'user'}
          </span>
        </td>

        {/* Joined */}
        <td className="table-cell text-slate-400 text-xs">
          {format(new Date(u.created_at), 'MMM d, yyyy')}
        </td>

        {/* Status Toggle */}
        <td className="table-cell">
          <button
            onClick={e => { e.stopPropagation(); onToggle(u.id, u.is_active) }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            title={u.is_active ? 'Click to disable user' : 'Click to enable user'}>
            {u.is_active ? (
              <>
                <ToggleRight className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-semibold text-emerald-400">Active</span>
              </>
            ) : (
              <>
                <ToggleLeft className="w-5 h-5 text-slate-500" />
                <span className="text-xs font-semibold text-slate-500">Disabled</span>
              </>
            )}
          </button>
        </td>

        {/* Expand Action */}
        <td className="table-cell text-right pr-4">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-xs text-brand-400 hover:text-brand-300 font-semibold"
          >
            <span>{open ? 'Hide' : 'Stats'}</span>
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </td>
      </tr>

      {/* Expanded stats row */}
      {open && (
        <tr className="bg-white/[0.02]">
          <td colSpan={7} className="px-6 py-5 border-t border-b border-white/5">
            {loadingStats ? (
              <div className="flex justify-center py-4"><Spinner /></div>
            ) : stats ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Activity & Connected Accounts for {u.full_name || u.email}
                  </h4>
                  <span className="text-[11px] text-slate-500">User ID: {u.id}</span>
                </div>

                {/* Post stats grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Posts',  value: stats.total_posts || 0, icon: Calendar,     color: 'text-slate-300' },
                    { label: 'Published',    value: stats.posted || 0,      icon: CheckCircle2, color: 'text-emerald-400' },
                    { label: 'Scheduled',    value: stats.scheduled || 0,   icon: Clock,        color: 'text-blue-400' },
                    { label: 'Failed',       value: stats.failed || 0,      icon: XCircle,      color: 'text-red-400' },
                  ].map(s => (
                    <div key={s.label}
                      className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10 shadow-sm">
                      <s.icon className={`w-5 h-5 shrink-0 ${s.color}`} />
                      <div>
                        <p className="text-lg font-bold text-white">{s.value}</p>
                        <p className="text-[11px] text-slate-400">{s.label}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Connected accounts */}
                <div className="pt-2">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5 text-brand-400" /> Linked Social Accounts ({stats.social_accounts?.length || 0})
                  </p>
                  {!stats.social_accounts || stats.social_accounts.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">No social accounts connected yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {stats.social_accounts.map(a => (
                        <div key={a.id}
                          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-200">
                          <PlatformBadge platform={a.platform} />
                          <span className="font-medium">{a.account_username || a.account_name || a.platform}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Failed to load detailed user stats.</p>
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
  const [users, setUsers]           = useState([])
  const [logs, setLogs]             = useState([])
  const [posts, setPosts]           = useState([])
  const [stats, setStats]           = useState({})
  const [tab, setTab]               = useState('users')
  const [loading, setLoading]       = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const fetchAdminData = async () => {
    setRefreshing(true)
    try {
      const [sRes, uRes, lRes, pRes] = await Promise.allSettled([
        adminAPI.getStats(),
        adminAPI.getUsers(),
        adminAPI.getLogs(),
        adminAPI.getPosts(),
      ])

      if (sRes.status === 'fulfilled') setStats(sRes.value.data || {})
      if (uRes.status === 'fulfilled') setUsers(uRes.value.data || [])
      if (lRes.status === 'fulfilled') setLogs(lRes.value.data || [])
      if (pRes.status === 'fulfilled') setPosts(pRes.value.data || [])
    } catch {
      toast('Failed to load some admin data', 'error')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    fetchAdminData()
  }, [])

  async function toggleUser(id, isActive) {
    try {
      await adminAPI.toggleUser(id, { is_active: !isActive })
      setUsers(prev => prev.map(u => u.id === id ? { ...u, is_active: !isActive } : u))
      toast(`User ${!isActive ? 'enabled' : 'disabled'} successfully`, 'info')
    } catch {
      toast('Failed to update user status', 'error')
    }
  }

  function logout() {
    sessionStorage.removeItem('adminToken')
    onLogout()
    toast('Logged out of admin panel', 'info')
  }

  // ── Derived Data for Charts & Metrics ─────────────────────────────
  const {
    activeUsersCount,
    postedCount,
    scheduledCount,
    failedCount,
    successRate,
    platformChartData,
    statusChartData,
  } = useMemo(() => {
    const activeUsers = users.filter(u => u.is_active).length

    // Platform breakdown
    const platforms = { instagram: 0, facebook: 0, linkedin: 0, twitter: 0 }
    // Status breakdown
    const statuses = { posted: 0, scheduled: 0, failed: 0, draft: 0 }

    posts.forEach(p => {
      const plat = (p.platform || '').toLowerCase()
      if (platforms[plat] !== undefined) platforms[plat]++
      else platforms[plat] = (platforms[plat] || 0) + 1

      const stat = (p.status || '').toLowerCase()
      if (statuses[stat] !== undefined) statuses[stat]++
      else statuses[stat] = (statuses[stat] || 0) + 1
    })

    const totalPosted = statuses.posted || 0
    const totalFailed = statuses.failed || 0
    const totalFinished = totalPosted + totalFailed
    const rate = totalFinished > 0 ? Math.round((totalPosted / totalFinished) * 100) : 100

    const platData = [
      { name: 'Instagram', count: platforms.instagram, color: '#E1306C' },
      { name: 'Facebook',  count: platforms.facebook,  color: '#1877F2' },
      { name: 'LinkedIn',  count: platforms.linkedin,  color: '#0A66C2' },
      { name: 'Twitter/X', count: platforms.twitter,   color: '#38BDF8' },
    ]

    const statData = [
      { name: 'Published', count: statuses.posted,    color: '#10B981' },
      { name: 'Scheduled', count: statuses.scheduled, color: '#3B82F6' },
      { name: 'Failed',    count: statuses.failed,    color: '#EF4444' },
      { name: 'Draft',     count: statuses.draft,     color: '#F59E0B' },
    ]

    return {
      activeUsersCount: activeUsers,
      postedCount: totalPosted,
      scheduledCount: statuses.scheduled || 0,
      failedCount: totalFailed,
      successRate: rate,
      platformChartData: platData,
      statusChartData: statData,
    }
  }, [users, posts])

  // ── Filtered data by search query ────────────────────────────────
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users
    const q = searchQuery.toLowerCase()
    return users.filter(u =>
      (u.full_name && u.full_name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.role && u.role.toLowerCase().includes(q)) ||
      (u.plan && u.plan.toLowerCase().includes(q))
    )
  }, [users, searchQuery])

  const filteredPosts = useMemo(() => {
    if (!searchQuery.trim()) return posts
    const q = searchQuery.toLowerCase()
    return posts.filter(p =>
      (p.caption && p.caption.toLowerCase().includes(q)) ||
      (p.platform && p.platform.toLowerCase().includes(q)) ||
      (p.status && p.status.toLowerCase().includes(q)) ||
      (p.users?.email && p.users.email.toLowerCase().includes(q))
    )
  }, [posts, searchQuery])

  const filteredLogs = useMemo(() => {
    if (!searchQuery.trim()) return logs
    const q = searchQuery.toLowerCase()
    return logs.filter(l =>
      (l.service && l.service.toLowerCase().includes(q)) ||
      (l.endpoint && l.endpoint.toLowerCase().includes(q)) ||
      (l.method && l.method.toLowerCase().includes(q)) ||
      String(l.status_code).includes(q)
    )
  }, [logs, searchQuery])

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center py-24 gap-3 bg-dark-200" style={{ backgroundColor: '#0c0e18' }}>
        <Spinner size="lg" />
        <p className="text-slate-400 text-sm">Loading admin telemetry & controls...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-dark-200 text-slate-100 pb-20" style={{ backgroundColor: '#0c0e18', background: 'linear-gradient(135deg, #0c0e18 0%, #10121e 50%, #141624 100%)', backgroundAttachment: 'fixed' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">

      {/* Header with Title and Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-500/20 to-brand-500/20 border border-red-500/30 flex items-center justify-center shadow-lg shadow-red-500/10">
            <ShieldCheck className="w-6 h-6 text-red-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white tracking-tight">Admin Panel</h1>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
                Super Admin
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Live platform metrics, user management, and system auditing.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchAdminData}
            disabled={refreshing}
            className="btn-secondary text-xs px-3.5 py-2 flex items-center gap-1.5"
            title="Refresh admin metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Syncing…' : 'Refresh'}</span>
          </button>

          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* ── 4 Top Metric Cards across full width ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users */}
        <div className="glass-card bg-gradient-to-br from-brand-500/10 via-brand-600/5 to-transparent border-brand-500/30 p-5 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Users</span>
            <div className="w-9 h-9 rounded-xl bg-brand-500/20 text-brand-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-white mb-1.5">{stats.total_users || users.length || 0}</p>
          <div className="flex items-center gap-1.5 text-xs text-brand-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{activeUsersCount} Active</span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400">{users.length - activeUsersCount} Disabled</span>
          </div>
        </div>

        {/* Total Posts */}
        <div className="glass-card bg-gradient-to-br from-emerald-500/10 via-emerald-600/5 to-transparent border-emerald-500/30 p-5 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Posts</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-white mb-1.5">{stats.total_posts || posts.length || 0}</p>
          <div className="flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
            <span>{postedCount} Published</span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400">{scheduledCount} Scheduled</span>
          </div>
        </div>

        {/* Connected Social Accounts */}
        <div className="glass-card bg-gradient-to-br from-purple-500/10 via-purple-600/5 to-transparent border-purple-500/30 p-5 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Social Accounts</span>
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <Share2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-white mb-1.5">{stats.total_social_accounts || 0}</p>
          <p className="text-xs text-purple-300 font-medium truncate">
            Meta, LinkedIn & Twitter Linked
          </p>
        </div>

        {/* Platform Reliability & Success */}
        <div className="glass-card bg-gradient-to-br from-amber-500/10 via-amber-600/5 to-transparent border-amber-500/30 p-5 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">System Success</span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-white mb-1.5">{successRate}%</p>
          <div className="flex items-center gap-1.5 text-xs text-amber-300 font-medium">
            <span>{logs.length} API Calls Tracked</span>
          </div>
        </div>
      </div>

      {/* ── Visual Analytics & Charts Section ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Chart 1: Platform Distribution Bar Chart */}
        <div className="glass-card p-6 border-white/10 shadow-xl">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-brand-400" /> Posts by Platform
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Content volume across supported social networks</p>
            </div>
            <span className="text-xs font-semibold text-slate-300 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
              {posts.length} Total
            </span>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={platformChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {platformChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-4 border-t border-white/5 text-center">
            {platformChartData.map(item => (
              <div key={item.name} className="px-2 py-1.5 rounded-lg bg-white/[0.03]">
                <p className="text-xs text-slate-400 font-medium">{item.name}</p>
                <p className="text-sm font-bold text-white" style={{ color: item.color }}>{item.count}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Chart 2: Status Breakdown Pie/Bar */}
        <div className="glass-card p-6 border-white/10 shadow-xl">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" /> Delivery Status & Health
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Live status of user automations and queue</p>
            </div>
            <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
              {successRate}% Success
            </span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {statusChartData.map((entry, index) => (
                    <Cell key={`cell-status-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-4 border-t border-white/5 text-center">
            {statusChartData.map(item => (
              <div key={item.name} className="px-2 py-1.5 rounded-lg bg-white/[0.03]">
                <p className="text-xs text-slate-400 font-medium">{item.name}</p>
                <p className="text-sm font-bold" style={{ color: item.color }}>{item.count}</p>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ── Tabs & Search Bar ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Navigation Tabs */}
        <div className="flex gap-2 p-1 rounded-xl bg-white/5 border border-white/10 w-fit">
          <button
            onClick={() => setTab('users')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              tab === 'users'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            👥 Users ({users.length})
          </button>

          <button
            onClick={() => setTab('posts')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              tab === 'posts'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            📅 All Posts ({posts.length})
          </button>

          <button
            onClick={() => setTab('logs')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              tab === 'logs'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            📋 API Logs ({logs.length})
          </button>
        </div>

        {/* Search Filter Input */}
        <div className="relative min-w-[260px]">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={`Search ${tab}...`}
            className="input-field text-xs pl-9.5 py-2.5 rounded-xl w-full"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-300"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* ── TAB 1: USERS TABLE ── */}
      {tab === 'users' && (
        <div className="table-container shadow-2xl">
          <div className="px-5 py-3.5 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-brand-400" />
              <span>Click on any user row to view their individual post activity & connected accounts.</span>
            </p>
            <span className="text-xs font-semibold text-slate-400">
              Showing {filteredUsers.length} of {users.length}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.01]">
                  <th className="table-header w-1/4">User</th>
                  <th className="table-header w-1/4">Email</th>
                  <th className="table-header w-1/8">Plan</th>
                  <th className="table-header w-1/8">Role</th>
                  <th className="table-header w-1/8">Joined</th>
                  <th className="table-header w-1/8">Account Status</th>
                  <th className="table-header w-1/12 text-right pr-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-cell text-center py-12 text-slate-500">
                      No users match your search query.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map(u => (
                    <UserRow key={u.id} u={u} onToggle={toggleUser} />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 2: POSTS TABLE (NEW!) ── */}
      {tab === 'posts' && (
        <div className="table-container shadow-2xl">
          <div className="px-5 py-3.5 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Full scheduled & published post history across all platform members.</span>
            </p>
            <span className="text-xs font-semibold text-slate-400">
              Showing {filteredPosts.length} of {posts.length}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.01]">
                  <th className="table-header w-1/10">Platform</th>
                  <th className="table-header w-2/5">Caption / Content</th>
                  <th className="table-header w-1/6">Scheduled At</th>
                  <th className="table-header w-1/8">Status</th>
                  <th className="table-header w-1/6">Author</th>
                </tr>
              </thead>
              <tbody>
                {filteredPosts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="table-cell text-center py-12 text-slate-500">
                      No posts match your search query.
                    </td>
                  </tr>
                ) : (
                  filteredPosts.map(p => (
                    <tr key={p.id} className="table-row">
                      <td className="table-cell">
                        <PlatformBadge platform={p.platform} />
                      </td>
                      <td className="table-cell font-medium text-white max-w-xs truncate" title={p.caption}>
                        {p.caption || <span className="text-slate-500 italic">No caption</span>}
                      </td>
                      <td className="table-cell text-xs text-slate-400">
                        {p.scheduled_at ? format(new Date(p.scheduled_at), 'MMM d, yyyy h:mm a') : '—'}
                      </td>
                      <td className="table-cell">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="table-cell text-xs text-slate-400 font-mono truncate">
                        {p.users?.email || p.user_id?.slice(0, 8) || 'System'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 3: API LOGS TABLE ── */}
      {tab === 'logs' && (
        <div className="table-container shadow-2xl">
          <div className="px-5 py-3.5 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-400" />
              <span>Real-time webhook and background API event telemetry.</span>
            </p>
            <span className="text-xs font-semibold text-slate-400">
              Showing {filteredLogs.length} of {logs.length}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.01]">
                  <th className="table-header">Service</th>
                  <th className="table-header">Endpoint</th>
                  <th className="table-header">Method</th>
                  <th className="table-header">HTTP Status</th>
                  <th className="table-header">Duration</th>
                  <th className="table-header">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-cell text-center py-12 text-slate-500">
                      No logs found.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map(log => (
                    <tr key={log.id} className="table-row">
                      <td className="table-cell">
                        <span className="badge badge-purple uppercase text-[10px] font-bold">
                          {log.service || 'api'}
                        </span>
                      </td>
                      <td className="table-cell font-mono text-xs text-slate-300">
                        {log.endpoint}
                      </td>
                      <td className="table-cell">
                        <span className={`badge text-[10px] uppercase font-bold ${
                          log.method === 'POST' ? 'badge-green' :
                          log.method === 'DELETE' ? 'badge-red' :
                          log.method === 'PUT' ? 'badge-yellow' : 'badge-blue'
                        }`}>
                          {log.method}
                        </span>
                      </td>
                      <td className="table-cell">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                          log.status_code < 400
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}>
                          {log.status_code}
                        </span>
                      </td>
                      <td className="table-cell text-xs text-slate-400 font-mono">
                        {log.duration_ms ? `${log.duration_ms}ms` : '—'}
                      </td>
                      <td className="table-cell text-xs text-slate-400">
                        {format(new Date(log.created_at), 'MMM d, h:mm:ss a')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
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
