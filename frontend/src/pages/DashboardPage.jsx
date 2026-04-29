import { useEffect, useState } from 'react'
import { analyticsAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { StatCard, PlatformBadge, StatusBadge, Spinner } from '../components/UIComponents'
import {
  Calendar, Sparkles, MessageSquare, TrendingUp, Users,
  CheckCircle, XCircle, Clock, BarChart3
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts'
import { format } from 'date-fns'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="glass-card p-3 text-xs border-brand-500/30">
      <p className="text-slate-400 mb-1">{label}</p>
      {payload.map(p => (
        <p key={p.name} style={{ color: p.color }}>{p.name}: <strong>{p.value}</strong></p>
      ))}
    </div>
  )
}

export default function DashboardPage() {
  const { profile } = useAuth()
  const [data, setData]     = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    analyticsAPI.getDashboard()
      .then(r => setData(r.data))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const greeting = () => {
    const h = new Date().getHours()
    if (h < 12) return 'Good morning'
    if (h < 17) return 'Good afternoon'
    return 'Good evening'
  }

  // Prepare chart data
  const chartData = (data?.analytics || []).reverse().map(a => ({
    date: format(new Date(a.metric_date || Date.now()), 'MMM d'),
    Likes: a.likes || 0,
    Comments: a.comments || 0,
    Impressions: a.impressions || 0,
  }))

  if (loading) {
    return <div className="flex items-center justify-center h-64"><Spinner size="lg" /></div>
  }

  const stats = data?.post_stats || {}

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <h1 className="page-title">
          {greeting()}, <span className="text-brand-400">{profile?.full_name?.split(' ')[0] || 'there'}</span> 👋
        </h1>
        <p className="page-subtitle">Here's what's happening across your social accounts.</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Calendar}     label="Scheduled Posts"   value={stats.scheduled || 0} color="brand" />
        <StatCard icon={CheckCircle}  label="Posts Published"   value={stats.posted || 0}    color="green" />
        <StatCard icon={Users}        label="Connected Accounts" value={data?.connected_accounts || 0} color="purple" />
        <StatCard icon={Sparkles}     label="AI Content Generated" value={data?.content_generated || 0} color="amber" />
      </div>

      {/* Charts + Recent Posts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Engagement Chart */}
        <div className="glass-card lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-brand-400" />
              Engagement Overview
            </h2>
            <span className="badge badge-gray">Last 30 days</span>
          </div>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorLikes" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1a60e8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#1a60e8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorComments" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a855f7" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="Likes"    stroke="#1a60e8" fill="url(#colorLikes)"    strokeWidth={2} />
                <Area type="monotone" dataKey="Comments" stroke="#a855f7" fill="url(#colorComments)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-56 flex items-center justify-center text-slate-500 text-sm">
              No analytics data yet. Connect an account and post to see metrics.
            </div>
          )}
        </div>

        {/* Post Status donut */}
        <div className="glass-card">
          <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand-400" />
            Post Status
          </h2>
          <div className="space-y-3">
            {[
              { label: 'Scheduled', val: stats.scheduled || 0, color: 'bg-brand-500' },
              { label: 'Published', val: stats.posted || 0,    color: 'bg-emerald-500' },
              { label: 'Failed',    val: stats.failed || 0,    color: 'bg-red-500' },
              { label: 'Cancelled', val: stats.cancelled || 0, color: 'bg-slate-500' },
            ].map(({ label, val, color }) => {
              const pct = stats.total ? Math.round((val / stats.total) * 100) : 0
              return (
                <div key={label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">{label}</span>
                    <span className="text-slate-300 font-medium">{val}</span>
                  </div>
                  <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div className={`h-full ${color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Recent Posts + DMs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Posts */}
        <div className="glass-card">
          <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-400" />
            Recent Posts
          </h2>
          <div className="space-y-3">
            {(data?.recent_posts || []).length === 0 && (
              <p className="text-slate-500 text-sm text-center py-6">No posts yet</p>
            )}
            {(data?.recent_posts || []).map(post => (
              <div key={post.id} className="flex items-start gap-3 p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors">
                <PlatformBadge platform={post.platform} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-300 truncate">{post.caption}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {format(new Date(post.scheduled_at), 'MMM d, h:mm a')}
                  </p>
                </div>
                <StatusBadge status={post.status} />
              </div>
            ))}
          </div>
        </div>

        {/* Recent DMs */}
        <div className="glass-card">
          <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-brand-400" />
            Recent DMs
            {data?.unread_notifications > 0 && (
              <span className="badge badge-red ml-auto">{data.unread_notifications} unread</span>
            )}
          </h2>
          <div className="space-y-3">
            {(data?.recent_dms || []).length === 0 && (
              <p className="text-slate-500 text-sm text-center py-6">No unread DMs</p>
            )}
            {(data?.recent_dms || []).map(dm => (
              <div key={dm.id} className="flex items-start gap-3 p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-500 to-slate-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
                  {(dm.sender_name?.[0] || '?').toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-300">{dm.sender_name || 'Unknown'}</p>
                  <p className="text-xs text-slate-500 truncate">{dm.message_text}</p>
                </div>
                <PlatformBadge platform={dm.platform} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
