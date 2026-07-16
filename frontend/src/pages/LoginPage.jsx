import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/NotificationContext'
import { Bot, Eye, EyeOff, Loader2 } from 'lucide-react'

export default function LoginPage() {
  const { signIn, signUp, resetPassword, user, loading: authLoading } = useAuth()
  const { toast }          = useToast()
  const navigate           = useNavigate()
  const [mode, setMode]     = useState('login')
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm()

  // Redirect to dashboard as soon as user is set in auth context
  useEffect(() => {
    if (!authLoading && user) {
      navigate('/dashboard', { replace: true })
    }
  }, [user, authLoading, navigate])

  async function onSubmit(data) {
    setLoading(true)
    try {
      if (mode === 'login') {
        const { error } = await signIn(data.email, data.password)
        if (error) throw error
        toast('Welcome back! 🎉', 'success')
        // Navigation happens via the useEffect above when user state updates
      } else if (mode === 'signup') {
        const { error } = await signUp(data.email, data.password, data.fullName)
        if (error) throw error
        toast('Account created! Check your email to confirm.', 'success')
        setMode('login')
      } else if (mode === 'forgot') {
        const { error } = await resetPassword(data.email)
        if (error) throw error
        toast('Password reset link sent to your email!', 'success')
        setMode('login')
      }
    } catch (err) {
      toast(err.message || 'Something went wrong', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl shadow-2xl mb-4 glow-brand overflow-hidden">
            <img src="/icon.png" alt="PostPilot Logo" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-3xl font-bold text-white">PostPilot</h1>
          <p className="text-slate-400 mt-1 text-sm">AI-Powered Social Media Automation</p>
        </div>

        {/* Card */}
        <div className="glass-card border-white/10 shadow-2xl">
          {/* Tabs */}
          {mode !== 'forgot' && (
            <div className="flex bg-white/5 rounded-xl p-1 mb-6">
              {['login', 'signup'].map(m => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all duration-200 capitalize
                    ${mode === m ? 'bg-brand-500 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  {m === 'login' ? 'Sign In' : 'Sign Up'}
                </button>
              ))}
            </div>
          )}

          {mode === 'forgot' && (
            <div className="text-center mb-6">
              <h2 className="text-xl font-bold text-white mb-2">Reset Password</h2>
              <p className="text-sm text-slate-400">Enter your email and we'll send you a link to reset your password.</p>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="label">Full Name</label>
                <input
                  {...register('fullName', { required: 'Name is required' })}
                  className="input-field"
                  placeholder="John Doe"
                />
                {errors.fullName && <p className="text-xs text-red-400 mt-1">{errors.fullName.message}</p>}
              </div>
            )}

            <div>
              <label className="label">Email</label>
              <input
                {...register('email', {
                  required: 'Email is required',
                  pattern: { value: /^\S+@\S+\.\S+$/, message: 'Invalid email' }
                })}
                type="email"
                className="input-field"
                placeholder="you@example.com"
              />
              {errors.email && <p className="text-xs text-red-400 mt-1">{errors.email.message}</p>}
            </div>

            {mode !== 'forgot' && (
              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <input
                    {...register('password', { required: 'Password is required', minLength: { value: 6, message: 'Min 6 characters' } })}
                    type={showPwd ? 'text' : 'password'}
                    className="input-field pr-10"
                    placeholder="••••••••"
                  />
                  <button type="button" onClick={() => setShowPwd(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-red-400 mt-1">{errors.password.message}</p>}
                
                {mode === 'login' && (
                  <div className="flex justify-end mt-1.5">
                    <button
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-xs text-brand-400 hover:text-brand-300 transition-colors"
                    >
                      Forgot Password?
                    </button>
                  </div>
                )}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-3 mt-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {mode === 'login' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Send Reset Link'}
            </button>

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-center text-xs text-slate-400 mt-4 hover:text-white transition-colors"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {/* Platform pills */}
          <div className="mt-6 flex items-center gap-2 justify-center flex-wrap">
            {['Instagram', 'Facebook', 'LinkedIn'].map(p => (
              <span key={p} className="badge badge-gray text-xs">{p}</span>
            ))}
          </div>
          <p className="text-center text-xs text-slate-600 mt-3">Automate content across all platforms</p>

          {/* Footer Links */}
          <div className="mt-5 pt-4 border-t border-white/5 text-center flex flex-col items-center gap-2">
            <div className="flex gap-4">
              <Link to="/privacy" className="text-[11px] text-slate-500 hover:text-slate-300 transition-colors">Privacy Policy</Link>
              <Link to="/terms" className="text-[11px] text-slate-500 hover:text-slate-300 transition-colors">Terms of Service</Link>
            </div>
            
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('adminToken')
                window.location.href = '/admin'
              }}
              className="text-[11px] text-slate-600 hover:text-slate-400 transition-colors flex items-center justify-center gap-1.5 mt-2">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              Admin Login
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
