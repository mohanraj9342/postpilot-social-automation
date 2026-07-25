import { useState, useRef, useEffect, useCallback } from 'react'
import { X, Send, Loader2, MessageCircle, Sparkles, Maximize2, Minimize2 } from 'lucide-react'
import { chatbotAPI } from '../services/api'

// ── Quick suggestion chips ─────────────────────────────────────────
const SUGGESTIONS = [
  '📅 How do I schedule a post?',
  '🔗 How to connect Instagram?',
  '⚡ How does automation work?',
  '📈 Show me analytics features',
  '✨ How to generate AI content?',
  '💬 How to manage DMs?',
]

const WELCOME_MESSAGE = {
  role: 'bot',
  text: "Hi! 👋 I'm **PostPilot Chatbot**. I know everything about this platform — ask me how to schedule posts, set up automation, connect accounts, or anything else!",
  time: new Date(),
}

// ── Format message text with basic markdown bold ────────────────────
function FormatText({ text }) {
  // Split by **bold** patterns
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>
        }
        // Handle line breaks
        return part.split('\n').map((line, j, arr) => (
          <span key={`${i}-${j}`}>
            {line}
            {j < arr.length - 1 && <br />}
          </span>
        ))
      })}
    </>
  )
}

// ── Typing indicator ───────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex items-start gap-2.5 chatbot-msg">
      <div className="w-7 h-7 rounded-full overflow-hidden shrink-0">
        <img src="/icon.png" alt="PostPilot Logo" className="w-full h-full object-cover" />
      </div>
      <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-white/10 border border-white/10">
        <div className="chatbot-typing flex items-center gap-0.5 h-4">
          <span /><span /><span />
        </div>
      </div>
    </div>
  )
}

// ── Single chat message bubble ─────────────────────────────────────
function ChatMessage({ msg }) {
  const isBot = msg.role === 'bot'
  const timeStr = msg.time instanceof Date
    ? msg.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : ''

  return (
    <div className={`flex items-start gap-2.5 chatbot-msg ${isBot ? '' : 'flex-row-reverse'}`}>
      {/* Avatar */}
      {isBot ? (
        <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 shadow-lg">
          <img src="/icon.png" alt="PostPilot Logo" className="w-full h-full object-cover" />
        </div>
      ) : (
        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shrink-0 shadow-lg">
          <span className="text-[10px] font-bold text-white">U</span>
        </div>
      )}

      {/* Bubble */}
      <div className={`max-w-[80%] group ${isBot ? '' : 'text-right'}`}>
        <div
          className={`px-3.5 py-2.5 text-[13px] leading-relaxed rounded-2xl ${
            isBot
              ? 'rounded-tl-sm bg-white/10 border border-white/10 text-slate-200'
              : 'rounded-tr-sm bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-lg shadow-brand-500/20'
          }`}
        >
          <FormatText text={msg.text} />
        </div>
        {timeStr && (
          <p className={`text-[10px] text-slate-500 mt-1 px-1 opacity-0 group-hover:opacity-100 transition-opacity ${
            isBot ? '' : 'text-right'
          }`}>
            {timeStr}
          </p>
        )}
      </div>
    </div>
  )
}

// ── Main Chatbot Component ─────────────────────────────────────────
export default function PostPilotChatbot() {
  const [isOpen, setIsOpen] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [messages, setMessages] = useState([WELCOME_MESSAGE])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(true)

  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, loading, scrollToBottom])

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 300)
    }
  }, [isOpen])

  // Toggle chat window
  function handleToggle() {
    if (isOpen) {
      setIsClosing(true)
      setTimeout(() => {
        setIsOpen(false)
        setIsClosing(false)
      }, 200)
    } else {
      setIsOpen(true)
    }
  }

  // Send message
  async function handleSend(text) {
    const message = (text || input).trim()
    if (!message || loading) return

    setInput('')
    setShowSuggestions(false)

    const userMsg = { role: 'user', text: message, time: new Date() }
    setMessages(prev => [...prev, userMsg])
    setLoading(true)

    try {
      // Build history from existing messages (exclude welcome)
      const history = messages
        .filter(m => m !== WELCOME_MESSAGE)
        .map(m => ({ role: m.role === 'bot' ? 'assistant' : 'user', text: m.text }))

      const res = await chatbotAPI.sendMessage(message, history)
      const reply = res.data?.reply || "Sorry, I couldn't process that. Please try again!"

      setMessages(prev => [
        ...prev,
        { role: 'bot', text: reply, time: new Date() }
      ])
    } catch (err) {
      console.error('Chatbot error:', err)
      setMessages(prev => [
        ...prev,
        {
          role: 'bot',
          text: "I'm having trouble connecting right now. Please try again in a moment! 🔄",
          time: new Date()
        }
      ])
    } finally {
      setLoading(false)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <>
      {/* ── Floating Action Button ──────────────────────────────── */}
      <button
        id="postpilot-chatbot-fab"
        onClick={handleToggle}
        className={`
          fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full
          ${isOpen ? 'bg-gradient-to-br from-brand-500 to-purple-600' : 'bg-transparent overflow-hidden'}
          flex items-center justify-center
          shadow-xl shadow-brand-500/30
          hover:scale-110 active:scale-95
          transition-all duration-200 cursor-pointer
          chatbot-fab
        `}
        title="PostPilot Chatbot"
      >
        {isOpen ? (
          <X className="w-6 h-6 text-white" />
        ) : (
          <img src="/icon.png" alt="Open Chat" className="w-full h-full object-cover" />
        )}
      </button>

      {/* ── Chat Window ─────────────────────────────────────────── */}
      {isOpen && (
        <div
          id="postpilot-chatbot-window"
          className={`
            fixed bottom-24 right-6 z-50
            ${isExpanded ? 'w-[800px] h-[80vh]' : 'w-[380px] h-[520px]'} max-w-[calc(100vw-2rem)] max-h-[calc(100vh-8rem)]
            rounded-2xl overflow-hidden
            border border-white/10
            flex flex-col
            ${isClosing ? 'chatbot-window-exit' : 'chatbot-window-enter'}
            transition-all duration-300 ease-in-out
          `}
          style={{
            background: 'linear-gradient(135deg, rgba(16,18,30,0.98) 0%, rgba(20,22,36,0.98) 100%)',
            backdropFilter: 'blur(24px)',
            boxShadow: '0 24px 80px rgba(0,0,0,0.5), 0 0 40px rgba(26,96,232,0.1)',
          }}
        >
          {/* ── Header ────────────────────────────────────────────── */}
          <div
            className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10 shrink-0"
            style={{
              background: 'linear-gradient(135deg, rgba(26,96,232,0.15) 0%, rgba(147,51,234,0.15) 100%)',
            }}
          >
            <div className="w-9 h-9 rounded-xl overflow-hidden shadow-lg shrink-0">
              <img src="/icon.png" alt="PostPilot Logo" className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-bold text-white">PostPilot Chatbot</h3>
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] text-slate-400">Always here to help</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                title={isExpanded ? "Collapse" : "Expand"}
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                onClick={handleToggle}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ── Messages ──────────────────────────────────────────── */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4" style={{ scrollBehavior: 'smooth' }}>
            {messages.map((msg, i) => (
              <ChatMessage key={i} msg={msg} />
            ))}

            {/* Suggestion chips — shown after welcome message */}
            {showSuggestions && messages.length === 1 && (
              <div className="chatbot-msg">
                <div className="flex items-center gap-1.5 mb-2 ml-9">
                  <Sparkles className="w-3 h-3 text-brand-400" />
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Quick Questions</span>
                </div>
                <div className="flex flex-wrap gap-1.5 ml-9">
                  {SUGGESTIONS.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => handleSend(s)}
                      className="
                        px-3 py-1.5 rounded-full text-[11px] font-medium
                        bg-white/5 border border-white/10 text-slate-300
                        hover:bg-brand-500/20 hover:border-brand-500/30 hover:text-brand-300
                        transition-all duration-200 cursor-pointer
                      "
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Typing indicator */}
            {loading && <TypingIndicator />}

            <div ref={messagesEndRef} />
          </div>

          {/* ── Input Area ────────────────────────────────────────── */}
          <div className="p-3 border-t border-white/10 shrink-0 bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask me anything about PostPilot..."
                disabled={loading}
                className="
                  flex-1 bg-white/5 border border-white/10 rounded-xl
                  px-4 py-2.5 text-sm text-slate-100
                  placeholder-slate-500
                  focus:outline-none focus:border-brand-500/60 focus:bg-white/10
                  transition-all duration-200
                  disabled:opacity-50
                "
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || loading}
                className="
                  w-10 h-10 rounded-xl flex items-center justify-center shrink-0
                  bg-gradient-to-r from-brand-500 to-brand-600
                  text-white shadow-lg shadow-brand-500/20
                  hover:from-brand-400 hover:to-brand-500
                  active:scale-90
                  transition-all duration-200
                  disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:from-brand-500
                  cursor-pointer
                "
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[9px] text-slate-600 text-center mt-2">
              Powered by PostPilot AI • Knows everything about this platform
            </p>
          </div>
        </div>
      )}
    </>
  )
}
