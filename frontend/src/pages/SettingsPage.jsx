import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { authAPI, metaAPI, linkedinAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/NotificationContext'
import {
  Settings, User, Link2, Loader2, CheckCircle2,
  XCircle, AlertTriangle, RefreshCw, Trash2, ExternalLink,
  Instagram, Facebook, Linkedin, Shield, Clock
} from 'lucide-react'
import { Spinner } from '../components/UIComponents'
import { format, parseISO, isPast, differenceInDays } from 'date-fns'

// ── GitHub-style Meta (Facebook) icon ─────────────────────────────
function MetaIcon({ className = "w-5 h-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 4.99 3.292 9.21 7.84 10.624v-7.52H5.5v-3.104h2.34V9.89c0-2.307 1.374-3.584 3.48-3.584.99 0 2.025.176 2.025.176v2.218h-1.14c-1.124 0-1.474.698-1.474 1.414v1.7h2.508l-.4 3.104H10.73v7.52C15.708 21.283 24 17.063 24 12.073z"/>
    </svg>
  )
}

// ── Token health badge ─────────────────────────────────────────────
function TokenBadge({ expiresAt }) {
  if (!expiresAt) return <span className="badge badge-gray text-[10px]">No expiry info</span>
  const date = parseISO(expiresAt)
  const expired = isPast(date)
  const daysLeft = differenceInDays(date, new Date())
  if (expired) return (
    <span className="badge text-[10px] bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1">
      <XCircle className="w-3 h-3" /> Expired
    </span>
  )
  if (daysLeft < 7) return (
    <span className="badge text-[10px] bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 flex items-center gap-1">
      <AlertTriangle className="w-3 h-3" /> Expires in {daysLeft}d
    </span>
  )
  return (
    <span className="badge text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
      <CheckCircle2 className="w-3 h-3" /> Valid · {daysLeft}d left
    </span>
  )
}

// ── Platform icon ─────────────────────────────────────────────────
function PlatformIcon({ platform, size = "w-5 h-5" }) {
  if (platform === 'instagram') return <Instagram className={`${size} text-pink-400`} />
  if (platform === 'facebook')  return <MetaIcon className={`${size} text-blue-400`} />
  if (platform === 'linkedin')  return <Linkedin className={`${size} text-sky-400`} />
  return <Link2 className={`${size} text-slate-400`} />
}

// ── Connected account card ─────────────────────────────────────────
function AccountCard({ account, onDisconnect, onReconnect }) {
  const [disconnecting, setDisconnecting] = useState(false)
  const expired = account.token_expires_at && isPast(parseISO(account.token_expires_at))

  async function handleDisconnect() {
    if (!confirm(`Disconnect ${account.account_username || account.account_name}?`)) return
    setDisconnecting(true)
    await onDisconnect(account.id)
    setDisconnecting(false)
  }

  return (
    <div className={`glass-card p-4 border ${expired ? 'border-red-500/30' : 'border-white/10'}`}>
      <div className="flex items-start gap-3">
        {/* Avatar or icon */}
        <div className="shrink-0">
          {account.account_picture ? (
            <img src={account.account_picture} alt="" className="w-10 h-10 rounded-full object-cover" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center">
              <PlatformIcon platform={account.platform} />
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <PlatformIcon platform={account.platform} size="w-4 h-4" />
            <span className="text-sm font-semibold text-white capitalize">{account.platform}</span>
            <TokenBadge expiresAt={account.token_expires_at} />
          </div>
          {account.account_username && (
            <p className="text-sm text-slate-300 mt-0.5">@{account.account_username}</p>
          )}
          <p className="text-xs text-slate-500 truncate mt-0.5">{account.account_name}</p>
          {account.page_id && (
            <p className="text-xs text-slate-600 mt-0.5">Page ID: {account.page_id}</p>
          )}
          {account.connected_at && (
            <p className="text-xs text-slate-600 mt-1 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Connected {format(parseISO(account.connected_at), 'MMM d, yyyy')}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-1.5 shrink-0">
          {expired && (
            <button onClick={onReconnect} className="btn-secondary text-xs flex items-center gap-1 py-1.5 px-2">
              <RefreshCw className="w-3.5 h-3.5" /> Reconnect
            </button>
          )}
          <button
            onClick={handleDisconnect}
            disabled={disconnecting}
            className="btn-ghost text-xs text-red-400 hover:bg-red-500/10 flex items-center gap-1 py-1.5 px-2"
          >
            {disconnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            Disconnect
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────
export default function SettingsPage() {
  const { profile, fetchProfile } = useAuth()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const [accounts, setAccounts]       = useState([])
  const [acctLoading, setAcctLoading] = useState(true)
  const [connecting, setConnecting]   = useState(false)
  const [linkedinAccounts, setLinkedinAccounts] = useState([])
  const [linkedinLoading, setLinkedinLoading]   = useState(true)
  const [linkedinConnecting, setLinkedinConnecting] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [activeTab, setActiveTab]     = useState('accounts')

  const { register, handleSubmit, reset, formState: { errors } } = useForm()

  // Pre-fill profile form
  useEffect(() => {
    if (profile) reset({ full_name: profile.full_name || '', avatar_url: profile.avatar_url || '' })
  }, [profile, reset])

  // Handle OAuth callback result (?meta_status=... or ?linkedin_status=...)
  useEffect(() => {
    const status = searchParams.get('meta_status')
    const count  = searchParams.get('connected')
    const error  = searchParams.get('error')

    if (status === 'success') {
      toast(`✅ Successfully connected ${count} account(s) via Facebook!`, 'success')
      loadAccounts()
    } else if (status === 'denied') {
      toast('You denied the Facebook permissions. Please try again.', 'warning')
    } else if (status === 'error') {
      toast(`Connection failed: ${error || 'Unknown error'}`, 'error')
    }

    // Handle LinkedIn OAuth callback
    const liStatus = searchParams.get('linkedin_status')
    if (liStatus === 'success') {
      toast('✅ LinkedIn account connected successfully!', 'success')
      loadLinkedInAccounts()
    } else if (liStatus === 'denied') {
      toast('You denied the LinkedIn permissions. Please try again.', 'warning')
    } else if (liStatus === 'error') {
      toast(`LinkedIn connection failed: ${error || 'Unknown error'}`, 'error')
    }

    // Clean up URL params
    if (status || liStatus) setSearchParams({})
  }, [])

  const loadAccounts = useCallback(async () => {
    setAcctLoading(true)
    try {
      const res = await metaAPI.getAccounts()
      setAccounts(res.data?.accounts || [])
    } catch {
      toast('Failed to load connected accounts', 'error')
    } finally {
      setAcctLoading(false)
    }
  }, [toast])

  const loadLinkedInAccounts = useCallback(async () => {
    setLinkedinLoading(true)
    try {
      const res = await linkedinAPI.getAccounts()
      setLinkedinAccounts(res.data || [])
    } catch {
      // Silently fail — LinkedIn may not be configured yet
    } finally {
      setLinkedinLoading(false)
    }
  }, [])

  useEffect(() => { loadAccounts() }, [loadAccounts])
  useEffect(() => { loadLinkedInAccounts() }, [loadLinkedInAccounts])

  // ── Connect via Meta OAuth ─────────────────────────────────────
  async function handleMetaConnect() {
    setConnecting(true)
    try {
      const res = await metaAPI.getLoginUrl()
      const oauthUrl = res.data?.oauth_url
      if (oauthUrl) {
        // Full page redirect to Facebook OAuth
        window.location.href = oauthUrl
      } else {
        toast('Failed to get OAuth URL — no URL returned from server', 'error')
        setConnecting(false)
      }
    } catch (err) {
      // Surface the exact backend error (incl. 503 "not configured" message)
      const msg = err.response?.data?.error
        || (err.response?.status === 503 ? 'Meta OAuth is not configured on the server. Check Render env vars.' : null)
        || err.message
        || 'Connection failed'
      toast(msg, 'error')
      setConnecting(false)
    }
  }

  // ── Disconnect account ─────────────────────────────────────────
  async function handleDisconnect(accountId) {
    try {
      await metaAPI.disconnect(accountId)
      setAccounts(prev => prev.filter(a => a.id !== accountId))
      toast('Account disconnected', 'info')
    } catch {
      toast('Failed to disconnect account', 'error')
    }
  }

  // ── Connect via LinkedIn OAuth ─────────────────────────────────
  async function handleLinkedInConnect() {
    setLinkedinConnecting(true)
    try {
      const res = await linkedinAPI.getLoginUrl()
      const oauthUrl = res.data?.oauth_url
      if (oauthUrl) {
        window.location.href = oauthUrl
      } else {
        toast('Failed to get LinkedIn OAuth URL', 'error')
        setLinkedinConnecting(false)
      }
    } catch (err) {
      const msg = err.response?.data?.error
        || (err.response?.status === 503 ? 'LinkedIn OAuth is not configured on the server.' : null)
        || err.message
        || 'LinkedIn connection failed'
      toast(msg, 'error')
      setLinkedinConnecting(false)
    }
  }

  // ── Disconnect LinkedIn account ────────────────────────────────
  async function handleLinkedInDisconnect(accountId) {
    try {
      await linkedinAPI.disconnect(accountId)
      setLinkedinAccounts(prev => prev.filter(a => a.id !== accountId))
      toast('LinkedIn account disconnected', 'info')
    } catch {
      toast('Failed to disconnect LinkedIn account', 'error')
    }
  }

  // ── Save profile ───────────────────────────────────────────────
  async function onSaveProfile(data) {
    setProfileSaving(true)
    try {
      await authAPI.updateProfile(data)
      await fetchProfile(profile?.id)
      toast('Profile updated! ✅', 'success')
    } catch {
      toast('Failed to update profile', 'error')
    } finally {
      setProfileSaving(false)
    }
  }

  // Group accounts by platform
  const instagramAccounts = accounts.filter(a => a.platform === 'instagram')
  const facebookAccounts  = accounts.filter(a => a.platform === 'facebook')

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title flex items-center gap-2">
          <Settings className="w-6 h-6 text-brand-400" /> Settings
        </h1>
        <p className="page-subtitle">Manage your profile and connected social accounts.</p>
      </div>

      {/* Tab switcher */}
      <div className="flex bg-white/5 border border-white/10 rounded-xl p-1 w-fit mb-6">
        {[
          { id: 'accounts', label: '🔗 Connected Accounts' },
          { id: 'profile',  label: '👤 Profile' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all duration-200
              ${activeTab === t.id ? 'bg-brand-500 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── CONNECTED ACCOUNTS TAB ── */}
      {activeTab === 'accounts' && (
        <div className="max-w-2xl space-y-6">

          {/* Setup Requirements Notice */}
          <div className="relative overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-dark-100/90 to-dark-200/90 p-5 shadow-xl backdrop-blur-xl">
            {/* Subtle glow effect */}
            <div className="absolute -top-12 -right-12 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

            <div className="relative flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400 shadow-sm mt-0.5">
                <AlertTriangle className="w-5 h-5" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 mb-2">
                  <h4 className="font-bold text-sm text-white tracking-wide">Important Requirements</h4>
                  <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Meta Prerequisites
                  </span>
                </div>

                <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-2 shrink-0 shadow-sm shadow-amber-400/50" />
                    <span>You must have a <strong className="text-white font-semibold">Facebook Page</strong> (you must be an admin of the page).</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-2 shrink-0 shadow-sm shadow-amber-400/50" />
                    <span>You must have an <strong className="text-white font-semibold">Instagram Business or Creator Account</strong> (personal accounts are not supported by Meta).</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-2 shrink-0 shadow-sm shadow-amber-400/50" />
                    <span>Your Instagram account <strong className="text-white font-semibold">must be officially linked</strong> to your Facebook Page in the Instagram mobile app settings.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Meta OAuth connect card */}
          <div className="glass-card border-brand-500/20 bg-gradient-to-br from-blue-500/5 to-pink-500/5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-pink-500 flex items-center justify-center shrink-0 shadow-lg">
                <MetaIcon className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-white">Connect Facebook & Instagram</h3>
                <p className="text-sm text-slate-400 mt-1 leading-relaxed">
                  Connect your Facebook Pages and linked Instagram Business accounts via secure Meta OAuth.
                  We'll automatically detect all linked Instagram accounts.
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {['pages_manage_posts', 'instagram_content_publish', 'instagram_manage_messages'].map(p => (
                    <span key={p} className="badge badge-gray text-[10px] font-mono">{p}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* Security note */}
            <div className="mt-4 pt-4 border-t border-white/5 flex items-start gap-2">
              <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-500">
                Tokens are stored securely in our backend database. You can completely remove your data and tokens at any time by clicking "Disconnect" below, or by reviewing our <a href="/privacy#data-deletion" target="_blank" className="text-brand-400 hover:underline">Data Deletion Policy</a>.
              </p>
            </div>

            <button
              onClick={handleMetaConnect}
              disabled={connecting}
              className="mt-4 w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl
                bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400
                text-white font-semibold text-sm transition-all shadow-lg hover:shadow-blue-500/25
                disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {connecting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Connecting to Facebook…</>
              ) : (
                <><MetaIcon className="w-4 h-4" /> Connect with Facebook / Instagram</>
              )}
            </button>
          </div>

          {/* Connected accounts list */}
          {acctLoading ? (
            <div className="flex justify-center py-8"><Spinner size="lg" /></div>
          ) : accounts.length === 0 ? (
            <div className="glass-card text-center py-10">
              <div className="flex justify-center gap-3 mb-3">
                <Instagram className="w-8 h-8 text-pink-400/40" />
                <MetaIcon className="w-8 h-8 text-blue-400/40" />
              </div>
              <p className="text-slate-400 font-medium">No accounts connected yet</p>
              <p className="text-slate-600 text-sm mt-1">Click "Connect with Facebook / Instagram" above</p>
            </div>
          ) : (
            <div>
              {instagramAccounts.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Instagram className="w-3.5 h-3.5 text-pink-400" /> Instagram ({instagramAccounts.length})
                  </h3>
                  <div className="space-y-3">
                    {instagramAccounts.map(a => (
                      <AccountCard
                        key={a.id}
                        account={a}
                        onDisconnect={handleDisconnect}
                        onReconnect={handleMetaConnect}
                      />
                    ))}
                  </div>
                </div>
              )}

              {facebookAccounts.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <MetaIcon className="w-3.5 h-3.5 text-blue-400" /> Facebook Pages ({facebookAccounts.length})
                  </h3>
                  <div className="space-y-3">
                    {facebookAccounts.map(a => (
                      <AccountCard
                        key={a.id}
                        account={a}
                        onDisconnect={handleDisconnect}
                        onReconnect={handleMetaConnect}
                      />
                    ))}
                  </div>
                </div>
              )}

              <button onClick={loadAccounts} className="btn-ghost text-xs mt-3 flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh accounts
              </button>
            </div>
          )}

          {/* LinkedIn OAuth connect card */}
          <div className="glass-card border-sky-500/20 bg-gradient-to-br from-sky-500/5 to-blue-500/5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-600 to-sky-400 flex items-center justify-center shrink-0 shadow-lg">
                <Linkedin className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-white">Connect LinkedIn</h3>
                <p className="text-sm text-slate-400 mt-1 leading-relaxed">
                  Connect your LinkedIn profile to create and schedule posts directly to your feed.
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {['w_member_social', 'openid', 'profile'].map(p => (
                    <span key={p} className="badge badge-gray text-[10px] font-mono">{p}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-white/5 flex items-start gap-2">
              <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-500">
                Tokens are stored securely. You can disconnect at any time.
              </p>
            </div>

            <button
              onClick={handleLinkedInConnect}
              disabled={linkedinConnecting}
              className="mt-4 w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl
                bg-gradient-to-r from-sky-600 to-sky-500 hover:from-sky-500 hover:to-sky-400
                text-white font-semibold text-sm transition-all shadow-lg hover:shadow-sky-500/25
                disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {linkedinConnecting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Connecting to LinkedIn…</>
              ) : (
                <><Linkedin className="w-4 h-4" /> Connect with LinkedIn</>
              )}
            </button>
          </div>

          {/* Connected LinkedIn accounts list */}
          {linkedinLoading ? (
            <div className="flex justify-center py-4"><Spinner size="md" /></div>
          ) : linkedinAccounts.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Linkedin className="w-3.5 h-3.5 text-sky-400" /> LinkedIn ({linkedinAccounts.length})
              </h3>
              <div className="space-y-3">
                {linkedinAccounts.map(a => (
                  <AccountCard
                    key={a.id}
                    account={a}
                    onDisconnect={handleLinkedInDisconnect}
                    onReconnect={handleLinkedInConnect}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── PROFILE TAB ── */}
      {activeTab === 'profile' && (
        <div className="max-w-md">
          <div className="glass-card">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-brand-400 to-purple-500 flex items-center justify-center text-lg font-bold text-white">
                {(profile?.full_name?.[0] || 'U').toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-white">{profile?.full_name || 'User'}</p>
                <p className="text-xs text-slate-500">{profile?.email}</p>
                <span className="badge badge-brand text-[10px] capitalize">{profile?.plan || 'free'} plan</span>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSaveProfile)} className="space-y-4">
              <div>
                <label className="label">Full Name</label>
                <input
                  {...register('full_name', { required: 'Name is required' })}
                  className="input-field"
                  placeholder="Your name"
                />
                {errors.full_name && <p className="text-xs text-red-400 mt-1">{errors.full_name.message}</p>}
              </div>
              <div>
                <label className="label">Avatar URL</label>
                <input
                  {...register('avatar_url')}
                  className="input-field"
                  placeholder="https://example.com/avatar.jpg"
                />
              </div>
              <button type="submit" disabled={profileSaving} className="btn-primary w-full justify-center">
                {profileSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <User className="w-4 h-4" />}
                Save Profile
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
