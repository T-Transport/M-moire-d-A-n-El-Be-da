import { CEMETERY_ALLEYS, CEMETERY_LANDMARKS } from '../data/cemeteryLandmarks.ts';
import { ORAN_MUSLIM_CEMETERIES } from '../data/oranCemeteries.ts';
import type {
  AdminAccount,
  AdminAuditAction,
  AdminAuditEntry,
  AdminMessage,
  AdminMessageMotif,
  AdminMessageStatut,
  CemeteryAlley,
  CemeteryLandmark,
  CemeteryVisibilityItem,
  DuplicateGroup,
  LandmarkKind,
  SystemDiagnosticResult,
  Tombe,
  TombeStatut,
  TrashedTombe,
  TrashReason,
} from '../types.ts';
import { authFetch } from './firebase.ts';
import { extractYear, haversineMeters } from './geo.ts';
import { evaluateTombeSearchMatch, hasArabicScript, normalizeLatin } from './phonetic.ts';

function resolvePhpApiBase(): string {
  if (typeof window !== 'undefined') {
    const tempPrefix = window.location.pathname.match(/^(\/~[^/]+)/)?.[1];
    if (tempPrefix) {
      return `${tempPrefix}/api/index.php`;
    }
  }
  return '/api/index.php';
}

export const PHP_API_BASE = resolvePhpApiBase();
export const PRIMARY_OWNER_EMAIL = 'fellatarik@gmail.com';

export type PhpTableName =
  | 'wilayas'
  | 'cimetieres'
  | 'tombes'
  | 'admin_accounts'
  | 'admin_audit_logs'
  | 'admin_messages'
  | 'cemetery_landmarks'
  | 'landmarks'
  | 'signalements'
  | 'trashed_tombes';

export function phpTableUrl(
  table: PhpTableName,
  params: Record<string, string | number | boolean | null | undefined> = {},
): string {
  const qs = new URLSearchParams();
  qs.set('table', table);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    qs.set(k, String(v));
  }
  return `${PHP_API_BASE}?${qs.toString()}`;
}

export function phpActionUrl(action: string, params: Record<string, string | number> = {}): string {
  const qs = new URLSearchParams();
  qs.set('action', action);
  for (const [k, v] of Object.entries(params)) {
    qs.set(k, String(v));
  }
  return `${PHP_API_BASE}?${qs.toString()}`;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.toLowerCase().includes('json')) {
      const data = await res.json();
      if (data && typeof data.error === 'string' && data.error.trim()) {
        return data.error;
      }
    }
  } catch {
    // ignore non-JSON body
  }
  return fallback;
}

async function parseJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('json')) {
    let detail = 'Réponse non-JSON de l’API PHP — vérifiez /api/index.php et .htaccess.';
    try {
      const raw = (await res.text()).trim();
      const lower = raw.toLowerCase();
      if (lower.startsWith('<!doctype html') || lower.startsWith('<html')) {
        detail =
          'L’API PHP (/api/index.php) a renvoyé une page HTML (normal dans l’aperçu sans PHP ; sur Plesk, vérifiez que /httpdocs/api/index.php et .htaccess sont déployés).';
      } else if (raw) {
        const snippet = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
        detail = `Réponse non-JSON (HTTP ${res.status}) : ${snippet}`;
      }
    } catch {
      // keep default detail
    }
    throw new Error(`${fallbackError} (${detail})`);
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new Error(`${fallbackError} (Réponse JSON invalide).`);
  }
}

// ---------------------------------------------------------------------------
// Data mappers (MySQL snake_case <-> TypeScript camelCase)
// ---------------------------------------------------------------------------

export function mapRowToTombe(row: Record<string, unknown>): Tombe {
  const nom = String(row.nom ?? '');
  const prenom = String(row.prenom ?? '');
  const nomConjoint = row.nom_conjoint != null ? String(row.nom_conjoint) : null;
  const langueRefRaw = String(row.langue_reference ?? '');
  const langueReference: 'fr' | 'ar' =
    langueRefRaw === 'ar' || langueRefRaw === 'fr'
      ? langueRefRaw
      : hasArabicScript(nom)
        ? 'ar'
        : 'fr';

  const statutRaw = String(row.statut ?? 'valide');
  const statut: TombeStatut =
    statutRaw === 'valide' || statutRaw === 'en_attente' || statutRaw === 'non_identifiee'
      ? statutRaw
      : 'valide';

  return {
    id: String(row.id ?? ''),
    nom,
    prenom,
    nomConjoint,
    nomFr: row.nom_fr != null ? String(row.nom_fr) : null,
    nomAr: row.nom_ar != null ? String(row.nom_ar) : null,
    prenomFr: row.prenom_fr != null ? String(row.prenom_fr) : null,
    prenomAr: row.prenom_ar != null ? String(row.prenom_ar) : null,
    nomConjointFr: row.nom_conjoint_fr != null ? String(row.nom_conjoint_fr) : null,
    nomConjointAr: row.nom_conjoint_ar != null ? String(row.nom_conjoint_ar) : null,
    notes: row.notes != null ? String(row.notes) : null,
    notesFr: row.notes_fr != null ? String(row.notes_fr) : null,
    notesAr: row.notes_ar != null ? String(row.notes_ar) : null,
    langueReference,
    dateNaissance: row.date_naissance != null ? String(row.date_naissance) : null,
    dateDeces: row.date_deces != null ? String(row.date_deces) : null,
    carre: String(row.carre ?? ''),
    regionCarre: String(row.region_carre ?? ''),
    latitude: Number(row.latitude ?? 0),
    longitude: Number(row.longitude ?? 0),
    gpsAccuracy: row.gps_accuracy != null ? Number(row.gps_accuracy) : null,
    photoUrl: row.photo_url != null ? String(row.photo_url) : null,
    statut,
    cibleTombeId: row.cible_tombe_id != null ? String(row.cible_tombe_id) : null,
    dateAjout: String(row.date_ajout ?? new Date().toISOString()),
  };
}

export function mapTombePatchToPayload(patch: Partial<Tombe> | Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const map: Record<string, string> = {
    nom: 'nom',
    prenom: 'prenom',
    nomConjoint: 'nom_conjoint',
    nom_conjoint: 'nom_conjoint',
    nomFr: 'nom_fr',
    nom_fr: 'nom_fr',
    nomAr: 'nom_ar',
    nom_ar: 'nom_ar',
    prenomFr: 'prenom_fr',
    prenom_fr: 'prenom_fr',
    prenomAr: 'prenom_ar',
    prenom_ar: 'prenom_ar',
    nomConjointFr: 'nom_conjoint_fr',
    nom_conjoint_fr: 'nom_conjoint_fr',
    nomConjointAr: 'nom_conjoint_ar',
    nom_conjoint_ar: 'nom_conjoint_ar',
    notes: 'notes',
    notesFr: 'notes_fr',
    notes_fr: 'notes_fr',
    notesAr: 'notes_ar',
    notes_ar: 'notes_ar',
    langueReference: 'langue_reference',
    langue_reference: 'langue_reference',
    dateNaissance: 'date_naissance',
    date_naissance: 'date_naissance',
    dateDeces: 'date_deces',
    date_deces: 'date_deces',
    carre: 'carre',
    regionCarre: 'region_carre',
    region_carre: 'region_carre',
    latitude: 'latitude',
    longitude: 'longitude',
    gpsAccuracy: 'gps_accuracy',
    gps_accuracy: 'gps_accuracy',
    photoUrl: 'photo_url',
    photo_url: 'photo_url',
    statut: 'statut',
    cibleTombeId: 'cible_tombe_id',
    cible_tombe_id: 'cible_tombe_id',
    cimetiereId: 'cimetiere_id',
    cimetiere_id: 'cimetiere_id',
    wilayaCode: 'wilaya_code',
    wilaya_code: 'wilaya_code',
  };

  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const col = map[k];
    if (col) {
      out[col] = v;
    }
  }
  return out;
}

export function mapRowToLandmark(row: Record<string, unknown>): CemeteryLandmark {
  return {
    id: String(row.id ?? ''),
    kind: (String(row.kind ?? 'water') as LandmarkKind),
    nameFr: String(row.name_fr ?? ''),
    nameAr: String(row.name_ar ?? ''),
    descriptionFr: String(row.description_fr ?? ''),
    descriptionAr: String(row.description_ar ?? ''),
    latitude: Number(row.latitude ?? 0),
    longitude: Number(row.longitude ?? 0),
    nearCarre: String(row.near_carre ?? ''),
    estPraticable: row.est_praticable === undefined || row.est_praticable === null ? true : Boolean(row.est_praticable),
  };
}

export function mapRowToAdminMessage(row: Record<string, unknown>): AdminMessage {
  const motifRaw = String(row.motif ?? 'autre');
  const motif: AdminMessageMotif =
    motifRaw === 'erreur_anomalie' || motifRaw === 'rectification' || motifRaw === 'suppression' || motifRaw === 'autre'
      ? motifRaw
      : 'autre';
  const statutRaw = String(row.statut ?? 'nouveau');
  const statut: AdminMessageStatut = statutRaw === 'traite' ? 'traite' : 'nouveau';
  return {
    id: String(row.id ?? ''),
    motif,
    nomDemandeur: String(row.nom_demandeur ?? ''),
    contact: row.contact != null ? String(row.contact) : null,
    tombeId: row.tombe_id != null ? String(row.tombe_id) : null,
    tombeLabel: row.tombe_label != null ? String(row.tombe_label) : null,
    message: String(row.message ?? ''),
    statut,
    dateCreation: String(row.date_creation ?? new Date().toISOString()),
  };
}

export function mapRowToAdminAccount(row: Record<string, unknown>): AdminAccount {
  const email = String(row.email ?? '').toLowerCase();
  const isOwner = email === PRIMARY_OWNER_EMAIL.toLowerCase();
  return {
    id: String(row.id ?? email),
    email,
    nom: row.nom != null ? String(row.nom) : null,
    role: isOwner ? 'owner' : 'admin',
    source: isOwner ? 'owner' : 'database',
    removable: !isOwner,
    addedBy: row.added_by != null ? String(row.added_by) : null,
    dateAjout: row.date_ajout != null ? String(row.date_ajout) : null,
  };
}

function safeParseTombeJson(raw: unknown, fallbackId: string): Tombe | null {
  if (raw == null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Tombe;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Tombe;
      }
    } catch {
      // Malformed JSON stored in DB — return safe fallback below
    }
    return {
      id: fallbackId,
      nom: 'Fiche corrompue',
      prenom: trimmed.slice(0, 60),
      dateNaissance: null,
      dateDeces: null,
      carre: '—',
      regionCarre: '—',
      latitude: 35.6612,
      longitude: -0.6592,
      photoUrl: null,
      notes: null,
      statut: 'non_identifiee',
      dateAjout: new Date().toISOString(),
    };
  }
  return null;
}

export function mapRowToTrashedTombe(row: Record<string, unknown>): TrashedTombe {
  const rowId = String(row.id ?? '');
  const parsedTombe = safeParseTombeJson(row.tombe, rowId) ?? {
    id: rowId,
    nom: 'Fiche indisponible',
    prenom: '',
    dateNaissance: null,
    dateDeces: null,
    carre: '—',
    regionCarre: '—',
    latitude: 35.6612,
    longitude: -0.6592,
    photoUrl: null,
    notes: null,
    statut: 'non_identifiee',
    dateAjout: new Date().toISOString(),
  };

  const parsedSnapshot =
    row.original_primary_snapshot == null
      ? null
      : typeof row.original_primary_snapshot === 'object' && !Array.isArray(row.original_primary_snapshot)
        ? (row.original_primary_snapshot as Tombe)
        : typeof row.original_primary_snapshot === 'string'
          ? (() => {
              try {
                const p = JSON.parse(row.original_primary_snapshot as string);
                return p && typeof p === 'object' && !Array.isArray(p) ? (p as Tombe) : null;
              } catch {
                return null;
              }
            })()
          : null;

  const reasonRaw = String(row.reason ?? 'suppression');
  const reason: TrashReason =
    reasonRaw === 'suppression' || reasonRaw === 'fusion' || reasonRaw === 'refus_proposition' || reasonRaw === 'loi_18_07'
      ? reasonRaw
      : 'suppression';

  return {
    id: rowId,
    tombe: parsedTombe,
    deletedAt: String(row.deleted_at ?? new Date().toISOString()),
    expiresAt: String(row.expires_at ?? new Date(Date.now() + 30 * 86400_000).toISOString()),
    deletedBy: String(row.deleted_by ?? ''),
    reason,
    mergedIntoId: row.merged_into_id != null ? String(row.merged_into_id) : null,
    originalPrimarySnapshot: parsedSnapshot,
  };
}

export function mapRowToAuditEntry(row: Record<string, unknown>): AdminAuditEntry {
  return {
    id: String(row.id ?? ''),
    action: String(row.action ?? 'modification') as AdminAuditAction,
    summary: String(row.summary ?? ''),
    adminEmail: String(row.admin_email ?? ''),
    targetId: row.target_id != null ? String(row.target_id) : null,
    targetLabel: row.target_label != null ? String(row.target_label) : null,
    isLoi1807: Boolean(row.is_loi_18_07),
    createdAt: String(row.timestamp ?? row.created_at ?? new Date().toISOString()),
  };
}

// ---------------------------------------------------------------------------
// Image upload helper (dataURL or File -> /uploads/<uuid>.<ext>)
// ---------------------------------------------------------------------------

function dataUrlToFile(dataUrl: string, filename = 'photo.jpg'): File | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const binStr = atob(match[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new File([bytes], filename.replace(/\.[^.]+$/, '') + '.' + ext, { type: mime });
}

export async function uploadImageToPhp(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('image', file);
  const res = await fetch(phpActionUrl('upload'), {
    method: 'POST',
    body: fd,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Échec de l'envoi de la photo."));
  }
  const data = await parseJsonResponse<{ url?: string }>(res, "Réponse d'upload invalide.");
  if (!data.url) {
    throw new Error("Réponse d'upload invalide.");
  }
  return data.url;
}

export async function maybeUploadPhotoUrl(photoUrl: string | null | undefined): Promise<string | null> {
  if (!photoUrl) return null;
  if (photoUrl.startsWith('data:image/')) {
    const file = dataUrlToFile(photoUrl);
    if (!file) return null;
    try {
      return await uploadImageToPhp(file);
    } catch {
      // Avoid MySQL TEXT column overflow (65 535 bytes) if /uploads/ is unavailable
      if (photoUrl.length <= 60_000) {
        return photoUrl;
      }
      return null;
    }
  }
  return photoUrl;
}

// ---------------------------------------------------------------------------
// Public read helpers
// ---------------------------------------------------------------------------

export async function fetchWilayas(): Promise<Array<{ code: string; nom_fr: string; nom_ar: string }>> {
  try {
    const res = await fetch(phpTableUrl('wilayas', { limit: 100, order: 'code.asc' }));
    if (!res.ok) return [];
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('json')) return [];
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => ({
      code: String(r.code ?? ''),
      nom_fr: String(r.nom_fr ?? ''),
      nom_ar: String(r.nom_ar ?? ''),
    }));
  } catch {
    return [];
  }
}

export async function fetchCemeteries(): Promise<CemeteryVisibilityItem[]> {
  let dbRows: Array<Record<string, unknown>> = [];
  try {
    const res = await fetch(phpTableUrl('cimetieres', { limit: 200 }));
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && contentType.includes('json')) {
      const json = await res.json();
      if (Array.isArray(json)) dbRows = json;
    }
  } catch {
    // Fallback to static Oran catalog if API temporarily unreachable
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const r of dbRows) {
    if (r.id) byId.set(String(r.id), r);
  }

  const merged: CemeteryVisibilityItem[] = ORAN_MUSLIM_CEMETERIES.map((cfg) => {
    const db = byId.get(cfg.id);
    if (db) byId.delete(cfg.id);
    const actif = db ? db.actif !== false && db.actif !== 0 && db.actif !== '0' : true;
    return {
      id: cfg.id,
      nom_fr: db?.nom_fr ? String(db.nom_fr) : cfg.nomFr,
      nom_ar: db?.nom_ar ? String(db.nom_ar) : cfg.nomAr,
      commune_fr: db?.commune_fr ? String(db.commune_fr) : cfg.communeFr,
      commune_ar: db?.commune_ar ? String(db.commune_ar) : cfg.communeAr,
      wilaya_code: db?.wilaya_code ? String(db.wilaya_code) : cfg.wilayaCode,
      latitude: db?.latitude != null ? Number(db.latitude) : cfg.center[0],
      longitude: db?.longitude != null ? Number(db.longitude) : cfg.center[1],
      zoom_defaut: db?.zoom_defaut != null ? Number(db.zoom_defaut) : cfg.defaultZoom,
      description_fr: cfg.descriptionFr,
      description_ar: cfg.descriptionAr,
      zonesCount: cfg.zones.length,
      statut: actif ? 'actif' : 'cache',
      visible: actif,
    };
  });

  // Also include any custom cemeteries created directly in MySQL
  for (const db of byId.values()) {
    const actif = db.actif !== false && db.actif !== 0 && db.actif !== '0';
    merged.push({
      id: String(db.id),
      nom_fr: String(db.nom_fr ?? ''),
      nom_ar: String(db.nom_ar ?? ''),
      commune_fr: String(db.commune_fr ?? ''),
      commune_ar: String(db.commune_ar ?? ''),
      wilaya_code: String(db.wilaya_code ?? '31'),
      latitude: Number(db.latitude ?? 35.69),
      longitude: Number(db.longitude ?? -0.64),
      zoom_defaut: Number(db.zoom_defaut ?? 16),
      description_fr: '',
      description_ar: '',
      zonesCount: 0,
      statut: actif ? 'actif' : 'cache',
      visible: actif,
    });
  }

  return merged;
}

export async function fetchLandmarksAndAlleys(): Promise<{
  landmarks: CemeteryLandmark[];
  alleys: CemeteryAlley[];
  landmarksCount?: number;
}> {
  const res = await fetch(phpTableUrl('landmarks', { limit: 500 }));
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok || !contentType.includes('json')) {
    return { landmarks: CEMETERY_LANDMARKS, alleys: CEMETERY_ALLEYS };
  }
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(rows) || rows.length === 0) {
    return { landmarks: CEMETERY_LANDMARKS, alleys: CEMETERY_ALLEYS };
  }

  const landmarks: CemeteryLandmark[] = [];
  const alleyOverrides = new Map<string, boolean>();
  for (const row of rows) {
    if (String(row.kind ?? '') === 'alley') {
      alleyOverrides.set(
        String(row.id),
        row.est_praticable === undefined || row.est_praticable === null ? true : Boolean(row.est_praticable),
      );
    } else {
      landmarks.push(mapRowToLandmark(row));
    }
  }

  const alleys: CemeteryAlley[] = CEMETERY_ALLEYS.map((a) => ({
    ...a,
    estPraticable: alleyOverrides.has(a.id) ? alleyOverrides.get(a.id)! : a.estPraticable,
  }));

  return {
    landmarks: landmarks.length > 0 ? landmarks : CEMETERY_LANDMARKS,
    alleys,
    landmarksCount: landmarks.length,
  };
}

export async function fetchPublicTombes(filters: {
  id?: string;
  nom?: string;
  prenom?: string;
  carre?: string;
  region?: string;
  annee?: string;
  statut?: string;
  cimetiereId?: string;
} = {}): Promise<Tombe[]> {
  const params: Record<string, string | number> = {
    limit: 1000,
    order: 'date_ajout.desc',
  };
  if (filters.id) params.id = filters.id;
  if (filters.statut) params.statut = filters.statut;
  if (filters.cimetiereId) params.cimetiere_id = filters.cimetiereId;

  const res = await fetch(phpTableUrl('tombes', params));
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible de charger les fiches.'));
  }
  const rows = await parseJsonResponse<Array<Record<string, unknown>>>(
    res,
    'Impossible de charger les fiches.',
  );
  if (!Array.isArray(rows)) return [];
  let items = rows.map(mapRowToTombe);

  if (filters.id) {
    return items.filter((t) => t.id === filters.id);
  }

  const hasCriteria =
    Boolean(filters.nom?.trim()) ||
    Boolean(filters.prenom?.trim()) ||
    Boolean(filters.carre?.trim()) ||
    Boolean(filters.region?.trim()) ||
    Boolean(filters.annee?.trim());

  if (!hasCriteria) {
    return items;
  }

  items = items.filter((item) => {
    const match = evaluateTombeSearchMatch(item, {
      nom: filters.nom ?? '',
      prenom: filters.prenom,
      carre: filters.carre,
      region: filters.region,
      annee: filters.annee,
    });
    return match.matched;
  });

  return items;
}

export async function createPublicTombe(
  payload: Record<string, unknown>,
  asAdmin = false,
): Promise<{
  item: Tombe;
  mode: string;
}> {
  const photoUrl = await maybeUploadPhotoUrl(
    typeof payload.photoUrl === 'string'
      ? payload.photoUrl
      : typeof payload.photo_url === 'string'
        ? payload.photo_url
        : null,
  );

  const mapped = mapTombePatchToPayload({
    ...payload,
    photo_url: photoUrl,
  });

  // Ensure required fallbacks for MySQL NOT NULL columns
  if (!mapped.nom && mapped.nom_fr) mapped.nom = mapped.nom_fr;
  if (!mapped.nom && mapped.nom_ar) mapped.nom = mapped.nom_ar;
  if (!mapped.nom) mapped.nom = 'Non identifiée';
  if (!mapped.prenom && mapped.prenom_fr) mapped.prenom = mapped.prenom_fr;
  if (!mapped.prenom && mapped.prenom_ar) mapped.prenom = mapped.prenom_ar;
  if (!mapped.prenom) mapped.prenom = '—';
  if (!mapped.carre) mapped.carre = 'Carré non précisé';
  if (!mapped.region_carre) mapped.region_carre = 'Oran';
  if (!mapped.cimetiere_id) mapped.cimetiere_id = 'ain-el-beida';
  if (!mapped.wilaya_code) mapped.wilaya_code = '31';
  if (!asAdmin) {
    mapped.statut = 'en_attente';
  } else if (!mapped.statut) {
    mapped.statut = 'valide';
  }

  const doFetch = asAdmin ? authFetch : fetch;
  const res = await doFetch(phpTableUrl('tombes'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mapped),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Impossible d'enregistrer la fiche."));
  }
  const created = mapRowToTombe(
    await parseJsonResponse<Record<string, unknown>>(res, "Impossible d'enregistrer la fiche."),
  );
  const isUpdate = Boolean(mapped.cible_tombe_id);
  const mode = asAdmin
    ? isUpdate
      ? 'immediate_identified'
      : 'immediate_published'
    : isUpdate
      ? 'pending_update_review'
      : 'pending_new_validation';
  return { item: created, mode };
}

export async function submitSignalement(payload: {
  tombeId?: string | null;
  tombeLabel?: string | null;
  motif: string;
  commentaire?: string | null;
}): Promise<void> {
  const res = await fetch(phpTableUrl('signalements'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tombe_id: payload.tombeId ?? null,
      tombe_label: payload.tombeLabel ?? null,
      motif: payload.motif,
      commentaire: payload.commentaire ?? null,
      statut: 'nouveau',
    }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible d’envoyer le signalement.'));
  }
}

export async function submitAdminMessage(payload: {
  motif: string;
  nomDemandeur: string;
  contact?: string | null;
  tombeId?: string | null;
  tombeLabel?: string | null;
  message: string;
}): Promise<AdminMessage> {
  const res = await fetch(phpTableUrl('admin_messages'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      motif: payload.motif,
      nom_demandeur: payload.nomDemandeur,
      contact: payload.contact ?? null,
      tombe_id: payload.tombeId ?? null,
      tombe_label: payload.tombeLabel ?? null,
      message: payload.message,
      statut: 'nouveau',
    }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible d’envoyer votre message.'));
  }
  return mapRowToAdminMessage(
    await parseJsonResponse<Record<string, unknown>>(res, 'Impossible d’envoyer votre message.'),
  );
}

export async function fetchDiagnostic(): Promise<SystemDiagnosticResult> {
  const res = await fetch(phpActionUrl('diagnostic'));
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Diagnostic API PHP indisponible.'));
  }
  return parseJsonResponse<SystemDiagnosticResult>(res, 'Diagnostic API PHP indisponible.');
}

// ---------------------------------------------------------------------------
// Admin helpers (Firebase Bearer verified server-side by public/api/index.php)
// ---------------------------------------------------------------------------

export async function logAdminAudit(entry: {
  action: AdminAuditAction;
  summary: string;
  adminEmail: string;
  targetId?: string | null;
  targetLabel?: string | null;
  isLoi1807?: boolean;
}): Promise<void> {
  try {
    await authFetch(phpTableUrl('admin_audit_logs'), {
      method: 'POST',
      body: JSON.stringify({
        action: entry.action,
        summary: entry.summary,
        admin_email: entry.adminEmail,
        target_id: entry.targetId ?? null,
        target_label: entry.targetLabel ?? null,
        is_loi_18_07: Boolean(entry.isLoi1807),
      }),
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function adminFetchTombes(): Promise<Tombe[]> {
  const res = await authFetch(phpTableUrl('tombes', { limit: 1000, order: 'date_ajout.desc' }));
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Erreur de chargement des tombes.'));
  }
  const rows = await parseJsonResponse<Array<Record<string, unknown>>>(
    res,
    'Erreur de chargement des tombes.',
  );
  return Array.isArray(rows) ? rows.map(mapRowToTombe) : [];
}

export async function adminPatchTombe(
  id: string,
  patch: Partial<Tombe> | Record<string, unknown>,
): Promise<Tombe> {
  const mapped = mapTombePatchToPayload(patch);
  if (typeof mapped.photo_url === 'string' && mapped.photo_url.startsWith('data:image/')) {
    mapped.photo_url = await maybeUploadPhotoUrl(mapped.photo_url);
  }
  const res = await authFetch(phpTableUrl('tombes', { id }), {
    method: 'PATCH',
    body: JSON.stringify(mapped),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Impossible de modifier la fiche.'));
  }
  return mapRowToTombe(
    await parseJsonResponse<Record<string, unknown>>(res, 'Impossible de modifier la fiche.'),
  );
}

export async function adminApproveTombeUpdate(proposalId: string): Promise<Tombe> {
  const all = await adminFetchTombes();
  const proposal = all.find((t) => t.id === proposalId);
  if (!proposal) throw new Error('Proposition introuvable.');
  if (!proposal.cibleTombeId) {
    return adminPatchTombe(proposalId, { statut: 'valide' });
  }
  const target = all.find((t) => t.id === proposal.cibleTombeId);
  if (!target) {
    return adminPatchTombe(proposalId, { statut: 'valide', cibleTombeId: null });
  }

  const mergedPatch: Partial<Tombe> = {
    nom: proposal.nom && proposal.nom !== 'Non identifiée' ? proposal.nom : target.nom,
    prenom: proposal.prenom && proposal.prenom !== '—' ? proposal.prenom : target.prenom,
    nomFr: proposal.nomFr || target.nomFr,
    nomAr: proposal.nomAr || target.nomAr,
    prenomFr: proposal.prenomFr || target.prenomFr,
    prenomAr: proposal.prenomAr || target.prenomAr,
    nomConjoint: proposal.nomConjoint || target.nomConjoint,
    nomConjointFr: proposal.nomConjointFr || target.nomConjointFr,
    nomConjointAr: proposal.nomConjointAr || target.nomConjointAr,
    dateNaissance: proposal.dateNaissance || target.dateNaissance,
    dateDeces: proposal.dateDeces || target.dateDeces,
    notes: proposal.notes || target.notes,
    notesFr: proposal.notesFr || target.notesFr,
    notesAr: proposal.notesAr || target.notesAr,
    photoUrl: proposal.photoUrl || target.photoUrl,
    latitude: proposal.latitude || target.latitude,
    longitude: proposal.longitude || target.longitude,
    statut: 'valide',
  };

  const updated = await adminPatchTombe(target.id, mergedPatch);
  await authFetch(phpTableUrl('tombes', { id: proposal.id }), { method: 'DELETE' });
  return updated;
}

export async function adminSoftDeleteTombe(
  tombe: Tombe,
  deletedBy: string,
  reason: TrashReason = 'suppression',
  mergedIntoId: string | null = null,
  originalPrimarySnapshot: Tombe | null = null,
): Promise<void> {
  const expiresAt = new Date(Date.now() + 30 * 86400_000).toISOString();
  const trashRes = await authFetch(phpTableUrl('trashed_tombes'), {
    method: 'POST',
    body: JSON.stringify({
      tombe,
      deleted_by: deletedBy,
      reason,
      merged_into_id: mergedIntoId,
      original_primary_snapshot: originalPrimarySnapshot,
      expires_at: expiresAt,
    }),
  });
  if (!trashRes.ok) {
    throw new Error(await parseErrorMessage(trashRes, "Impossible d'archiver la fiche dans la corbeille."));
  }
  const delRes = await authFetch(phpTableUrl('tombes', { id: tombe.id }), { method: 'DELETE' });
  if (!delRes.ok) {
    throw new Error(await parseErrorMessage(delRes, 'Impossible de supprimer la fiche.'));
  }
}

export async function adminRestoreTrashedTombe(entry: TrashedTombe): Promise<Tombe> {
  const t = entry.tombe;
  if (t.nom === 'Fiche corrompue' || t.nom === 'Fiche indisponible') {
    throw new Error('Cette entrée corrompue ne peut pas être restaurée — supprimez-la définitivement.');
  }
  const payload = mapTombePatchToPayload(t);
  payload.id = t.id;
  const createRes = await authFetch(phpTableUrl('tombes'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!createRes.ok) {
    throw new Error(await parseErrorMessage(createRes, 'Impossible de restaurer la fiche.'));
  }
  const restored = mapRowToTombe(
    await parseJsonResponse<Record<string, unknown>>(createRes, 'Impossible de restaurer la fiche.'),
  );

  if (entry.mergedIntoId && entry.originalPrimarySnapshot) {
    try {
      await adminPatchTombe(entry.mergedIntoId, entry.originalPrimarySnapshot);
    } catch {
      // Primary record may have been deleted; keep restored record
    }
  }

  await authFetch(phpTableUrl('trashed_tombes', { id: entry.id }), { method: 'DELETE' });
  return restored;
}

export function detectPotentialDuplicates(tombes: Tombe[]): DuplicateGroup[] {
  const active = tombes.filter((t) => t.statut !== 'non_identifiee' && !t.cibleTombeId);
  const groups: DuplicateGroup[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (seenPairs.has(key)) continue;

      const dist = Math.round(haversineMeters(a.latitude, a.longitude, b.latitude, b.longitude));
      const sameNom =
        normalizeLatin(a.nomFr || a.nom) !== '' &&
        normalizeLatin(a.nomFr || a.nom) === normalizeLatin(b.nomFr || b.nom);
      const samePrenom =
        normalizeLatin(a.prenomFr || a.prenom) !== '' &&
        normalizeLatin(a.prenomFr || a.prenom) === normalizeLatin(b.prenomFr || b.prenom);
      const yearA = extractYear(a.dateDeces);
      const yearB = extractYear(b.dateDeces);
      const sameYear = Boolean(yearA && yearB && yearA === yearB);

      let reason: string | null = null;
      if (sameNom && samePrenom && dist <= 60) {
        reason = 'Même nom, prénom et proximité GPS (< 60 m)';
      } else if (sameNom && samePrenom && sameYear) {
        reason = `Même nom, prénom et année de décès (${yearA})`;
      } else if (sameNom && dist <= 12) {
        reason = 'Même nom de famille à moins de 12 m';
      }

      if (reason) {
        seenPairs.add(key);
        const primary = a.statut === 'valide' && b.statut !== 'valide' ? a : b.statut === 'valide' && a.statut !== 'valide' ? b : a;
        const duplicate = primary.id === a.id ? b : a;
        groups.push({ primary, duplicate, reason, distanceMeters: dist });
      }
    }
  }
  return groups;
}

export async function adminMergeTombes(
  primary: Tombe,
  duplicate: Tombe,
  adminEmail: string,
): Promise<Tombe> {
  const snapshot: Tombe = { ...primary };
  const mergedPatch: Partial<Tombe> = {
    nomFr: primary.nomFr || duplicate.nomFr,
    nomAr: primary.nomAr || duplicate.nomAr,
    prenomFr: primary.prenomFr || duplicate.prenomFr,
    prenomAr: primary.prenomAr || duplicate.prenomAr,
    nomConjoint: primary.nomConjoint || duplicate.nomConjoint,
    nomConjointFr: primary.nomConjointFr || duplicate.nomConjointFr,
    nomConjointAr: primary.nomConjointAr || duplicate.nomConjointAr,
    dateNaissance: primary.dateNaissance || duplicate.dateNaissance,
    dateDeces: primary.dateDeces || duplicate.dateDeces,
    notes: [primary.notes, duplicate.notes].filter(Boolean).join(' · ') || null,
    photoUrl: primary.photoUrl || duplicate.photoUrl,
    statut: 'valide',
  };

  const updated = await adminPatchTombe(primary.id, mergedPatch);
  await adminSoftDeleteTombe(duplicate, adminEmail, 'fusion', primary.id, snapshot);
  return updated;
}

export async function adminUpsertLandmark(lm: CemeteryLandmark): Promise<CemeteryLandmark> {
  const payload = {
    id: lm.id,
    kind: lm.kind,
    name_fr: lm.nameFr,
    name_ar: lm.nameAr,
    description_fr: lm.descriptionFr,
    description_ar: lm.descriptionAr,
    latitude: lm.latitude,
    longitude: lm.longitude,
    near_carre: lm.nearCarre,
    est_praticable: lm.estPraticable !== false,
  };

  // Try PATCH first; if 404, POST
  const patchRes = await authFetch(phpTableUrl('landmarks', { id: lm.id }), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (patchRes.ok) {
    return mapRowToLandmark(
      await parseJsonResponse<Record<string, unknown>>(patchRes, "Impossible d'enregistrer le repère."),
    );
  }
  const postRes = await authFetch(phpTableUrl('landmarks'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!postRes.ok) {
    throw new Error(await parseErrorMessage(postRes, "Impossible d'enregistrer le repère."));
  }
  return mapRowToLandmark(
    await parseJsonResponse<Record<string, unknown>>(postRes, "Impossible d'enregistrer le repère."),
  );
}

export async function adminToggleAlleyStatus(alley: CemeteryAlley, estPraticable: boolean): Promise<void> {
  const payload = {
    id: alley.id,
    kind: 'alley',
    name_fr: alley.nameFr,
    name_ar: alley.nameAr,
    description_fr: '',
    description_ar: '',
    latitude: alley.coordinates[0]?.[0] ?? 35.6612,
    longitude: alley.coordinates[0]?.[1] ?? -0.6592,
    near_carre: '',
    est_praticable: estPraticable,
    coordinates_json: alley.coordinates,
  };

  const patchRes = await authFetch(phpTableUrl('landmarks', { id: alley.id }), {
    method: 'PATCH',
    body: JSON.stringify({ est_praticable: estPraticable }),
  });
  if (!patchRes.ok) {
    const postRes = await authFetch(phpTableUrl('landmarks'), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!postRes.ok) {
      throw new Error(await parseErrorMessage(postRes, "Impossible de modifier l'état de l'allée."));
    }
  }
}

export async function adminResetLandmarksToDefault(): Promise<void> {
  const res = await authFetch(phpTableUrl('landmarks', { limit: 500 }));
  if (res.ok && (res.headers.get('content-type') || '').toLowerCase().includes('json')) {
    const existing = (await res.json()) as Array<Record<string, unknown>>;
    if (Array.isArray(existing)) {
      for (const row of existing) {
        if (row.id) {
          await authFetch(phpTableUrl('landmarks', { id: String(row.id) }), { method: 'DELETE' });
        }
      }
    }
  }
  for (const lm of CEMETERY_LANDMARKS) {
    await adminUpsertLandmark(lm);
  }
}
