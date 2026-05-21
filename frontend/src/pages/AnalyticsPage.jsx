import { useEffect, useState } from 'react'
import { analyticsAPI } from '../services/api'
import { BarChart3, TrendingUp, Eye, Heart, MessageCircle, Share2, RefreshCw } from 'lucide-react'
import { Spinner, StatCard } from '../components/UIComponents'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend
} from 'recharts'
import { format } from 'date-fns'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="glass-card p-3 text-xs border-brand-500/30 shadow-xl">
      <p className="text-slate-400 mb-1 font-medium">{label}</p>
      {payload.map(p => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: <strong>{p.value?.toLocaleString()}</strong>
        </p>
      ))}
    </div>
  )
}

export default function AnalyticsPage() {
  const [data, setData]     = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [range, setRange]     = useState(30)
  const [platform, setPlatform] = useState('')

  const fetchData = () => {
    setLoading(true)
    analyticsAPI.getEngagement({ days: range, platform: platform || undefined })
      .then(r => setData(r.data || []))
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchData() }, [range, platform])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await analyticsAPI.refreshAnalytics()
      // Re-fetch data after refresh
      await fetchData()
    } catch (err) {
      console.error('Refresh failed:', err)
    } finally {
      setRefreshing(false)
    }
  }

  const chartData = [...data].reverse().map(a => ({
    date: format(new Date(a.metric_date), 'MMM d'),
    Likes: a.likes || 0,
    Comments: a.comments || 0,
    Shares: a.shares || 0,
    Impressions: a.impressions || 0,
    Reach: a.reach || 0,
  }))

  // Aggregate totals
  const totals = data.reduce((acc, a) => ({
    impressions: acc.impressions + (a.impressions || 0),
    reach: acc.reach + (a.reach || 0),
    likes: acc.likes + (a.likes || 0),
    comments: acc.comments + (a.comments || 0),
    shares: acc.shares + (a.shares || 0),
    saves: acc.saves + (a.saves || 0),
  }), { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0, saves: 0 })

  return (
    <div>
      <div className="page-header flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-brand-400" /> Analytics
          </h1>
          <p className="page-subtitle">Track engagement across all your connected social accounts.</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="btn-secondary flex items-center gap-2 text-xs"
            title="Fetch real analytics from Instagram & Facebook"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Data'}
          </button>
          <select
            value={platform}
            onChange={e => setPlatform(e.target.value)}
            className="select-field w-40"
          >
            <option value="">All Platforms</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="linkedin">LinkedIn</option>
          </select>
          <div className="flex bg-white/5 border border-white/10 rounded-xl overflow-hidden">
            {[7, 30, 90].map(d => (
              <button
                key={d}
                onClick={() => setRange(d)}
                className={`px-3 py-2 text-xs font-semibold transition-all ${
                  range === d ? 'bg-brand-500 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Eye}           label="Total Impressions" value={totals.impressions.toLocaleString()} color="brand" />
        <StatCard icon={TrendingUp}    label="Total Reach"       value={totals.reach.toLocaleString()}       color="green" />
        <StatCard icon={Heart}         label="Total Likes"       value={totals.likes.toLocaleString()}       color="purple" />
        <StatCard icon={MessageCircle} label="Total Comments"    value={totals.comments.toLocaleString()}    color="amber" />
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : chartData.length === 0 ? (
        <div className="glass-card text-center py-16">
          <p className="text-slate-500">No analytics data yet. Connect an account and post content.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Impressions + Reach Area Chart */}
          <div className="glass-card lg:col-span-2">
            <h2 className="text-sm font-semibold text-white mb-4">Impressions & Reach</h2>
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="gImpressions" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#1a60e8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#1a60e8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gReach" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
                <Area type="monotone" dataKey="Impressions" stroke="#1a60e8" fill="url(#gImpressions)" strokeWidth={2} />
                <Area type="monotone" dataKey="Reach"       stroke="#10b981" fill="url(#gReach)"       strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Engagement Bar Chart */}
          <div className="glass-card">
            <h2 className="text-sm font-semibold text-white mb-4">Engagement Breakdown</h2>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
                <Bar dataKey="Likes"    fill="#1a60e8" radius={[4,4,0,0]} />
                <Bar dataKey="Comments" fill="#a855f7" radius={[4,4,0,0]} />
                <Bar dataKey="Shares"   fill="#10b981" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Summary Table */}
          <div className="glass-card">
            <h2 className="text-sm font-semibold text-white mb-4">Summary ({range} days)</h2>
            <div className="space-y-3">
              {[
                { label: 'Likes',     val: totals.likes,     icon: '❤️' },
                { label: 'Comments',  val: totals.comments,  icon: '💬' },
                { label: 'Shares',    val: totals.shares,    icon: '🔁' },
                { label: 'Saves',     val: totals.saves,     icon: '🔖' },
              ].map(({ label, val, icon }) => (
                <div key={label} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                  <span className="text-sm text-slate-400">{icon} {label}</span>
                  <span className="text-sm font-semibold text-white">{val.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
