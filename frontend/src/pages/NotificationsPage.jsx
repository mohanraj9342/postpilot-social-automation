import { useEffect, useState } from 'react'
import { notificationsAPI } from '../services/api'
import { useToast } from '../context/NotificationContext'
import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import { EmptyState, Spinner } from '../components/UIComponents'
import { format } from 'date-fns'

const TYPE_ICONS = {
  post_success:     '✅',
  post_failed:      '❌',
  new_dm:           '📩',
  automation_trigger: '⚡',
  ai_reply_failed:  '🤖',
  account_connected: '🔗',
  system:           '🔔',
}

export default function NotificationsPage() {
  const { toast } = useToast()
  const [notifs, setNotifs]   = useState([])
  const [loading, setLoading] = useState(true)

  const fetchNotifs = () => {
    setLoading(true)
    notificationsAPI.getAll()
      .then(r => setNotifs(r.data || []))
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchNotifs() }, [])

  async function markAllRead() {
    try {
      await notificationsAPI.markAllRead()
      setNotifs(prev => prev.map(n => ({ ...n, is_read: true })))
      toast('All marked as read', 'success')
    } catch { toast('Failed', 'error') }
  }

  async function markRead(id) {
    try {
      await notificationsAPI.markRead(id)
      setNotifs(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n))
    } catch {}
  }

  async function deleteNotif(id) {
    try {
      await notificationsAPI.delete(id)
      setNotifs(prev => prev.filter(n => n.id !== id))
    } catch { toast('Failed to delete', 'error') }
  }

  const unreadCount = notifs.filter(n => !n.is_read).length

  return (
    <div>
      <div className="page-header flex items-start justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Bell className="w-6 h-6 text-brand-400" /> Notifications
            {unreadCount > 0 && (
              <span className="badge badge-red">{unreadCount} unread</span>
            )}
          </h1>
          <p className="page-subtitle">In-app alerts for posts, DMs, automation triggers and AI replies.</p>
        </div>
        {unreadCount > 0 && (
          <button onClick={markAllRead} className="btn-secondary">
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : notifs.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" description="You're all caught up! Notifications will appear here when activity happens." />
      ) : (
        <div className="space-y-2">
          {notifs.map(n => (
            <div
              key={n.id}
              onClick={() => !n.is_read && markRead(n.id)}
              className={`glass-card p-4 flex items-start gap-4 transition-all cursor-pointer
                ${!n.is_read ? 'border-brand-500/30 bg-brand-500/5' : 'hover:bg-white/5'}`}
            >
              <div className="text-2xl shrink-0">{TYPE_ICONS[n.type] || '🔔'}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <p className={`text-sm font-semibold ${!n.is_read ? 'text-white' : 'text-slate-300'}`}>
                    {n.title}
                  </p>
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-brand-500 shrink-0" />}
                </div>
                <p className="text-sm text-slate-400">{n.message}</p>
                <p className="text-xs text-slate-600 mt-1">{format(new Date(n.created_at), 'MMM d, h:mm a')}</p>
              </div>
              <button
                onClick={e => { e.stopPropagation(); deleteNotif(n.id) }}
                className="btn-icon shrink-0 text-slate-600 hover:text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
