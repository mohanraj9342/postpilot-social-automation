# PostPilot — AI-Powered Social Media Automation Platform

PostPilot is a full-stack AI-powered social media automation platform that lets users generate content, schedule posts, automate replies, and track analytics — all from a single dashboard.

## Features

### AI Content Generation
- Generate complete social media content packs (caption, short post, long post, hashtags, CTA, image prompt) using AI
- **Primary AI:** Groq (Llama 3.1/3.3, Mixtral) — fast, free, no regional blocks
- **Fallback AI:** Google Gemini 2.0 — automatic failover if Groq is unavailable
- Smart multi-model fallback chain for maximum reliability

### Multi-Platform Post Scheduling
- Schedule posts to **Instagram**, **Facebook**, **LinkedIn**, and **Twitter/X**
- Supports **images** and **videos/Reels** across all platforms
- Instagram Reels with video processing and polling
- Facebook video posting via Graph API
- LinkedIn video posting with multi-step asset upload
- Instagram **Collaborators (Collabs)** support — invite up to 5 co-authors
- APScheduler runs every 60 seconds to auto-publish due posts
- Automatic retry (up to 3 attempts) on failure

### Webhook Automation
- Real-time Instagram and Facebook webhook handling
- Keyword-based automation rules for **comments** and **DMs**
- Auto-reply to comments with AI-generated or template responses
- Auto-send DMs triggered by specific keywords in comments
- Bypasses Instagram's 24-hour messaging window using comment-based DM replies
- In-app notifications for every automation trigger

### Real Analytics
- Fetches real engagement data from Instagram and Facebook Graph API
- Tracks likes, comments, shares, impressions, reach, and saves
- Daily aggregation with historical trend charts
- Auto-refreshes every 6 hours + manual refresh button
- Per-post and per-account analytics breakdown

### Authentication & Security
- Supabase Auth (email/password with email confirmation)
- Forgot password and reset password flow
- JWT-based API authentication with Supabase token verification
- Row Level Security (RLS) on all database tables
- HMAC SHA-256 webhook signature verification
- Signed JWT OAuth state tokens (anti-CSRF) and allowlisted OAuth redirects
- User-scoped Cloudinary media uploads and deletion checks
- Rate limiting (200/hour, 50/minute)
- Origin-restricted CORS for Vercel deployments and configured frontend domains

### OAuth Integrations
- **Meta (Instagram + Facebook):** Full OAuth 2.0 with long-lived tokens (60 days), automatic page discovery, webhook subscription
- **LinkedIn:** OAuth 2.0 with profile fetching and UGC post publishing
- **Twitter/X:** OAuth 2.0 PKCE flow with tweet posting

### Media Management
- Cloudinary integration for image and video uploads (scoped per user)
- Automatic cleanup every 12 hours for media older than 5 days (saves storage)
- Progress tracking during upload

### Admin Panel
- Separate rate-limited admin authentication (username/password)
- Interactive Recharts analytics (Platform Distribution & Delivery Status)
- User management (view, search, activate/deactivate users, inspect per-user stats)
- Platform-wide statistics, All Posts overview, and API logs

### AI Assistant Chatbot
- Floating PostPilot AI Chatbot for in-app guidance and workflow help

### Automated Keepalive
- GitHub Actions scheduled workflow (`supabase-keepalive.yml`) pings the read-only health endpoint twice daily to keep free-tier services active

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18 + Vite + Tailwind CSS |
| **Backend** | Python Flask + APScheduler + Gunicorn |
| **Database & Auth** | Supabase (PostgreSQL + Auth + RLS) |
| **AI** | Groq API (primary) + Google Gemini (fallback) |
| **Media Storage** | Cloudinary |
| **Social APIs** | Meta Graph API v19.0, LinkedIn v2, Twitter/X API v2 |
| **Frontend Hosting** | Vercel |
| **Backend Hosting** | Render |

## Repository Structure

```
postpilot-social-automation/
├── .github/
│   └── workflows/
│       └── supabase-keepalive.yml # Scheduled read-only keepalive workflow
├── backend/
│   ├── app.py                    # Flask app factory
│   ├── config.py                 # Environment configuration
│   ├── requirements.txt          # Python dependencies
│   ├── database/
│   │   └── schema.sql            # Supabase PostgreSQL schema (9 tables)
│   ├── routes/
│   │   ├── auth.py               # Authentication & profile APIs
│   │   ├── chatbot.py            # In-app AI assistant chatbot
│   │   ├── content.py            # AI content generation
│   │   ├── scheduler.py          # Post scheduling CRUD
│   │   ├── automation.py         # Automation rules & DM management
│   │   ├── analytics.py          # Dashboard & engagement data
│   │   ├── notifications.py      # In-app notifications
│   │   ├── admin.py              # Admin panel APIs
│   │   ├── webhooks.py           # Instagram & Facebook webhook handlers
│   │   ├── meta_oauth.py         # Meta OAuth 2.0 flow
│   │   ├── linkedin_oauth.py     # LinkedIn OAuth 2.0 flow
│   │   ├── twitter_oauth.py      # Twitter/X OAuth 2.0 PKCE flow
│   │   └── upload.py             # Cloudinary media upload
│   ├── services/
│   │   ├── gemini_service.py     # AI content generation (Groq + Gemini)
│   │   ├── scheduler_service.py  # APScheduler jobs & post publishing
│   │   ├── instagram_service.py  # Instagram Graph API (posts, Reels, DMs)
│   │   ├── facebook_service.py   # Facebook Graph API (posts, videos)
│   │   ├── linkedin_service.py   # LinkedIn API (posts, videos)
│   │   ├── twitter_service.py    # Twitter/X API v2 (tweets)
│   │   ├── meta_oauth_service.py # Meta token exchange & account storage
│   │   └── supabase_service.py   # Supabase client initialization
│   └── utils/
│       ├── auth_utils.py         # JWT verification & @require_auth decorator
│       └── validators.py         # Request validation helpers
├── frontend/
│   ├── src/
│   │   ├── App.jsx               # Router (13 routes)
│   │   ├── pages/                # 13 page components
│   │   ├── components/           # Layout, Sidebar, TopBar, PostPilotChatbot, UIComponents
│   │   ├── context/              # AuthContext, NotificationContext
│   │   ├── hooks/                # useBodyScrollLock
│   │   └── services/api.js       # Axios API client (9 modules)
│   ├── package.json
│   └── vite.config.js
├── render.yaml                   # Render backend deployment config
└── README.md
```

## Local Setup

### Prerequisites
- Python 3.10+
- Node.js 18+
- Supabase project (free tier works)
- Groq API key (free) and/or Google Gemini API key
- Cloudinary account (free tier)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env          # Fill in your API keys
pip install -r requirements.txt
python app.py                 # Runs on http://localhost:5000
```

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env          # Set VITE_API_URL and Supabase keys
npm install
npm run dev                   # Runs on http://localhost:5173
```

### 3. Database Setup
- Create a Supabase project
- Open the SQL Editor and run `backend/database/schema.sql`
- This creates all 9 tables, indexes, RLS policies, and triggers

## Future Roadmap

We are actively planning to expand PostPilot with the following platform integrations:

| Platform | Status | Description |
|----------|--------|-------------|
| **Pinterest** | 🔜 Planned | Auto-create Pins with images, titles, descriptions, and website links |
| **Threads** (by Meta) | 🔜 Planned | Post text, images, and videos to Threads using the new Threads API |
| **YouTube Shorts** | 🔜 Planned | Upload short-form vertical videos as YouTube Shorts via YouTube Data API v3 |
| **Reddit** | 🔜 Planned | Schedule and publish posts to Subreddits with AI-optimized authentic content |
| **Google Business Profile** | 📋 Considering | Automate updates, offers, and announcements on Google Maps/Search listings |

### Other Planned Improvements
- Multi-image carousel support for Instagram and Facebook
- Bulk scheduling with CSV import
- Team collaboration with role-based access
- Content calendar with drag-and-drop rescheduling
- Advanced analytics with engagement rate calculations and best-time-to-post suggestions
- Webhook support for LinkedIn and Twitter events

