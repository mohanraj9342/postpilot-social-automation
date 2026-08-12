import { useEffect, useState, useCallback, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { schedulerAPI, authAPI, contentAPI, uploadAPI } from '../services/api'
import { useToast } from '../context/NotificationContext'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import {
  Calendar, Plus, Trash2, Clock, Loader2, Sparkles,
  Copy, RefreshCw, Save, ArrowDown, ChevronDown, ChevronUp,
  ArrowRight, ArrowLeft, X, Pencil, Users2, Upload, Image, Film
} from 'lucide-react'
import { PlatformBadge, StatusBadge, EmptyState, Spinner } from '../components/UIComponents'
import { format } from 'date-fns'

const PLATFORMS = ['instagram', 'facebook', 'linkedin', 'twitter']
const TONES = ['professional', 'casual', 'humorous', 'inspirational', 'educational', 'persuasive']
const CATEGORIES = ['marketing', 'lifestyle', 'technology', 'health', 'business', 'education', 'entertainment', 'food', 'travel', 'fashion']

// Convert datetime-local string (local time) → UTC ISO string for backend
// e.g. "2026-04-22T20:17" (IST) → "2026-04-22T14:47:00.000Z" (UTC)
function localToISO(localDT) {
  if (!localDT) return localDT
  return new Date(localDT).toISOString()
}

// ── Copy button ────────────────────────────────────────────────────
function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(Array.isArray(text) ? text.map(h => `#${h}`).join(' ') : text)
    setCopied(true); setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button onClick={copy} type="button" className="btn-ghost text-[11px] flex items-center gap-1 py-1 px-2">
      {copied ? '✓ Copied' : <><Copy className="w-3 h-3" /> Copy</>}
    </button>
  )
}

// ── Content block ──────────────────────────────────────────────────
function ContentBlock({ label, content, mono = false }) {
  if (!content) return null
  const display = Array.isArray(content) ? content.map(h => `#${h}`).join(' ') : content
  return (
    <div className="p-3 rounded-xl bg-white/5 border border-white/10">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">{label}</span>
        <CopyBtn text={display} />
      </div>
      <p className={`text-xs text-slate-200 whitespace-pre-wrap leading-relaxed ${mono ? 'font-mono' : ''}`}>{display}</p>
    </div>
  )
}


// ── Local datetime string for input[type=datetime-local] ──────────
function toLocalDT(isoString) {
  if (!isoString) return ''
  const d = new Date(isoString)
  // offset in ms
  const offset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - offset).toISOString().slice(0, 16)
}

// ═══════════════════════════════════════════════════════════════════
// EDIT TIME MODAL — reschedule an existing post
// ═══════════════════════════════════════════════════════════════════
function EditTimeModal({ post, onClose, onUpdated }) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const { register, handleSubmit, reset, formState: { errors } } = useForm()

  // Lock body scroll while this modal is open
  useBodyScrollLock(!!post)

  // Re-populate form whenever the selected post changes
  useEffect(() => {
    if (post) reset({ scheduled_at: toLocalDT(post.scheduled_at) })
  }, [post, reset])

  async function onSubmit(data) {
    setSaving(true)
    try {
      const res = await schedulerAPI.updatePost(post.id, {
        scheduled_at: localToISO(data.scheduled_at),  // convert IST → UTC
        status: 'scheduled',
      })
      // Use backend data if available, otherwise build from form values
      const updated = res.data?.data || res.data || {
        ...post,
        scheduled_at: data.scheduled_at,
        status: 'scheduled',
      }
      onUpdated(updated)   // parent will reload posts from server
      toast('Rescheduled! 🗓️', 'success')
      onClose()
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to update', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!post) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative z-10 w-full max-w-sm bg-dark-50 rounded-2xl border border-white/10 shadow-2xl border-brand-500/30 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Pencil className="w-4 h-4 text-brand-400" />
              {post.status === 'cancelled' ? 'Reschedule Post' : 'Edit Schedule'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{post.caption}</p>
          </div>
          <button onClick={onClose} className="btn-icon text-slate-400"><X className="w-4 h-4" /></button>
        </div>

        {post.status === 'cancelled' && (
          <div className="mb-4 p-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-xs text-yellow-400 flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            Pick a new time to reactivate this post
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="label">
              {post.status === 'cancelled' ? 'New Schedule Time *' : 'Update Schedule Time *'}
            </label>
            <input
              {...register('scheduled_at', { required: 'Please pick a date and time' })}
              type="datetime-local"
              className="input-field"
            />
            {errors.scheduled_at && <p className="text-xs text-red-400 mt-1">{errors.scheduled_at.message}</p>}
            <p className="text-[11px] text-slate-600 mt-1">
              Current: {format(new Date(post.scheduled_at), 'MMM d, yyyy h:mm a')}
            </p>
          </div>

          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1 justify-center">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />}
              {post.status === 'cancelled' ? 'Reactivate' : 'Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════
// SCHEDULE ONLY MODAL — simple form, no AI
// ═══════════════════════════════════════════════════════════════════
function ScheduleOnlyModal({ open, onClose, accounts, onScheduled }) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [selectedAccounts, setSelectedAccounts] = useState([])
  const { register, handleSubmit, reset, formState: { errors } } = useForm()

  // Media upload state
  const [uploadedMedia, setUploadedMedia] = useState(null) // { url, public_id, media_type }
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const fileInputRef = useRef(null)

  // Lock body scroll while this modal is open
  useBodyScrollLock(open)

  function handleClose() { reset(); setSelectedAccounts([]); setUploadedMedia(null); setUploading(false); setUploadProgress(0); onClose() }

  function toggleAccount(id) {
    setSelectedAccounts(prev =>
      prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]
    )
  }

  function selectAll() {
    setSelectedAccounts(accounts.map(a => a.id))
  }

  async function handleFileUpload(file) {
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    const allowedImg = ['jpg', 'jpeg', 'png', 'webp', 'gif']
    const allowedVid = ['mp4', 'mov', 'avi', 'mkv', 'webm']
    if (![...allowedImg, ...allowedVid].includes(ext)) {
      toast('Unsupported format. Use JPG/PNG/WEBP/GIF for images or MP4/MOV for videos.', 'error')
      return
    }
    setUploading(true)
    setUploadProgress(0)
    try {
      const res = await uploadAPI.uploadMedia(file, (pct) => setUploadProgress(pct))
      if (res.data?.success) {
        setUploadedMedia({
          url: res.data.url,
          public_id: res.data.public_id,
          media_type: res.data.media_type,
          name: file.name,
          size: res.data.size_bytes,
          duration: res.data.duration,
        })
        toast(`${res.data.media_type === 'video' ? 'Video' : 'Image'} uploaded! ✅`, 'success')
      }
    } catch (err) {
      toast(err.response?.data?.error || 'Upload failed', 'error')
    } finally {
      setUploading(false)
      setUploadProgress(0)
    }
  }

  function removeUploadedMedia() {
    if (uploadedMedia?.public_id) {
      uploadAPI.deleteMedia(uploadedMedia.public_id).catch(() => { })
    }
    setUploadedMedia(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function onSubmit(data) {
    if (selectedAccounts.length === 0) {
      toast('Select at least one account', 'error')
      return
    }
    setSaving(true)
    try {
      // Parse collaborators — strip @, split on comma, limit to 5
      const collabList = data.collaborators
        ? data.collaborators.split(',').map(u => u.trim().replace(/^@/, '')).filter(Boolean).slice(0, 5)
        : []

      const mediaUrl = uploadedMedia?.url || data.media_url || null
      let detectedMediaType = uploadedMedia?.media_type || 'image'
      if (!uploadedMedia && mediaUrl && mediaUrl.match(/\.(mp4|mov|avi|webm)$/i)) {
        detectedMediaType = 'video'
      }

      const payload = {
        caption: data.caption,
        hashtags: data.hashtags?.split(',').map(h => h.trim()).filter(Boolean) || [],
        media_urls: mediaUrl ? [mediaUrl] : [],
        media_type: detectedMediaType,
        scheduled_at: localToISO(data.scheduled_at),
        collaborators: collabList,
        cloudinary_public_id: uploadedMedia?.public_id || null,
      }

      // Create one post per selected account in parallel
      const results = await Promise.all(
        selectedAccounts.map(accountId => {
          const acct = accounts.find(a => a.id === accountId)
          return schedulerAPI.createPost({
            ...payload,
            social_account_id: accountId,
            platform: acct?.platform || data.platform,
          })
        })
      )

      results.forEach(res => {
        if (res.data?.data) onScheduled(res.data.data)
      })

      toast(`${selectedAccounts.length} post(s) scheduled! 🗓️`, 'success')
      handleClose()
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to schedule', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={handleClose} />
      <div
        className="relative z-10 w-full max-w-lg bg-dark-50 rounded-2xl border border-white/10 shadow-2xl max-h-[90vh] overflow-y-auto p-6"
        style={{ overscrollBehavior: 'contain', willChange: 'scroll-position' }}
      >

        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-brand-400" /> Schedule Post
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Manually write and schedule a post</p>
          </div>
          <button onClick={handleClose} className="btn-icon text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

          {/* Multi-account selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="label mb-0">Social Accounts *
                <span className="text-slate-500 font-normal ml-1 text-[10px]">
                  (select one or more)
                </span>
              </label>
              <button type="button" onClick={selectAll}
                className="text-[11px] text-brand-400 hover:text-brand-300 transition-colors">
                Select All
              </button>
            </div>
            {accounts.length === 0 ? (
              <p className="text-xs text-slate-500 p-3 rounded-lg bg-white/5 border border-white/10">
                No connected accounts. Go to Settings → Connect with Facebook.
              </p>
            ) : (
              <div className="space-y-2">
                {accounts.map(a => {
                  const isSelected = selectedAccounts.includes(a.id)
                  const platformColor = a.platform === 'instagram'
                    ? 'from-purple-500/20 to-pink-500/20 border-purple-500/30'
                    : a.platform === 'facebook'
                      ? 'from-blue-500/20 to-blue-600/20 border-blue-500/30'
                      : 'from-sky-500/20 to-cyan-500/20 border-sky-500/30'
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggleAccount(a.id)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left
                        ${isSelected
                          ? `bg-gradient-to-r ${platformColor} border-opacity-60`
                          : 'bg-white/5 border-white/10 hover:border-white/20'
                        }`}
                    >
                      {/* Checkbox */}
                      <div className={`w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 transition-all
                        ${isSelected ? 'bg-brand-500 border-brand-500' : 'border-slate-600'}`}>
                        {isSelected && (
                          <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 8">
                            <path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </div>
                      {/* Platform badge + name */}
                      <PlatformBadge platform={a.platform} />
                      <span className="text-sm text-slate-200 font-medium">
                        {a.account_username || a.account_name}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
            {selectedAccounts.length === 0 && (
              <p className="text-xs text-slate-500 mt-1.5">
                {selectedAccounts.length === 0 ? 'No account selected' : ''}
              </p>
            )}
          </div>

          <div>
            <label className="label">Caption *</label>
            <textarea
              {...register('caption', { required: 'Caption is required' })}
              rows={5}
              className="textarea-field"
              placeholder="Write your post caption here…"
            />
            {errors.caption && <p className="text-xs text-red-400 mt-1">{errors.caption.message}</p>}
          </div>

          <div>
            <label className="label">Hashtags (comma separated)</label>
            <input {...register('hashtags')} className="input-field" placeholder="fitness, motivation, health" />
          </div>

          <div>
            <label className="label flex items-center gap-2">
              <Users2 className="w-3.5 h-3.5 text-pink-400" />
              Collaborators
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-pink-500/20 text-pink-300 border border-pink-500/30">Instagram only</span>
            </label>
            <input
              {...register('collaborators')}
              className="input-field"
              placeholder="@username1, @username2, @username3  (optional, max 5)"
            />
            <p className="text-[11px] text-slate-500 mt-1.5">
              Tagged accounts receive a DM invite — once accepted, the post appears on both profiles.
            </p>
          </div>

          {/* ── Media Upload ─────────────────────────────────── */}
          <div>
            <label className="label flex items-center gap-2">
              {uploadedMedia?.media_type === 'video' ? <Film className="w-3.5 h-3.5 text-purple-400" /> : <Image className="w-3.5 h-3.5 text-blue-400" />}
              Media
              <span className="text-yellow-400 text-[10px] font-normal">(required for Instagram)</span>
            </label>

            {/* If media is uploaded, show preview */}
            {uploadedMedia ? (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center shrink-0">
                  {uploadedMedia.media_type === 'video' ? <Film className="w-5 h-5 text-emerald-400" /> : <Image className="w-5 h-5 text-emerald-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-emerald-300 font-medium truncate">{uploadedMedia.name}</p>
                  <p className="text-[11px] text-slate-400">
                    {uploadedMedia.media_type === 'video' ? 'Video (Reel)' : 'Image'}
                    {uploadedMedia.size ? ` • ${(uploadedMedia.size / 1024 / 1024).toFixed(1)} MB` : ''}
                    {uploadedMedia.duration ? ` • ${Math.round(uploadedMedia.duration)}s` : ''}
                  </p>
                </div>
                <button type="button" onClick={removeUploadedMedia} className="text-red-400 hover:text-red-300 p-1">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : uploading ? (
              /* Upload progress */
              <div className="p-4 rounded-xl border border-white/10 bg-white/5">
                <div className="flex items-center gap-3 mb-2">
                  <Loader2 className="w-4 h-4 text-brand-400 animate-spin" />
                  <span className="text-sm text-slate-300">Uploading… {uploadProgress}%</span>
                </div>
                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-brand-500 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            ) : (
              /* Drop zone */
              <div
                className="p-4 rounded-xl border-2 border-dashed border-white/15 hover:border-brand-500/40
                           bg-white/5 hover:bg-brand-500/5 transition-all duration-200 cursor-pointer text-center"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-brand-500/50') }}
                onDragLeave={(e) => { e.currentTarget.classList.remove('border-brand-500/50') }}
                onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-brand-500/50'); handleFileUpload(e.dataTransfer.files[0]) }}
              >
                <Upload className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                <p className="text-sm text-slate-400">Drag & drop or <span className="text-brand-400 font-medium">click to browse</span></p>
                <p className="text-[11px] text-slate-600 mt-1">JPG, PNG, WEBP, GIF for images • MP4, MOV for Reels • Max 100MB</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files[0])}
                />
              </div>
            )}

            {/* Fallback: paste a URL if you don't want to upload */}
            {!uploadedMedia && !uploading && (
              <div className="mt-2">
                <p className="text-[10px] text-slate-600 mb-1">Or paste a public URL:</p>
                <input {...register('media_url')} className="input-field text-xs" placeholder="https://images.unsplash.com/photo-..." />
              </div>
            )}
          </div>

          <div>
            <label className="label">Schedule At *</label>
            <input
              {...register('scheduled_at', { required: 'Date/time is required' })}
              type="datetime-local"
              className="input-field"
            />
            {errors.scheduled_at && <p className="text-xs text-red-400 mt-1">{errors.scheduled_at.message}</p>}
          </div>

          {/* Summary */}
          {selectedAccounts.length > 0 && (
            <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 text-xs text-brand-300 flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              Will post to <strong>{selectedAccounts.length}</strong> account{selectedAccounts.length > 1 ? 's' : ''} simultaneously
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={handleClose} className="btn-secondary flex-1 justify-center">
              Cancel
            </button>
            <button type="submit" disabled={saving || selectedAccounts.length === 0} className="btn-primary flex-1 justify-center">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
              {saving ? 'Scheduling…' : `Schedule${selectedAccounts.length > 1 ? ` (${selectedAccounts.length})` : ''}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}


// FULL SCHEDULER MODAL — 2-step: AI Generate → Schedule
// ═══════════════════════════════════════════════════════════════════
function SchedulerModal({ open, onClose, accounts, onScheduled }) {
  const { toast } = useToast()

  // Lock body scroll while this modal is open
  useBodyScrollLock(open)

  // Step: 'generate' | 'schedule'
  const [step, setStep] = useState('generate')
  // AI sub-tab: 'generate' | 'history'
  const [aiTab, setAiTab] = useState('generate')

  // AI state
  const [aiResult, setAiResult] = useState(null)
  const [generating, setGenerating] = useState(false)
  // (history removed — no Supabase storage)

  const { register: regAI, handleSubmit: handleAI, watch: watchAI, formState: { errors: aiErrors } } = useForm({
    defaultValues: { platform: 'instagram', tone: 'professional', category: 'marketing' }
  })
  const { register: regSched, handleSubmit: handleSched, reset: resetSched, setValue: setSchedVal, formState: { errors: schedErrors } } = useForm()

  const [saving, setSaving] = useState(false)
  const [selectedAIAccounts, setSelectedAIAccounts] = useState([])

  // Pre-fill schedule form from AI result
  function useAIContent(content, formData) {
    if (content.caption) setSchedVal('caption', content.caption)
    if (content.hashtags?.length) setSchedVal('hashtags', content.hashtags.join(', '))
    if (formData?.platform) setSchedVal('platform', formData.platform)
    setStep('schedule')
    toast('Content ready! Fill in the schedule details.', 'success')
  }


  // Reset when modal closes
  function handleClose() {
    setStep('generate')
    setAiTab('generate')
    setAiResult(null)
    setSelectedAIAccounts([])
    resetSched()
    onClose()
  }

  // Generate AI content
  async function onGenerate(data) {
    setGenerating(true)
    setAiResult(null)
    try {
      const res = await contentAPI.generate(data)
      if (res.data?.content) {
        setAiResult({ content: res.data.content, formData: data })
        toast('Content generated! ✨', 'success')
        // History saving disabled — no Supabase storage used
      }
    } catch (err) {
      toast(err.response?.data?.error || 'Content generation failed. Please try again.', 'error')
    } finally {
      setGenerating(false)
    }
  }

  // Media upload state for Generate & Schedule modal
  const [uploadedMedia2, setUploadedMedia2] = useState(null)
  const [uploading2, setUploading2] = useState(false)
  const [uploadProgress2, setUploadProgress2] = useState(0)
  const fileInputRef2 = useRef(null)

  async function handleFileUpload2(file) {
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    const allowedImg = ['jpg', 'jpeg', 'png', 'webp', 'gif']
    const allowedVid = ['mp4', 'mov', 'avi', 'mkv', 'webm']
    if (![...allowedImg, ...allowedVid].includes(ext)) {
      toast('Unsupported format. Use JPG/PNG/WEBP/GIF for images or MP4/MOV for videos.', 'error')
      return
    }
    setUploading2(true)
    setUploadProgress2(0)
    try {
      const res = await uploadAPI.uploadMedia(file, (pct) => setUploadProgress2(pct))
      if (res.data?.success) {
        setUploadedMedia2({
          url: res.data.url, public_id: res.data.public_id,
          media_type: res.data.media_type, name: file.name,
          size: res.data.size_bytes, duration: res.data.duration,
        })
        toast(`${res.data.media_type === 'video' ? 'Video' : 'Image'} uploaded! ✅`, 'success')
      }
    } catch (err) {
      toast(err.response?.data?.error || 'Upload failed', 'error')
    } finally {
      setUploading2(false)
      setUploadProgress2(0)
    }
  }

  function removeUploadedMedia2() {
    if (uploadedMedia2?.public_id) uploadAPI.deleteMedia(uploadedMedia2.public_id).catch(() => { })
    setUploadedMedia2(null)
    if (fileInputRef2.current) fileInputRef2.current.value = ''
  }

  // Final schedule submit — posts to ALL selected accounts
  async function onSchedule(data) {
    if (selectedAIAccounts.length === 0) {
      toast('Select at least one account', 'error')
      return
    }
    setSaving(true)
    try {
      // Parse collaborators — strip @, split on comma, limit to 5
      const collabList = data.collaborators
        ? data.collaborators.split(',').map(u => u.trim().replace(/^@/, '')).filter(Boolean).slice(0, 5)
        : []

      const mediaUrl = uploadedMedia2?.url || data.media_url || null
      let detectedMediaType = uploadedMedia2?.media_type || 'image'
      if (!uploadedMedia2 && mediaUrl && mediaUrl.match(/\.(mp4|mov|avi|webm)$/i)) {
        detectedMediaType = 'video'
      }

      const payload = {
        caption: data.caption,
        hashtags: data.hashtags?.split(',').map(h => h.trim()).filter(Boolean) || [],
        media_urls: mediaUrl ? [mediaUrl] : [],
        media_type: detectedMediaType,
        scheduled_at: localToISO(data.scheduled_at),
        collaborators: collabList,
        cloudinary_public_id: uploadedMedia2?.public_id || null,
      }
      const results = await Promise.all(
        selectedAIAccounts.map(accountId => {
          const acct = accounts.find(a => a.id === accountId)
          return schedulerAPI.createPost({
            ...payload,
            social_account_id: accountId,
            platform: acct?.platform || 'instagram',
          })
        })
      )
      results.forEach(res => { if (res.data?.data) onScheduled(res.data.data) })
      toast(`${selectedAIAccounts.length} post(s) scheduled! 🗓️`, 'success')
      handleClose()
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to schedule', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop — no blur to avoid GPU overhead */}
      <div className="absolute inset-0 bg-black/70" onClick={handleClose} />

      {/* Wide modal */}
      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] flex flex-col bg-dark-50 rounded-2xl border border-white/10 shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              {step === 'generate'
                ? <><Sparkles className="w-5 h-5 text-brand-400" /> AI Content Generator + Scheduler</>
                : <><Calendar className="w-5 h-5 text-brand-400" /> Schedule Your Post</>
              }
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {step === 'generate'
                ? 'Generate content with PostPilot AI, then schedule it in one click'
                : 'Pick your account, date and time to publish'
              }
            </p>
          </div>
          {/* Step indicator */}
          <div className="flex items-center gap-2">
            <div className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-all
              ${step === 'generate' ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-400'}`}>
              <Sparkles className="w-3.5 h-3.5" /> 1. Generate
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-600" />
            <div className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-all
              ${step === 'schedule' ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-400'}`}>
              <Calendar className="w-3.5 h-3.5" /> 2. Schedule
            </div>
            <button onClick={handleClose} className="btn-icon text-slate-400 ml-2">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body — overscroll-behavior:contain stops scroll events from bubbling to the page */}
        <div
          className="flex-1 overflow-y-auto"
          style={{ overscrollBehavior: 'contain', willChange: 'scroll-position' }}
        >

          {/* ── STEP 1: AI GENERATE ── */}
          {step === 'generate' && (
            <div className="p-6">
              {/* No sub-tabs — History removed to save Supabase storage */}

              {/* Generate sub-tab */}
              {aiTab === 'generate' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Form */}
                  <form onSubmit={handleAI(onGenerate)} className="space-y-4">
                    <div>
                      <label className="label">Topic *</label>
                      <input {...regAI('topic', { required: 'Topic is required' })}
                        className="input-field" placeholder="e.g. Summer sale on fitness gear" />
                      {aiErrors.topic && <p className="text-xs text-red-400 mt-1">{aiErrors.topic.message}</p>}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label">Platform</label>
                        <select {...regAI('platform')} className="select-field">
                          {PLATFORMS.map(p => <option key={p} value={p} className="bg-dark-300 capitalize">{p}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="label">Category</label>
                        <select {...regAI('category')} className="select-field">
                          {CATEGORIES.map(c => <option key={c} value={c} className="bg-dark-300 capitalize">{c}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="label">Target Audience</label>
                      <input {...regAI('audience')} className="input-field" placeholder="e.g. Fitness enthusiasts aged 18-35" />
                    </div>
                    <div>
                      <label className="label">Tone of Voice</label>
                      <div className="flex flex-wrap gap-2">
                        {TONES.map(t => {
                          const current = watchAI('tone')
                          return (
                            <label key={t} className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all
                              ${current === t ? 'bg-brand-500/30 border-brand-500/50 text-brand-300' : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'}`}>
                              <input type="radio" {...regAI('tone')} value={t} className="sr-only" />
                              {t.charAt(0).toUpperCase() + t.slice(1)}
                            </label>
                          )
                        })}
                      </div>
                    </div>
                    <button type="submit" disabled={generating} className="btn-primary w-full justify-center py-3">
                      {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      {generating ? 'PostPilot is generating…' : 'Generate Content'}
                    </button>
                  </form>

                  {/* Result panel */}
                  <div className="space-y-3">
                    {generating && (
                      <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <Spinner size="lg" />
                        <p className="text-slate-400 text-sm">PostPilot is crafting your content…</p>
                      </div>
                    )}
                    {!generating && !aiResult && (
                      <div className="flex flex-col items-center justify-center py-16 text-center glass-card">
                        <div className="w-14 h-14 rounded-2xl bg-brand-500/10 flex items-center justify-center mb-3">
                          <Sparkles className="w-7 h-7 text-brand-400" />
                        </div>
                        <p className="text-slate-300 font-semibold">Ready to generate</p>
                        <p className="text-slate-500 text-xs mt-1">Fill in the form and click Generate</p>
                      </div>
                    )}
                    {!generating && aiResult && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-white">Generated Content</p>
                          <div className="flex gap-2">
                            <button type="button" onClick={handleAI(onGenerate)}
                              className="btn-ghost text-xs flex items-center gap-1">
                              <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                            </button>
                            <button type="button"
                              onClick={() => useAIContent(aiResult.content, aiResult.formData)}
                              className="btn-primary text-xs px-3 py-2 flex items-center gap-1">
                              Use This <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <ContentBlock label="Caption" content={aiResult.content.caption} />
                        <ContentBlock label="Short Post" content={aiResult.content.short_post} />
                        <ContentBlock label="Long Post" content={aiResult.content.long_post} />
                        <ContentBlock label="Hashtags" content={aiResult.content.hashtags} />
                        <ContentBlock label="Call to Action" content={aiResult.content.cta} />
                        <ContentBlock label="Best Time" content={aiResult.content.suggested_time} />
                        <ContentBlock label="🎨 Image Prompt" content={aiResult.content.image_prompt} mono />
                        <button type="button"
                          onClick={() => useAIContent(aiResult.content, aiResult.formData)}
                          className="btn-primary w-full justify-center py-3">
                          <Calendar className="w-4 h-4" /> Schedule This Post
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* History tab removed */}
            </div>
          )}

          {/* ── STEP 2: SCHEDULE ── */}
          {step === 'schedule' && (
            <form onSubmit={handleSched(onSchedule)} className="p-6 max-w-2xl">
              <div className="space-y-4">

                {/* Multi-account selector */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="label mb-0">Social Accounts *
                      <span className="text-slate-500 font-normal ml-1 text-[10px]">(select one or more)</span>
                    </label>
                    <button type="button"
                      onClick={() => setSelectedAIAccounts(accounts.map(a => a.id))}
                      className="text-[11px] text-brand-400 hover:text-brand-300 transition-colors">
                      Select All
                    </button>
                  </div>
                  {accounts.length === 0 ? (
                    <p className="text-xs text-slate-500 p-3 rounded-lg bg-white/5 border border-white/10">
                      No connected accounts. Go to Settings → Connect with Facebook.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {accounts.map(a => {
                        const isSelected = selectedAIAccounts.includes(a.id)
                        const platformColor = a.platform === 'instagram'
                          ? 'from-purple-500/20 to-pink-500/20 border-purple-500/30'
                          : a.platform === 'facebook'
                            ? 'from-blue-500/20 to-blue-600/20 border-blue-500/30'
                            : 'from-sky-500/20 to-cyan-500/20 border-sky-500/30'
                        return (
                          <button key={a.id} type="button"
                            onClick={() => setSelectedAIAccounts(prev =>
                              prev.includes(a.id) ? prev.filter(x => x !== a.id) : [...prev, a.id]
                            )}
                            className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left
                              ${isSelected
                                ? `bg-gradient-to-r ${platformColor} border-opacity-60`
                                : 'bg-white/5 border-white/10 hover:border-white/20'
                              }`}
                          >
                            <div className={`w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 transition-all
                              ${isSelected ? 'bg-brand-500 border-brand-500' : 'border-slate-600'}`}>
                              {isSelected && (
                                <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 8">
                                  <path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              )}
                            </div>
                            <PlatformBadge platform={a.platform} />
                            <span className="text-sm text-slate-200 font-medium">
                              {a.account_username || a.account_name}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="label">Caption *</label>
                  <textarea {...regSched('caption', { required: 'Caption is required' })}
                    rows={5} className="textarea-field"
                    placeholder="Your AI-generated caption will appear here…" />
                  {schedErrors.caption && <p className="text-xs text-red-400 mt-1">{schedErrors.caption.message}</p>}
                </div>

                <div>
                  <label className="label">Hashtags (comma separated)</label>
                  <input {...regSched('hashtags')} className="input-field" placeholder="fitness, motivation, health" />
                </div>

                <div>
                  <label className="label flex items-center gap-2">
                    <Users2 className="w-3.5 h-3.5 text-pink-400" />
                    Collaborators
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-pink-500/20 text-pink-300 border border-pink-500/30">Instagram only</span>
                  </label>
                  <input
                    {...regSched('collaborators')}
                    className="input-field"
                    placeholder="@username1, @username2, @username3  (optional, max 5)"
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Tagged accounts receive a DM invite — once accepted, the post appears on both profiles.
                  </p>
                </div>

                {/* ── Media Upload ─────────────────────────────────── */}
                <div>
                  <label className="label flex items-center gap-2">
                    {uploadedMedia2?.media_type === 'video' ? <Film className="w-3.5 h-3.5 text-purple-400" /> : <Image className="w-3.5 h-3.5 text-blue-400" />}
                    Media
                    <span className="text-yellow-400 text-[10px] font-normal">(required for Instagram)</span>
                  </label>

                  {uploadedMedia2 ? (
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                      <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center shrink-0">
                        {uploadedMedia2.media_type === 'video' ? <Film className="w-5 h-5 text-emerald-400" /> : <Image className="w-5 h-5 text-emerald-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-emerald-300 font-medium truncate">{uploadedMedia2.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {uploadedMedia2.media_type === 'video' ? 'Video (Reel)' : 'Image'}
                          {uploadedMedia2.size ? ` • ${(uploadedMedia2.size / 1024 / 1024).toFixed(1)} MB` : ''}
                          {uploadedMedia2.duration ? ` • ${Math.round(uploadedMedia2.duration)}s` : ''}
                        </p>
                      </div>
                      <button type="button" onClick={removeUploadedMedia2} className="text-red-400 hover:text-red-300 p-1">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : uploading2 ? (
                    <div className="p-4 rounded-xl border border-white/10 bg-white/5">
                      <div className="flex items-center gap-3 mb-2">
                        <Loader2 className="w-4 h-4 text-brand-400 animate-spin" />
                        <span className="text-sm text-slate-300">Uploading… {uploadProgress2}%</span>
                      </div>
                      <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-500 rounded-full transition-all duration-300" style={{ width: `${uploadProgress2}%` }} />
                      </div>
                    </div>
                  ) : (
                    <div
                      className="p-4 rounded-xl border-2 border-dashed border-white/15 hover:border-brand-500/40
                                 bg-white/5 hover:bg-brand-500/5 transition-all duration-200 cursor-pointer text-center"
                      onClick={() => fileInputRef2.current?.click()}
                      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-brand-500/50') }}
                      onDragLeave={(e) => { e.currentTarget.classList.remove('border-brand-500/50') }}
                      onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-brand-500/50'); handleFileUpload2(e.dataTransfer.files[0]) }}
                    >
                      <Upload className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                      <p className="text-sm text-slate-400">Drag & drop or <span className="text-brand-400 font-medium">click to browse</span></p>
                      <p className="text-[11px] text-slate-600 mt-1">JPG, PNG, WEBP, GIF for images • MP4, MOV for Reels • Max 100MB</p>
                      <input
                        ref={fileInputRef2}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
                        className="hidden"
                        onChange={(e) => handleFileUpload2(e.target.files[0])}
                      />
                    </div>
                  )}

                  {!uploadedMedia2 && !uploading2 && (
                    <div className="mt-2">
                      <p className="text-[10px] text-slate-600 mb-1">Or paste a public URL:</p>
                      <input {...regSched('media_url')} className="input-field text-xs" placeholder="https://images.unsplash.com/photo-..." />
                    </div>
                  )}
                </div>

                <div>
                  <label className="label">Schedule At *</label>
                  <input {...regSched('scheduled_at', { required: 'Date/time is required' })}
                    type="datetime-local" className="input-field" />
                  {schedErrors.scheduled_at && <p className="text-xs text-red-400 mt-1">{schedErrors.scheduled_at.message}</p>}
                </div>

                {selectedAIAccounts.length > 0 && (
                  <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 text-xs text-brand-300 flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    Will post to <strong>{selectedAIAccounts.length}</strong> account{selectedAIAccounts.length > 1 ? 's' : ''} simultaneously
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setStep('generate')} className="btn-secondary flex items-center gap-1.5">
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                  <button type="submit" disabled={saving || selectedAIAccounts.length === 0} className="btn-primary flex-1 justify-center">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                    {saving ? 'Scheduling…' : `Schedule${selectedAIAccounts.length > 1 ? ` (${selectedAIAccounts.length})` : ' Post'}`}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════
// SCHEDULER PAGE
// ═══════════════════════════════════════════════════════════════════
export default function SchedulerPage() {
  const { toast } = useToast()
  const [posts, setPosts] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModal] = useState(false)   // AI Generate & Schedule
  const [schedOnly, setSchedOnly] = useState(false) // Schedule Only
  const [editPost, setEditPost] = useState(null)    // Post being rescheduled
  const [filter, setFilter] = useState('all')

  const loadPosts = useCallback(async () => {
    const [p, a] = await Promise.all([schedulerAPI.getPosts(), authAPI.getSocialAccounts()])
    setPosts(p.data || [])
    setAccounts(a.data || [])
  }, [])

  useEffect(() => {
    setLoading(true)
    loadPosts().finally(() => setLoading(false))

    // ── Auto-poll every 30 s so statuses update without a manual refresh ──
    const POLL_MS = 30_000
    let intervalId = null

    function startPoll() {
      intervalId = setInterval(() => {
        // Only poll if the tab is visible — avoids unnecessary requests
        if (!document.hidden) loadPosts()
      }, POLL_MS)
    }

    function handleVisibility() {
      if (document.hidden) {
        clearInterval(intervalId)
        intervalId = null
      } else {
        // Tab just became visible — refresh immediately then restart poll
        loadPosts()
        startPoll()
      }
    }

    startPoll()
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [loadPosts])

  async function cancelPost(id) {
    try {
      await schedulerAPI.cancelPost(id)
      setPosts(prev => prev.map(p => p.id === id ? { ...p, status: 'cancelled' } : p))
      toast('Post cancelled', 'info')
    } catch { toast('Failed to cancel', 'error') }
  }

  const filtered = filter === 'all' ? posts : posts.filter(p => p.status === filter)

  return (
    <div>
      <div className="page-header flex items-start justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Calendar className="w-6 h-6 text-brand-400" /> Content Scheduler
          </h1>
          <p className="page-subtitle">Generate AI content and schedule posts to Instagram, Facebook and LinkedIn.</p>
        </div>
        {/* Two action buttons */}
        <div className="flex items-center gap-2">
          <button onClick={() => setSchedOnly(true)}
            className="btn-secondary flex items-center gap-1.5">
            <Calendar className="w-4 h-4" /> Schedule Only
          </button>
          <button onClick={() => setModal(true)} className="btn-primary">
            <Sparkles className="w-4 h-4" /> Generate &amp; Schedule
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {['all', 'scheduled', 'posted', 'failed', 'cancelled'].map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-all
              ${filter === f ? 'bg-brand-500/30 border-brand-500/50 text-brand-300' : 'bg-white/5 border-white/10 text-slate-400 hover:border-white/20'}`}>
            {f}
          </button>
        ))}
      </div>

      {/* Posts table */}
      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No posts yet"
          description="Generate AI content and schedule your first post."
          action={
            <button onClick={() => setModal(true)} className="btn-primary">
              <Sparkles className="w-4 h-4" /> Generate & Schedule
            </button>
          }
        />
      ) : (
        <div className="table-container">
          <table className="w-full">
            <thead className="border-b border-white/5">
              <tr>
                {['Platform', 'Caption', 'Scheduled At', 'Status', 'Actions'].map(h => (
                  <th key={h} className="table-header">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(post => (
                <tr key={post.id} className="table-row">
                  <td className="table-cell"><PlatformBadge platform={post.platform} /></td>
                  <td className="table-cell max-w-xs">
                    <p className="truncate text-slate-300">{post.caption}</p>
                    {post.hashtags?.length > 0 && (
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {post.hashtags.slice(0, 3).map(h => `#${h}`).join(' ')}
                        {post.hashtags.length > 3 && ` +${post.hashtags.length - 3}`}
                      </p>
                    )}
                  </td>
                  <td className="table-cell">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      {format(new Date(post.scheduled_at), 'MMM d, h:mm a')}
                    </div>
                  </td>
                  <td className="table-cell"><StatusBadge status={post.status} /></td>
                  <td className="table-cell">
                    <div className="flex items-center gap-1">
                      {/* Edit time — available for scheduled AND cancelled */}
                      {['scheduled', 'cancelled'].includes(post.status) && (
                        <button
                          onClick={() => setEditPost(post)}
                          className="btn-icon text-brand-400 hover:text-brand-300 hover:bg-brand-500/10"
                          title="Edit / Reschedule"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {/* Cancel — only for scheduled */}
                      {post.status === 'scheduled' && (
                        <button
                          onClick={() => cancelPost(post.id)}
                          className="btn-icon text-red-400 hover:text-red-300 hover:bg-red-500/10"
                          title="Cancel post"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Wide AI + Schedule Modal */}
      <SchedulerModal
        open={modalOpen}
        onClose={() => setModal(false)}
        accounts={accounts}
        onScheduled={post => setPosts(prev => [post, ...prev])}
      />

      {/* Schedule Only Modal */}
      <ScheduleOnlyModal
        open={schedOnly}
        onClose={() => setSchedOnly(false)}
        accounts={accounts}
        onScheduled={post => setPosts(prev => [post, ...prev])}
      />

      {/* Edit Time Modal */}
      <EditTimeModal
        post={editPost}
        onClose={() => setEditPost(null)}
        onUpdated={() => {
          loadPosts()      // re-fetch from server — always correct
          setEditPost(null)
        }}
      />
    </div>
  )
}
