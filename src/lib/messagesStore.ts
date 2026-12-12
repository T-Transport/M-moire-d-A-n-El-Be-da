import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AdminMessage, AdminMessageMotif, AdminMessageStatut } from '../types.ts';

const LOCAL_MESSAGES_PATH = path.resolve(process.cwd(), 'data', 'messages.json');

interface SupabaseMessageRow {
  id: string;
  motif: string;
  nom_demandeur: string;
  contact: string | null;
  tombe_id: string | null;
  tombe_label: string | null;
  message: string;
  statut: string;
  date_creation: string;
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
  if (!url || !secretKey) return null;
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

function mapRow(row: SupabaseMessageRow): AdminMessage {
  const motif: AdminMessageMotif =
    row.motif === 'rectification' ||
    row.motif === 'suppression' ||
    row.motif === 'autre'
      ? row.motif
      : 'erreur_anomalie';
  const statut: AdminMessageStatut = row.statut === 'traite' ? 'traite' : 'nouveau';
  return {
    id: row.id,
    motif,
    nomDemandeur: row.nom_demandeur,
    contact: row.contact ?? null,
    tombeId: row.tombe_id ?? null,
    tombeLabel: row.tombe_label ?? null,
    message: row.message,
    statut,
    dateCreation: row.date_creation ?? new Date().toISOString(),
  };
}

async function readLocalMessages(): Promise<AdminMessage[]> {
  try {
    const raw = await fs.readFile(LOCAL_MESSAGES_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminMessage[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalMessages(items: AdminMessage[]): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_MESSAGES_PATH), { recursive: true });
  await fs.writeFile(LOCAL_MESSAGES_PATH, JSON.stringify(items, null, 2), 'utf8');
}

export interface CreateAdminMessageInput {
  motif: AdminMessageMotif;
  nomDemandeur: string;
  contact: string | null;
  tombeId: string | null;
  tombeLabel: string | null;
  message: string;
}

export async function createAdminMessage(input: CreateAdminMessageInput): Promise<AdminMessage> {
  const created: AdminMessage = {
    id: crypto.randomUUID(),
    motif: input.motif,
    nomDemandeur: input.nomDemandeur.trim(),
    contact: input.contact?.trim() || null,
    tombeId: input.tombeId ?? null,
    tombeLabel: input.tombeLabel?.trim() || null,
    message: input.message.trim(),
    statut: 'nouveau',
    dateCreation: new Date().toISOString(),
  };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/rest/v1/admin_messages`, {
        method: 'POST',
        headers: buildHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
        body: JSON.stringify({
          id: created.id,
          motif: created.motif,
          nom_demandeur: created.nomDemandeur,
          contact: created.contact,
          tombe_id: created.tombeId,
          tombe_label: created.tombeLabel,
          message: created.message,
          statut: created.statut,
          date_creation: created.dateCreation,
        }),
      });
      if (res.ok) {
        const rows = (await res.json()) as SupabaseMessageRow[];
        if (rows[0]) return mapRow(rows[0]);
      }
    } catch {
      // Gracefully fall back to local JSON store if admin_messages table is not created yet
    }
  }

  const all = await readLocalMessages();
  all.unshift(created);
  await writeLocalMessages(all);
  return created;
}

const TWELVE_MONTHS_MS = 365 * 24 * 60 * 60 * 1000;

function filterActiveMessages(items: AdminMessage[]): AdminMessage[] {
  const now = Date.now();
  return items.filter((msg) => {
    if (msg.statut === 'traite') {
      const created = Date.parse(msg.dateCreation);
      if (Number.isFinite(created) && now - created > TWELVE_MONTHS_MS) {
        return false;
      }
    }
    return true;
  });
}

export async function listAdminMessages(): Promise<AdminMessage[]> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_messages?select=*&order=date_creation.desc`,
        {
          method: 'GET',
          headers: buildHeaders(cfg.secretKey),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseMessageRow[];
        return filterActiveMessages(rows.map(mapRow));
      }
    } catch {
      // Fall back to local JSON store
    }
  }

  const all = await readLocalMessages();
  const active = filterActiveMessages(all);
  if (active.length !== all.length) {
    await writeLocalMessages(active).catch(() => {});
  }
  return active.sort((a, b) => b.dateCreation.localeCompare(a.dateCreation));
}

export async function updateAdminMessageStatus(
  id: string,
  statut: AdminMessageStatut,
): Promise<AdminMessage | null> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_messages?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: buildHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
          body: JSON.stringify({ statut }),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseMessageRow[];
        if (rows[0]) return mapRow(rows[0]);
      }
    } catch {
      // Fall back to local JSON store
    }
  }

  const all = await readLocalMessages();
  const idx = all.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], statut };
  await writeLocalMessages(all);
  return all[idx];
}

export async function deleteAdminMessageById(id: string): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_messages?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: buildHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseMessageRow[];
        if (rows.length > 0) return true;
      }
    } catch {
      // Fall back to local JSON store
    }
  }

  const all = await readLocalMessages();
  const next = all.filter((m) => m.id !== id);
  if (next.length === all.length) return false;
  await writeLocalMessages(next);
  return true;
}
