import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AdminAccount } from '../types.ts';

export const PRIMARY_OWNER_ADMIN_EMAIL = 'fellatarik@gmail.com';

const LOCAL_ADMINS_PATH = path.resolve(process.cwd(), 'data', 'admin_users.json');
const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const CACHE_TTL_MS = 5000;

interface SupabaseAdminRow {
  id: string;
  email: string;
  nom: string | null;
  added_by: string | null;
  date_ajout: string;
}

interface StoredAdminRecord {
  id: string;
  email: string;
  nom: string | null;
  addedBy: string | null;
  dateAjout: string;
}

let cachedAllowedEmails: ReadonlySet<string> | null = null;
let cachedAt = 0;

function invalidateAdminCache() {
  cachedAllowedEmails = null;
  cachedAt = 0;
}

function getSupabaseConfig(): { url: string; secretKey: string } | null {
  const url = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!url || !secretKey || !url.startsWith('https://')) return null;
  return { url, secretKey };
}

function buildHeaders(apiKey: string, extra?: Record<string, string>) {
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

export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidAdminEmail(email: string): boolean {
  const normalized = normalizeAdminEmail(email);
  return normalized.length >= 5 && normalized.length <= 120 && EMAIL_REGEX.test(normalized);
}

function getEnvAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(/[,;\s]+/)
    .map((e) => normalizeAdminEmail(e))
    .filter((e) => isValidAdminEmail(e));
}

async function readLocalAdmins(): Promise<StoredAdminRecord[]> {
  try {
    const raw = await fs.readFile(LOCAL_ADMINS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredAdminRecord[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalAdmins(records: StoredAdminRecord[]): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_ADMINS_PATH), { recursive: true });
  await fs.writeFile(LOCAL_ADMINS_PATH, JSON.stringify(records, null, 2), 'utf8');
}

async function readDynamicAdmins(): Promise<StoredAdminRecord[]> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/rest/v1/admin_users?select=*&order=date_ajout.asc`, {
        method: 'GET',
        headers: buildHeaders(cfg.secretKey),
      });
      if (res.ok) {
        const rows = (await res.json()) as SupabaseAdminRow[];
        return rows.map((r) => ({
          id: r.id,
          email: normalizeAdminEmail(r.email),
          nom: r.nom ?? null,
          addedBy: r.added_by ?? null,
          dateAjout: r.date_ajout ?? new Date().toISOString(),
        }));
      }
    } catch {
      // Fall back to local JSON store if admin_users table is not yet created in Supabase
    }
  }
  return readLocalAdmins();
}

export async function getAuthorizedAdminEmailSet(): Promise<ReadonlySet<string>> {
  const now = Date.now();
  if (cachedAllowedEmails && now - cachedAt < CACHE_TTL_MS) {
    return cachedAllowedEmails;
  }

  const set = new Set<string>([normalizeAdminEmail(PRIMARY_OWNER_ADMIN_EMAIL)]);
  for (const envEmail of getEnvAdminEmails()) {
    set.add(envEmail);
  }
  const dynamic = await readDynamicAdmins();
  for (const item of dynamic) {
    if (isValidAdminEmail(item.email)) {
      set.add(normalizeAdminEmail(item.email));
    }
  }

  cachedAllowedEmails = set;
  cachedAt = now;
  return set;
}

export async function listAdminAccounts(): Promise<AdminAccount[]> {
  const accounts: AdminAccount[] = [
    {
      id: 'owner',
      email: normalizeAdminEmail(PRIMARY_OWNER_ADMIN_EMAIL),
      nom: 'Administrateur principal',
      role: 'owner',
      source: 'owner',
      removable: false,
      addedBy: null,
      dateAjout: null,
    },
  ];

  const seen = new Set<string>([normalizeAdminEmail(PRIMARY_OWNER_ADMIN_EMAIL)]);

  for (const envEmail of getEnvAdminEmails()) {
    if (seen.has(envEmail)) continue;
    seen.add(envEmail);
    accounts.push({
      id: `env-${envEmail}`,
      email: envEmail,
      nom: 'Configuré (Secrets)',
      role: 'admin',
      source: 'env',
      removable: false,
      addedBy: null,
      dateAjout: null,
    });
  }

  const dynamic = await readDynamicAdmins();
  for (const rec of dynamic) {
    const email = normalizeAdminEmail(rec.email);
    if (seen.has(email)) continue;
    seen.add(email);
    accounts.push({
      id: rec.id,
      email,
      nom: rec.nom,
      role: 'admin',
      source: 'database',
      removable: true,
      addedBy: rec.addedBy,
      dateAjout: rec.dateAjout,
    });
  }

  return accounts;
}

export async function addAdminAccount(input: {
  email: string;
  nom?: string | null;
  addedBy: string | null;
}): Promise<AdminAccount> {
  const normalized = normalizeAdminEmail(input.email);
  if (!isValidAdminEmail(normalized)) {
    throw new Error('Adresse e-mail Google invalide.');
  }

  const existingSet = await getAuthorizedAdminEmailSet();
  if (existingSet.has(normalized)) {
    throw new Error('Ce compte Google est déjà administrateur.');
  }

  const record: StoredAdminRecord = {
    id: crypto.randomUUID(),
    email: normalized,
    nom: input.nom?.trim().slice(0, 80) || null,
    addedBy: input.addedBy ? normalizeAdminEmail(input.addedBy) : null,
    dateAjout: new Date().toISOString(),
  };

  let savedToSupabase = false;
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/rest/v1/admin_users`, {
        method: 'POST',
        headers: buildHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
        body: JSON.stringify({
          id: record.id,
          email: record.email,
          nom: record.nom,
          added_by: record.addedBy,
          date_ajout: record.dateAjout,
        }),
      });
      if (res.ok) {
        savedToSupabase = true;
      }
    } catch {
      // Fall back to local JSON store
    }
  }

  if (!savedToSupabase) {
    const all = await readLocalAdmins();
    all.push(record);
    await writeLocalAdmins(all);
  }

  invalidateAdminCache();
  return {
    id: record.id,
    email: record.email,
    nom: record.nom,
    role: 'admin',
    source: 'database',
    removable: true,
    addedBy: record.addedBy,
    dateAjout: record.dateAjout,
  };
}

export async function removeAdminAccount(
  idOrEmail: string,
  requesterEmail: string | null,
): Promise<boolean> {
  const target = idOrEmail.trim();
  const normalizedTarget = normalizeAdminEmail(target);

  if (
    normalizedTarget === 'owner' ||
    normalizedTarget === normalizeAdminEmail(PRIMARY_OWNER_ADMIN_EMAIL)
  ) {
    throw new Error('L’administrateur principal ne peut pas être supprimé.');
  }

  const dynamic = await readDynamicAdmins();
  const match = dynamic.find((r) => r.id === target || normalizeAdminEmail(r.email) === normalizedTarget);
  if (!match) {
    return false;
  }

  if (
    requesterEmail &&
    normalizeAdminEmail(match.email) === normalizeAdminEmail(requesterEmail)
  ) {
    throw new Error('Vous ne pouvez pas révoquer votre propre compte connecté.');
  }

  let deletedFromSupabase = false;
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_users?id=eq.${encodeURIComponent(match.id)}`,
        {
          method: 'DELETE',
          headers: buildHeaders(cfg.secretKey),
        },
      );
      if (res.ok) {
        deletedFromSupabase = true;
      }
    } catch {
      // Fall back to local JSON store
    }
  }

  if (!deletedFromSupabase) {
    const all = await readLocalAdmins();
    const filtered = all.filter((r) => r.id !== match.id);
    await writeLocalAdmins(filtered);
  }

  invalidateAdminCache();
  return true;
}
