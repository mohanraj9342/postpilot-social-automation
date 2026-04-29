import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Calendar, Zap, MessageSquare,
  BarChart3, Bell, Settings, LogOut, Bot, X
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const NAV_ITEMS = [
  { to: '/dashboard',     icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/scheduler',     icon: Calendar,        label: 'Scheduler' },
  { to: '/automation',    icon: Zap,             label: 'Automation' },
  { to: '/inbox',         icon: MessageSquare,   label: 'DM Inbox' },
  { to: '/analytics',     icon: BarChart3,       label: 'Analytics' },
  { to: '/notifications', icon: Bell,            label: 'Notifications' },
]

const BOTTOM_ITEMS = [
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export default function Sidebar({ open, onClose }) {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  return (
    <aside
      className={`
        fixed lg:relative inset-y-0 left-0 z-30 w-64 shrink-0 flex flex-col
        bg-dark-300/95 backdrop-blur-xl border-r border-white/5
        transition-transform duration-300 ease-in-out
        ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}
    >
      {/* Logo */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-400 to-purple-500 flex items-center justify-center shadow-lg">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-base font-bold text-white">PostPilot</span>
            <p className="text-[10px] text-slate-500 leading-none">Automation Platform</p>
          </div>
        </div>
        <button className="btn-icon lg:hidden" onClick={onClose}>
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <p className="px-3 py-2 text-[10px] font-semibold text-slate-600 uppercase tracking-wider">Main</p>
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => isActive ? 'nav-item-active' : 'nav-item'}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}

        <div className="divider" />
        <p className="px-3 py-2 text-[10px] font-semibold text-slate-600 uppercase tracking-wider">System</p>
        {BOTTOM_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => isActive ? 'nav-item-active' : 'nav-item'}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User footer */}
      <div className="px-3 py-4 border-t border-white/5">
        <div className="flex items-center gap-3 px-2 py-2 mb-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-400 to-purple-500 flex items-center justify-center text-xs font-bold text-white shrink-0">
            {(profile?.full_name?.[0] || 'U').toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-200 truncate">{profile?.full_name || 'User'}</p>
            <p className="text-[11px] text-slate-500 truncate">{profile?.plan || 'free'} plan</p>
          </div>
        </div>
        <button onClick={handleSignOut} className="btn-ghost w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-500/10">
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </aside>
  )
}
