import dotenv from 'dotenv';
import path from 'node:path';

/**
 * Loads `.env` early and heals missing or non-HTTPS placeholder `SUPABASE_URL`
 * values injected by outer container environments before other server modules run.
 */
const result = dotenv.config({ path: path.resolve(process.cwd(), '.env') });

if (result.parsed) {
  const currentUrl = (process.env.SUPABASE_URL ?? '').trim();
  const envUrl = (result.parsed.SUPABASE_URL ?? '').trim();
  const isCurrentUrlValid = /^https:\/\/[a-z0-9-]+\.supabase\.co/i.test(currentUrl);
  const isEnvUrlValid = /^https:\/\/[a-z0-9-]+\.supabase\.co/i.test(envUrl);

  if (!isCurrentUrlValid && isEnvUrlValid) {
    process.env.SUPABASE_URL = envUrl;
  }

  for (const [key, value] of Object.entries(result.parsed)) {
    const existing = (process.env[key] ?? '').trim();
    if (!existing && value.trim()) {
      process.env[key] = value.trim();
    }
  }
}
