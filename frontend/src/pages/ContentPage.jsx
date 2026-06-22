import { useState, useCallback } from 'react'
import { useForm } from 'react-hook-form'
import { contentAPI } from '../services/api'
import { useToast } from '../context/NotificationContext'
import { Sparkles, Copy, RefreshCw, Save, Loader2, History, Trash2, Clock, ChevronDown, ChevronUp } from 'lucide-react'
import { Spinner, PlatformBadge, EmptyState } from '../components/UIComponents'
import { format } from 'date-fns'

const PLATFORMS  = ['instagram', 'facebook', 'linkedin']
const TONES      = ['professional', 'casual', 'humorous', 'inspirational', 'educational', 'persuasive']
const CATEGORIES = ['marketing', 'lifestyle', 'technology', 'health', 'business', 'education', 'entertainment', 'food', 'travel', 'fashion']

// ── Copy button ────────────────────────────────────────────────────
function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(Array.isArray(text) ? text.join(' ') : text)
    setCopied(true); setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button onClick={copy} className="btn-ghost text-xs flex items-center gap-1">
      {copied ? '✓ Copied' : <><Copy className="w-3.5 h-3.5" /> Copy</>}
    </button>
  )
}

// ── Content block ──────────────────────────────────────────────────
function ContentBlock({ label, content, mono = false }) {
  if (!content) return null
  const display = Array.isArray(content) ? content.map(h => `#${h}`).join(' ') : content
  return (
    <div className="p-4 rounded-xl bg-white/5 border border-white/10">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{label}</span>
        <CopyButton text={display} />
      </div>
      <p className={`text-sm text-slate-200 whitespace-pre-wrap leading-relaxed ${mono ? 'font-mono text-xs' : ''}`}>
        {display}
      </p>
    </div>
  )
}

// ── History card (expandable) ─────────────────────────────────────
function HistoryCard({ item, onDelete }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="glass-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setOpen(v => !v)}>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <PlatformBadge platform={item.platform} />
            <span className="badge badge-gray capitalize text-[10px]">{item.tone}</span>
            <span className="badge badge-gray capitalize text-[10px]">{item.category}</span>
          </div>
          <p className="text-sm font-semibold text-white truncate">{item.topic}</p>
          {item.caption && (
            <p className="text-xs text-slate-400 mt-1 line-clamp-2">{item.caption}</p>
          )}
          <p className="text-xs text-slate-600 mt-1.5 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {format(new Date(item.created_at), 'MMM d, yyyy h:mm a')}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={() => setOpen(v => !v)} className="btn-icon text-slate-400">
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button onClick={() => onDelete(item.id)} className="btn-icon text-red-400 hover:bg-red-500/10">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
          <ContentBlock label="Caption"        content={item.caption} />
          <ContentBlock label="Short Post"     content={item.short_post} />
          <ContentBlock label="Long Post"      content={item.long_post} />
          <ContentBlock label="Hashtags"       content={item.hashtags} />
          <ContentBlock label="CTA"            content={item.cta} />
          <ContentBlock label="Best Time"      content={item.suggested_time} />
          <ContentBlock label="Image Prompt"   content={item.image_prompt} mono />
        </div>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────
export default function ContentPage() {
  const { toast } = useToast()
  const { register, handleSubmit, formState: { errors }, watch } = useForm({
    defaultValues: { platform: 'instagram', tone: 'professional', category: 'marketing' }
  })

  const [tab, setTab]       = useState('generate')  // 'generate' | 'history'
  const [result, setResult] = useState(null)
  const [loading, setLoading]  = useState(false)
  const [saving, setSaving]    = useState(false)
  const [history, setHistory]  = useState([])
  const [histLoading, setHistLoading] = useState(false)
  const [histPage, setHistPage] = useState(1)
  const [hasMore, setHasMore]  = useState(true)

  const fetchHistory = useCallback(async (page = 1, reset = false) => {
    setHistLoading(true)
    try {
      const res = await contentAPI.getHistory({ page, limit: 10 })
      const items = res.data?.data || []
      setHistory(prev => reset ? items : [...prev, ...items])
      setHasMore(items.length === 10)
      setHistPage(page)
    } catch {
      toast('Failed to load history', 'error')
    } finally {
      setHistLoading(false)
    }
  }, [toast])

  function handleTabSwitch(t) {
    setTab(t)
    if (t === 'history' && history.length === 0) fetchHistory(1, true)
  }

  async function onGenerate(data) {
    setLoading(true)
    try {
      const res = await contentAPI.generate(data)
      setResult({ ...res.data.content, _formData: data })
      toast('Content generated! ✨', 'success')
    } catch (err) {
      toast(err.response?.data?.error || 'Generation failed', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    if (!result) return
    setSaving(true)
    try {
      await contentAPI.save({
        ...result,
        topic:    result._formData?.topic,
        category: result._formData?.category,
        audience: result._formData?.audience,
        tone:     result._formData?.tone,
        platform: result._formData?.platform,
      })
      toast('Saved to history! 💾', 'success')
      if (tab === 'history') fetchHistory(1, true)
    } catch {
      toast('Failed to save', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id) {
    try {
      await contentAPI.deleteHistory(id)
      setHistory(prev => prev.filter(h => h.id !== id))
      toast('Deleted', 'info')
    } catch {
      toast('Failed to delete', 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-brand-400" /> AI Content Generator
        </h1>
        <p className="page-subtitle">Let PostPilot AI craft the perfect social media content for you.</p>
      </div>

      {/* Tab switcher */}
      <div className="flex bg-white/5 border border-white/10 rounded-xl p-1 w-fit mb-6">
        {[
          { id: 'generate', label: '✨ Generate', },
          { id: 'history',  label: '📋 History',  },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => handleTabSwitch(t.id)}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all duration-200
              ${tab === t.id ? 'bg-brand-500 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── GENERATE TAB ── */}
      {tab === 'generate' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Form */}
          <div className="glass-card">
            <h2 className="text-base font-semibold text-white mb-5">Content Brief</h2>
            <form onSubmit={handleSubmit(onGenerate)} className="space-y-4">
              <div>
                <label className="label">Topic *</label>
                <input {...register('topic', { required: 'Topic is required' })} className="input-field" placeholder="e.g. Summer sale on fitness gear" />
                {errors.topic && <p className="text-xs text-red-400 mt-1">{errors.topic.message}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Platform</label>
                  <select {...register('platform')} className="select-field">
                    {PLATFORMS.map(p => <option key={p} value={p} className="bg-dark-300 capitalize">{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Category</label>
                  <select {...register('category')} className="select-field">
                    {CATEGORIES.map(c => <option key={c} value={c} className="bg-dark-300 capitalize">{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Target Audience</label>
                <input {...register('audience')} className="input-field" placeholder="e.g. Fitness enthusiasts aged 18-35" />
              </div>
              <div>
                <label className="label">Tone of Voice</label>
                <div className="flex flex-wrap gap-2">
                  {TONES.map(t => {
                    const current = watch('tone')
                    return (
                      <label key={t} className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all
                        ${current === t ? 'bg-brand-500/30 border-brand-500/50 text-brand-300' : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'}`}>
                        <input type="radio" {...register('tone')} value={t} className="sr-only" />
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </label>
                    )
                  })}
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-3">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {loading ? 'PostPilot is generating…' : 'Generate Content'}
              </button>
            </form>
          </div>

          {/* Result */}
          <div className="space-y-4">
            {loading && (
              <div className="glass-card flex flex-col items-center justify-center py-16 gap-4">
                <Spinner size="lg" />
                <p className="text-slate-400 text-sm">PostPilot is crafting your content…</p>
              </div>
            )}
            {result && !loading && (
              <div className="glass-card border-brand-500/30">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-semibold text-white">Generated Content</h2>
                  <div className="flex gap-2">
                    <button onClick={handleSubmit(onGenerate)} className="btn-ghost text-xs flex items-center gap-1">
                      <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                    </button>
                    <button onClick={handleSave} disabled={saving} className="btn-primary text-xs px-3 py-2 flex items-center gap-1">
                      {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save to History
                    </button>
                  </div>
                </div>
                <div className="space-y-3">
                  <ContentBlock label="Caption"       content={result.caption} />
                  <ContentBlock label="Short Post"    content={result.short_post} />
                  <ContentBlock label="Long Post"     content={result.long_post} />
                  <ContentBlock label="Hashtags"      content={result.hashtags} />
                  <ContentBlock label="Call to Action" content={result.cta} />
                  <ContentBlock label="Best Time to Post" content={result.suggested_time} />
                  <ContentBlock label="🎨 Image Prompt (Midjourney / DALL-E)" content={result.image_prompt} mono />
                </div>
              </div>
            )}
            {!result && !loading && (
              <div className="glass-card flex flex-col items-center justify-center py-16 text-center">
                <div className="w-16 h-16 rounded-2xl bg-brand-500/10 flex items-center justify-center mb-4">
                  <Sparkles className="w-8 h-8 text-brand-400" />
                </div>
                <h3 className="text-slate-300 font-semibold mb-1">Ready to generate</h3>
                <p className="text-slate-500 text-sm">Fill in the form and let AI do the work</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── HISTORY TAB ── */}
      {tab === 'history' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-slate-400 text-sm">{history.length} saved {history.length === 1 ? 'item' : 'items'}</p>
            <button onClick={() => fetchHistory(1, true)} className="btn-ghost text-xs flex items-center gap-1">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          {histLoading && history.length === 0 ? (
            <div className="flex justify-center py-16"><Spinner size="lg" /></div>
          ) : history.length === 0 ? (
            <EmptyState
              icon={History}
              title="No saved content yet"
              description='Generate content and click "Save to History" to see it here.'
              action={<button onClick={() => handleTabSwitch('generate')} className="btn-primary"><Sparkles className="w-4 h-4" /> Generate Content</button>}
            />
          ) : (
            <div className="space-y-3">
              {history.map(item => (
                <HistoryCard key={item.id} item={item} onDelete={handleDelete} />
              ))}
              {hasMore && (
                <button
                  onClick={() => fetchHistory(histPage + 1)}
                  disabled={histLoading}
                  className="btn-secondary w-full justify-center"
                >
                  {histLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Load More'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
