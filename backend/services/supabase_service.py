# ===================================================================
# services/supabase_service.py — Supabase Client
# ===================================================================
from supabase import create_client, Client
from config import Config

def get_supabase() -> Client:
    """Returns a Supabase client using the service role key (backend use only)."""
    return create_client(Config.SUPABASE_URL, Config.SUPABASE_SERVICE_KEY)

# Singleton client for reuse
supabase: Client = get_supabase()
