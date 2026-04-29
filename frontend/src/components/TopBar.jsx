import { Menu, Bell, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useState, useEffect } from 'react'
import { notificationsAPI } from '../services/api'

export default function TopBar({ onMenuClick }) {
  const { profile } = useAuth()
  const navigate    = useNavigate()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    notificationsAPI.getAll({ unread_only: true })
      .then(r => setUnread(r.data?.length || 0))
      .catch(() => {})
  }, [])

  return (
    <header className="h-16 flex items-center gap-4 px-6 border-b border-white/5 bg-dark-300/40 backdrop-blur-sm shrink-0">
      {/* Mobile menu toggle */}
      <button className="btn-icon lg:hidden" onClick={onMenuClick}>
        <Menu className="w-5 h-5" />
      </button>

      {/* Search (decorative for now) */}
      <div className="flex-1 max-w-md hidden sm:flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm text-slate-500">
        <Search className="w-4 h-4 shrink-0" />
        <span>Search…</span>
      </div>

      <div className="flex items-center gap-2 ml-auto">
        {/* Notification bell */}
        <button
          onClick={() => navigate('/notifications')}
          className="btn-icon relative"
          aria-label="Notifications"
        >
          <Bell className="w-5 h-5" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-brand-500 text-[10px] font-bold text-white flex items-center justify-center">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>

        {/* Avatar */}
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-400 to-purple-500 flex items-center justify-center text-xs font-bold text-white cursor-pointer"
          onClick={() => navigate('/settings')}
        >
          {(profile?.full_name?.[0] || 'U').toUpperCase()}
        </div>
      </div>
    </header>
  )
}
