// Reusable stat card for dashboard
export function StatCard({ icon: Icon, label, value, change, color = 'brand' }) {
  const colors = {
    brand:   'from-brand-500/20 to-brand-600/10 border-brand-500/30 text-brand-400',
    green:   'from-emerald-500/20 to-emerald-600/10 border-emerald-500/30 text-emerald-400',
    amber:   'from-amber-500/20 to-amber-600/10 border-amber-500/30 text-amber-400',
    red:     'from-red-500/20 to-red-600/10 border-red-500/30 text-red-400',
    purple:  'from-purple-500/20 to-purple-600/10 border-purple-500/30 text-purple-400',
  }

  return (
    <div className={`stat-card bg-gradient-to-br ${colors[color]}`}>
      <div className="flex items-start justify-between mb-4">
        <div className={`w-10 h-10 rounded-xl bg-current/10 flex items-center justify-center ${colors[color].split(' ').pop()}`}>
          <Icon className="w-5 h-5" style={{ color: 'inherit' }} />
        </div>
        {change !== undefined && (
          <span className={`text-xs font-semibold ${change >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {change >= 0 ? '+' : ''}{change}%
          </span>
        )}
      </div>
      <p className="text-3xl font-bold text-white mb-1">{value}</p>
      <p className="text-sm text-slate-400">{label}</p>
    </div>
  )
}

// Platform platform icon + name
export function PlatformBadge({ platform }) {
  const map = {
    instagram: { label: 'Instagram', cls: 'gradient-instagram', initials: 'IG' },
    facebook:  { label: 'Facebook',  cls: 'gradient-facebook',  initials: 'FB' },
    linkedin:  { label: 'LinkedIn',  cls: 'gradient-linkedin',  initials: 'LI' },
  }
  const p = map[platform] || { label: platform, cls: 'bg-slate-600', initials: '?' }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1 rounded-lg text-white ${p.cls}`}>
      {p.label}
    </span>
  )
}

// Post status badge
export function StatusBadge({ status }) {
  const map = {
    scheduled: 'badge-blue',
    posted:    'badge-green',
    failed:    'badge-red',
    cancelled: 'badge-gray',
    posting:   'badge-yellow',
    pending:   'badge-yellow',
    sent:      'badge-green',
    flagged:   'badge-red',
    approved:  'badge-green',
    rejected:  'badge-gray',
  }
  return <span className={map[status] || 'badge-gray'}>{status}</span>
}

// Loading spinner
export function Spinner({ size = 'md' }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-10 h-10' }
  return (
    <div className={`${sizes[size]} border-2 border-brand-500/30 border-t-brand-500 rounded-full animate-spin`} />
  )
}

// Empty state
export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mb-4">
        <Icon className="w-8 h-8 text-slate-500" />
      </div>
      <h3 className="text-lg font-semibold text-slate-300 mb-1">{title}</h3>
      {description && <p className="text-sm text-slate-500 max-w-sm mb-4">{description}</p>}
      {action}
    </div>
  )
}

// Modal wrapper
export function Modal({ open, onClose, title, children, size = 'md' }) {
  if (!open) return null
  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        className={`glass-card w-full ${sizes[size]} animate-slide-in border-white/15 max-h-[90vh] overflow-y-auto`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <button className="btn-icon" onClick={onClose}>
            <span className="text-lg leading-none">✕</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
