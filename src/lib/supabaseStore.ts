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
import { evaluateTombeSearchMatch, hasArabicScript } from './phonetic.ts';

interface SupabaseTombeRow {
  id: string;
  nom: string;
  prenom: string;
  nom_conjoint?: string | null;
  nom_fr?: string | null;
  nom_ar?: string | null;
  prenom_fr?: string | null;
  prenom_ar?: string | null;
  nom_conjoint_fr?: string | null;
  nom_conjoint_ar?: string | null;
  notes_fr?: string | null;
  notes_ar?: string | null;
  langue_reference?: string | null;
  date_naissance: string | null;
  date_deces: string | null;
  carre: string;
  region_carre: string;
  latitude: number;
  longitude: number;
  photo_url?: string | null;
  notes?: string | null;
  gps_accuracy?: number | null;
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
  nomFr?: string | null;
  nomAr?: string | null;
  prenomFr?: string | null;
  prenomAr?: string | null;
  nomConjointFr?: string | null;
  nomConjointAr?: string | null;
  notesFr?: string | null;
  notesAr?: string | null;
  langueReference?: 'fr' | 'ar';
  dateNaissance: string | null;
  dateDeces: string | null;
  carre: string;
  regionCarre: string;
  latitude: number;
  longitude: number;
  gpsAccuracy?: number | null;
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
  nomFr?: string | null;
  nomAr?: string | null;
  prenomFr?: string | null;
  prenomAr?: string | null;
  nomConjointFr?: string | null;
  nomConjointAr?: string | null;
  notesFr?: string | null;
  notesAr?: string | null;
  langueReference?: 'fr' | 'ar';
  dateNaissance?: string | null;
  dateDeces?: string | null;
  carre?: string;
  regionCarre?: string;
  latitude?: number;
  longitude?: number;
  gpsAccuracy?: number | null;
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
const SCHEMA_RETRY_INTERVAL_MS = 5 * 60 * 1000;
const BILINGUAL_COLUMN_NAMES = [
  'nom_fr',
  'nom_ar',
  'prenom_fr',
  'prenom_ar',
  'nom_conjoint_fr',
  'nom_conjoint_ar',
  'notes_fr',
  'notes_ar',
  'langue_reference',
] as const;

let cachedTombes: Tombe[] | null = null;
let cachedAt = 0;
let lastSupabaseReachable = false;
let gpsAccuracyMissingSince = 0;
let bilingualColsMissingSince = 0;

function shouldIncludeGpsAccuracy(): boolean {
  if (gpsAccuracyMissingSince === 0) return true;
  if (Date.now() - gpsAccuracyMissingSince > SCHEMA_RETRY_INTERVAL_MS) {
    gpsAccuracyMissingSince = 0;
    return true;
  }
  return false;
}

function markGpsAccuracyColumnMissing() {
  if (gpsAccuracyMissingSince === 0) {
    console.info(
      'Supabase: colonne optionnelle tombes.gps_accuracy absente pour le moment ; bascule automatique sans perte (stockage local conservé).',
    );
  }
  gpsAccuracyMissingSince = Date.now();
}

function shouldIncludeBilingualCols(): boolean {
  if (bilingualColsMissingSince === 0) return true;
  if (Date.now() - bilingualColsMissingSince > SCHEMA_RETRY_INTERVAL_MS) {
    bilingualColsMissingSince = 0;
    return true;
  }
  return false;
}

function markBilingualColsMissing() {
  if (bilingualColsMissingSince === 0) {
    console.info(
      'Supabase: colonnes bilingues optionnelles (nom_fr/nom_ar/langue_reference) absentes pour le moment ; bascule automatique sans perte (stockage local conservé).',
    );
  }
  bilingualColsMissingSince = Date.now();
}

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

function cleanOptionalText(val: string | null | undefined, upperLatin = false): string | null {
  const trimmed = (val ?? '').trim();
  if (!trimmed) return null;
  return upperLatin && !hasArabicScript(trimmed) ? trimmed.toUpperCase() : trimmed;
}

function resolveBilingualFields(input: {
  nom?: string | null;
  prenom?: string | null;
  nomConjoint?: string | null;
  notes?: string | null;
  nomFr?: string | null;
  nomAr?: string | null;
  prenomFr?: string | null;
  prenomAr?: string | null;
  nomConjointFr?: string | null;
  nomConjointAr?: string | null;
  notesFr?: string | null;
  notesAr?: string | null;
  langueReference?: 'fr' | 'ar';
  isUnnamed?: boolean;
}) {
  if (input.isUnnamed) {
    return {
      nom: UNNAMED_NOM,
      prenom: UNNAMED_PRENOM,
      nomConjoint: null,
      nomFr: UNNAMED_NOM,
      nomAr: null,
      prenomFr: UNNAMED_PRENOM,
      prenomAr: null,
      nomConjointFr: null,
      nomConjointAr: null,
      notesFr: cleanOptionalText(input.notesFr) ?? (!hasArabicScript(input.notes ?? '') ? cleanOptionalText(input.notes) : null),
      notesAr: cleanOptionalText(input.notesAr) ?? (hasArabicScript(input.notes ?? '') ? cleanOptionalText(input.notes) : null),
      notes: cleanOptionalText(input.notes) ?? cleanOptionalText(input.notesFr) ?? cleanOptionalText(input.notesAr),
      langueReference: 'fr' as const,
    };
  }

  let nomFr = cleanOptionalText(input.nomFr, true);
  let nomAr = cleanOptionalText(input.nomAr, false);
  let prenomFr = cleanOptionalText(input.prenomFr, false);
  let prenomAr = cleanOptionalText(input.prenomAr, false);
  let nomConjointFr = cleanOptionalText(input.nomConjointFr, true);
  let nomConjointAr = cleanOptionalText(input.nomConjointAr, false);
  let notesFr = cleanOptionalText(input.notesFr, false);
  let notesAr = cleanOptionalText(input.notesAr, false);

  const rawNom = cleanOptionalText(input.nom, true);
  const rawPrenom = cleanOptionalText(input.prenom, false);
  const rawConjoint = cleanOptionalText(input.nomConjoint, true);
  const rawNotes = cleanOptionalText(input.notes, false);

  if (rawNom) {
    if (hasArabicScript(rawNom)) {
      if (!nomAr) nomAr = rawNom;
    } else if (!nomFr) {
      nomFr = rawNom;
    }
  }
  if (rawPrenom) {
    if (hasArabicScript(rawPrenom)) {
      if (!prenomAr) prenomAr = rawPrenom;
    } else if (!prenomFr) {
      prenomFr = rawPrenom;
    }
  }
  if (rawConjoint) {
    if (hasArabicScript(rawConjoint)) {
      if (!nomConjointAr) nomConjointAr = rawConjoint;
    } else if (!nomConjointFr) {
      nomConjointFr = rawConjoint;
    }
  }
  if (rawNotes) {
    if (hasArabicScript(rawNotes)) {
      if (!notesAr) notesAr = rawNotes;
    } else if (!notesFr) {
      notesFr = rawNotes;
    }
  }

  let langueReference: 'fr' | 'ar' =
    input.langueReference === 'ar' || input.langueReference === 'fr'
      ? input.langueReference
      : nomAr && !nomFr
        ? 'ar'
        : rawNom && hasArabicScript(rawNom)
          ? 'ar'
          : 'fr';

  if (langueReference === 'ar' && !nomAr && !prenomAr && (nomFr || prenomFr)) {
    langueReference = 'fr';
  }
  if (langueReference === 'fr' && !nomFr && !prenomFr && (nomAr || prenomAr)) {
    langueReference = 'ar';
  }

  const canonicalNom =
    langueReference === 'ar'
      ? nomAr || nomFr || rawNom || ''
      : nomFr || nomAr || rawNom || '';
  const canonicalPrenom =
    langueReference === 'ar'
      ? prenomAr || prenomFr || rawPrenom || ''
      : prenomFr || prenomAr || rawPrenom || '';
  const canonicalConjoint =
    langueReference === 'ar'
      ? nomConjointAr || nomConjointFr || rawConjoint || null
      : nomConjointFr || nomConjointAr || rawConjoint || null;
  const canonicalNotes =
    langueReference === 'ar'
      ? notesAr || notesFr || rawNotes || null
      : notesFr || notesAr || rawNotes || null;

  return {
    nom: canonicalNom,
    prenom: canonicalPrenom,
    nomConjoint: canonicalConjoint,
    nomFr,
    nomAr,
    prenomFr,
    prenomAr,
    nomConjointFr,
    nomConjointAr,
    notesFr,
    notesAr,
    notes: canonicalNotes,
    langueReference,
  };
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
  const parsedAcc =
    row.gps_accuracy !== null && row.gps_accuracy !== undefined
      ? Number(row.gps_accuracy)
      : Number.NaN;

  const refLang: 'fr' | 'ar' =
    row.langue_reference === 'ar' || row.langue_reference === 'fr'
      ? row.langue_reference
      : hasArabicScript(row.nom)
        ? 'ar'
        : 'fr';

  const nomFr = row.nom_fr?.trim() || (!hasArabicScript(row.nom) ? row.nom.trim() : null);
  const nomAr = row.nom_ar?.trim() || (hasArabicScript(row.nom) ? row.nom.trim() : null);
  const prenomFr =
    row.prenom_fr?.trim() || (!hasArabicScript(row.prenom) ? row.prenom.trim() : null);
  const prenomAr =
    row.prenom_ar?.trim() || (hasArabicScript(row.prenom) ? row.prenom.trim() : null);
  const nomConjointFr =
    row.nom_conjoint_fr?.trim() ||
    (row.nom_conjoint && !hasArabicScript(row.nom_conjoint) ? row.nom_conjoint.trim() : null);
  const nomConjointAr =
    row.nom_conjoint_ar?.trim() ||
    (row.nom_conjoint && hasArabicScript(row.nom_conjoint) ? row.nom_conjoint.trim() : null);
  const notesFr =
    row.notes_fr?.trim() || (notes && !hasArabicScript(notes) ? notes : null);
  const notesAr =
    row.notes_ar?.trim() || (notes && hasArabicScript(notes) ? notes : null);

  return {
    id: row.id,
    nom: row.nom,
    prenom: row.prenom,
    nomConjoint: row.nom_conjoint ?? null,
    nomFr,
    nomAr,
    prenomFr,
    prenomAr,
    nomConjointFr,
    nomConjointAr,
    notesFr,
    notesAr,
    langueReference: refLang,
    dateNaissance: row.date_naissance ?? null,
    dateDeces: row.date_deces ?? null,
    carre: row.carre,
    regionCarre: row.region_carre,
    latitude: Number.isFinite(parsedLat) ? parsedLat : 35.6612,
    longitude: Number.isFinite(parsedLng) ? parsedLng : -0.6635,
    gpsAccuracy:
      Number.isFinite(parsedAcc) && parsedAcc >= 0 ? Math.round(parsedAcc * 10) / 10 : null,
    photoUrl: null,
    notes,
    statut,
    cibleTombeId,
    dateAjout: row.date_ajout ?? new Date().toISOString(),
  };
}

function toSupabasePayload(
  tombe: Tombe,
  options: { includeGpsAccuracy?: boolean; includeBilingualCols?: boolean } = {},
): Record<string, unknown> {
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
  if (options.includeGpsAccuracy !== false && shouldIncludeGpsAccuracy()) {
    payload.gps_accuracy =
      typeof tombe.gpsAccuracy === 'number' && Number.isFinite(tombe.gpsAccuracy)
        ? Math.round(tombe.gpsAccuracy * 10) / 10
        : null;
  }
  if (options.includeBilingualCols !== false && shouldIncludeBilingualCols()) {
    payload.nom_fr = tombe.nomFr || null;
    payload.nom_ar = tombe.nomAr || null;
    payload.prenom_fr = tombe.prenomFr || null;
    payload.prenom_ar = tombe.prenomAr || null;
    payload.nom_conjoint_fr = tombe.nomConjointFr || null;
    payload.nom_conjoint_ar = tombe.nomConjointAr || null;
    payload.notes_fr = tombe.notesFr || null;
    payload.notes_ar = tombe.notesAr || null;
    payload.langue_reference = tombe.langueReference === 'ar' ? 'ar' : 'fr';
  }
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

class SupabaseHttpError extends Error {
  status: number;
  detail: string;
  constructor(status: number, detail: string) {
    super('Impossible de communiquer avec la base Supabase.');
    this.status = status;
    this.detail = detail;
  }
}

function isMissingOptionalColumnError(err: unknown): boolean {
  if (!(err instanceof SupabaseHttpError) || err.status !== 400) return false;
  const low = err.detail.toLowerCase();
  if (low.includes('gps_accuracy')) return true;
  return BILINGUAL_COLUMN_NAMES.some((col) => low.includes(col));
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
      const low = errText.toLowerCase();
      const isOptionalGpsColMissing = res.status === 400 && low.includes('gps_accuracy');
      const isOptionalBilingualColMissing =
        res.status === 400 && BILINGUAL_COLUMN_NAMES.some((col) => low.includes(col));
      if (isOptionalGpsColMissing) {
        markGpsAccuracyColumnMissing();
      }
      if (isOptionalBilingualColMissing) {
        markBilingualColsMissing();
      }
      if (!isOptionalGpsColMissing && !isOptionalBilingualColMissing) {
        console.error(`Supabase REST error (${res.status}):`, errText);
        lastSupabaseReachable = false;
      }
      throw new SupabaseHttpError(res.status, errText);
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

async function executeSupabaseWriteWithFallback<T>(
  endpoint: string,
  buildBody: (opts: { includeGpsAccuracy: boolean; includeBilingualCols: boolean }) => unknown,
  options: { method: 'POST' | 'PATCH'; prefer: string },
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const body = buildBody({
      includeGpsAccuracy: shouldIncludeGpsAccuracy(),
      includeBilingualCols: shouldIncludeBilingualCols(),
    });
    try {
      return await supabaseFetch<T>(endpoint, {
        method: options.method,
        body,
        admin: true,
        prefer: options.prefer,
      });
    } catch (err) {
      lastError = err;
      if (isMissingOptionalColumnError(err)) {
        continue;
      }
      throw err;
    }
  }
  throw lastError;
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
      await executeSupabaseWriteWithFallback<SupabaseTombeRow[]>(
        'tombes?on_conflict=id',
        (opts) => toPush.map((t) => toSupabasePayload(t, opts)),
        { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal' },
      );
      syncedUpserts = toPush.length;
    }

    // 3. Refresh full dataset from Supabase (truth source) and mirror cleanly to local backup
    const freshRemote = await supabaseFetch<SupabaseTombeRow[]>(
      'tombes?select=*&order=date_ajout.desc&limit=5000',
      { admin: true },
    );
    const localById = new Map(local.map((t) => [t.id, t]));
    const mapped = freshRemote.map((raw) => {
      const m = mapSupabaseRow(raw);
      const hasRemoteBilingual =
        raw.nom_fr !== undefined || raw.nom_ar !== undefined || raw.langue_reference !== undefined;
      if (!hasRemoteBilingual) {
        const prev = localById.get(m.id);
        if (prev) {
          return {
            ...m,
            nomFr: prev.nomFr ?? m.nomFr ?? null,
            nomAr: prev.nomAr ?? m.nomAr ?? null,
            prenomFr: prev.prenomFr ?? m.prenomFr ?? null,
            prenomAr: prev.prenomAr ?? m.prenomAr ?? null,
            nomConjointFr: prev.nomConjointFr ?? m.nomConjointFr ?? null,
            nomConjointAr: prev.nomConjointAr ?? m.nomConjointAr ?? null,
            notesFr: prev.notesFr ?? m.notesFr ?? null,
            notesAr: prev.notesAr ?? m.notesAr ?? null,
            langueReference: prev.langueReference ?? m.langueReference ?? 'fr',
            gpsAccuracy: m.gpsAccuracy ?? prev.gpsAccuracy ?? null,
          };
        }
      }
      return m;
    });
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
        await executeSupabaseWriteWithFallback<SupabaseTombeRow[]>(
          'tombes?on_conflict=id',
          (opts) => [toSupabasePayload(local[0], opts)],
          { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal' },
        );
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

  // Privacy rule: visitors MUST provide at least 2 characters of a family name (birth or spouse)
  const surnameQuery = (filter.nom ?? filter.q ?? '').trim();
  if (surnameQuery.length < 2) {
    return [];
  }

  const matched: Tombe[] = [];
  for (const t of rows) {
    const res = evaluateTombeSearchMatch(t, {
      nom: surnameQuery,
      prenom: filter.prenom,
      carre: filter.carre,
      region: filter.region,
      annee: filter.annee,
      includePending: filter.includePending,
    });
    if (res.matched) {
      matched.push(res.matchedViaSpouse ? { ...t, matchedViaSpouse: true } : t);
    }
  }
  return matched;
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
      const pageSize = 5000;
      const allRaw: SupabaseTombeRow[] = [];
      for (let offset = 0; offset < 25000; offset += pageSize) {
        const page = await supabaseFetch<SupabaseTombeRow[]>(
          `tombes?select=*&order=date_ajout.desc&limit=${pageSize}&offset=${offset}`,
          { admin: true },
        );
        if (!Array.isArray(page) || page.length === 0) break;
        allRaw.push(...page);
        if (page.length < pageSize) break;
      }
      const existingLocal = await readLocalTombes().catch(() => []);
      const localById = new Map(existingLocal.map((t) => [t.id, t]));
      rows = allRaw.map((raw) => {
        const m = mapSupabaseRow(raw);
        const hasRemoteBilingual =
          raw.nom_fr !== undefined || raw.nom_ar !== undefined || raw.langue_reference !== undefined;
        if (!hasRemoteBilingual) {
          const prev = localById.get(m.id);
          if (prev) {
            return {
              ...m,
              nomFr: prev.nomFr ?? m.nomFr ?? null,
              nomAr: prev.nomAr ?? m.nomAr ?? null,
              prenomFr: prev.prenomFr ?? m.prenomFr ?? null,
              prenomAr: prev.prenomAr ?? m.prenomAr ?? null,
              nomConjointFr: prev.nomConjointFr ?? m.nomConjointFr ?? null,
              nomConjointAr: prev.nomConjointAr ?? m.nomConjointAr ?? null,
              notesFr: prev.notesFr ?? m.notesFr ?? null,
              notesAr: prev.notesAr ?? m.notesAr ?? null,
              langueReference: prev.langueReference ?? m.langueReference ?? 'fr',
              gpsAccuracy: m.gpsAccuracy ?? prev.gpsAccuracy ?? null,
            };
          }
        }
        return m;
      });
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
  nomFr?: string | null;
  nomAr?: string | null;
  prenomFr?: string | null;
  prenomAr?: string | null;
  nomConjointFr?: string | null;
  nomConjointAr?: string | null;
  notesFr?: string | null;
  notesAr?: string | null;
  langueReference?: 'fr' | 'ar';
  dateNaissance: string | null;
  dateDeces: string | null;
  carre: string;
  regionCarre: string;
  latitude: number;
  longitude: number;
  gpsAccuracy?: number | null;
  photoUrl: string | null;
  notes: string | null;
  statut: TombeStatut;
  cibleTombeId?: string | null;
  dateAjout?: string;
}): Promise<{ tombe: Tombe; storageMode: StorageSyncMode }> {
  const newId = data.id ?? crypto.randomUUID();
  const isUnnamed = isUnnamedTombeName(data.nom) && !data.nomAr?.trim();
  const resolved = resolveBilingualFields({
    nom: data.nom,
    prenom: data.prenom,
    nomConjoint: data.nomConjoint,
    notes: data.notes,
    nomFr: data.nomFr,
    nomAr: data.nomAr,
    prenomFr: data.prenomFr,
    prenomAr: data.prenomAr,
    nomConjointFr: data.nomConjointFr,
    nomConjointAr: data.nomConjointAr,
    notesFr: data.notesFr,
    notesAr: data.notesAr,
    langueReference: data.langueReference,
    isUnnamed,
  });

  const createdLocal: Tombe = {
    id: newId,
    nom: resolved.nom,
    prenom: resolved.prenom,
    nomConjoint: resolved.nomConjoint,
    nomFr: resolved.nomFr,
    nomAr: resolved.nomAr,
    prenomFr: resolved.prenomFr,
    prenomAr: resolved.prenomAr,
    nomConjointFr: resolved.nomConjointFr,
    nomConjointAr: resolved.nomConjointAr,
    notesFr: resolved.notesFr,
    notesAr: resolved.notesAr,
    langueReference: resolved.langueReference,
    dateNaissance: data.dateNaissance || null,
    dateDeces: data.dateDeces || null,
    carre: data.carre,
    regionCarre: data.regionCarre,
    latitude: data.latitude,
    longitude: data.longitude,
    gpsAccuracy:
      typeof data.gpsAccuracy === 'number' && Number.isFinite(data.gpsAccuracy)
        ? Math.round(data.gpsAccuracy * 10) / 10
        : null,
    photoUrl: null,
    notes: resolved.notes,
    statut: data.statut,
    cibleTombeId: data.cibleTombeId ?? null,
    dateAjout: data.dateAjout ?? new Date().toISOString(),
  };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const rows = await executeSupabaseWriteWithFallback<SupabaseTombeRow[]>(
        'tombes',
        (opts) => toSupabasePayload(createdLocal, opts),
        { method: 'POST', prefer: 'return=representation' },
      );
      const rawRow = rows?.[0];
      const mapped = rawRow ? mapSupabaseRow(rawRow) : createdLocal;
      const finalRecord: Tombe = {
        ...mapped,
        nomFr: rawRow?.nom_fr !== undefined ? mapped.nomFr : createdLocal.nomFr,
        nomAr: rawRow?.nom_ar !== undefined ? mapped.nomAr : createdLocal.nomAr,
        prenomFr: rawRow?.prenom_fr !== undefined ? mapped.prenomFr : createdLocal.prenomFr,
        prenomAr: rawRow?.prenom_ar !== undefined ? mapped.prenomAr : createdLocal.prenomAr,
        nomConjointFr:
          rawRow?.nom_conjoint_fr !== undefined ? mapped.nomConjointFr : createdLocal.nomConjointFr,
        nomConjointAr:
          rawRow?.nom_conjoint_ar !== undefined ? mapped.nomConjointAr : createdLocal.nomConjointAr,
        notesFr: rawRow?.notes_fr !== undefined ? mapped.notesFr : createdLocal.notesFr,
        notesAr: rawRow?.notes_ar !== undefined ? mapped.notesAr : createdLocal.notesAr,
        langueReference:
          rawRow?.langue_reference !== undefined
            ? mapped.langueReference
            : createdLocal.langueReference,
        gpsAccuracy: mapped.gpsAccuracy ?? createdLocal.gpsAccuracy ?? null,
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
      nomFr: UNNAMED_NOM,
      prenomFr: UNNAMED_PRENOM,
      notesFr: input.notesFr ?? null,
      notesAr: input.notesAr ?? null,
      langueReference: 'fr',
      dateNaissance: null,
      dateDeces: null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      gpsAccuracy: input.gpsAccuracy ?? null,
      photoUrl: null,
      notes: input.notes?.trim() || null,
      statut: 'en_attente',
      cibleTombeId: null,
    });
    return { tombe, mode: 'pending_unnamed_validation', storageMode };
  }

  const resolved = resolveBilingualFields({
    nom: input.nom,
    prenom: input.prenom,
    nomConjoint: input.nomConjoint,
    notes: input.notes,
    nomFr: input.nomFr,
    nomAr: input.nomAr,
    prenomFr: input.prenomFr,
    prenomAr: input.prenomAr,
    nomConjointFr: input.nomConjointFr,
    nomConjointAr: input.nomConjointAr,
    notesFr: input.notesFr,
    notesAr: input.notesAr,
    langueReference: input.langueReference,
  });

  // Check explicit target tomb (either identifying an unnamed tomb or proposing a modification to an identified tomb)
  const explicitTarget = input.cibleTombeId
    ? all.find((t) => t.id === input.cibleTombeId) ?? null
    : null;

  if (explicitTarget) {
    const isIdentifyingUnnamed = !isTombeIdentified(explicitTarget);
    const { tombe, storageMode } = await insertTombeRecord({
      nom: resolved.nom,
      prenom: resolved.prenom,
      nomConjoint: resolved.nomConjoint ?? explicitTarget.nomConjoint ?? null,
      nomFr: resolved.nomFr,
      nomAr: resolved.nomAr,
      prenomFr: resolved.prenomFr,
      prenomAr: resolved.prenomAr,
      nomConjointFr: resolved.nomConjointFr ?? explicitTarget.nomConjointFr ?? null,
      nomConjointAr: resolved.nomConjointAr ?? explicitTarget.nomConjointAr ?? null,
      notesFr: resolved.notesFr ?? explicitTarget.notesFr ?? null,
      notesAr: resolved.notesAr ?? explicitTarget.notesAr ?? null,
      langueReference: resolved.langueReference,
      dateNaissance: input.dateNaissance || explicitTarget.dateNaissance || null,
      dateDeces: input.dateDeces || explicitTarget.dateDeces || null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      gpsAccuracy: input.gpsAccuracy ?? null,
      photoUrl: null,
      notes: resolved.notes || explicitTarget.notes || null,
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
      nom: resolved.nom,
      prenom: resolved.prenom,
      nomConjoint: resolved.nomConjoint,
      nomFr: resolved.nomFr,
      nomAr: resolved.nomAr,
      prenomFr: resolved.prenomFr,
      prenomAr: resolved.prenomAr,
      nomConjointFr: resolved.nomConjointFr,
      nomConjointAr: resolved.nomConjointAr,
      notesFr: resolved.notesFr,
      notesAr: resolved.notesAr,
      langueReference: resolved.langueReference,
      dateNaissance: input.dateNaissance || null,
      dateDeces: input.dateDeces || null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      gpsAccuracy: input.gpsAccuracy ?? null,
      photoUrl: null,
      notes: resolved.notes,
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
      nom: resolved.nom,
      prenom: resolved.prenom,
      nomConjoint: resolved.nomConjoint,
      nomFr: resolved.nomFr,
      nomAr: resolved.nomAr,
      prenomFr: resolved.prenomFr,
      prenomAr: resolved.prenomAr,
      nomConjointFr: resolved.nomConjointFr,
      nomConjointAr: resolved.nomConjointAr,
      notesFr: resolved.notesFr ?? nearbyUnnamed.notesFr ?? null,
      notesAr: resolved.notesAr ?? nearbyUnnamed.notesAr ?? null,
      langueReference: resolved.langueReference,
      dateNaissance: input.dateNaissance || null,
      dateDeces: input.dateDeces || null,
      carre: input.carre.trim(),
      regionCarre: input.regionCarre.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      gpsAccuracy: input.gpsAccuracy ?? null,
      photoUrl: null,
      notes: resolved.notes || nearbyUnnamed.notes || null,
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
    nom: resolved.nom,
    prenom: resolved.prenom,
    nomConjoint: resolved.nomConjoint,
    nomFr: resolved.nomFr,
    nomAr: resolved.nomAr,
    prenomFr: resolved.prenomFr,
    prenomAr: resolved.prenomAr,
    nomConjointFr: resolved.nomConjointFr,
    nomConjointAr: resolved.nomConjointAr,
    notesFr: resolved.notesFr,
    notesAr: resolved.notesAr,
    langueReference: resolved.langueReference,
    dateNaissance: input.dateNaissance || null,
    dateDeces: input.dateDeces || null,
    carre: input.carre.trim(),
    regionCarre: input.regionCarre.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    gpsAccuracy: input.gpsAccuracy ?? null,
    photoUrl: null,
    notes: resolved.notes,
    statut: 'en_attente',
    cibleTombeId: null,
  });
  return { tombe, mode: 'pending_new_validation', storageMode };
}

export async function updateTombeById(id: string, patch: UpdateTombeInput): Promise<Tombe | null> {
  const all = await listAllTombesForAdmin();
  const current = all.find((t) => t.id === id);
  if (!current) return null;

  const hasBilingualPatch =
    patch.nomFr !== undefined ||
    patch.nomAr !== undefined ||
    patch.prenomFr !== undefined ||
    patch.prenomAr !== undefined ||
    patch.nomConjointFr !== undefined ||
    patch.nomConjointAr !== undefined ||
    patch.notesFr !== undefined ||
    patch.notesAr !== undefined ||
    patch.langueReference !== undefined ||
    patch.nom !== undefined ||
    patch.prenom !== undefined ||
    patch.nomConjoint !== undefined ||
    patch.notes !== undefined;

  const resolved = hasBilingualPatch
    ? resolveBilingualFields({
        nom: patch.nom !== undefined ? patch.nom : undefined,
        prenom: patch.prenom !== undefined ? patch.prenom : undefined,
        nomConjoint: patch.nomConjoint !== undefined ? patch.nomConjoint : current.nomConjoint,
        notes: patch.notes !== undefined ? patch.notes : current.notes,
        nomFr: patch.nomFr !== undefined ? patch.nomFr : patch.nom === undefined ? current.nomFr : undefined,
        nomAr: patch.nomAr !== undefined ? patch.nomAr : patch.nom === undefined ? current.nomAr : undefined,
        prenomFr:
          patch.prenomFr !== undefined ? patch.prenomFr : patch.prenom === undefined ? current.prenomFr : undefined,
        prenomAr:
          patch.prenomAr !== undefined ? patch.prenomAr : patch.prenom === undefined ? current.prenomAr : undefined,
        nomConjointFr:
          patch.nomConjointFr !== undefined
            ? patch.nomConjointFr
            : patch.nomConjoint === undefined
              ? current.nomConjointFr
              : undefined,
        nomConjointAr:
          patch.nomConjointAr !== undefined
            ? patch.nomConjointAr
            : patch.nomConjoint === undefined
              ? current.nomConjointAr
              : undefined,
        notesFr:
          patch.notesFr !== undefined ? patch.notesFr : patch.notes === undefined ? current.notesFr : undefined,
        notesAr:
          patch.notesAr !== undefined ? patch.notesAr : patch.notes === undefined ? current.notesAr : undefined,
        langueReference: patch.langueReference ?? current.langueReference,
        isUnnamed:
          isUnnamedTombeName(
            patch.nom !== undefined ? patch.nom : (patch.nomFr ?? current.nom),
          ) && !(patch.nomAr ?? current.nomAr)?.trim(),
      })
    : resolveBilingualFields({
        nom: current.nom,
        prenom: current.prenom,
        nomConjoint: current.nomConjoint,
        notes: current.notes,
        nomFr: current.nomFr,
        nomAr: current.nomAr,
        prenomFr: current.prenomFr,
        prenomAr: current.prenomAr,
        nomConjointFr: current.nomConjointFr,
        nomConjointAr: current.nomConjointAr,
        notesFr: current.notesFr,
        notesAr: current.notesAr,
        langueReference: current.langueReference,
        isUnnamed: isUnnamedTombeName(current.nom) && !current.nomAr?.trim(),
      });

  const requestedStatut = patch.statut !== undefined ? patch.statut : current.statut;
  // When validating an unnamed tomb submission, promote it to 'non_identifiee' so it shows when zooming a Carré
  const resolvedStatut: TombeStatut =
    requestedStatut === 'valide' && isUnnamedTombeName(resolved.nom) && !resolved.nomAr
      ? 'non_identifiee'
      : requestedStatut;

  const updatedLocal: Tombe = {
    ...current,
    nom: resolved.nom,
    prenom: resolved.prenom,
    nomConjoint: resolved.nomConjoint,
    nomFr: resolved.nomFr,
    nomAr: resolved.nomAr,
    prenomFr: resolved.prenomFr,
    prenomAr: resolved.prenomAr,
    nomConjointFr: resolved.nomConjointFr,
    nomConjointAr: resolved.nomConjointAr,
    notesFr: resolved.notesFr,
    notesAr: resolved.notesAr,
    langueReference: resolved.langueReference,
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
    gpsAccuracy:
      patch.gpsAccuracy !== undefined ? patch.gpsAccuracy : current.gpsAccuracy ?? null,
    photoUrl: null,
    notes: resolved.notes,
    statut: resolvedStatut,
    cibleTombeId:
      patch.cibleTombeId !== undefined ? patch.cibleTombeId : current.cibleTombeId ?? null,
  };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const rows = await executeSupabaseWriteWithFallback<SupabaseTombeRow[]>(
        `tombes?id=eq.${encodeURIComponent(id)}`,
        (opts) => {
          const payload = toSupabasePayload(updatedLocal, opts);
          delete payload.id;
          delete payload.date_ajout;
          return payload;
        },
        { method: 'PATCH', prefer: 'return=representation' },
      );
      const rawRow = rows?.[0];
      const mappedRaw = rawRow ? mapSupabaseRow(rawRow) : updatedLocal;
      const mapped: Tombe = {
        ...mappedRaw,
        nomFr: rawRow?.nom_fr !== undefined ? mappedRaw.nomFr : updatedLocal.nomFr,
        nomAr: rawRow?.nom_ar !== undefined ? mappedRaw.nomAr : updatedLocal.nomAr,
        prenomFr: rawRow?.prenom_fr !== undefined ? mappedRaw.prenomFr : updatedLocal.prenomFr,
        prenomAr: rawRow?.prenom_ar !== undefined ? mappedRaw.prenomAr : updatedLocal.prenomAr,
        nomConjointFr:
          rawRow?.nom_conjoint_fr !== undefined
            ? mappedRaw.nomConjointFr
            : updatedLocal.nomConjointFr,
        nomConjointAr:
          rawRow?.nom_conjoint_ar !== undefined
            ? mappedRaw.nomConjointAr
            : updatedLocal.nomConjointAr,
        notesFr: rawRow?.notes_fr !== undefined ? mappedRaw.notesFr : updatedLocal.notesFr,
        notesAr: rawRow?.notes_ar !== undefined ? mappedRaw.notesAr : updatedLocal.notesAr,
        langueReference:
          rawRow?.langue_reference !== undefined
            ? mappedRaw.langueReference
            : updatedLocal.langueReference,
        gpsAccuracy: mappedRaw.gpsAccuracy ?? updatedLocal.gpsAccuracy ?? null,
      };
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
    const nextStatut: TombeStatut =
      isUnnamedTombeName(proposal.nom) && !proposal.nomAr ? 'non_identifiee' : 'valide';
    return await updateTombeById(proposalId, { statut: nextStatut, cibleTombeId: null });
  }

  const target = all.find((t) => t.id === proposal.cibleTombeId);
  if (!target) {
    const nextStatut: TombeStatut =
      isUnnamedTombeName(proposal.nom) && !proposal.nomAr ? 'non_identifiee' : 'valide';
    return await updateTombeById(proposalId, { statut: nextStatut, cibleTombeId: null });
  }

  const updatedTarget = await updateTombeById(target.id, {
    nom: proposal.nom,
    prenom: proposal.prenom,
    nomConjoint: proposal.nomConjoint ?? target.nomConjoint ?? null,
    nomFr: proposal.nomFr ?? target.nomFr ?? null,
    nomAr: proposal.nomAr ?? target.nomAr ?? null,
    prenomFr: proposal.prenomFr ?? target.prenomFr ?? null,
    prenomAr: proposal.prenomAr ?? target.prenomAr ?? null,
    nomConjointFr: proposal.nomConjointFr ?? target.nomConjointFr ?? null,
    nomConjointAr: proposal.nomConjointAr ?? target.nomConjointAr ?? null,
    notesFr: proposal.notesFr ?? target.notesFr ?? null,
    notesAr: proposal.notesAr ?? target.notesAr ?? null,
    langueReference: proposal.langueReference ?? target.langueReference ?? 'fr',
    dateNaissance: proposal.dateNaissance ?? target.dateNaissance,
    dateDeces: proposal.dateDeces ?? target.dateDeces,
    carre: proposal.carre,
    regionCarre: proposal.regionCarre,
    latitude: proposal.latitude,
    longitude: proposal.longitude,
    gpsAccuracy: proposal.gpsAccuracy ?? target.gpsAccuracy ?? null,
    photoUrl: null,
    notes: proposal.notes ?? target.notes,
    statut: isUnnamedTombeName(proposal.nom) && !proposal.nomAr ? 'non_identifiee' : 'valide',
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
      nomFr: tombe.nomFr ?? null,
      nomAr: tombe.nomAr ?? null,
      prenomFr: tombe.prenomFr ?? null,
      prenomAr: tombe.prenomAr ?? null,
      nomConjointFr: tombe.nomConjointFr ?? null,
      nomConjointAr: tombe.nomConjointAr ?? null,
      notesFr: tombe.notesFr ?? null,
      notesAr: tombe.notesAr ?? null,
      langueReference: tombe.langueReference,
      dateNaissance: tombe.dateNaissance,
      dateDeces: tombe.dateDeces,
      carre: tombe.carre,
      regionCarre: tombe.regionCarre,
      latitude: tombe.latitude,
      longitude: tombe.longitude,
      gpsAccuracy: tombe.gpsAccuracy ?? null,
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
    nomFr: tombe.nomFr ?? null,
    nomAr: tombe.nomAr ?? null,
    prenomFr: tombe.prenomFr ?? null,
    prenomAr: tombe.prenomAr ?? null,
    nomConjointFr: tombe.nomConjointFr ?? null,
    nomConjointAr: tombe.nomConjointAr ?? null,
    notesFr: tombe.notesFr ?? null,
    notesAr: tombe.notesAr ?? null,
    langueReference: tombe.langueReference,
    dateNaissance: tombe.dateNaissance,
    dateDeces: tombe.dateDeces,
    carre: tombe.carre,
    regionCarre: tombe.regionCarre,
    latitude: tombe.latitude,
    longitude: tombe.longitude,
    gpsAccuracy: tombe.gpsAccuracy ?? null,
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
    nomFr: primary.nomFr ?? duplicate.nomFr ?? null,
    nomAr: primary.nomAr ?? duplicate.nomAr ?? null,
    prenomFr: primary.prenomFr ?? duplicate.prenomFr ?? null,
    prenomAr: primary.prenomAr ?? duplicate.prenomAr ?? null,
    nomConjointFr: primary.nomConjointFr ?? duplicate.nomConjointFr ?? null,
    nomConjointAr: primary.nomConjointAr ?? duplicate.nomConjointAr ?? null,
    notesFr: primary.notesFr ?? duplicate.notesFr ?? null,
    notesAr: primary.notesAr ?? duplicate.notesAr ?? null,
    langueReference: primary.langueReference ?? duplicate.langueReference ?? 'fr',
    dateNaissance: primary.dateNaissance ?? duplicate.dateNaissance,
    dateDeces: primary.dateDeces ?? duplicate.dateDeces,
    gpsAccuracy: primary.gpsAccuracy ?? duplicate.gpsAccuracy ?? null,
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
