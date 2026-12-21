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
import { buildSupabaseRestHeaders, disableSupabaseForSession, getSupabaseRestConfig } from './supabaseConfig.ts';

const LOCAL_TRASH_PATH = path.resolve(process.cwd(), 'data', 'tombes_corbeille.json');
const LOCAL_AUDIT_PATH = path.resolve(process.cwd(), 'data', 'admin_audit.json');
const TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_AUDIT_ENTRIES = 300;

interface SupabaseTrashRow {
  id: string;
  tombe: Tombe;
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
  timestamp: string;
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
      if (!item || !item.tombe) return false;
      const exp = Date.parse(item.expiresAt);
      return Number.isFinite(exp) ? exp > now : true;
    })
    .sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
}

export async function listTrashedTombes(): Promise<TrashedTombe[]> {
  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const nowIso = new Date().toISOString();
      const res = await fetch(
        `${cfg.url}/rest/v1/trashed_tombes?select=*&expires_at=gt.${encodeURIComponent(nowIso)}&order=deleted_at.desc`,
        {
          method: 'GET',
          headers: buildSupabaseRestHeaders(cfg.secretKey),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseTrashRow[];
        const mapped: TrashedTombe[] = rows
          .filter((r) => Boolean(r.tombe))
          .map((r) => ({
            id: r.id,
            tombe: r.tombe,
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
      const errText = await res.text().catch(() => '');
      if (res.status === 401 && /unregistered api key/i.test(errText)) {
        disableSupabaseForSession('Clé API Supabase non enregistrée (401) — bascule automatique sur le stockage local.');
      } else {
        console.error(`Supabase trashed_tombes GET failed (${res.status}):`, errText);
      }
    } catch (err) {
      console.error('Supabase trashed_tombes GET error:', err);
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

  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/rest/v1/trashed_tombes`, {
        method: 'POST',
        headers: buildSupabaseRestHeaders(cfg.secretKey, { Prefer: 'return=minimal' }),
        body: JSON.stringify({
          id: entry.id,
          tombe: entry.tombe,
          deleted_at: entry.deletedAt,
          expires_at: entry.expiresAt,
          deleted_by: entry.deletedBy,
          reason: entry.reason,
          merged_into_id: entry.mergedIntoId,
          original_primary_snapshot: entry.originalPrimarySnapshot,
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error(`Supabase trashed_tombes POST failed (${res.status}):`, errText);
      }
    } catch (err) {
      console.error('Supabase trashed_tombes POST error:', err);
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
  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/trashed_tombes?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: buildSupabaseRestHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
        },
      );
      if (res.ok) {
        const rows = (await res.json().catch(() => [])) as SupabaseTrashRow[];
        removedRemote = rows.length > 0;
      } else {
        const errText = await res.text().catch(() => '');
        console.error(`Supabase trashed_tombes DELETE failed (${res.status}):`, errText);
      }
    } catch (err) {
      console.error('Supabase trashed_tombes DELETE error:', err);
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
  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_audit_logs?select=*&order=timestamp.desc&limit=${MAX_AUDIT_ENTRIES}`,
        {
          method: 'GET',
          headers: buildSupabaseRestHeaders(cfg.secretKey),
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
          createdAt: r.timestamp,
        }));
        await writeJsonArray(LOCAL_AUDIT_PATH, mapped).catch(() => {});
        return mapped;
      }
      const errText = await res.text().catch(() => '');
      console.error(`Supabase admin_audit_logs GET failed (${res.status}):`, errText);
    } catch (err) {
      console.error('Supabase admin_audit_logs GET error:', err);
    }
  }

  const local = await readJsonArray<AdminAuditEntry>(LOCAL_AUDIT_PATH);
  return local
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_AUDIT_ENTRIES);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const supabaseTargetId =
    entry.targetId && UUID_REGEX.test(entry.targetId) ? entry.targetId : null;
  const supabaseTargetLabel =
    entry.targetLabel ??
    (!supabaseTargetId && entry.targetId ? entry.targetId.trim().slice(0, 140) : null);

  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/rest/v1/admin_audit_logs`, {
        method: 'POST',
        headers: buildSupabaseRestHeaders(cfg.secretKey, { Prefer: 'return=minimal' }),
        body: JSON.stringify({
          id: entry.id,
          action: entry.action,
          summary: entry.summary,
          admin_email: entry.adminEmail,
          target_id: supabaseTargetId,
          target_label: supabaseTargetLabel,
          is_loi_18_07: entry.isLoi1807,
          timestamp: entry.createdAt,
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error(`Supabase admin_audit_logs POST failed (${res.status}):`, errText);
      }
    } catch (err) {
      console.error('Supabase admin_audit_logs POST error:', err);
    }
  }

  const local = await readJsonArray<AdminAuditEntry>(LOCAL_AUDIT_PATH);
  const next = [entry, ...local].slice(0, MAX_AUDIT_ENTRIES);
  await writeJsonArray(LOCAL_AUDIT_PATH, next);
  return entry;
}
