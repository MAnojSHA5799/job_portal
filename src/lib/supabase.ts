import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://hiringstores.com/api-db';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoicG9zdGdyZXMiLCJpc3MiOiJwb3N0Z3Jlc3QifQ.wtAlMG7rKlnjr7Kk-YAuWG1y8au6d11FZajGeH3943U';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
if ((supabase as any).rest) {
  (supabase as any).rest.url = supabaseUrl.replace(/\/$/, '');
}
