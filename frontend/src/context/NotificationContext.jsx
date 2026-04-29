import { createContext, useContext, useState, useCallback } from 'react'
import { CheckCircle, XCircle, AlertCircle, Info, X } from 'lucide-react'

const NotificationContext = createContext(null)

let toastId = 0

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const toast = useCallback((message, type = 'info', duration = 4000) => {
    const id = ++toastId
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration)
  }, [])

  const dismiss = useCallback((id) => setToasts(prev => prev.filter(t => t.id !== id)), [])

  return (
    <NotificationContext.Provider value={{ toast }}>
      {children}
      {/* Toast container */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 w-80">
        {toasts.map(t => <Toast key={t.id} {...t} onDismiss={dismiss} />)}
      </div>
    </NotificationContext.Provider>
  )
}

function Toast({ id, message, type, onDismiss }) {
  const icons = {
    success: <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />,
    error:   <XCircle    className="w-4 h-4 text-red-400 shrink-0" />,
    warning: <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />,
    info:    <Info       className="w-4 h-4 text-brand-400 shrink-0" />,
  }
  const borders = {
    success: 'border-emerald-500/40',
    error:   'border-red-500/40',
    warning: 'border-amber-500/40',
    info:    'border-brand-500/40',
  }
  return (
    <div className={`glass-card flex items-start gap-3 p-3.5 animate-slide-in border ${borders[type] || borders.info}`}>
      {icons[type]}
      <p className="text-sm text-slate-200 flex-1">{message}</p>
      <button onClick={() => onDismiss(id)} className="btn-icon w-6 h-6 shrink-0">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

export const useToast = () => useContext(NotificationContext)
