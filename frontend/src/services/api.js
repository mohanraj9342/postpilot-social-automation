import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 90000,  // 90s — AI content generation can take up to 32s across fallback models
})

// Attach JWT from localStorage on every request
api.interceptors.request.use(config => {
  const token = localStorage.getItem('sb-access-token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Handle 401 — don't force redirect (Supabase auth manages session)
api.interceptors.response.use(
  res => res,
  err => {
    // We intentionally DO NOT remove the token here anymore.
    // Supabase's onAuthStateChange is the sole source of truth for the token.
    // If the backend returns 401 (e.g. JWT secret mismatch), wiping the token
    // here causes all subsequent requests to fail with "Missing Header".
    return Promise.reject(err)
  }
)

// ── Content ────────────────────────────────────────────────
export const contentAPI = {
  generate:      (data) => api.post('/content/generate', data),
  save:          (data) => api.post('/content/save', data),
  getHistory:    (params) => api.get('/content/history', { params }),
  deleteHistory: (id)  => api.delete(`/content/history/${id}`),
  // aliases
  history: (params) => api.get('/content/history', { params }),
  delete:  (id)     => api.delete(`/content/history/${id}`),
}

// ── Scheduler ──────────────────────────────────────────────
export const schedulerAPI = {
  getPosts:    (params) => api.get('/scheduler/posts', { params }),
  createPost:  (data)   => api.post('/scheduler/posts', data),
  updatePost:  (id, d)  => api.put(`/scheduler/posts/${id}`, d),
  cancelPost:  (id)     => api.delete(`/scheduler/posts/${id}`),
  getStats:    ()       => api.get('/scheduler/stats'),
}

// ── Media Upload (Cloudinary) ──────────────────────────────
export const uploadAPI = {
  /**
   * Upload a file (image/video) to Cloudinary via the backend.
   * @param {File} file - The file to upload
   * @param {function} onProgress - Optional callback: (percentComplete) => void
   * @returns {Promise} { url, public_id, media_type, ... }
   */
  uploadMedia: (file, onProgress) => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/upload/media', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,  // 2 min timeout for large videos
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total))
        }
      }
    })
  },
  deleteMedia: (publicId) => api.delete(`/upload/media/${encodeURIComponent(publicId)}`),
}

// ── Automation ─────────────────────────────────────────────
export const automationAPI = {
  getRules:       ()         => api.get('/automation/rules'),
  createRule:     (d)        => api.post('/automation/rules', d),
  updateRule:     (id, d)    => api.put(`/automation/rules/${id}`, d),
  deleteRule:     (id)       => api.delete(`/automation/rules/${id}`),
  getDMs:         (params)   => api.get('/automation/dms', { params }),
  deleteDM:       (id)       => api.delete(`/automation/dms/${id}`),
  generateReply:  (id, d)    => api.post(`/automation/dms/${id}/generate-reply`, d),
  approveReply:   (id, d)    => api.post(`/automation/dms/${id}/approve-reply`, d),
}

// ── Analytics ─────────────────────────────────────────────
export const analyticsAPI = {
  getDashboard:      ()       => api.get('/analytics/dashboard'),
  getEngagement:     (params) => api.get('/analytics/engagement', { params }),
  refreshAnalytics:  ()       => api.post('/analytics/refresh'),
}

// ── Notifications ──────────────────────────────────────────
export const notificationsAPI = {
  getAll:    (params) => api.get('/notifications/', { params }),
  markRead:  (id)     => api.put(`/notifications/${id}/read`),
  markAllRead: ()     => api.put('/notifications/read-all'),
  delete:    (id)     => api.delete(`/notifications/${id}`),
}

// ── Auth / Profile ─────────────────────────────────────────
export const authAPI = {
  getProfile:         ()    => api.get('/auth/profile'),
  updateProfile:      (d)   => api.put('/auth/profile', d),
  getSocialAccounts:  ()    => api.get('/auth/social-accounts'),
  connectAccount:     (d)   => api.post('/auth/social-accounts', d),
  disconnectAccount:  (id)  => api.delete(`/auth/social-accounts/${id}`),
}

// ── Admin API (uses separate admin token from sessionStorage) ───────
const ADMIN_BASE = import.meta.env.VITE_API_URL || '/api'
const adminAxios = axios.create({ baseURL: `${ADMIN_BASE}/admin` })
adminAxios.interceptors.request.use(cfg => {
  const token = sessionStorage.getItem('adminToken')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

export const adminAPI = {
  login:         (data)      => axios.post(`${ADMIN_BASE}/admin/login`, data),
  getUsers:      ()          => adminAxios.get('/users'),
  getUserStats:  (id)        => adminAxios.get(`/users/${id}/stats`),
  toggleUser:    (id, data)  => adminAxios.put(`/users/${id}/toggle`, data),
  getLogs:       (params)    => adminAxios.get('/logs', { params }),
  getStats:      ()          => adminAxios.get('/stats'),
  getPosts:      ()          => adminAxios.get('/scheduled-posts'),
}

// ── Meta OAuth ─────────────────────────────────────────────
export const metaAPI = {
  getLoginUrl:     ()   => api.get('/auth/meta/login'),
  getAccounts:     ()   => api.get('/auth/meta/accounts'),
  disconnect:      (id) => api.delete(`/auth/meta/disconnect/${id}`),
  tokenStatus:     (id) => api.get(`/auth/meta/token-status/${id}`),
}

// ── LinkedIn OAuth ─────────────────────────────────────────
export const linkedinAPI = {
  getLoginUrl: ()   => api.get('/auth/linkedin/login'),
  getAccounts: ()   => api.get('/auth/linkedin/accounts'),
  disconnect:  (id) => api.delete(`/auth/linkedin/disconnect/${id}`),
}

// ── Twitter/X OAuth ────────────────────────────────────────
export const twitterAPI = {
  getLoginUrl: ()   => api.get('/auth/twitter/login'),
  getAccounts: ()   => api.get('/auth/twitter/accounts'),
  disconnect:  (id) => api.delete(`/auth/twitter/disconnect/${id}`),
}

// ── Chatbot ────────────────────────────────────────────────
export const chatbotAPI = {
  sendMessage: (message, history = []) =>
    api.post('/chatbot/message', { message, history }),
}

export default api
