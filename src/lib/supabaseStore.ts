import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ContributionResultMode,
  StorageSyncMode,
  StorageSyncStatus,
  Tombe,
  TombeStatut,
} from '../types.ts';
import { phoneticMatches } from './phonetic.ts';

interface SupabaseTombeRow {
  id: string;
  nom: string;
  prenom: string;
  nom_conjoint?: string | null;
  date_naissance: string | null;
  date_deces: string | null;
  carre: string;
  region_carre: string;
  latitude: number;
  longitude: number;
  photo_url?: string | null;
  notes?: string | null;
  statut: string;
  date_ajout: string;
}

interface SyncStateFile {
  lastBackupAt: string | null;
  lastSupabaseSyncAt: string | null;
  pendingUpsertIds: string[];
  pendingDeleteIds: string[];
}

export interface ListTombesFilter {
  id?: string;
  nom?: string;
  prenom?: string;
  q?: string;
  carre?: string;
  region?: string;
  annee?: string;
  includePending?: boolean;
}

export interface CreateTombeInput {
  nom: string;
  prenom: string;
  nomConjoint?: string | null;
  dateNaissance: string | null;
  dateDeces: string | null;
  carre: string;
  regionCarre: string;
  latitude: number;
  longitude: number;
  photoUrl: string | null;
  notes: string | null;
  nonIdentifiee?: boolean;
  cibleTombeId?: string | null;
}

export interface CreateTombeResult {
  tombe: Tombe;
  mode: ContributionResultMode;
  storageMode: StorageSyncMode;
  targetTombe?: Tombe | null;
}

export interface UpdateTombeInput {
  nom?: string;
  prenom?: string;
  nomConjoint?: string | null;
  dateNaissance?: string | null;
  dateDeces?: string | null;
  carre?: string;
  regionCarre?: string;
  latitude?: number;
  longitude?: number;
  photoUrl?: string | null;
  notes?: string | null;
  statut?: TombeStatut;
  cibleTombeId?: string | null;
}

const LOCAL_DATA_PATH = path.resolve(process.cwd(), 'data', 'tombes.json');
const LOCAL_SYNC_STATE_PATH = path.resolve(process.cwd(), 'data', 'sync_state.json');
const UNNAMED_NOM = 'NON IDENTIFIÉE';
const UNNAMED_PRENOM = 'Tombe sans nom';
const TARGET_TAG_REGEX = /\s*\[MAJ_CIBLE:([0-9a-f-]{36})\]$/i;
const CACHE_TTL_MS = 5000;

let cachedTombes: Tombe[] | null = null;
let cachedAt = 0;
let lastSupabaseReachable = false;

function invalidateTombesCache() {
  cachedTombes = null;
  cachedAt = 0;
}

const SEED_TOMBES: Tombe[] = [
  {
    id: '16dbdd8b-e931-4036-9db5-77cb0c7fb0e7',
    nom: 'BENALI',
    prenom: 'Mohamed',
    dateNaissance: '1938-04-12',
    dateDeces: '2019-11-03',
    carre: 'Carré 05',
    regionCarre: 'Secteur Nord - Allée 1',
    latitude: 35.661557,
    longitude: -0.665798,
    photoUrl: null,
    notes: 'Stèle en marbre blanc près du cyprès nord.',
    statut: 'valide',
    cibleTombeId: null,
    dateAjout: '2026-01-15T10:00:00.000Z',
  },
  {
    id: '5c522b65-cba5-47d9-9ac1-00ce953f1a7e',
    nom: 'KADDOUR',
    prenom: 'Fatima',
    dateNaissance: '1945-09-21',
    dateDeces: '2022-02-17',
    carre: 'Carré 45',
    regionCarre: 'Secteur Est - Allée 3',
    latitude: 35.662083,
    longitude: -0.660838,
    photoUrl: null,
    notes: "Rangée face à l'allée principale est.",
    statut: 'valide',
    cibleTombeId: null,
    dateAjout: '2026-01-16T11:30:00.000Z',
  },
  {
    id: '9d175421-6ed6-43a3-be33-764d15293143',
    nom: 'MANSOURI',
    prenom: 'Abdelkader',
    dateNaissance: '1932-01-05',
    dateDeces: '2015-07-28',
    carre: 'Carré 63',
    regionCarre: 'Secteur Centre - Allée 2',
    latitude: 35.659525,
    longitude: -0.662017,
    photoUrl: null,
    notes: 'Pierre gravée, deuxième rangée à gauche.',
    statut: 'valide',
    cibleTombeId: null,
    dateAjout: '2026-01-17T09:15:00.000Z',
  },
  {
    id: 'a44f12e0-22b4-4f1b-82d2-8a45c3512901',
    nom: 'BELKACEM',
    prenom: 'Zineb',
    dateNaissance: '1951-06-14',
    dateDeces: '2024-01-09',
    carre: 'Carré 19',
    regionCarre: 'Secteur Sud - Allée 4',
    latitude: 35.659488,
    longitude: -0.664222,
    photoUrl: null,
    notes: "Proche du point d'eau du secteur sud.",
    statut: 'valide',
    cibleTombeId: null,
    dateAjout: '2026-01-18T14:20:00.000Z',
  },
  {
    id: 'd98121f4-8e23-4b92-9f44-631090c59aa2',
    nom: UNNAMED_NOM,
    prenom: UNNAMED_PRENOM,
    dateNaissance: null,
    dateDeces: null,
    carre: 'Carré 45',
    regionCarre: 'Secteur Ouest - Allée 1',
    latitude: 35.66194,
    longitude: -0.66104,
    photoUrl: null,
    notes: 'Stèle ancienne sans inscription lisible — cliquez pour identifier.',
    statut: 'non_identifiee',
    cibleTombeId: null,
    dateAjout: '2026-01-19T16:45:00.000Z',
  },
];

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isTombeIdentified(t: Pick<Tombe, 'nom' | 'statut'>): boolean {
  if (t.statut === 'non_identifiee') return false;
  const normalized = t.nom.trim().toUpperCase();
  if (
    !normalized ||
    normalized === UNNAMED_NOM ||
    normalized === 'INCONNU' ||
    normalized === 'SANS NOM'
  ) {
    return false;
  }
  return t.statut === 'valide';
}

export function isUnnamedTombeName(nom: string): boolean {
  const normalized = nom.trim().toUpperCase();
  return (
    !normalized ||
    normalized === UNNAMED_NOM ||
    normalized === 'INCONNU' ||
    normalized === 'SANS NOM'
  );
}

function getSupabaseConfig() {
  const rawUrl = process.env['SUPABASE_URL'] ?? process.env['VITE_SUPABASE_URL'] ?? 'https://zsbkvjljpmbcospfwkxy.supabase.co';
  const rawPub =
    process.env['SUPABASE_PUBLISHABLE_KEY'] ??
    process.env['SUPABASE_ANON_KEY'] ??
    process.env['VITE_SUPABASE_PUBLISHABLE_KEY'] ??
    process.env['SUPABASE_SECRET_KEY'] ??
    'sb_publishable_J5BRE9ABe8XB7HxpEi8q4Q_rEahsQU-';
  const rawSec =
    process.env['SUPABASE_SECRET_KEY'] ??
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ??
    process.env['VITE_SUPABASE_SECRET_KEY'] ??
    rawPub ??
    'sb_secret_dLmxxmp4Hi292jDEPsEZFQ_ZR0GMfiF';

  const url = rawUrl.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  const publishableKey = rawPub.trim().replace(/^["']|["']$/g, '');
  const secretKey = rawSec.trim().replace(/^["']|["']$/g, '');

  if (url && url.startsWith('https://')) {
    return { url, publishableKey, secretKey };
  }
  return {
    url: 'https://zsbkvjljpmbcospfwkxy.supabase.co',
    publishableKey: 'sb_publishable_J5BRE9ABe8XB7HxpEi8q4Q_rEahsQU-',
    secretKey: 'sb_secret_dLmxxmp4Hi292jDEPsEZFQ_ZR0GMfiF',
  };
}

function unpackNotesAndTarget(rawNotes?: string | null): {
  notes: string | null;
  cibleTombeId: string | null;
} {
  if (!rawNotes) return { notes: null, cibleTombeId: null };
  const match = TARGET_TAG_REGEX.exec(rawNotes);
  if (!match) return { notes: rawNotes, cibleTombeId: null };
  const cleanNotes = rawNotes.replace(TARGET_TAG_REGEX, '').trim();
  return { notes: cleanNotes || null, cibleTombeId: match[1] };
}

function packNotesAndTarget(notes: string | null, cibleTombeId?: string | null): string | null {
  const clean = notes?.trim() ?? '';
  if (!cibleTombeId) return clean || null;
  return clean ? `${clean} [MAJ_CIBLE:${cibleTombeId}]` : `[MAJ_CIBLE:${cibleTombeId}]`;
}

function mapSupabaseRow(row: SupabaseTombeRow): Tombe {
  const { notes, cibleTombeId } = unpackNotesAndTarget(row.notes);
  const isUnnamed = isUnnamedTombeName(row.nom) || row.statut === 'non_identifiee';
  const statut: TombeStatut =
    row.statut === 'en_attente'
      ? 'en_attente'
      : isUnnamed
        ? 'non_identifiee'
        : 'valide';

  const parsedLat = Number(row.latitude);
  const parsedLng = Number(row.longitude);

  return {
    id: row.id,
    nom: row.nom,
    prenom: row.prenom,
    nomConjoint: row.nom_conjoint ?? null,
    dateNaissance: row.date_naissance ?? null,
    dateDeces: row.date_deces ?? null,
    carre: row.carre,
    regionCarre: row.region_carre,
    latitude: Number.isFinite(parsedLat) ? parsedLat : 35.6612,
    longitude: Number.isFinite(parsedLng) ? parsedLng : -0.6635,
    photoUrl: null,
    notes,
    statut,
    cibleTombeId,
    dateAjout: row.date_ajout ?? new Date().toISOString(),
  };
}

function toSupabasePayload(tombe: Tombe): Record<string, unknown> {
  // Supabase CHECK constraint may allow ('valide','en_attente') — unnamed validated tombs are stored as 'valide' with nom='NON IDENTIFIÉE'
  const dbStatut = tombe.statut === 'en_attente' ? 'en_attente' : 'valide';
  const payload: Record<string, unknown> = {
    id: tombe.id,
    nom: tombe.nom,
    prenom: tombe.prenom,
    nom_conjoint: tombe.nomConjoint || null,
    date_naissance: tombe.dateNaissance || null,
    date_deces: tombe.dateDeces || null,
    carre: tombe.carre,
    region_carre: tombe.regionCarre,
    latitude: tombe.latitude,
    longitude: tombe.longitude,
    photo_url: null,
    statut: dbStatut,
    date_ajout: tombe.dateAjout,
  };
  const packedNotes = packNotesAndTarget(tombe.notes, tombe.cibleTombeId);
  payload.notes = packedNotes;
  return payload;
}

function buildSupabaseHeaders(apiKey: string, extra?: Record<string, string>) {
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

async function supabaseFetch<T>(
  endpoint: string,
  options: { method?: string; body?: unknown; admin?: boolean; prefer?: string } = {},
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('Supabase non configuré.');
  }
  const key = options.admin ? cfg.secretKey : cfg.publishableKey;
  const extra: Record<string, string> = {};
  if (options.prefer) extra['Prefer'] = options.prefer;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${endpoint}`, {
      method: options.method ?? 'GET',
      headers: buildSupabaseHeaders(key, extra),
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error(`Supabase REST error (${res.status}):`, errText);
      lastSupabaseReachable = false;
      throw new Error('Impossible de communiquer avec la base Supabase.');
    }

    lastSupabaseReachable = true;
    if (res.status === 204) {
      return undefined as T;
    }
    const text = await res.text();
    if (!text || text.trim() === '') {
      return undefined as T;
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      return undefined as T;
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function readSyncState(): Promise<SyncStateFile> {
  try {
    const raw = await fs.readFile(LOCAL_SYNC_STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      lastBackupAt: typeof parsed?.lastBackupAt === 'string' ? parsed.lastBackupAt : null,
      lastSupabaseSyncAt:
        typeof parsed?.lastSupabaseSyncAt === 'string' ? parsed.lastSupabaseSyncAt : null,
      pendingUpsertIds: Array.isArray(parsed?.pendingUpsertIds) ? parsed.pendingUpsertIds : [],
      pendingDeleteIds: Array.isArray(parsed?.pendingDeleteIds) ? parsed.pendingDeleteIds : [],
    };
  } catch {
    return {
      lastBackupAt: null,
      lastSupabaseSyncAt: null,
      pendingUpsertIds: [],
      pendingDeleteIds: [],
    };
  }
}

async function writeSyncState(state: SyncStateFile): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_SYNC_STATE_PATH), { recursive: true });
  await fs.writeFile(LOCAL_SYNC_STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

async function readLocalTombes(): Promise<Tombe[]> {
  try {
    const raw = await fs.readFile(LOCAL_DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as Tombe[];
  } catch {
    // Initialize local store on first read
  }
  const initial = getSupabaseConfig() ? [] : [...SEED_TOMBES];
  await writeLocalTombes(initial);
  return initial;
}

async function writeLocalTombes(items: Tombe[]): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_DATA_PATH), { recursive: true });
  await fs.writeFile(LOCAL_DATA_PATH, JSON.stringify(items, null, 2), 'utf8');
  const state = await readSyncState();
  state.lastBackupAt = new Date().toISOString();
  await writeSyncState(state);
}

async function markPendingUpsert(id: string) {
  const state = await readSyncState();
  if (!state.pendingUpsertIds.includes(id)) {
    state.pendingUpsertIds.push(id);
  }
  state.pendingDeleteIds = state.pendingDeleteIds.filter((x) => x !== id);
  await writeSyncState(state);
}

async function markPendingDelete(id: string) {
  const state = await readSyncState();
  state.pendingUpsertIds = state.pendingUpsertIds.filter((x) => x !== id);
  if (!state.pendingDeleteIds.includes(id)) {
    state.pendingDeleteIds.push(id);
  }
  await writeSyncState(state);
}

async function markSupabaseSynced(syncedIds?: string[]) {
  const state = await readSyncState();
  state.lastSupabaseSyncAt = new Date().toISOString();
  if (syncedIds && syncedIds.length > 0) {
    const set = new Set(syncedIds);
    state.pendingUpsertIds = state.pendingUpsertIds.filter((x) => !set.has(x));
    state.pendingDeleteIds = state.pendingDeleteIds.filter((x) => !set.has(x));
  }
  await writeSyncState(state);
}

async function upsertLocalBackupMirror(tombe: Tombe): Promise<void> {
  const local = await readLocalTombes();
  const idx = local.findIndex((t) => t.id === tombe.id);
  if (idx >= 0) {
    local[idx] = tombe;
    await writeLocalTombes(local);
  } else {
    await writeLocalTombes([tombe, ...local]);
  }
}

async function removeFromLocalBackupMirror(id: string): Promise<boolean> {
  const local = await readLocalTombes();
  const next = local.filter((t) => t.id !== id);
  if (next.length === local.length) return false;
  await writeLocalTombes(next);
  return true;
}

/**
 * Automatically pushes any local backup changes saved while Supabase was disconnected
 * into the live Supabase table, and mirrors the latest Supabase dataset back locally.
 */
export async function syncLocalBackupToSupabase(): Promise<{
  syncedUpserts: number;
  syncedDeletes: number;
  status: StorageSyncStatus;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return {
      syncedUpserts: 0,
      syncedDeletes: 0,
      status: await getStorageSyncStatus(),
    };
  }

  const state = await readSyncState();
  const local = await readLocalTombes();
  let syncedUpserts = 0;
  let syncedDeletes = 0;

  try {
    const deletedSet = new Set(state.pendingDeleteIds);

    // 1. Push pending deletes first
    for (const delId of [...state.pendingDeleteIds]) {
      await supabaseFetch(`tombes?id=eq.${encodeURIComponent(delId)}`, {
        method: 'DELETE',
        admin: true,
        prefer: 'return=minimal',
      });
      syncedDeletes += 1;
      state.pendingDeleteIds = state.pendingDeleteIds.filter((x) => x !== delId);
    }

    // 2. Push ONLY explicitly queued offline/pending local upserts (NEVER resurrect deleted records!)
    const pendingSet = new Set(state.pendingUpsertIds.filter((id) => !deletedSet.has(id)));
    const toPush: Tombe[] = [];
    if (pendingSet.size > 0) {
      for (const item of local) {
        if (pendingSet.has(item.id)) {
          toPush.push(item);
        }
      }
    }

    if (toPush.length > 0) {
      await supabaseFetch<SupabaseTombeRow[]>('tombes?on_conflict=id', {
        method: 'POST',
        body: toPush.map(toSupabasePayload),
        admin: true,
        prefer: 'resolution=merge-duplicates,return=minimal',
      });
      syncedUpserts = toPush.length;
    }

    // 3. Refresh full dataset from Supabase (truth source) and mirror cleanly to local backup
    const freshRemote = await supabaseFetch<SupabaseTombeRow[]>(
      'tombes?select=*&order=date_ajout.desc&limit=5000',
      { admin: true },
    );
    const mapped = freshRemote.map(mapSupabaseRow);
    await writeLocalTombes(mapped);

    state.pendingUpsertIds = [];
    state.pendingDeleteIds = [];
    state.lastSupabaseSyncAt = new Date().toISOString();
    state.lastBackupAt = new Date().toISOString();
    await writeSyncState(state);

    cachedTombes = mapped;
    cachedAt = Date.now();
    lastSupabaseReachable = true;
  } catch (err) {
    console.warn('Automatic local-to-Supabase sync deferred (using local backup):', err);
    lastSupabaseReachable = false;
  }

  return {
    syncedUpserts,
    syncedDeletes,
    status: await getStorageSyncStatus(),
  };
}

/**
 * 24-hour Supabase anti-pause keep-alive & full synchronization heartbeat.
 * Even when local and remote rows are 100% identical, executes an authenticated
 * read + harmless idempotent upsert on an existing row so Supabase registers
 * real PostgreSQL activity and never pauses the Free Tier project.
 */
export async function runSupabaseKeepAliveHeartbeat(): Promise<{
  syncedUpserts: number;
  syncedDeletes: number;
  heartbeatWritten: boolean;
  recordsChecked: number;
  status: StorageSyncStatus;
}> {
  const syncRes = await syncLocalBackupToSupabase();
  const local = await readLocalTombes();
  let heartbeatWritten = syncRes.syncedUpserts > 0 || syncRes.syncedDeletes > 0;

  const cfg = getSupabaseConfig();
  if (cfg && syncRes.status.supabaseReachable && !heartbeatWritten) {
    try {
      if (local.length > 0) {
        // Idempotent upsert of 1 existing record with exact same values (zero data mutation, genuine SQL write)
        await supabaseFetch<SupabaseTombeRow[]>('tombes?on_conflict=id', {
          method: 'POST',
          body: [toSupabasePayload(local[0])],
          admin: true,
          prefer: 'resolution=merge-duplicates,return=minimal',
        });
        heartbeatWritten = true;
      } else {
        // Empty table fallback: perform a lightweight authenticated read query
        await supabaseFetch<SupabaseTombeRow[]>('tombes?select=id&limit=1', {
          admin: true,
        });
      }

      const state = await readSyncState();
      state.lastSupabaseSyncAt = new Date().toISOString();
      await writeSyncState(state);
      lastSupabaseReachable = true;
    } catch (err) {
      console.warn('Supabase 24h keep-alive heartbeat write skipped:', err);
    }
  }

  return {
    syncedUpserts: syncRes.syncedUpserts,
    syncedDeletes: syncRes.syncedDeletes,
    heartbeatWritten,
    recordsChecked: local.length,
    status: await getStorageSyncStatus(),
  };
}

export async function getStorageSyncStatus(): Promise<StorageSyncStatus> {
  const cfg = getSupabaseConfig();
  const state = await readSyncState();
  const local = await readLocalTombes();
  const supabaseConfigured = Boolean(cfg);

  if (cfg) {
    try {
      await supabaseFetch<unknown[]>('tombes?select=id&limit=1', { admin: true });
      lastSupabaseReachable = true;
    } catch {
      lastSupabaseReachable = false;
    }
  } else {
    lastSupabaseReachable = false;
  }

  const mode: StorageSyncMode =
    supabaseConfigured && lastSupabaseReachable ? 'supabase' : 'local_backup';

  return {
    mode,
    supabaseConfigured,
    supabaseReachable: supabaseConfigured && lastSupabaseReachable,
    lastBackupAt: state.lastBackupAt,
    lastSupabaseSyncAt: state.lastSupabaseSyncAt,
    pendingLocalSyncCount: state.pendingUpsertIds.length + state.pendingDeleteIds.length,
    totalLocalRecords: local.length,
  };
}

function applyClientFilter(rows: Tombe[], filter: ListTombesFilter): Tombe[] {
  // Direct shared link lookup by UUID (only validated graves)
  if (filter.id) {
    return rows.filter((t) => t.id === filter.id && t.statut === 'valide');
  }

  // Privacy rule: visitors MUST provide at least 2 characters of a family name to search
  const surnameQuery = (filter.nom ?? filter.q ?? '').trim();
  if (surnameQuery.length < 2) {
    return [];
  }

  const firstNameQuery = (filter.prenom ?? '').trim();

  return rows.filter((t) => {
    // Public search returns validated and pending identified graves (excluding update proposals)
    if (t.statut === 'en_attente' && t.cibleTombeId) return false;
    if (t.statut === 'non_identifiee') return false;
    if (!filter.includePending && t.statut !== 'valide' && t.statut !== 'en_attente') return false;

    // Robust multi-field phonetic matching across nom, prenom, nomConjoint, and full name
    const fullName = `${t.nom} ${t.prenom}`;
    const reverseFullName = `${t.prenom} ${t.nom}`;
    const spouseCombined = t.nomConjoint ? `${t.nom} ${t.nomConjoint}` : '';
    const spouseWithFirst = t.nomConjoint ? `${t.prenom} ${t.nomConjoint}` : '';
    const matchesQuery =
      phoneticMatches(surnameQuery, t.nom) ||
      phoneticMatches(surnameQuery, t.prenom) ||
      (t.nomConjoint && phoneticMatches(surnameQuery, t.nomConjoint)) ||
      (spouseCombined && phoneticMatches(surnameQuery, spouseCombined)) ||
      (spouseWithFirst && phoneticMatches(surnameQuery, spouseWithFirst)) ||
      phoneticMatches(surnameQuery, fullName) ||
      phoneticMatches(surnameQuery, reverseFullName);

    if (!matchesQuery) return false;

    if (firstNameQuery.length >= 2) {
      const matchesFirst =
        phoneticMatches(firstNameQuery, t.prenom) ||
        phoneticMatches(firstNameQuery, t.nom) ||
        (t.nomConjoint && phoneticMatches(firstNameQuery, t.nomConjoint)) ||
        phoneticMatches(firstNameQuery, fullName);
      if (!matchesFirst) return false;
    }

    if (filter.carre && filter.carre !== 'all' && t.carre !== filter.carre) return false;
    if (
      filter.region &&
      filter.region !== 'all' &&
      !t.regionCarre.toLowerCase().includes(filter.region.toLowerCase())
    ) {
      return false;
    }
    if (filter.annee && /^\d{4}$/.test(filter.annee)) {
      if (!t.dateDeces || !t.dateDeces.startsWith(filter.annee)) return false;
    }
    return true;
  });
}

async function fetchAllTombesCached(): Promise<Tombe[]> {
  const now = Date.now();
  if (cachedTombes && now - cachedAt < CACHE_TTL_MS) {
    return cachedTombes;
  }
  const cfg = getSupabaseConfig();
  let rows: Tombe[];
  if (cfg) {
    try {
      const raw = await supabaseFetch<SupabaseTombeRow[]>(
        'tombes?select=*&order=date_ajout.desc&limit=5000',
        { admin: true },
      );
      rows = raw.map(mapSupabaseRow);
      // Keep local backup automatically mirrored after every live read
      await writeLocalTombes(rows).catch(() => {});
    } catch {
      // Automatic local backup failover when Supabase is temporarily unreachable
      rows = await readLocalTombes();
    }
  } else {
    rows = await readLocalTombes();
  }
  cachedTombes = rows;
  cachedAt = now;
  return rows;
}

export async function listTombes(filter: ListTombesFilter = {}): Promise<Tombe[]> {
  const rows = await fetchAllTombesCached();
  return applyClientFilter(rows, filter);
}

/**
 * Privacy-safe lookup: returns ONLY unnamed ('non_identifiee') graves inside a single
 * specific Carré when a contributor zooms into that Carré. Never exposes identified graves.
 */
export async function listUnnamedTombesByCarre(carre: string): Promise<Tombe[]> {
  const target = carre.trim().toLowerCase();
  if (!target || target === 'all') return [];
  const rows = await fetchAllTombesCached();
  return rows.filter(
    (t) =>
      t.statut === 'non_identifiee' &&
      (t.carre.trim().toLowerCase() === target ||
        t.carre.trim().toLowerCase().endsWith(target)),
  );
}

export async function listAllTombesForAdmin(): Promise<Tombe[]> {
  return await fetchAllTombesCached();
}

async function insertTombeRecord(data: {
  id?: string;
  nom: string;
  prenom: string;
  nomConjoint?: string | null;
  dateNaissance: string | null;
  dateDeces: string | null;
  carre: string;
  regionCarre: string;
  latitude: number;
  longitude: number;
  photoUrl: string | null;
  notes: string | null;
  statut: TombeStatut;
  cibleTombeId?: string | null;
  dateAjout?: string;
}): Promise<{ tombe: Tombe; storageMode: StorageSyncMode }> {
  const newId = data.id ?? crypto.randomUUID();
  const createdLocal: Tombe = {
    id: newId,
    nom: data.nom,
    prenom: data.prenom,
    nomConjoint: data.nomConjoint?.trim() || null,
    dateNaissance: data.dateNaissance || null,
    dateDeces: data.dateDeces || null,
    carre: data.carre,
    regionCarre: data.regionCarre,
    latitude: data.latitude,
    longitude: data.longitude,
    photoUrl: null,
    notes: data.notes?.trim() || null,
    statut: data.statut,
    cibleTombeId: data.cibleTombeId ?? null,
    dateAjout: data.dateAjout ?? new Date().toISOString(),
  };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const rows = await supabaseFetch<SupabaseTombeRow[]>('tombes', {
        method: 'POST',
        body: toSupabasePayload(createdLocal),
        admin: true,
        prefer: 'return=representation',
      });
      const mapped = rows[0] ? mapSupabaseRow(rows[0]) : createdLocal;
      const finalRecord: Tombe = {
        ...mapped,
        statut: data.statut,
        cibleTombeId: data.cibleTombeId ?? null,
        photoUrl: null,
      };
      await upsertLocalBackupMirror(finalRecord);
      await markSupabaseSynced([finalRecord.id]);
      invalidateTombesCache();
      return { tombe: finalRecord, storageMode: 'supabase' };
    } catch (err) {
      console.warn('Supabase write failed, switching automatically to local backup:', err);
    }
  }

  await upsertLocalBackupMirror(createdLocal);
  await markPendingUpsert(createdLocal.id);
  invalidateTombesCache();
  return { tombe: createdLocal, storageMode: 'local_backup' };
}

/**
 * Validation-first publication workflow ("Publication immédiate mais après validation"):
 * - Every public contribution (new grave, unnamed grave, identifying an unnamed grave,
 *   or editing an existing grave) is saved immediately in real time with `statut: 'en_attente'`
 *   (and backed up locally automatically).
 * - Once validated by an administrator, it is published immediately in real time to all users.
 */
export async function createCollaborativeTombe(input: CreateTombeInput): Promise<CreateTombeResult> {
  const all = await listAllTombesForAdmin();

  // Case A: Plotting an unnamed grave -> saved in validation queue as 'en_attente' (becomes 'non_identifiee' once approved)
  if (input.nonIdentifiee) {
    const { tombe, storageMode } = await insertTombeRecord({
      nom: UNNAMED_NOM,
      prenom: UNNAMED_PRENOM,
      dateNaissance: null,
      dateDeces: null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      photoUrl: null,
      notes: input.notes?.trim() || null,
      statut: 'en_attente',
      cibleTombeId: null,
    });
    return { tombe, mode: 'pending_unnamed_validation', storageMode };
  }

  const cleanNom = input.nom.trim().toUpperCase();
  const cleanPrenom = input.prenom.trim();
  const cleanConjoint = input.nomConjoint?.trim() ? input.nomConjoint.trim().toUpperCase() : null;

  // Check explicit target tomb (either identifying an unnamed tomb or proposing a modification to an identified tomb)
  const explicitTarget = input.cibleTombeId
    ? all.find((t) => t.id === input.cibleTombeId) ?? null
    : null;

  if (explicitTarget) {
    const isIdentifyingUnnamed = !isTombeIdentified(explicitTarget);
    const { tombe, storageMode } = await insertTombeRecord({
      nom: cleanNom,
      prenom: cleanPrenom,
      nomConjoint: cleanConjoint ?? explicitTarget.nomConjoint ?? null,
      dateNaissance: input.dateNaissance || explicitTarget.dateNaissance || null,
      dateDeces: input.dateDeces || explicitTarget.dateDeces || null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      photoUrl: null,
      notes: input.notes?.trim() || explicitTarget.notes || null,
      statut: 'en_attente',
      cibleTombeId: explicitTarget.id,
    });
    return {
      tombe,
      mode: isIdentifyingUnnamed ? 'pending_identify_validation' : 'pending_update_review',
      storageMode,
      targetTombe: explicitTarget,
    };
  }

  // No explicit target: check if there is already an identified tomb right at this exact spot (< 3 meters)
  const nearbyIdentified = all.find(
    (t) =>
      isTombeIdentified(t) &&
      haversineMeters(t.latitude, t.longitude, input.latitude, input.longitude) < 3,
  );

  if (nearbyIdentified) {
    const { tombe, storageMode } = await insertTombeRecord({
      nom: cleanNom,
      prenom: cleanPrenom,
      nomConjoint: cleanConjoint,
      dateNaissance: input.dateNaissance || null,
      dateDeces: input.dateDeces || null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      photoUrl: null,
      notes: input.notes?.trim() || null,
      statut: 'en_attente',
      cibleTombeId: nearbyIdentified.id,
    });
    return {
      tombe,
      mode: 'pending_update_review',
      storageMode,
      targetTombe: nearbyIdentified,
    };
  }

  // Check if there is an unnamed tomb right at this spot (< 3m) -> link as identification proposal
  const nearbyUnnamed = all.find(
    (t) =>
      t.statut === 'non_identifiee' &&
      haversineMeters(t.latitude, t.longitude, input.latitude, input.longitude) < 3,
  );

  if (nearbyUnnamed) {
    const { tombe, storageMode } = await insertTombeRecord({
      nom: cleanNom,
      prenom: cleanPrenom,
      nomConjoint: cleanConjoint,
      dateNaissance: input.dateNaissance || null,
      dateDeces: input.dateDeces || null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      photoUrl: null,
      notes: input.notes?.trim() || nearbyUnnamed.notes || null,
      statut: 'en_attente',
      cibleTombeId: nearbyUnnamed.id,
    });
    return {
      tombe,
      mode: 'pending_identify_validation',
      storageMode,
      targetTombe: nearbyUnnamed,
    };
  }

  // Brand-new tomb -> saved in validation queue, immediately published once validated by admin
  const { tombe, storageMode } = await insertTombeRecord({
    nom: cleanNom,
    prenom: cleanPrenom,
    nomConjoint: cleanConjoint,
    dateNaissance: input.dateNaissance || null,
    dateDeces: input.dateDeces || null,
    carre: input.carre.trim(),
    regionCarre: input.regionCarre.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    photoUrl: null,
    notes: input.notes?.trim() || null,
    statut: 'en_attente',
    cibleTombeId: null,
  });
  return { tombe, mode: 'pending_new_validation', storageMode };
}

export async function updateTombeById(id: string, patch: UpdateTombeInput): Promise<Tombe | null> {
  const all = await listAllTombesForAdmin();
  const current = all.find((t) => t.id === id);
  if (!current) return null;

  const nextNom = patch.nom !== undefined ? patch.nom.trim().toUpperCase() : current.nom;
  const requestedStatut = patch.statut !== undefined ? patch.statut : current.statut;
  // When validating an unnamed tomb submission, promote it to 'non_identifiee' so it shows when zooming a Carré
  const resolvedStatut: TombeStatut =
    requestedStatut === 'valide' && isUnnamedTombeName(nextNom)
      ? 'non_identifiee'
      : requestedStatut;

  const updatedLocal: Tombe = {
    ...current,
    nom: nextNom,
    prenom: patch.prenom !== undefined ? patch.prenom.trim() : current.prenom,
    nomConjoint: patch.nomConjoint !== undefined ? patch.nomConjoint?.trim() || null : current.nomConjoint,
    dateNaissance:
      patch.dateNaissance !== undefined ? patch.dateNaissance || null : current.dateNaissance,
    dateDeces: patch.dateDeces !== undefined ? patch.dateDeces || null : current.dateDeces,
    carre: patch.carre !== undefined ? patch.carre.trim() : current.carre,
    regionCarre: patch.regionCarre !== undefined ? patch.regionCarre.trim() : current.regionCarre,
    latitude:
      patch.latitude !== undefined && Number.isFinite(patch.latitude)
        ? patch.latitude
        : current.latitude,
    longitude:
      patch.longitude !== undefined && Number.isFinite(patch.longitude)
        ? patch.longitude
        : current.longitude,
    photoUrl: null,
    notes: patch.notes !== undefined ? patch.notes?.trim() || null : current.notes,
    statut: resolvedStatut,
    cibleTombeId:
      patch.cibleTombeId !== undefined ? patch.cibleTombeId : current.cibleTombeId ?? null,
  };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const payload = toSupabasePayload(updatedLocal);
      delete payload.id;
      delete payload.date_ajout;
      const rows = await supabaseFetch<SupabaseTombeRow[]>(
        `tombes?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: payload,
          admin: true,
          prefer: 'return=representation',
        },
      );
      const mapped = rows[0] ? mapSupabaseRow(rows[0]) : updatedLocal;
      await upsertLocalBackupMirror(mapped);
      await markSupabaseSynced([id]);
      invalidateTombesCache();
      return mapped;
    } catch (err) {
      console.warn('Supabase update failed, falling back to local backup:', err);
    }
  }

  await upsertLocalBackupMirror(updatedLocal);
  await markPendingUpsert(id);
  invalidateTombesCache();
  return updatedLocal;
}

export async function approveUpdateProposal(proposalId: string): Promise<Tombe | null> {
  const all = await listAllTombesForAdmin();
  const proposal = all.find((t) => t.id === proposalId);
  if (!proposal) return null;

  if (!proposal.cibleTombeId) {
    const nextStatut: TombeStatut = isUnnamedTombeName(proposal.nom) ? 'non_identifiee' : 'valide';
    return await updateTombeById(proposalId, { statut: nextStatut, cibleTombeId: null });
  }

  const target = all.find((t) => t.id === proposal.cibleTombeId);
  if (!target) {
    const nextStatut: TombeStatut = isUnnamedTombeName(proposal.nom) ? 'non_identifiee' : 'valide';
    return await updateTombeById(proposalId, { statut: nextStatut, cibleTombeId: null });
  }

  const updatedTarget = await updateTombeById(target.id, {
    nom: proposal.nom,
    prenom: proposal.prenom,
    nomConjoint: proposal.nomConjoint ?? target.nomConjoint ?? null,
    dateNaissance: proposal.dateNaissance ?? target.dateNaissance,
    dateDeces: proposal.dateDeces ?? target.dateDeces,
    carre: proposal.carre,
    regionCarre: proposal.regionCarre,
    latitude: proposal.latitude,
    longitude: proposal.longitude,
    photoUrl: null,
    notes: proposal.notes ?? target.notes,
    statut: isUnnamedTombeName(proposal.nom) ? 'non_identifiee' : 'valide',
    cibleTombeId: null,
  });

  await deleteTombeById(proposal.id);
  return updatedTarget;
}

export async function deleteTombeById(id: string): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const rows = await supabaseFetch<SupabaseTombeRow[]>(
        `tombes?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          admin: true,
          prefer: 'return=representation',
        },
      );
      await removeFromLocalBackupMirror(id);
      await markSupabaseSynced([id]);
      invalidateTombesCache();
      return rows.length > 0;
    } catch (err) {
      console.warn('Supabase delete failed, recording pending delete in local backup:', err);
    }
  }

  const removed = await removeFromLocalBackupMirror(id);
  if (removed) {
    await markPendingDelete(id);
    invalidateTombesCache();
  }
  return removed;
}

export async function restoreTombeRecord(tombe: Tombe): Promise<Tombe> {
  const all = await listAllTombesForAdmin();
  const exists = all.some((t) => t.id === tombe.id);
  if (exists) {
    const updated = await updateTombeById(tombe.id, {
      nom: tombe.nom,
      prenom: tombe.prenom,
      nomConjoint: tombe.nomConjoint ?? null,
      dateNaissance: tombe.dateNaissance,
      dateDeces: tombe.dateDeces,
      carre: tombe.carre,
      regionCarre: tombe.regionCarre,
      latitude: tombe.latitude,
      longitude: tombe.longitude,
      photoUrl: null,
      notes: tombe.notes,
      statut: tombe.statut,
      cibleTombeId: null,
    });
    return updated ?? tombe;
  }

  const { tombe: inserted } = await insertTombeRecord({
    id: tombe.id,
    nom: tombe.nom,
    prenom: tombe.prenom,
    nomConjoint: tombe.nomConjoint ?? null,
    dateNaissance: tombe.dateNaissance,
    dateDeces: tombe.dateDeces,
    carre: tombe.carre,
    regionCarre: tombe.regionCarre,
    latitude: tombe.latitude,
    longitude: tombe.longitude,
    photoUrl: null,
    notes: tombe.notes,
    statut: tombe.statut,
    cibleTombeId: null,
    dateAjout: tombe.dateAjout,
  });
  return inserted;
}

export async function mergeDuplicateTombes(
  primaryId: string,
  duplicateId: string,
): Promise<{ updated: Tombe; originalPrimary: Tombe; absorbedDuplicate: Tombe } | null> {
  const all = await listAllTombesForAdmin();
  const primary = all.find((t) => t.id === primaryId);
  const duplicate = all.find((t) => t.id === duplicateId);
  if (!primary || !duplicate || primaryId === duplicateId) return null;

  const originalPrimary: Tombe = { ...primary };
  const absorbedDuplicate: Tombe = { ...duplicate };

  const mergedNotes = [primary.notes, duplicate.notes]
    .filter((n): n is string => Boolean(n && n.trim()))
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(' · ');

  const updated = await updateTombeById(primaryId, {
    nomConjoint: primary.nomConjoint ?? duplicate.nomConjoint ?? null,
    dateNaissance: primary.dateNaissance ?? duplicate.dateNaissance,
    dateDeces: primary.dateDeces ?? duplicate.dateDeces,
    photoUrl: null,
    notes: mergedNotes || null,
    statut: 'valide',
    cibleTombeId: null,
  });
  await deleteTombeById(duplicateId);
  invalidateTombesCache();
  return updated ? { updated, originalPrimary, absorbedDuplicate } : null;
}

export async function bulkMergeDuplicateTombes(
  pairs: Array<{ primaryId: string; duplicateId: string }>,
): Promise<{
  merged: Array<{ updated: Tombe; originalPrimary: Tombe; absorbedDuplicate: Tombe }>;
  skippedCount: number;
}> {
  const redirectMap = new Map<string, string>();
  const resolvePrimary = (id: string): string => {
    let cur = id;
    const seen = new Set<string>();
    while (redirectMap.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = redirectMap.get(cur)!;
    }
    return cur;
  };

  const merged: Array<{ updated: Tombe; originalPrimary: Tombe; absorbedDuplicate: Tombe }> = [];
  let skippedCount = 0;

  for (const pair of pairs) {
    const effectivePrimaryId = resolvePrimary(pair.primaryId);
    const effectiveDuplicateId = resolvePrimary(pair.duplicateId);
    if (!effectivePrimaryId || !effectiveDuplicateId || effectivePrimaryId === effectiveDuplicateId) {
      skippedCount++;
      continue;
    }
    const res = await mergeDuplicateTombes(effectivePrimaryId, effectiveDuplicateId);
    if (!res) {
      skippedCount++;
      continue;
    }
    redirectMap.set(effectiveDuplicateId, res.updated.id);
    merged.push(res);
  }

  return { merged, skippedCount };
}
