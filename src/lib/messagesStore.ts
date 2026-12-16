import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AdminMessage, AdminMessageMotif, AdminMessageStatut } from '../types.ts';
import { buildSupabaseRestHeaders, getSupabaseRestConfig } from './supabaseConfig.ts';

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

  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/rest/v1/admin_messages`, {
        method: 'POST',
        headers: buildSupabaseRestHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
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
        return created;
      }
      const errText = await res.text().catch(() => '');
      console.error(`Supabase admin_messages POST failed (${res.status}):`, errText);
    } catch (err) {
      console.error('Supabase admin_messages POST error:', err);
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
  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_messages?select=*&order=date_creation.desc`,
        {
          method: 'GET',
          headers: buildSupabaseRestHeaders(cfg.secretKey),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseMessageRow[];
        return filterActiveMessages(rows.map(mapRow));
      }
      const errText = await res.text().catch(() => '');
      console.error(`Supabase admin_messages GET failed (${res.status}):`, errText);
    } catch (err) {
      console.error('Supabase admin_messages GET error:', err);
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
  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_messages?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: buildSupabaseRestHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
          body: JSON.stringify({ statut }),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as SupabaseMessageRow[];
        if (rows[0]) return mapRow(rows[0]);
      } else {
        const errText = await res.text().catch(() => '');
        console.error(`Supabase admin_messages PATCH failed (${res.status}):`, errText);
      }
    } catch (err) {
      console.error('Supabase admin_messages PATCH error:', err);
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
  const cfg = getSupabaseRestConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/admin_messages?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: buildSupabaseRestHeaders(cfg.secretKey, { Prefer: 'return=representation' }),
        },
      );
      if (res.ok) {
        const rows = (await res.json().catch(() => [])) as SupabaseMessageRow[];
        if (rows.length > 0) return true;
      } else {
        const errText = await res.text().catch(() => '');
        console.error(`Supabase admin_messages DELETE failed (${res.status}):`, errText);
      }
    } catch (err) {
      console.error('Supabase admin_messages DELETE error:', err);
    }
  }

  const all = await readLocalMessages();
  const next = all.filter((m) => m.id !== id);
  if (next.length === all.length) return false;
  await writeLocalMessages(next);
  return true;
}
