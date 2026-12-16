export type TombeStatut = 'valide' | 'en_attente' | 'non_identifiee';

export interface Tombe {
  id: string;
  nom: string;
  prenom: string;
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
  nomConjoint?: string | null;
  matchedViaSpouse?: boolean;
  dateAjout: string;
}

export type ContributionResultMode =
  | 'pending_new_validation'
  | 'pending_identify_validation'
  | 'pending_unnamed_validation'
  | 'pending_update_review'
  | 'immediate_published'
  | 'immediate_identified'
  | 'immediate_unnamed';

export type StorageSyncMode = 'supabase' | 'local_backup';

export interface StorageSyncStatus {
  mode: StorageSyncMode;
  supabaseConfigured: boolean;
  supabaseReachable: boolean;
  lastBackupAt: string | null;
  lastSupabaseSyncAt: string | null;
  pendingLocalSyncCount: number;
  totalLocalRecords: number;
}

export interface KeepAliveBotStatus {
  enabled: boolean;
  intervalHours: number;
  running: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastTrigger: 'auto_24h' | 'startup' | 'admin_manual' | 'cron_webhook' | null;
  lastStatus: 'ok' | 'local_only' | 'error' | 'idle';
  lastMessage: string;
  totalRuns: number;
  recordsChecked: number;
  recordsSynced: number;
  heartbeatWritten: boolean;
}

export interface DuplicateGroup {
  primary: Tombe;
  duplicate: Tombe;
  reason: string;
  distanceMeters: number;
}

export interface AdminProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
}

export interface GpsPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  heading?: number | null;
  speed?: number | null;
}

export interface ConfirmationNotice {
  id: number;
  kind: 'success' | 'pending';
  title: string;
  message: string;
}

export interface CrescentSlot {
  id: string;
  carre: string;
  lat: number;
  lng: number;
  row: number;
  col: number;
}

export interface MatchingZone {
  carre: string;
  count: number;
  regions: string[];
}

export interface SearchTombesParams {
  nom: string;
  prenom?: string;
  carre?: string;
  region?: string;
  annee?: string;
}

export type AdminMessageMotif =
  | 'erreur_anomalie'
  | 'rectification'
  | 'suppression'
  | 'autre';

export type AdminMessageStatut = 'nouveau' | 'traite';

export interface AdminMessage {
  id: string;
  motif: AdminMessageMotif;
  nomDemandeur: string;
  contact: string | null;
  tombeId: string | null;
  tombeLabel: string | null;
  message: string;
  statut: AdminMessageStatut;
  dateCreation: string;
}

export interface AdminAccount {
  id: string;
  email: string;
  nom: string | null;
  role: 'owner' | 'admin';
  source: 'owner' | 'env' | 'database';
  removable: boolean;
  addedBy: string | null;
  dateAjout: string | null;
}

export type TrashReason = 'suppression' | 'fusion' | 'refus_proposition' | 'loi_18_07';

export interface TrashedTombe {
  id: string;
  tombe: Tombe;
  deletedAt: string;
  expiresAt: string;
  deletedBy: string;
  reason: TrashReason;
  mergedIntoId?: string | null;
  originalPrimarySnapshot?: Tombe | null;
}

export type AdminAuditAction =
  | 'validation'
  | 'modification'
  | 'approbation_maj'
  | 'suppression'
  | 'suppression_definitive'
  | 'restauration'
  | 'fusion'
  | 'loi_18_07_traite'
  | 'admin_ajoute'
  | 'admin_revoque'
  | 'sync_supabase'
  | 'bot_keepalive'
  | 'reperes_modifies'
  | 'cimetieres_modifies'
  | 'export_csv';

export interface AdminAuditEntry {
  id: string;
  action: AdminAuditAction;
  summary: string;
  adminEmail: string;
  targetId: string | null;
  targetLabel: string | null;
  isLoi1807: boolean;
  createdAt: string;
}

export interface CemeteryVisibilityItem {
  id: string;
  nom_fr: string;
  nom_ar: string;
  commune_fr: string;
  commune_ar: string;
  wilaya_code: string;
  latitude: number;
  longitude: number;
  zoom_defaut: number;
  description_fr: string;
  description_ar: string;
  zonesCount: number;
  statut: 'actif' | 'cache';
  visible: boolean;
}

export type LandmarkKind =
  | 'gate'
  | 'mosque'
  | 'water'
  | 'parking'
  | 'pedestrian_access'
  | 'alley';

export interface CemeteryLandmark {
  id: string;
  kind: LandmarkKind;
  nameFr: string;
  nameAr: string;
  descriptionFr: string;
  descriptionAr: string;
  latitude: number;
  longitude: number;
  nearCarre: string;
  estPraticable?: boolean;
}

export interface CemeteryAlley {
  id: string;
  nameFr: string;
  nameAr: string;
  coordinates: [number, number][];
  estPraticable?: boolean;
}

export interface SystemDiagnosticStep {
  name: string;
  passed: boolean;
  detail: string;
  latencyMs?: number;
}

export interface SystemDiagnosticResult {
  success: boolean;
  steps: SystemDiagnosticStep[];
  timestamp: string;
}

