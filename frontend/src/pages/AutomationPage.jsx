import { useEffect, useState, useCallback } from 'react'
import { useForm } from 'react-hook-form'
import { automationAPI, authAPI } from '../services/api'
import { useToast } from '../context/NotificationContext'
import { Zap, Plus, Trash2, ToggleLeft, ToggleRight, Loader2 } from 'lucide-react'
import { EmptyState, Modal, StatusBadge, Spinner } from '../components/UIComponents'

const TRIGGER_TYPES = ['comment_keyword', 'dm_keyword', 'new_follower', 'post_mention']
const ACTION_TYPES  = ['reply_comment', 'send_dm', 'both']

export default function AutomationPage() {
  const { toast } = useToast()
  const [rules, setRules]     = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading]   = useState(true)
  const [modal, setModal]       = useState(false)
  const [saving, setSaving]     = useState(false)
  const { register, handleSubmit, reset, watch } = useForm({
    defaultValues: { trigger_type: 'comment_keyword', action_type: 'reply_comment', use_ai_reply: false }
  })

  const loadData = useCallback(() => {
    return Promise.all([automationAPI.getRules(), authAPI.getSocialAccounts()])
      .then(([r, a]) => { setRules(r.data || []); setAccounts(a.data || []) })
  }, [])

  useEffect(() => {
    loadData().finally(() => setLoading(false))

    // ── Auto-poll every 30 s so rule trigger counts update without a manual refresh ──
    const POLL_MS = 30_000
    let intervalId = null

    function startPoll() {
      intervalId = setInterval(() => {
        if (!document.hidden) loadData()
      }, POLL_MS)
    }

    function handleVisibility() {
      if (document.hidden) {
        clearInterval(intervalId)
        intervalId = null
      } else {
        loadData()
        startPoll()
      }
    }

    startPoll()
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [loadData])

  async function onCreate(data) {
    setSaving(true)
    try {
      const payload = {
        ...data,
        trigger_keywords: data.keywords?.split(',').map(k => k.trim()).filter(Boolean) || [],
        use_ai_reply: data.use_ai_reply === 'true' || data.use_ai_reply === true,
      }
      const res = await automationAPI.createRule(payload)
      setRules(prev => [res.data.data, ...prev])
      toast('Automation rule created! ⚡', 'success')
      setModal(false); reset()
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to create rule', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggleRule(id, current) {
    try {
      await automationAPI.updateRule(id, { is_active: !current })
      setRules(prev => prev.map(r => r.id === id ? { ...r, is_active: !current } : r))
      toast(`Rule ${!current ? 'activated' : 'paused'}`, 'info')
    } catch { toast('Failed to toggle', 'error') }
  }

  async function deleteRule(id) {
    try {
      await automationAPI.deleteRule(id)
      setRules(prev => prev.filter(r => r.id !== id))
      toast('Rule deleted', 'info')
    } catch { toast('Failed to delete', 'error') }
  }

  return (
    <div>
      <div className="page-header flex items-start justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Zap className="w-6 h-6 text-amber-400" /> Automation Rules
          </h1>
          <p className="page-subtitle">Create keyword-triggered rules to auto-reply to comments and DMs.</p>
        </div>
        <button onClick={() => setModal(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Rule
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : rules.length === 0 ? (
        <EmptyState
          icon={Zap}
          title="No automation rules"
          description="Create your first rule to auto-reply when someone comments 'price', 'info', etc."
          action={<button onClick={() => setModal(true)} className="btn-primary"><Plus className="w-4 h-4" />Add Rule</button>}
        />
      ) : (
        <div className="grid gap-4">
          {rules.map(rule => (
            <div key={rule.id} className={`glass-card border-l-4 transition-all ${rule.is_active ? 'border-l-amber-500' : 'border-l-slate-600'}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2 flex-wrap">
                    <h3 className="font-semibold text-white">{rule.rule_name}</h3>
                    <span className="badge badge-yellow capitalize">{rule.trigger_type.replace('_', ' ')}</span>
                    <span className="badge badge-purple capitalize">{rule.action_type.replace('_', ' ')}</span>
                    {rule.use_ai_reply && <span className="badge badge-blue">🤖 AI Reply</span>}
                  </div>

                  {rule.trigger_keywords?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      <span className="text-xs text-slate-500 mr-1">Keywords:</span>
                      {rule.trigger_keywords.map(kw => (
                        <span key={kw} className="px-2 py-0.5 rounded-full bg-white/10 text-xs text-slate-300 font-mono">
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    {rule.reply_template && (
                      <div>
                        <span className="label mb-1">Comment Reply</span>
                        <p className="text-slate-400 text-xs bg-white/5 rounded-lg p-2">{rule.reply_template}</p>
                      </div>
                    )}
                    {rule.dm_template && (
                      <div>
                        <span className="label mb-1">DM Template</span>
                        <p className="text-slate-400 text-xs bg-white/5 rounded-lg p-2">{rule.dm_template}</p>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 mt-3">Triggered {rule.trigger_count || 0} times</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => toggleRule(rule.id, rule.is_active)} className="btn-icon" title={rule.is_active ? 'Pause' : 'Activate'}>
                    {rule.is_active
                      ? <ToggleRight className="w-5 h-5 text-amber-400" />
                      : <ToggleLeft  className="w-5 h-5 text-slate-500" />}
                  </button>
                  <button onClick={() => deleteRule(rule.id)} className="btn-icon text-red-400 hover:bg-red-500/10">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Rule Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title="Create Automation Rule" size="lg">
        <form onSubmit={handleSubmit(onCreate)} className="space-y-4">
          <div>
            <label className="label">Social Account *</label>
            <select {...register('social_account_id', { required: true })} className="select-field">
              <option value="" className="bg-dark-300">-- Select Account --</option>
              {accounts.map(a => (
                <option key={a.id} value={a.id} className="bg-dark-300">
                  {a.platform} — {a.account_username || a.account_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Rule Name *</label>
            <input {...register('rule_name', { required: true })} className="input-field" placeholder="e.g. Reply to price inquiries" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Trigger Type</label>
              <select {...register('trigger_type')} className="select-field">
                {TRIGGER_TYPES.map(t => <option key={t} value={t} className="bg-dark-300">{t.replaceAll('_', ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Action Type</label>
              <select {...register('action_type')} className="select-field">
                {ACTION_TYPES.map(t => <option key={t} value={t} className="bg-dark-300">{t.replaceAll('_', ' ')}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Trigger Keywords (comma separated)</label>
            <input {...register('keywords')} className="input-field" placeholder="price, info, link, order" />
          </div>

          <div>
            <label className="label">Comment Reply Template</label>
            <textarea {...register('reply_template')} rows={2} className="textarea-field" placeholder="Hi! Thanks for your comment. Please check the link in bio 👆" />
          </div>

          <div>
            <label className="label">DM Template</label>
            <textarea {...register('dm_template')} rows={2} className="textarea-field" placeholder="Hi {{name}}! Here's the info you asked for…" />
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
            <input type="checkbox" {...register('use_ai_reply')} id="use_ai" className="w-4 h-4 accent-brand-500" />
            <label htmlFor="use_ai" className="text-sm text-slate-300 cursor-pointer">
              🤖 Use PostPilot AI to generate replies (instead of template)
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setModal(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              Create Rule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
