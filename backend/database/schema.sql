-- ===================================================================
-- AI Social Media Automation Platform — Supabase Database Schema
-- Run this entire file in your Supabase SQL Editor
-- ===================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ===================================================================
-- 1. USERS TABLE (Extended profile beyond Supabase Auth)
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    is_active BOOLEAN DEFAULT true,
    plan TEXT DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===================================================================
-- 2. SOCIAL ACCOUNTS TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.social_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook', 'linkedin')),
    account_id TEXT NOT NULL,           -- Platform-specific user/page ID
    account_name TEXT,
    account_username TEXT,
    account_picture TEXT,
    access_token TEXT,                  -- Encrypted access token
    refresh_token TEXT,
    token_expires_at TIMESTAMPTZ,
    page_id TEXT,                       -- For Facebook Pages
    is_active BOOLEAN DEFAULT true,
    connected_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, platform, account_id)
);

-- ===================================================================
-- 3. CONTENT HISTORY TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.content_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    topic TEXT NOT NULL,
    category TEXT,                      -- e.g. marketing, lifestyle, tech
    target_audience TEXT,
    tone TEXT,                          -- e.g. professional, casual, humorous
    platform TEXT CHECK (platform IN ('instagram', 'facebook', 'linkedin', 'all')),
    caption TEXT,
    short_post TEXT,
    long_post TEXT,
    hashtags TEXT[],
    cta TEXT,                           -- Call to action
    suggested_time TEXT,
    image_prompt TEXT,
    gemini_model TEXT DEFAULT 'gemini-pro',
    tokens_used INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===================================================================
-- 4. SCHEDULED POSTS TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.scheduled_posts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    social_account_id UUID REFERENCES public.social_accounts(id) ON DELETE SET NULL,
    content_id UUID REFERENCES public.content_history(id) ON DELETE SET NULL,
    platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook', 'linkedin')),
    caption TEXT NOT NULL,
    hashtags TEXT[],
    media_urls TEXT[],                  -- Supabase Storage URLs
    media_type TEXT CHECK (media_type IN ('image', 'video', 'carousel', 'reel', 'text')),
    scheduled_at TIMESTAMPTZ NOT NULL,
    posted_at TIMESTAMPTZ,
    status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'posting', 'posted', 'failed', 'cancelled')),
    error_message TEXT,
    platform_post_id TEXT,             -- ID returned by the platform after posting
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===================================================================
-- 5. AUTOMATION RULES TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.automation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    social_account_id UUID REFERENCES public.social_accounts(id) ON DELETE CASCADE,
    rule_name TEXT NOT NULL,
    trigger_type TEXT NOT NULL CHECK (trigger_type IN ('comment_keyword', 'dm_keyword', 'new_follower', 'post_mention')),
    trigger_keywords TEXT[],            -- e.g. ['info', 'price', 'link']
    action_type TEXT NOT NULL CHECK (action_type IN ('reply_comment', 'send_dm', 'both')),
    reply_template TEXT,                -- Template for comment reply
    dm_template TEXT,                   -- Template for DM
    use_ai_reply BOOLEAN DEFAULT false, -- Let Gemini generate the reply
    ai_tone TEXT DEFAULT 'professional',
    is_active BOOLEAN DEFAULT true,
    trigger_count INTEGER DEFAULT 0,    -- How many times this rule fired
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===================================================================
-- 6. DM MESSAGES TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.dm_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    social_account_id UUID REFERENCES public.social_accounts(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook', 'linkedin')),
    thread_id TEXT,                     -- Conversation thread ID from platform
    sender_id TEXT NOT NULL,
    sender_name TEXT,
    sender_username TEXT,
    message_text TEXT,
    received_at TIMESTAMPTZ DEFAULT NOW(),
    -- Reply data
    ai_reply TEXT,
    ai_confidence FLOAT,               -- 0.0 to 1.0
    ai_reply_status TEXT DEFAULT 'pending' CHECK (ai_reply_status IN ('pending', 'approved', 'sent', 'rejected', 'flagged')),
    replied_at TIMESTAMPTZ,
    is_read BOOLEAN DEFAULT false,
    flagged_for_review BOOLEAN DEFAULT false,
    rule_id UUID REFERENCES public.automation_rules(id) ON DELETE SET NULL
);

-- ===================================================================
-- 7. NOTIFICATIONS TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('post_success', 'post_failed', 'new_dm', 'automation_trigger', 'ai_reply_failed', 'account_connected', 'system')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false,
    related_id UUID,                    -- ID of related post/dm/rule
    related_type TEXT,                  -- 'post', 'dm', 'rule'
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===================================================================
-- 8. ANALYTICS TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.analytics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    social_account_id UUID REFERENCES public.social_accounts(id) ON DELETE CASCADE,
    post_id UUID REFERENCES public.scheduled_posts(id) ON DELETE SET NULL,
    platform TEXT NOT NULL CHECK (platform IN ('instagram', 'facebook', 'linkedin')),
    metric_date DATE NOT NULL DEFAULT CURRENT_DATE,
    -- Engagement metrics
    impressions INTEGER DEFAULT 0,
    reach INTEGER DEFAULT 0,
    likes INTEGER DEFAULT 0,
    comments INTEGER DEFAULT 0,
    shares INTEGER DEFAULT 0,
    saves INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    -- Follower metrics
    followers_gained INTEGER DEFAULT 0,
    followers_lost INTEGER DEFAULT 0,
    total_followers INTEGER DEFAULT 0,
    -- DM metrics
    dms_received INTEGER DEFAULT 0,
    dms_replied INTEGER DEFAULT 0,
    -- Automation metrics
    automation_triggers INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(social_account_id, metric_date, post_id)
);

-- ===================================================================
-- 9. API LOGS TABLE
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.api_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    method TEXT NOT NULL,
    status_code INTEGER,
    request_body JSONB,
    response_body JSONB,
    error_message TEXT,
    service TEXT CHECK (service IN ('gemini', 'instagram', 'facebook', 'linkedin', 'supabase', 'internal')),
    duration_ms INTEGER,
    ip_address TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===================================================================
-- INDEXES for performance
-- ===================================================================
CREATE INDEX IF NOT EXISTS idx_social_accounts_user_id ON public.social_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_content_history_user_id ON public.content_history(user_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_user_id ON public.scheduled_posts(user_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_status ON public.scheduled_posts(status);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_scheduled_at ON public.scheduled_posts(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_automation_rules_user_id ON public.automation_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_dm_messages_user_id ON public.dm_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_dm_messages_read ON public.dm_messages(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON public.notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_analytics_user_id ON public.analytics(user_id);
CREATE INDEX IF NOT EXISTS idx_api_logs_user_id ON public.api_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_api_logs_created_at ON public.api_logs(created_at);

-- ===================================================================
-- ROW LEVEL SECURITY (RLS) — Users can only see their own data
-- ===================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view own profile" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.users FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.users FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users manage own social accounts" ON public.social_accounts FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own content" ON public.content_history FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own posts" ON public.scheduled_posts FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own rules" ON public.automation_rules FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own DMs" ON public.dm_messages FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own notifications" ON public.notifications FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users view own analytics" ON public.analytics FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users view own api logs" ON public.api_logs FOR ALL USING (auth.uid() = user_id);

-- ===================================================================
-- FUNCTION: Auto-update updated_at timestamps
-- ===================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_social_accounts_updated_at BEFORE UPDATE ON public.social_accounts FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_scheduled_posts_updated_at BEFORE UPDATE ON public.scheduled_posts FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_automation_rules_updated_at BEFORE UPDATE ON public.automation_rules FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ===================================================================
-- FUNCTION: Auto-create user profile on signup
-- ===================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (id, email, full_name, avatar_url)
    VALUES (
        NEW.id,
        NEW.email,
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'avatar_url'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
