import { useEffect, useState } from 'react'
import { automationAPI } from '../services/api'
import { useToast } from '../context/NotificationContext'
import { MessageSquare, Loader2, CheckCircle, Flag, Send, Bot, Trash2 } from 'lucide-react'
import { EmptyState, PlatformBadge, StatusBadge, Spinner, Modal } from '../components/UIComponents'
import { format } from 'date-fns'

export default function InboxPage() {
  const { toast } = useToast()
  const [dms, setDMs]         = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [sendLoading, setSendLoading] = useState(false)
  const [editReply, setEditReply] = useState('')
  const [filterStatus, setFilter] = useState('all')

  useEffect(() => {
    automationAPI.getDMs()
      .then(r => setDMs(r.data || []))
      .finally(() => setLoading(false))
  }, [])

  async function generateReply(dm) {
    setSelected(dm)
    setEditReply(dm.ai_reply || '')
    setAiLoading(true)
    try {
      const res = await automationAPI.generateReply(dm.id, {})
      const updated = { ...dm, ...res.data.reply, ai_reply: res.data.reply.reply, ai_reply_status: res.data.flagged ? 'flagged' : 'pending' }
      setDMs(prev => prev.map(d => d.id === dm.id ? updated : d))
      setSelected(updated)
      setEditReply(res.data.reply.reply)
      if (res.data.flagged) toast('Low confidence — please review before sending', 'warning')
      else toast('AI reply generated! ✨', 'success')
    } catch {
      toast('Failed to generate reply', 'error')
    } finally {
      setAiLoading(false)
    }
  }

  async function sendReply(dm) {
    setSendLoading(true)
    try {
      await automationAPI.approveReply(dm.id, { reply: editReply })
      const updated = { ...dm, ai_reply_status: 'sent', ai_reply: editReply }
      setDMs(prev => prev.map(d => d.id === dm.id ? updated : d))
      setSelected(updated)
      toast('Reply sent! 🚀', 'success')
    } catch {
      toast('Failed to send reply', 'error')
    } finally {
      setSendLoading(false)
    }
  }

  async function deleteDM(e, dm) {
    e.stopPropagation()
    if (!confirm('Delete this message? This cannot be undone.')) return
    try {
      await automationAPI.deleteDM(dm.id)
      setDMs(prev => prev.filter(d => d.id !== dm.id))
      if (selected?.id === dm.id) setSelected(null)
      toast('Message deleted', 'success')
    } catch {
      toast('Failed to delete message', 'error')
    }
  }

  const filtered = filterStatus === 'all' ? dms : dms.filter(d => d.ai_reply_status === filterStatus)

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title flex items-center gap-2">
          <MessageSquare className="w-6 h-6 text-brand-400" /> DM Inbox
        </h1>
        <p className="page-subtitle">Read, manage, and AI-reply to DMs from all platforms.</p>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {['all', 'pending', 'flagged', 'sent', 'rejected'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-all
              ${filterStatus === f
                ? 'bg-brand-500/30 border-brand-500/50 text-brand-300'
                : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'}`}
          >
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No DMs" description="Incoming DMs from connected accounts will appear here." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map(dm => (
            <div key={dm.id} className={`glass-card cursor-pointer hover:border-brand-500/30 transition-all ${selected?.id === dm.id ? 'border-brand-500/50' : ''}`}
              onClick={() => { setSelected(dm); setEditReply(dm.ai_reply || '') }}>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-slate-500 to-slate-700 flex items-center justify-center text-sm font-bold text-white shrink-0">
                  {(dm.sender_name?.[0] || '?').toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm text-white">{dm.sender_name || 'Unknown'}</span>
                    <PlatformBadge platform={dm.platform} />
                  </div>
                  <p className="text-sm text-slate-400 line-clamp-2">{dm.message_text}</p>
                  <p className="text-xs text-slate-600 mt-1">{format(new Date(dm.received_at), 'MMM d, h:mm a')}</p>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  <StatusBadge status={dm.ai_reply_status || 'pending'} />
                  <button
                    onClick={(e) => deleteDM(e, dm)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                    title="Delete message"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {selected?.id === dm.id && (
                <div className="mt-4 pt-4 border-t border-white/10" onClick={e => e.stopPropagation()}>
                    <div className="mb-3">
                      <div className="flex items-center gap-2 mb-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-brand-400" />
                        <span className="text-xs text-slate-400">Reply Draft
                          {dm.ai_confidence && (
                            <span className={`ml-2 font-semibold ${dm.ai_confidence >= 0.7 ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {Math.round(dm.ai_confidence * 100)}% AI confidence
                            </span>
                          )}
                        </span>
                        {dm.flagged_for_review && <Flag className="w-3.5 h-3.5 text-amber-400" />}
                      </div>
                      <textarea
                        value={editReply}
                        onChange={e => setEditReply(e.target.value)}
                        rows={3}
                        className="textarea-field text-xs"
                        placeholder="Type your reply here..."
                      />
                    </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => generateReply(dm)}
                      disabled={aiLoading}
                      className="btn-secondary text-xs flex-1 justify-center"
                    >
                      {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
                      {dm.ai_reply ? 'Regenerate' : 'Generate AI Reply'}
                    </button>
                    {dm.ai_reply_status !== 'sent' && (
                      <button
                        onClick={() => sendReply(dm)}
                        disabled={sendLoading || !editReply}
                        className="btn-primary text-xs flex-1 justify-center"
                      >
                        {sendLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        Send Reply
                      </button>
                    )}
                    {dm.ai_reply_status === 'sent' && (
                      <span className="badge-green flex items-center gap-1 px-3">
                        <CheckCircle className="w-3.5 h-3.5" /> Sent
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
