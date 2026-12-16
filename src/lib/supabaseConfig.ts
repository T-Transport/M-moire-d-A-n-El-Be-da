export interface SupabaseRestConfig {
  url: string;
  secretKey: string;
  publishableKey: string;
}

export function getSupabaseRestConfig(): SupabaseRestConfig | null {
  const rawUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/, '');

  const rawSecret = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  )
    .trim()
    .replace(/^["']|["']$/g, '');

  const rawPub = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    rawSecret
  )
    .trim()
    .replace(/^["']|["']$/g, '');

  if (!rawUrl || !rawSecret || !rawUrl.startsWith('https://')) {
    return null;
  }

  return {
    url: rawUrl,
    secretKey: rawSecret,
    publishableKey: rawPub,
  };
}

export function buildSupabaseRestHeaders(
  apiKey: string,
  extra?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: apiKey,
    'Content-Type': 'application/json',
    ...extra,
  };
  if (apiKey.startsWith('eyJ')) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }
  return headers;
}
