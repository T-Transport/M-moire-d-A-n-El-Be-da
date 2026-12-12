import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AdminAuditAction,
  AdminAuditEntry,
  Tombe,
  TrashedTombe,
  TrashReason,
} from '../types.ts';

const LOCAL_TRASH_PATH = path.resolve(process.cwd(), 'data', 'tombes_corbeille.json');
const LOCAL_AUDIT_PATH = path.resolve(process.cwd(), 'data', 'admin_audit.json');
const TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_AUDIT_ENTRIES = 300;

interface SupabaseTrashRow {
  id: string;
  tombe_data: Tombe;
  deleted_at: string;
  expires_at: string;
  deleted_by: string;
  reason: string;
  merged_into_id: string | null;
  original_primary_snapshot: Tombe | null;
}

interface SupabaseAuditRow {
  id: string;
  action: string;
  summary: string;
  admin_email: string;
  target_id: string | null;
  target_label: string | null;
  is_loi_18_07: boolean;
  created_at: string;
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

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeJsonArray<T>(filePath: string, data: T[]): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function filterActiveTrash(items: TrashedTombe[]): TrashedTombe[] {
  const now = Date.now();
  return items
    .filter((item) => {
      const exp = Date.parse(item.expiresAt);
      return Number.isFinite(exp) ? exp > now : true;
    })
    .sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
}

export async function listTrashedTombes(): Promise<TrashedTombe[]> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const nowIso = new Date().toISOString();
      const res = await fetch(
        `${cfg.url}/rest/v1/tombes_corbeille?select=*&expires_at=gt.${encodeURIComponent(nowIso)}&order=deleted_at.desc`,
        {
          method: 'GET',
          headers: buildHeaders(cfg.secretKey),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseTrashRow[];
        const mapped: TrashedTombe[] = rows.map((r) => ({
          id: r.id,
          tombe: r.tombe_data,
          deletedAt: r.deleted_at,
          expiresAt: r.expires_at,
          deletedBy: r.deleted_by,
          reason: (r.reason as TrashReason) || 'suppression',
          mergedIntoId: r.merged_into_id ?? null,
          originalPrimarySnapshot: r.original_primary_snapshot ?? null,
        }));
        await writeJsonArray(LOCAL_TRASH_PATH, mapped).catch(() => {});
        return filterActiveTrash(mapped);
      }
    } catch {
      // Fall back to local backup store
    }
  }

  const local = await readJsonArray<TrashedTombe>(LOCAL_TRASH_PATH);
  const active = filterActiveTrash(local);
  if (active.length !== local.length) {
    await writeJsonArray(LOCAL_TRASH_PATH, active).catch(() => {});
  }
  return active;
}

export async function moveTombeToTrash(input: {
  tombe: Tombe;
  deletedBy: string;
  reason: TrashReason;
  mergedIntoId?: string | null;
  originalPrimarySnapshot?: Tombe | null;
}): Promise<TrashedTombe> {
  const now = Date.now();
  const isLoi1807 = input.reason === 'loi_18_07';
  const retentionMs = isLoi1807 ? 7 * 24 * 60 * 60 * 1000 : TRASH_RETENTION_MS;
  const sanitizedTombe = isLoi1807
    ? {
        ...input.tombe,
        nom: 'SUPPRIMÉ (Loi 18-07)',
        prenom: 'SUPPRIMÉ',
        photoUrl: null,
      }
    : { ...input.tombe, photoUrl: null };

  const entry: TrashedTombe = {
    id: crypto.randomUUID(),
    tombe: sanitizedTombe,
    deletedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + retentionMs).toISOString(),
    deletedBy: input.deletedBy.trim().toLowerCase(),
    reason: input.reason,
    mergedIntoId: input.mergedIntoId ?? null,
    originalPrimarySnapshot: input.originalPrimarySnapshot
      ? { ...input.originalPrimarySnapshot, photoUrl: null }
      : null,
  };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      await fetch(`${cfg.url}/rest/v1/tombes_corbeille`, {
        method: 'POST',
        headers: buildHeaders(cfg.secretKey, { Prefer: 'return=minimal' }),
        body: JSON.stringify({
          id: entry.id,
          tombe_data: entry.tombe,
          deleted_at: entry.deletedAt,
          expires_at: entry.expiresAt,
          deleted_by: entry.deletedBy,
          reason: entry.reason,
          merged_into_id: entry.mergedIntoId,
          original_primary_snapshot: entry.originalPrimarySnapshot,
        }),
      });
    } catch {
      // Always persist locally too
    }
  }

  const local = filterActiveTrash(await readJsonArray<TrashedTombe>(LOCAL_TRASH_PATH));
  await writeJsonArray(LOCAL_TRASH_PATH, [entry, ...local]);
  return entry;
}

export async function getTrashedTombeById(id: string): Promise<TrashedTombe | null> {
  const items = await listTrashedTombes();
  return items.find((item) => item.id === id) ?? null;
}

export async function removeTrashedTombeById(id: string): Promise<boolean> {
  let removedRemote = false;
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/tombes_corbeille?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: buildHeaders(cfg.secretKey),
        },
      );
      if (res.ok) removedRemote = true;
    } catch {
      // Fall back to local
    }
  }

  const local = await readJsonArray<TrashedTombe>(LOCAL_TRASH_PATH);
  const next = local.filter((item) => item.id !== id);
  const removedLocal = next.length !== local.length;
  if (removedLocal) {
    await writeJsonArray(LOCAL_TRASH_PATH, next);
  }
  return removedRemote || removedLocal;
}

export async function listAdminAuditLogs(): Promise<AdminAuditEntry[]> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_audit_logs?select=*&order=created_at.desc&limit=${MAX_AUDIT_ENTRIES}`,
        {
          method: 'GET',
          headers: buildHeaders(cfg.secretKey),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseAuditRow[];
        const mapped: AdminAuditEntry[] = rows.map((r) => ({
          id: r.id,
          action: (r.action as AdminAuditAction) || 'modification',
          summary: r.summary,
          adminEmail: r.admin_email,
          targetId: r.target_id ?? null,
          targetLabel: r.target_label ?? null,
          isLoi1807: Boolean(r.is_loi_18_07),
          createdAt: r.created_at,
        }));
        await writeJsonArray(LOCAL_AUDIT_PATH, mapped).catch(() => {});
        return mapped;
      }
    } catch {
      // Fall back to local audit log
    }
  }

  const local = await readJsonArray<AdminAuditEntry>(LOCAL_AUDIT_PATH);
  return local
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_AUDIT_ENTRIES);
}

export async function recordAdminAudit(input: {
  action: AdminAuditAction;
  summary: string;
  adminEmail: string;
  targetId?: string | null;
  targetLabel?: string | null;
  isLoi1807?: boolean;
}): Promise<AdminAuditEntry> {
  const entry: AdminAuditEntry = {
    id: crypto.randomUUID(),
    action: input.action,
    summary: input.summary.trim().slice(0, 320),
    adminEmail: input.adminEmail.trim().toLowerCase(),
    targetId: input.targetId ?? null,
    targetLabel: input.targetLabel?.trim().slice(0, 140) || null,
    isLoi1807: Boolean(input.isLoi1807),
    createdAt: new Date().toISOString(),
  };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      await fetch(`${cfg.url}/rest/v1/admin_audit_logs`, {
        method: 'POST',
        headers: buildHeaders(cfg.secretKey, { Prefer: 'return=minimal' }),
        body: JSON.stringify({
          id: entry.id,
          action: entry.action,
          summary: entry.summary,
          admin_email: entry.adminEmail,
          target_id: entry.targetId,
          target_label: entry.targetLabel,
          is_loi_18_07: entry.isLoi1807,
          created_at: entry.createdAt,
        }),
      });
    } catch {
      // Always persist locally as well
    }
  }

  const local = await readJsonArray<AdminAuditEntry>(LOCAL_AUDIT_PATH);
  const next = [entry, ...local].slice(0, MAX_AUDIT_ENTRIES);
  await writeJsonArray(LOCAL_AUDIT_PATH, next);
  return entry;
}
