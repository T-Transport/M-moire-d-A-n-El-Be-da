import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bot,
  CheckCircle2,
  Clock,
  Cloud,
  DatabaseBackup,
  Download,
  Eye,
  EyeOff,
  FileText,
  GitMerge,
  HelpCircle,
  History,
  Landmark,
  Lock,
  LogOut,
  MessageSquareWarning,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
  MapPin,
  Activity,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import {
  adminApproveTombeUpdate,
  adminFetchTombes,
  adminMergeTombes,
  adminPatchTombe,
  adminRestoreTrashedTombe,
  adminSoftDeleteTombe,
  detectPotentialDuplicates,
  fetchCemeteries,
  fetchDiagnostic,
  logAdminAudit,
  mapRowToAdminAccount,
  mapRowToAdminMessage,
  mapRowToAuditEntry,
  mapRowToTrashedTombe,
  phpActionUrl,
  phpTableUrl,
  PRIMARY_OWNER_EMAIL,
} from '../lib/phpApi.ts';
import { SystemDiagnosticModal } from './SystemDiagnosticModal.tsx';
import type {
  AdminAccount,
  AdminAuditEntry,
  AdminMessage,
  AdminMessageMotif,
  CemeteryVisibilityItem,
  DuplicateGroup,
  KeepAliveBotStatus,
  StorageSyncStatus,
  Tombe,
  TombeStatut,
  TrashedTombe,
} from '../types.ts';
import { CARRE_OPTIONS } from '../data/cemeteryZones.ts';
import { formatFrenchDate } from '../lib/geo.ts';
import { getBilingualDisplayParts } from '../lib/phonetic.ts';
import { AdminLandmarksEditor } from './AdminLandmarksEditor.tsx';
import { AdminCemeteryMap } from './AdminCemeteryMap.tsx';
import {
  BilingualIdentityFields,
  buildBilingualPayload,
  createEmptyBilingualValues,
  tombeToBilingualValues,
  type BilingualIdentityValues,
} from './BilingualIdentityFields.tsx';

interface AdminDashboardProps {
  onDataMutated: () => void;
}

type AdminTab = 'pending' | 'all' | 'duplicates' | 'messages' | 'cemeteries' | 'landmarks' | 'map' | 'history' | 'admins';

const MOTIF_LABELS: Record<AdminMessageMotif, { label: string; colorClass: string }> = {
  suppression: {
    label: 'Demande de suppression (Loi 18-07)',
    colorClass: 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626]/30',
  },
  erreur_anomalie: {
    label: 'Erreur / Anomalie',
    colorClass: 'bg-[#FEF3C7]/70 text-[#92400E] border-[#D97706]/30',
  },
  rectification: {
    label: 'Demande de rectification',
    colorClass: 'bg-[#14532D]/10 text-[#14532D] border-[#14532D]/25',
  },
  autre: {
    label: 'Autre message',
    colorClass: 'bg-[#F4F3EE] text-[#3F3F46] border-[#D4D0C5]',
  },
};

export function AdminDashboard({ onDataMutated }: AdminDashboardProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [adminStatus, setAdminStatus] = useState<'idle' | 'checking' | 'authorized' | 'forbidden'>(
    'idle',
  );
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tombes, setTombes] = useState<Tombe[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [cemeteries, setCemeteries] = useState<CemeteryVisibilityItem[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [trashedTombes, setTrashedTombes] = useState<TrashedTombe[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [syncStatus, setSyncStatus] = useState<StorageSyncStatus | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);
  const [testingSync, setTestingSync] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    details?: string;
  } | null>(null);
  const [botStatus, setBotStatus] = useState<KeepAliveBotStatus | null>(null);
  const [runningBot, setRunningBot] = useState(false);
  const [historySubTab, setHistorySubTab] = useState<'trash' | 'audit'>('trash');
  const [auditFilterLoi1807, setAuditFilterLoi1807] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminNom, setNewAdminNom] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [diagnosticModalOpen, setDiagnosticModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('pending');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [selectedDuplicateKeys, setSelectedDuplicateKeys] = useState<Set<string>>(new Set());

  const handleToggleSelectAllDuplicates = () => {
    if (selectedDuplicateKeys.size === duplicates.length) {
      setSelectedDuplicateKeys(new Set());
    } else {
      const allKeys = new Set(duplicates.map((g) => `${g.primary.id}-${g.duplicate.id}`));
      setSelectedDuplicateKeys(allKeys);
    }
  };

  const handleToggleSelectDuplicate = (key: string) => {
    const next = new Set(selectedDuplicateKeys);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    setSelectedDuplicateKeys(next);
  };

  const handleBulkMergeDuplicates = async () => {
    if (selectedDuplicateKeys.size === 0) return;
    setBusyId('bulk-merge');
    setError(null);
    try {
      const pairs = Array.from(selectedDuplicateKeys)
        .map((key) => duplicates.find((g) => `${g.primary.id}-${g.duplicate.id}` === key))
        .filter((g): g is DuplicateGroup => Boolean(g))
        .map((g) => ({ primaryId: g.primary.id, duplicateId: g.duplicate.id }));

      if (pairs.length === 0) {
        setSelectedDuplicateKeys(new Set());
        return;
      }

      let mergedCount = 0;
      const adminEmail = user?.email ?? 'admin';
      for (const pair of pairs) {
        const group = duplicates.find(
          (g) => g.primary.id === pair.primaryId && g.duplicate.id === pair.duplicateId,
        );
        if (!group) continue;
        await adminMergeTombes(group.primary, group.duplicate, adminEmail);
        mergedCount++;
      }
      await logAdminAudit({
        action: 'fusion',
        summary: `Fusion en masse de ${mergedCount} groupe(s) de doublons`,
        adminEmail,
      });

      setSelectedDuplicateKeys(new Set());
      await loadAdminData();
      onDataMutated();
      showTempFeedback(`${mergedCount} groupe(s) de doublons fusionnés et archivés en corbeille.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la fusion en masse.');
    } finally {
      setBusyId(null);
    }
  };

  // Edit modal state
  const [editingTombe, setEditingTombe] = useState<Tombe | null>(null);
  const [editIdentity, setEditIdentity] = useState<BilingualIdentityValues>(() =>
    createEmptyBilingualValues('fr'),
  );
  const [editNaissance, setEditNaissance] = useState('');
  const [editDeces, setEditDeces] = useState('');
  const [editCarre, setEditCarre] = useState('');
  const [editRegion, setEditRegion] = useState('');
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const [editStatut, setEditStatut] = useState<TombeStatut>('valide');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setAdminStatus((prev) => (prev === 'authorized' ? 'authorized' : 'checking'));
    setError(null);
    setForbiddenMessage(null);
    try {
      const meRes = await authFetch(phpActionUrl('me'));
      const meContentType = (meRes.headers.get('content-type') || '').toLowerCase();
      if (!meContentType.includes('json')) {
        setAdminStatus('forbidden');
        setForbiddenMessage(
          `L’API PHP (/api/index.php) n’est pas accessible ou renvoie du HTML (HTTP ${meRes.status}). Vérifiez le déploiement de /httpdocs/api/index.php, .htaccess et /api/diagnostic.php sur Plesk.`,
        );
        setTombes([]);
        setDuplicates([]);
        setMessages([]);
        return;
      }
      const meData = await meRes.json().catch(() => ({}));
      if (meRes.status === 403 || meRes.status === 401) {
        setAdminStatus('forbidden');
        setForbiddenMessage(
          meData.error ||
            'Accès verrouillé : ce compte Google n’est pas autorisé à accéder à l’espace administrateur.',
        );
        setTombes([]);
        setDuplicates([]);
        setMessages([]);
        return;
      }
      if (!meRes.ok) {
        setAdminStatus('forbidden');
        setForbiddenMessage(
          meData.error ||
            `API PHP indisponible ou erreur serveur (HTTP ${meRes.status}). Vérifiez /api/diagnostic.php.`,
        );
        return;
      }

      setAdminStatus('authorized');

      const [tombesList, messagesRes, adminsRes, trashRes, auditRes, cemList] = await Promise.all([
        adminFetchTombes(),
        authFetch(phpTableUrl('admin_messages', { limit: 300, order: 'date_creation.desc' })),
        authFetch(phpTableUrl('admin_accounts', { limit: 100, order: 'date_ajout.desc' })),
        authFetch(phpTableUrl('trashed_tombes', { limit: 300, order: 'deleted_at.desc' })),
        authFetch(phpTableUrl('admin_audit_logs', { limit: 300, order: 'timestamp.desc' })),
        fetchCemeteries(),
      ]);

      setTombes(tombesList);
      setDuplicates(detectPotentialDuplicates(tombesList));
      setSyncStatus({
        mode: 'supabase',
        supabaseConfigured: true,
        supabaseReachable: true,
        lastBackupAt: new Date().toISOString(),
        lastSupabaseSyncAt: new Date().toISOString(),
        pendingLocalSyncCount: 0,
        totalLocalRecords: tombesList.length,
      });

      setCemeteries(cemList);

      if (messagesRes.ok) {
        try {
          const msgRows = (await messagesRes.json()) as Array<Record<string, unknown>>;
          setMessages(Array.isArray(msgRows) ? msgRows.map(mapRowToAdminMessage) : []);
        } catch {
          setMessages([]);
        }
      }
      if (adminsRes.ok) {
        try {
          const admRows = (await adminsRes.json()) as Array<Record<string, unknown>>;
          const dbAdmins = Array.isArray(admRows) ? admRows.map(mapRowToAdminAccount) : [];
          const hasOwner = dbAdmins.some((a) => a.email === PRIMARY_OWNER_EMAIL.toLowerCase());
          setAdminAccounts(
            hasOwner
              ? dbAdmins
              : [
                  {
                    id: 'owner',
                    email: PRIMARY_OWNER_EMAIL,
                    nom: 'Administrateur principal',
                    role: 'owner',
                    source: 'owner',
                    removable: false,
                    addedBy: null,
                    dateAjout: null,
                  },
                  ...dbAdmins,
                ],
          );
        } catch {
          // keep previous admin list
        }
      }
      if (trashRes.ok) {
        try {
          const trashRows = (await trashRes.json()) as Array<Record<string, unknown>>;
          setTrashedTombes(Array.isArray(trashRows) ? trashRows.map(mapRowToTrashedTombe) : []);
        } catch {
          setTrashedTombes([]);
        }
      }
      if (auditRes.ok) {
        try {
          const auditRows = (await auditRes.json()) as Array<Record<string, unknown>>;
          setAuditLogs(Array.isArray(auditRows) ? auditRows.map(mapRowToAuditEntry) : []);
        } catch {
          setAuditLogs([]);
        }
      }
      setBotStatus({
        enabled: false,
        intervalHours: 24,
        running: false,
        lastRunAt: null,
        nextRunAt: null,
        lastTrigger: null,
        lastStatus: 'ok',
        lastMessage: 'Mode PHP 7.4+ / MySQL actif (aucune mise en veille).',
        totalRuns: 0,
        recordsChecked: tombesList.length,
        recordsSynced: tombesList.length,
        heartbeatWritten: false,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur de connexion au serveur.';
      setAdminStatus((prev) => (prev === 'authorized' ? 'authorized' : 'forbidden'));
      setForbiddenMessage(msg);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadAdminData();
    } else {
      setAdminStatus('idle');
      setForbiddenMessage(null);
      setTombes([]);
      setDuplicates([]);
      setMessages([]);
      setCemeteries([]);
      setAdminAccounts([]);
      setTrashedTombes([]);
      setAuditLogs([]);
      setSyncStatus(null);
      setBotStatus(null);
    }
  }, [user, loadAdminData]);

  // Periodic refresh replaced Node SSE stream for Plesk PHP hosting
  useEffect(() => {
    if (adminStatus !== 'authorized') return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadAdminData();
      }
    }, 60_000);
    return () => {
      window.clearInterval(interval);
    };
  }, [adminStatus, loadAdminData]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Connexion Google annulée ou bloquée par le navigateur.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setAdminStatus('idle');
    setForbiddenMessage(null);
    setFeedback(null);
  };

  const handleSwitchGoogleAccount = async () => {
    await logOut();
    setAdminStatus('idle');
    setForbiddenMessage(null);
    await handleSignIn();
  };

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleExportCsv = () => {
    const escapeCell = (val: string | number | null | undefined) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const headers = [
      'ID',
      'Langue référence',
      'Nom',
      'Prénom',
      'Nom du conjoint / épouse',
      'Nom (FR)',
      'Prénom (FR)',
      'Conjoint (FR)',
      'Nom (AR)',
      'Prénom (AR)',
      'Conjoint (AR)',
      'Date de naissance',
      'Date de décès',
      'Carré',
      'Région / Allée',
      'Latitude',
      'Longitude',
      'Statut',
      'Repère visuel',
      'Date ajout',
    ];
    const rows = tombes.map((t) =>
      [
        t.id,
        t.langueReference ?? 'fr',
        t.nom,
        t.prenom,
        t.nomConjoint ?? '',
        t.nomFr ?? '',
        t.prenomFr ?? '',
        t.nomConjointFr ?? '',
        t.nomAr ?? '',
        t.prenomAr ?? '',
        t.nomConjointAr ?? '',
        t.dateNaissance ?? '',
        t.dateDeces ?? '',
        t.carre,
        t.regionCarre,
        t.latitude,
        t.longitude,
        t.statut,
        t.notes ?? '',
        t.dateAjout,
      ]
        .map(escapeCell)
        .join(';'),
    );
    const csv = '\uFEFF' + [headers.map(escapeCell).join(';'), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `registre-ain-el-beida-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showTempFeedback(`Export CSV généré (${tombes.length} fiches).`);
  };

  const handleToggleStatus = async (tombe: Tombe) => {
    const nextStatut = tombe.statut === 'valide' ? 'en_attente' : 'valide';
    setBusyId(tombe.id);
    setError(null);
    try {
      await adminPatchTombe(tombe.id, { statut: nextStatut });
      await logAdminAudit({
        action: 'validation',
        summary:
          nextStatut === 'valide'
            ? `Validation de la fiche ${tombe.nom} ${tombe.prenom}`
            : `Remise en attente de la fiche ${tombe.nom} ${tombe.prenom}`,
        adminEmail: user?.email ?? 'admin',
        targetId: tombe.id,
        targetLabel: `${tombe.nom} ${tombe.prenom}`,
      });
      await loadAdminData();
      onDataMutated();
      showTempFeedback(
        nextStatut === 'valide'
          ? `Fiche de ${tombe.nom} ${tombe.prenom} validée et publiée.`
          : `Fiche remise en attente de validation.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveUpdate = async (proposal: Tombe) => {
    setBusyId(proposal.id);
    setError(null);
    try {
      await adminApproveTombeUpdate(proposal.id);
      await logAdminAudit({
        action: 'approbation_maj',
        summary: `Approbation de la proposition de mise à jour pour ${proposal.nom} ${proposal.prenom}`,
        adminEmail: user?.email ?? 'admin',
        targetId: proposal.cibleTombeId || proposal.id,
        targetLabel: `${proposal.nom} ${proposal.prenom}`,
      });
      await loadAdminData();
      onDataMutated();
      showTempFeedback(
        `Proposition validée : la fiche de ${proposal.nom} ${proposal.prenom} a été publiée.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string, reason?: 'loi_18_07') => {
    setBusyId(id);
    setError(null);
    try {
      const target = tombes.find((t) => t.id === id);
      if (!target) throw new Error('Fiche introuvable.');
      await adminSoftDeleteTombe(target, user?.email ?? 'admin', reason ?? 'suppression');
      await logAdminAudit({
        action: 'suppression',
        summary: `Mise en corbeille de ${target.nom} ${target.prenom}`,
        adminEmail: user?.email ?? 'admin',
        targetId: target.id,
        targetLabel: `${target.nom} ${target.prenom}`,
        isLoi1807: reason === 'loi_18_07',
      });
      setConfirmDeleteId(null);
      await loadAdminData();
      onDataMutated();
      showTempFeedback(
        'Fiche placée dans la corbeille (restaurable pendant 30 jours).',
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreFromTrash = async (trashItem: TrashedTombe) => {
    setBusyId(trashItem.id);
    setError(null);
    try {
      await adminRestoreTrashedTombe(trashItem);
      await logAdminAudit({
        action: 'restauration',
        summary: `Restauration de ${trashItem.tombe.nom} ${trashItem.tombe.prenom}`,
        adminEmail: user?.email ?? 'admin',
        targetId: trashItem.tombe.id,
        targetLabel: `${trashItem.tombe.nom} ${trashItem.tombe.prenom}`,
      });
      await loadAdminData();
      onDataMutated();
      showTempFeedback(
        trashItem.reason === 'fusion'
          ? `Fusion annulée : la fiche de ${trashItem.tombe.nom} ${trashItem.tombe.prenom} a été restaurée.`
          : `Fiche de ${trashItem.tombe.nom} ${trashItem.tombe.prenom} restaurée en un clic.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la restauration.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePurgeTrash = async (trashItem: TrashedTombe) => {
    setBusyId(trashItem.id);
    setError(null);
    try {
      const res = await authFetch(phpTableUrl('trashed_tombes', { id: trashItem.id }), {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Suppression définitive impossible.');
      }
      await loadAdminData();
      showTempFeedback('Fiche supprimée définitivement de la corbeille.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression définitive.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncNow = async () => {
    setSyncingNow(true);
    setError(null);
    try {
      await loadAdminData();
      onDataMutated();
      showTempFeedback('Données MySQL actualisées avec succès.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’actualisation.');
    } finally {
      setSyncingNow(false);
    }
  };

  const handleTestSupabase = async () => {
    setTestingSync(true);
    setTestResult(null);
    const start = performance.now();
    try {
      const diag = await fetchDiagnostic();
      const duration = Math.round(performance.now() - start);
      const summary = diag.steps.map((s) => `${s.passed ? 'OK' : 'KO'} ${s.name}`).join(' · ');
      setTestResult({
        success: diag.success,
        message: diag.success
          ? `Connexion MySQL (PHP PDO) opérationnelle (${duration} ms)`
          : 'Anomalie détectée lors du diagnostic MySQL',
        details: summary,
      });
    } catch (err: unknown) {
      setTestResult({
        success: false,
        message: 'Échec du test de connexion MySQL',
        details: err instanceof Error ? err.message : 'Erreur inconnue',
      });
    } finally {
      setTestingSync(false);
    }
  };

  const handleRunKeepAliveBot = async () => {
    setRunningBot(true);
    setError(null);
    try {
      await fetchDiagnostic();
      await loadAdminData();
      showTempFeedback('Base MySQL vérifiée — aucune mise en veille sur Plesk.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la vérification MySQL.');
    } finally {
      setRunningBot(false);
    }
  };

  const handleMerge = async (group: DuplicateGroup) => {
    const key = `${group.primary.id}-${group.duplicate.id}`;
    setBusyId(key);
    setError(null);
    try {
      await adminMergeTombes(group.primary, group.duplicate, user?.email ?? 'admin');
      await logAdminAudit({
        action: 'fusion',
        summary: `Fusion de ${group.duplicate.nom} ${group.duplicate.prenom} dans ${group.primary.nom} ${group.primary.prenom}`,
        adminEmail: user?.email ?? 'admin',
        targetId: group.primary.id,
        targetLabel: `${group.primary.nom} ${group.primary.prenom}`,
      });
      await loadAdminData();
      onDataMutated();
      showTempFeedback(
        `Doublons fusionnés dans la fiche principale de ${group.primary.nom} ${group.primary.prenom}.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la fusion.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleCemeteryVisibility = async (cem: CemeteryVisibilityItem) => {
    const nextVisible = !cem.visible;
    setBusyId(`cem-${cem.id}`);
    setError(null);
    try {
      const patchRes = await authFetch(phpTableUrl('cimetieres', { id: cem.id }), {
        method: 'PATCH',
        body: JSON.stringify({ actif: nextVisible }),
      });
      if (!patchRes.ok) {
        const postRes = await authFetch(phpTableUrl('cimetieres'), {
          method: 'POST',
          body: JSON.stringify({
            id: cem.id,
            wilaya_code: cem.wilaya_code,
            nom_fr: cem.nom_fr,
            nom_ar: cem.nom_ar,
            commune_fr: cem.commune_fr,
            commune_ar: cem.commune_ar,
            latitude: cem.latitude,
            longitude: cem.longitude,
            zoom_defaut: cem.zoom_defaut,
            actif: nextVisible,
          }),
        });
        if (!postRes.ok) {
          const data = await postRes.json().catch(() => ({}));
          throw new Error(data.error || 'Modification impossible.');
        }
      }
      await logAdminAudit({
        action: 'cimetieres_modifies',
        summary: `${cem.nom_fr} ${nextVisible ? 'affiché' : 'masqué'} au public`,
        adminEmail: user?.email ?? 'admin',
        targetId: cem.id,
        targetLabel: cem.nom_fr,
      });
      setCemeteries((prev) =>
        prev.map((item) =>
          item.id === cem.id
            ? { ...item, visible: nextVisible, statut: nextVisible ? 'actif' : 'cache' }
            : item,
        ),
      );
      onDataMutated();
      showTempFeedback(
        nextVisible
          ? `${cem.nom_fr} est désormais affiché : visible sur la carte, la recherche et les contributions.`
          : `${cem.nom_fr} est désormais masqué au public (carte, recherche et contributions désactivées).`,
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Erreur lors de la mise à jour de la visibilité.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleMessageStatus = async (msg: AdminMessage) => {
    const nextStatut = msg.statut === 'traite' ? 'nouveau' : 'traite';
    setBusyId(msg.id);
    setError(null);
    try {
      const res = await authFetch(phpTableUrl('admin_messages', { id: msg.id }), {
        method: 'PATCH',
        body: JSON.stringify({ statut: nextStatut }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Mise à jour impossible.');
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, statut: nextStatut } : m)),
      );
      showTempFeedback(
        nextStatut === 'traite' ? 'Message marqué comme traité.' : 'Message rouvert.',
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch(phpTableUrl('admin_messages', { id }), {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Suppression impossible.');
      }
      setMessages((prev) => prev.filter((m) => m.id !== id));
      showTempFeedback('Message supprimé définitivement.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddAdminAccount = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const email = newAdminEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      setError('Veuillez saisir une adresse e-mail Google valide.');
      return;
    }
    setAddingAdmin(true);
    try {
      const res = await authFetch(phpTableUrl('admin_accounts'), {
        method: 'POST',
        body: JSON.stringify({
          email,
          nom: newAdminNom.trim() || null,
          added_by: user?.email ?? 'admin',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Ajout impossible.');
      if (!data || typeof data !== 'object' || !('email' in data)) {
        throw new Error("Réponse invalide de l'API PHP lors de l'ajout.");
      }
      setAdminAccounts((prev) => [...prev, mapRowToAdminAccount(data as Record<string, unknown>)]);
      await logAdminAudit({
        action: 'admin_ajoute',
        summary: `Ajout du compte administrateur ${email}`,
        adminEmail: user?.email ?? 'admin',
        targetLabel: email,
      });
      setNewAdminEmail('');
      setNewAdminNom('');
      showTempFeedback(`Compte administrateur ${email} autorisé.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’ajout du compte.');
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleRemoveAdminAccount = async (account: AdminAccount) => {
    setBusyId(account.id);
    setError(null);
    try {
      const res = await authFetch(phpTableUrl('admin_accounts', { id: account.id }), {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Révocation impossible.');
      }
      setAdminAccounts((prev) => prev.filter((a) => a.id !== account.id));
      await logAdminAudit({
        action: 'admin_revoque',
        summary: `Révocation du compte administrateur ${account.email}`,
        adminEmail: user?.email ?? 'admin',
        targetLabel: account.email,
      });
      showTempFeedback(`Accès administrateur retiré pour ${account.email}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la révocation.');
    } finally {
      setBusyId(null);
    }
  };

  const openEditModal = (tombe: Tombe) => {
    setEditingTombe(tombe);
    setEditIdentity(tombeToBilingualValues(tombe, false));
    setEditNaissance(tombe.dateNaissance ?? '');
    setEditDeces(tombe.dateDeces ?? '');
    setEditCarre(tombe.carre);
    setEditRegion(tombe.regionCarre);
    setEditLat(String(tombe.latitude));
    setEditLng(String(tombe.longitude));
    setEditStatut(tombe.statut);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTombe) return;
    const bi = buildBilingualPayload(editIdentity);
    if (editStatut !== 'non_identifiee' && !bi.hasValidIdentity) {
      setError('Veuillez renseigner le nom et le prénom (en français ou en arabe).');
      return;
    }
    setBusyId(editingTombe.id);
    setError(null);
    try {
      await adminPatchTombe(editingTombe.id, {
        nom: editStatut === 'non_identifiee' ? 'NON IDENTIFIÉE' : bi.nom,
        prenom: editStatut === 'non_identifiee' ? 'Tombe sans nom' : bi.prenom,
        nomConjoint: editStatut === 'non_identifiee' ? null : bi.nomConjoint,
        nomFr: editStatut === 'non_identifiee' ? 'NON IDENTIFIÉE' : bi.nomFr,
        nomAr: editStatut === 'non_identifiee' ? null : bi.nomAr,
        prenomFr: editStatut === 'non_identifiee' ? 'Tombe sans nom' : bi.prenomFr,
        prenomAr: editStatut === 'non_identifiee' ? null : bi.prenomAr,
        nomConjointFr: editStatut === 'non_identifiee' ? null : bi.nomConjointFr,
        nomConjointAr: editStatut === 'non_identifiee' ? null : bi.nomConjointAr,
        notesFr: bi.notesFr,
        notesAr: bi.notesAr,
        langueReference: bi.langueReference,
        dateNaissance: editNaissance || null,
        dateDeces: editDeces || null,
        carre: editCarre,
        regionCarre: editRegion,
        latitude: Number(editLat),
        longitude: Number(editLng),
        notes: bi.notes,
        statut: editStatut,
      });
      setEditingTombe(null);
      await loadAdminData();
      onDataMutated();
      showTempFeedback('Modifications enregistrées.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la modification.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = useMemo(
    () => tombes.filter((t) => t.statut === 'en_attente').length,
    [tombes],
  );
  const validatedCount = useMemo(
    () => tombes.filter((t) => t.statut === 'valide').length,
    [tombes],
  );
  const unreadMessagesCount = useMemo(
    () => messages.filter((m) => m.statut === 'nouveau').length,
    [messages],
  );

  const visibleTombes = useMemo(() => {
    const base = activeTab === 'pending' ? tombes.filter((t) => t.statut === 'en_attente') : tombes;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((t) =>
      `${t.nom} ${t.prenom} ${t.nomFr ?? ''} ${t.nomAr ?? ''} ${t.prenomFr ?? ''} ${t.prenomAr ?? ''} ${t.nomConjoint ?? ''} ${t.nomConjointFr ?? ''} ${t.nomConjointAr ?? ''} ${t.carre} ${t.regionCarre}`
        .toLowerCase()
        .includes(q),
    );
  }, [tombes, activeTab, search]);

  if (!authReady || (user && adminStatus === 'checking')) {
    return (
      <main className="max-w-3xl mx-auto w-full px-4 py-12 text-center text-sm text-[#52525B]">
        Vérification des droits administrateur Google…
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-lg mx-auto w-full px-4 py-12 sm:py-20 pb-24">
        <section className="bg-white border border-[#E4E2DC] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="w-11 h-11 rounded-xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#18181B]">
              Espace Administrateur Verrouillé
            </h1>
            <p className="text-sm text-[#52525B] mt-1.5 leading-relaxed">
              Cet espace est strictement réservé à l&apos;administrateur de l&apos;application.
              Connectez-vous avec votre compte Google administrateur autorisé pour modérer les
              contributions, traiter les demandes (Loi 18-07) et gérer le registre d&apos;Aïn El
              Beïda.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B]">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="w-full min-h-[48px] px-5 py-3 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
          >
            {signingIn ? 'Connexion Google en cours…' : 'Se connecter avec mon compte Google'}
          </button>
        </section>
      </main>
    );
  }

  if (adminStatus === 'forbidden') {
    return (
      <main className="max-w-lg mx-auto w-full px-4 py-12 sm:py-20 pb-24">
        <section className="bg-white border border-[#DC2626]/30 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#18181B]">
              Accès Administrateur Verrouillé
            </h1>
            <p className="text-sm text-[#52525B] mt-1.5 leading-relaxed">
              {forbiddenMessage ||
                'Ce compte Google n’est pas autorisé à accéder à l’espace administrateur.'}
            </p>
            {user.email && (
              <p className="text-xs text-[#71717A] mt-2">
                Compte actuellement connecté : <strong className="text-[#18181B]">{user.email}</strong>
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleSwitchGoogleAccount}
              disabled={signingIn}
              className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
            >
              Changer de compte Google
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[46px] px-4 py-2.5 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#27272A] text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Déconnexion</span>
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E2DC] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">
            Modération &amp; Index
          </h1>
          <p className="text-xs text-[#52525B] mt-1">
            Connecté en tant que <span className="font-medium text-[#18181B]">{user.email}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={tombes.length === 0}
            className="min-h-[42px] px-3.5 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] rounded-xl text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exporter CSV</span>
          </button>
          <a
            href="/CAHIER_DES_CHARGES.md"
            download="Cahier_des_Charges_Ain_El_Beida.md"
            className="min-h-[42px] px-3.5 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] rounded-xl text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cahier des charges</span>
          </a>
          <button
            type="button"
            onClick={loadAdminData}
            disabled={loading}
            className="min-h-[42px] px-3.5 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] rounded-xl text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Actualiser</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="min-h-[42px] px-3.5 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] rounded-xl text-xs font-semibold text-[#52525B] hover:text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>

      {/* Compact Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E4E2DC] rounded-xl p-4">
          <p className="text-xs text-[#52525B]">En attente</p>
          <p className="text-2xl font-semibold text-[#92400E] mt-1 tabular-nums">{pendingCount}</p>
        </div>
        <div className="bg-white border border-[#E4E2DC] rounded-xl p-4">
          <p className="text-xs text-[#52525B]">Fiches validées</p>
          <p className="text-2xl font-semibold text-[#14532D] mt-1 tabular-nums">{validatedCount}</p>
        </div>
        <div className="bg-white border border-[#E4E2DC] rounded-xl p-4">
          <p className="text-xs text-[#52525B]">Doublons détectés</p>
          <p className="text-2xl font-semibold text-[#18181B] mt-1 tabular-nums">{duplicates.length}</p>
        </div>
        <div className="bg-white border border-[#E4E2DC] rounded-xl p-4">
          <p className="text-xs text-[#52525B]">Messages non traités</p>
          <p className="text-2xl font-semibold text-[#991B1B] mt-1 tabular-nums">
            {unreadMessagesCount}
          </p>
        </div>
      </div>

      {/* Automatic Local Backup & Real-Time Supabase Sync Status Strip */}
      {syncStatus && (
        <div className="bg-white border border-[#E4E2DC] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                syncStatus.mode === 'supabase'
                  ? 'bg-[#14532D]/10 text-[#14532D]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {syncStatus.mode === 'supabase' ? (
                <Cloud className="w-4 h-4" aria-hidden="true" />
              ) : (
                <DatabaseBackup className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="font-semibold text-[#18181B]">
                {syncStatus.mode === 'supabase'
                  ? 'Base MySQL (geocimet_db) connectée · API PHP PDO active'
                  : 'Sauvegarde de secours automatique active (MySQL non connecté ou en attente)'}
              </p>
              <p className="text-[#52525B] mt-0.5 tabular-nums">
                {syncStatus.totalLocalRecords} fiches chargées depuis MySQL
                {syncStatus.pendingLocalSyncCount > 0
                  ? ` · ${syncStatus.pendingLocalSyncCount} en attente de synchronisation vers MySQL`
                  : ''}
                {syncStatus.lastBackupAt
                  ? ` · Dernière sauvegarde : ${new Date(syncStatus.lastBackupAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDiagnosticModalOpen(true)}
              className="min-h-[38px] px-3.5 py-1.5 bg-[#14532D]/10 hover:bg-[#14532D]/20 border border-[#14532D]/35 rounded-xl text-xs font-bold text-[#14532D] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Diagnostic Système</span>
            </button>
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={syncingNow}
              className="min-h-[38px] px-3.5 py-1.5 bg-[#F7F6F2] hover:bg-[#EFECE6] border border-[#D4D0C5] rounded-xl text-xs font-semibold text-[#14532D] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{syncingNow ? 'Synchronisation…' : 'Synchroniser maintenant'}</span>
            </button>
          </div>
        </div>
      )}

      {/* MySQL Test & Verification Card */}
      <div className="bg-white border border-[#E4E2DC] rounded-xl px-4 py-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#14532D]/10 text-[#14532D] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#18181B]">
                Test &amp; Vérification de la connexion MySQL
              </p>
              <p className="text-[11px] text-[#52525B]">
                Vérifiez instantanément la liaison réseau et la réactivité de la base de données MySQL (PHP PDO).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleTestSupabase}
            disabled={testingSync}
            className="min-h-[38px] px-4 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testingSync ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{testingSync ? 'Test en cours…' : 'Tester la connexion MySQL'}</span>
          </button>
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-xl text-xs space-y-1 border ${
              testResult.success
                ? 'bg-[#14532D]/[0.06] border-[#14532D]/30 text-[#14532D]'
                : 'bg-[#FEF3C7] border-[#D97706]/40 text-[#92400E]'
            }`}
          >
            <p className="font-semibold">{testResult.message}</p>
            {testResult.details && <p className="text-[11px] opacity-90 tabular-nums">{testResult.details}</p>}
          </div>
        )}
      </div>

      {/* MySQL Health Status Strip */}
      {botStatus && (
        <div className="bg-white border border-[#E4E2DC] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <div className="w-8 h-8 rounded-lg bg-[#14532D]/10 text-[#14532D] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold text-[#18181B]">
                Vérification de santé MySQL (Plesk — aucune mise en veille)
              </p>
              <p className="text-[#52525B] mt-0.5 tabular-nums">
                {botStatus.lastMessage}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRunKeepAliveBot}
            disabled={runningBot}
            className="min-h-[38px] px-3.5 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Bot className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{runningBot ? 'Vérification…' : 'Vérifier MySQL'}</span>
          </button>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 bg-white border border-[#14532D]/40 rounded-xl text-sm text-[#14532D] font-medium">
          {feedback}
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-[#FEF2F2] border border-[#DC2626]/30 rounded-xl text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Segmented Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center p-1 bg-[#EFECE6] rounded-xl self-start">
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer ${
              activeTab === 'pending'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            En attente ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer ${
              activeTab === 'all'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Toutes les fiches ({tombes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('duplicates')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer ${
              activeTab === 'duplicates'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Doublons ({duplicates.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'messages'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <MessageSquareWarning className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Messages ({unreadMessagesCount > 0 ? `${unreadMessagesCount} nv` : messages.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cemeteries')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'cemeteries'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Cimetières ({cemeteries.filter((c) => c.visible).length}/{cemeteries.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('landmarks')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'landmarks'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Repères</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'map'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Carte interactive</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'history'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Corbeille &amp; Historique{trashedTombes.length > 0 ? ` (${trashedTombes.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('admins')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[38px] whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'admins'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Administrateurs ({adminAccounts.length})</span>
          </button>
        </div>

        {activeTab !== 'duplicates' &&
          activeTab !== 'messages' &&
          activeTab !== 'cemeteries' &&
          activeTab !== 'landmarks' &&
          activeTab !== 'map' &&
          activeTab !== 'admins' &&
          activeTab !== 'history' && (
          <div className="relative w-full md:w-80">
            <Search
              className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer par nom, prénom, carré…"
              className="w-full min-h-[42px] pl-9 pr-3 py-2 bg-white border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:border-[#14532D]"
            />
          </div>
        )}
      </div>

      {/* Content Area */}
      {activeTab === 'cemeteries' ? (
        <div className="space-y-4">
          <div className="bg-white border border-[#E4E2DC] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#18181B]">
                Visibilité publique des cimetières
              </h2>
              <p className="text-xs text-[#52525B] mt-1 leading-relaxed">
                Contrôlez quels cimetières sont visibles pour les visiteurs. Lorsqu&apos;un cimetière est{' '}
                <strong>caché</strong>, il disparaît de l&apos;accueil et de la carte, et la recherche
                ainsi que l&apos;ajout de tombes y sont bloqués sans supprimer ses fiches en base.
              </p>
            </div>
            <div className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#14532D]/10 text-[#14532D] shrink-0 tabular-nums">
              {cemeteries.filter((c) => c.visible).length} / {cemeteries.length} affichés
            </div>
          </div>

          <div className="bg-white border border-[#E4E2DC] rounded-2xl divide-y divide-[#EFECE6] overflow-hidden">
            {cemeteries.map((cem) => (
              <div
                key={cem.id}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  cem.visible ? 'bg-white' : 'bg-[#F7F6F2]/80'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-semibold text-[#18181B]">
                      {cem.nom_fr}
                    </h3>
                    <span dir="rtl" lang="ar" className="text-xs font-medium text-[#52525B]">
                      ({cem.nom_ar})
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        cem.visible
                          ? 'bg-[#14532D]/10 text-[#14532D] border-[#14532D]/25'
                          : 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626]/25'
                      }`}
                    >
                      {cem.visible ? (
                        <>
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          <span>Affiché (recherche &amp; contribution actives)</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" aria-hidden="true" />
                          <span>Caché au public</span>
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-xs text-[#52525B]">
                    {cem.commune_fr} ({cem.wilaya_code}) · {cem.zonesCount} carré(s) ·{' '}
                    <span className="font-mono">
                      {cem.latitude.toFixed(4)}, {cem.longitude.toFixed(4)}
                    </span>
                  </p>
                  <p className="text-xs text-[#3F3F46]">{cem.description_fr}</p>
                </div>

                <div className="shrink-0">
                  <button
                    type="button"
                    disabled={busyId === `cem-${cem.id}`}
                    onClick={() => handleToggleCemeteryVisibility(cem)}
                    className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer disabled:opacity-60 ${
                      cem.visible
                        ? 'bg-white hover:bg-[#FEF2F2] text-[#991B1B] border-[#D4D0C5] hover:border-[#DC2626]/40'
                        : 'bg-[#14532D] hover:bg-[#166534] text-white border-[#14532D]'
                    }`}
                  >
                    {cem.visible ? (
                      <>
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                        <span>Cacher</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" aria-hidden="true" />
                        <span>Afficher</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'landmarks' ? (
        <AdminLandmarksEditor
          onLandmarksChanged={(msg) => {
            showTempFeedback(msg);
            onDataMutated();
          }}
        />
      ) : activeTab === 'map' ? (
        <AdminCemeteryMap
          tombes={tombes}
          onDataMutated={() => {
            loadAdminData();
            onDataMutated();
          }}
          onNotify={showTempFeedback}
        />
      ) : activeTab === 'history' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-[#EFECE6] rounded-xl">
              <button
                type="button"
                onClick={() => setHistorySubTab('trash')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[36px] whitespace-nowrap cursor-pointer ${
                  historySubTab === 'trash'
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Corbeille 30 jours ({trashedTombes.length})
              </button>
              <button
                type="button"
                onClick={() => setHistorySubTab('audit')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg min-h-[36px] whitespace-nowrap cursor-pointer ${
                  historySubTab === 'audit'
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Historique d&apos;actions ({auditLogs.length})
              </button>
            </div>

            {historySubTab === 'audit' && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#27272A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={auditFilterLoi1807}
                  onChange={(e) => setAuditFilterLoi1807(e.target.checked)}
                  className="w-4 h-4 accent-[#14532D] rounded cursor-pointer"
                />
                <span>Afficher uniquement les actions Loi 18-07</span>
              </label>
            )}
          </div>

          {historySubTab === 'trash' ? (
            trashedTombes.length === 0 ? (
              <div className="bg-white border border-[#E4E2DC] rounded-2xl p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-[#18181B]">La corbeille est vide</p>
                <p className="text-xs text-[#52525B]">
                  Toute fiche supprimée ou fusionnée est conservée ici pendant 30 jours pour
                  permettre une restauration en un clic.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden divide-y divide-[#EFECE6]">
                {trashedTombes.map((item) => {
                  const expiresMs = Date.parse(item.expiresAt);
                  const daysLeft = Number.isFinite(expiresMs)
                    ? Math.max(1, Math.ceil((expiresMs - Date.now()) / (24 * 60 * 60 * 1000)))
                    : null;
                  const deletedMs = Date.parse(item.deletedAt);
                  const deletedLabel = Number.isFinite(deletedMs)
                    ? new Date(deletedMs).toLocaleString('fr-FR', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })
                    : 'date inconnue';
                  const isCorrupted =
                    item.tombe.nom === 'Fiche corrompue' || item.tombe.nom === 'Fiche indisponible';
                  const reasonText =
                    item.reason === 'fusion'
                      ? 'Fusion de doublon (annulable)'
                      : item.reason === 'loi_18_07'
                        ? 'Demande Loi 18-07'
                        : item.reason === 'refus_proposition'
                          ? 'Proposition refusée'
                          : 'Suppression administrateur';
                  return (
                    <div
                      key={item.id}
                      className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className={`text-sm font-semibold ${isCorrupted ? 'text-[#991B1B]' : 'text-[#18181B]'}`}>
                            {item.tombe.nom} {item.tombe.prenom}
                          </h3>
                          <span className="text-[#D4D0C5]" aria-hidden="true">·</span>
                          <span className="text-xs font-medium text-[#92400E]">{reasonText}</span>
                          {daysLeft !== null && (
                            <>
                              <span className="text-[#D4D0C5]" aria-hidden="true">·</span>
                              <span className="text-xs text-[#52525B] tabular-nums">
                                Expire dans {daysLeft} j
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-[#52525B] tabular-nums">
                          {item.tombe.carre} · {item.tombe.regionCarre}
                          {item.tombe.dateDeces
                            ? ` · Décès : ${formatFrenchDate(item.tombe.dateDeces)}`
                            : ''}
                        </p>
                        <p className="text-[11px] text-[#71717A] tabular-nums">
                          Placé en corbeille le {deletedLabel} par {item.deletedBy || 'admin'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleRestoreFromTrash(item)}
                          className="min-h-[40px] px-3.5 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {item.reason === 'fusion' ? 'Annuler la fusion' : 'Restaurer'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handlePurgeTrash(item)}
                          className="min-h-[40px] px-3 py-2 bg-white hover:bg-[#FEF2F2] border border-[#D4D0C5] hover:border-[#DC2626]/40 text-[#991B1B] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Supprimer définitivement</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            (() => {
              const filteredLogs = auditFilterLoi1807
                ? auditLogs.filter((l) => l.isLoi1807)
                : auditLogs;
              return filteredLogs.length === 0 ? (
                <div className="bg-white border border-[#E4E2DC] rounded-2xl p-8 text-center">
                  <p className="text-sm font-semibold text-[#18181B]">
                    Aucune action enregistrée pour le moment
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden divide-y divide-[#EFECE6]">
                  {filteredLogs.map((entry) => (
                    <div key={entry.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm text-[#18181B] font-medium">{entry.summary}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B] tabular-nums">
                          <span>{entry.adminEmail}</span>
                          {entry.isLoi1807 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#991B1B]">Suivi Loi 18-07</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="text-xs text-[#71717A] tabular-nums shrink-0">
                        {new Date(entry.createdAt).toLocaleString('fr-FR', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      ) : activeTab === 'admins' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Add New Admin Account Form */}
          <form
            onSubmit={handleAddAdminAccount}
            className="lg:col-span-5 bg-white border border-[#E4E2DC] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Autoriser un nouvel administrateur
                </h2>
                <p className="text-xs text-[#52525B]">
                  La personne pourra se connecter avec son compte Google.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-admin-email"
                className="block text-xs font-semibold text-[#27272A] mb-1"
              >
                Adresse e-mail Google *
              </label>
              <input
                id="new-admin-email"
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="exemple@gmail.com"
                className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
              />
            </div>

            <div>
              <label
                htmlFor="new-admin-name"
                className="block text-xs font-semibold text-[#27272A] mb-1"
              >
                Nom ou fonction (facultatif)
              </label>
              <input
                id="new-admin-name"
                type="text"
                maxLength={80}
                value={newAdminNom}
                onChange={(e) => setNewAdminNom(e.target.value)}
                placeholder="Ex. Karim · Modérateur bénévole"
                className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
              />
            </div>

            <button
              type="submit"
              disabled={addingAdmin}
              className="w-full min-h-[44px] px-4 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{addingAdmin ? 'Ajout en cours…' : 'Ajouter ce compte administrateur'}</span>
            </button>
          </form>

          {/* Authorized Admin Accounts List */}
          <div className="lg:col-span-7 bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden divide-y divide-[#EFECE6]">
            <div className="px-5 py-4 bg-[#F7F6F2]/70 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#18181B]">
                Comptes Google autorisés ({adminAccounts.length})
              </h2>
              <span className="text-xs text-[#52525B]">Connexion Google vérifiée</span>
            </div>

            {adminAccounts.map((acc) => {
              const isCurrentUser =
                user.email?.trim().toLowerCase() === acc.email.trim().toLowerCase();
              return (
                <div
                  key={acc.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#18181B] break-all">
                        {acc.email}
                      </span>
                      {acc.role === 'owner' && (
                        <span className="text-xs font-semibold text-[#14532D]">
                          · Propriétaire principal
                        </span>
                      )}
                      {isCurrentUser && (
                        <span className="text-xs text-[#52525B]">· Vous</span>
                      )}
                    </div>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      {acc.nom || 'Administrateur autorisé'}
                      {acc.addedBy ? ` · Ajouté par ${acc.addedBy}` : ''}
                    </p>
                  </div>

                  {acc.removable && !isCurrentUser ? (
                    <button
                      type="button"
                      disabled={busyId === acc.id}
                      onClick={() => handleRemoveAdminAccount(acc)}
                      className="min-h-[38px] px-3 py-1.5 bg-white hover:bg-[#FEF2F2] border border-[#D4D0C5] hover:border-[#DC2626]/40 rounded-xl text-xs font-semibold text-[#991B1B] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retirer l&apos;accès</span>
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-[#71717A] shrink-0">
                      {acc.role === 'owner' ? 'Protégé' : 'Actif'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'messages' ? (
        messages.length === 0 ? (
          <div className="bg-white border border-[#E4E2DC] rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-[#18181B]">
              Aucun message ou signalement reçu
            </p>
            <p className="text-xs text-[#52525B] mt-1">
              Les signalements d&apos;erreurs et demandes de suppression (Loi n° 18-07) envoyés par
              les visiteurs apparaîtront ici.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => {
              const motifMeta = MOTIF_LABELS[msg.motif] ?? MOTIF_LABELS.autre;
              const linkedTombe = msg.tombeId
                ? tombes.find((item) => item.id === msg.tombeId) ?? null
                : null;
              return (
                <article
                  key={msg.id}
                  className={`bg-white border rounded-2xl p-5 space-y-3 ${
                    msg.statut === 'nouveau' ? 'border-[#D4D0C5] shadow-sm' : 'border-[#E4E2DC] opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold ${motifMeta.colorClass}`}
                        >
                          {motifMeta.label}
                        </span>
                        <span className="text-xs text-[#52525B] tabular-nums">
                          {new Date(msg.dateCreation).toLocaleString('fr-FR', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        {msg.statut === 'traite' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D]">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Traité</span>
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#18181B]">
                        De : {msg.nomDemandeur}
                        {msg.contact && (
                          <span className="font-normal text-[#52525B]"> · {msg.contact}</span>
                        )}
                      </p>
                      {msg.tombeLabel && (
                        <p className="text-xs text-[#14532D] font-medium">
                          Fiche concernée : {msg.tombeLabel}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {linkedTombe && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('all');
                            setSearch(linkedTombe.nom);
                          }}
                          className="min-h-[36px] px-3 py-1.5 bg-[#F7F6F2] hover:bg-[#EFECE6] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Ouvrir la fiche
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === msg.id}
                        onClick={() => handleToggleMessageStatus(msg)}
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 ${
                          msg.statut === 'nouveau'
                            ? 'bg-[#14532D] hover:bg-[#166534] text-white'
                            : 'bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#27272A]'
                        }`}
                      >
                        {msg.statut === 'nouveau' ? 'Marquer comme traité' : 'Rouvrir'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === msg.id}
                        onClick={() => handleDeleteMessage(msg.id)}
                        className="min-h-[36px] px-2.5 py-1.5 bg-white hover:bg-[#FEF2F2] border border-[#D4D0C5] hover:border-[#DC2626]/40 text-[#991B1B] text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        title="Supprimer définitivement ce message (Loi 18-07)"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Supprimer</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-[#27272A] leading-relaxed whitespace-pre-line bg-[#F7F6F2] border border-[#EFECE6] rounded-xl p-3.5">
                    {msg.message}
                  </p>
                </article>
              );
            })}
          </div>
        )
      ) : activeTab === 'duplicates' ? (
        duplicates.length === 0 ? (
          <div className="bg-white border border-[#E4E2DC] rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-[#18181B]">Aucun doublon potentiel détecté</p>
            <p className="text-xs text-[#52525B] mt-1">
              L&apos;analyse compare automatiquement les noms identiques et les positions GPS à moins de 4 mètres.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-white border border-[#E4E2DC] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#18181B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedDuplicateKeys.size === duplicates.length && duplicates.length > 0}
                  onChange={handleToggleSelectAllDuplicates}
                  className="w-4 h-4 accent-[#14532D] rounded cursor-pointer"
                />
                <span>
                  Tout cocher ({selectedDuplicateKeys.size} sur {duplicates.length} sélectionnés)
                </span>
              </label>

              <button
                type="button"
                disabled={selectedDuplicateKeys.size === 0 || busyId === 'bulk-merge'}
                onClick={handleBulkMergeDuplicates}
                className="min-h-[40px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {busyId === 'bulk-merge'
                    ? 'Fusion en masse…'
                    : `Fusionner la sélection (${selectedDuplicateKeys.size})`}
                </span>
              </button>
            </div>

            {duplicates.map((group) => {
              const mergeKey = `${group.primary.id}-${group.duplicate.id}`;
              const isChecked = selectedDuplicateKeys.has(mergeKey);
              return (
                <article
                  key={mergeKey}
                  className={`bg-white border rounded-2xl p-5 space-y-4 transition-colors ${
                    isChecked ? 'border-[#14532D] bg-[#14532D]/[0.02]' : 'border-[#E4E2DC]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFECE6]">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSelectDuplicate(mergeKey)}
                        className="w-4 h-4 accent-[#14532D] rounded cursor-pointer"
                      />
                      <div className="text-xs font-medium text-[#92400E]">
                        {group.reason} · Distance :{' '}
                        <span className="font-mono tabular-nums">{group.distanceMeters} m</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === mergeKey || busyId === 'bulk-merge'}
                      onClick={() => handleMerge(group)}
                      className="min-h-[40px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {busyId === mergeKey ? 'Fusion en cours…' : 'Fusionner vers la fiche principale'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="p-3.5 bg-[#F7F6F2] rounded-xl border border-[#E4E2DC]">
                      <p className="text-xs font-semibold text-[#14532D] mb-1">
                        Fiche principale conservée
                      </p>
                      <p className="font-semibold text-[#18181B]">
                        {group.primary.nom} {group.primary.prenom}
                      </p>
                      {group.primary.nomConjoint && (
                        <p className="text-xs text-[#52525B] mt-0.5">
                          Ép. / conjoint : <span className="font-semibold text-[#18181B]">{group.primary.nomConjoint}</span>
                        </p>
                      )}
                      <p className="text-xs text-[#52525B] mt-1">
                        {group.primary.carre} · {group.primary.regionCarre}
                      </p>
                      <p className="text-xs text-[#52525B] mt-0.5 tabular-nums">
                        Décès : {formatFrenchDate(group.primary.dateDeces)}
                      </p>
                    </div>

                    <div className="p-3.5 bg-[#F7F6F2] rounded-xl border border-[#E4E2DC]">
                      <p className="text-xs font-semibold text-[#92400E] mb-1">
                        Doublon absorbé puis supprimé
                      </p>
                      <p className="font-semibold text-[#18181B]">
                        {group.duplicate.nom} {group.duplicate.prenom}
                      </p>
                      {group.duplicate.nomConjoint && (
                        <p className="text-xs text-[#52525B] mt-0.5">
                          Ép. / conjoint : <span className="font-semibold text-[#18181B]">{group.duplicate.nomConjoint}</span>
                        </p>
                      )}
                      <p className="text-xs text-[#52525B] mt-1">
                        {group.duplicate.carre} · {group.duplicate.regionCarre}
                      </p>
                      <p className="text-xs text-[#52525B] mt-0.5 tabular-nums">
                        Décès : {formatFrenchDate(group.duplicate.dateDeces)}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : visibleTombes.length === 0 ? (
        <div className="bg-white border border-[#E4E2DC] rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-[#18181B]">
            {activeTab === 'pending'
              ? 'Aucune contribution en attente de validation'
              : 'Aucune fiche trouvée'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden divide-y divide-[#EFECE6]">
          {visibleTombes.map((tombe) => {
            const isUpdateProposal = tombe.statut === 'en_attente' && Boolean(tombe.cibleTombeId);
            const targetTombe = isUpdateProposal
              ? tombes.find((t) => t.id === tombe.cibleTombeId) ?? null
              : null;

            if (isUpdateProposal) {
              return (
                <div key={tombe.id} className="p-4 sm:p-5 space-y-3.5 bg-[#FFFBEB]/40">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Proposition de modification d&apos;une tombe déjà identifiée</span>
                      </div>
                      <p className="text-xs text-[#52525B]">
                        Validez pour actualiser la fiche existante en base SQL en temps réel, ou
                        refusez pour conserver la fiche actuelle.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === tombe.id}
                        onClick={() => handleApproveUpdate(tombe)}
                        className="min-h-[40px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold disabled:opacity-60 cursor-pointer"
                      >
                        {busyId === tombe.id
                          ? 'Actualisation…'
                          : 'Valider et actualiser la fiche'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tombe.id}
                        onClick={() => handleDelete(tombe.id)}
                        className="min-h-[40px] px-3.5 py-2 bg-white hover:bg-[#FEF2F2] border border-[#D4D0C5] hover:border-[#DC2626]/40 text-[#991B1B] rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Refuser
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 bg-white rounded-xl border border-[#E4E2DC] space-y-1">
                      <p className="font-semibold text-[#52525B]">Fiche actuelle (publiée)</p>
                      {targetTombe ? (() => {
                        const tParts = getBilingualDisplayParts(targetTombe);
                        return (
                          <>
                            <p
                              dir={tParts.primaryLine.dir}
                              lang={tParts.primaryLine.lang}
                              className="text-sm font-semibold text-[#18181B]"
                            >
                              {tParts.primaryLine.prenom} {tParts.primaryLine.nom}
                              {tParts.primaryLine.nomConjoint && (
                                <span className="font-normal text-[#52525B]">
                                  {' '}({tParts.primaryLine.lang === 'ar' ? 'زوجة' : 'ép.'} {tParts.primaryLine.nomConjoint})
                                </span>
                              )}
                            </p>
                            {tParts.secondaryLine && (
                              <p
                                dir={tParts.secondaryLine.dir}
                                lang={tParts.secondaryLine.lang}
                                className="text-xs text-[#52525B]"
                              >
                                {tParts.secondaryLine.prenom} {tParts.secondaryLine.nom}
                                {tParts.secondaryLine.nomConjoint && (
                                  <span> ({tParts.secondaryLine.lang === 'ar' ? 'زوجة' : 'ép.'} {tParts.secondaryLine.nomConjoint})</span>
                                )}
                              </p>
                            )}
                            <p className="text-[#52525B]">
                              {targetTombe.carre} · {targetTombe.regionCarre}
                            </p>
                            <p className="text-[#52525B] tabular-nums">
                              Naissance : {formatFrenchDate(targetTombe.dateNaissance)} · Décès :{' '}
                              {formatFrenchDate(targetTombe.dateDeces)}
                            </p>
                            {targetTombe.notes && (
                              <p className="text-[#3F3F46]">Repère : {targetTombe.notes}</p>
                            )}
                          </>
                        );
                      })() : (
                        <p className="text-[#52525B]">Fiche cible introuvable.</p>
                      )}
                    </div>

                    <div className="p-3.5 bg-white rounded-xl border border-[#14532D]/35 space-y-1">
                      <p className="font-semibold text-[#14532D]">Modification proposée</p>
                      {(() => {
                        const pParts = getBilingualDisplayParts(tombe);
                        return (
                          <>
                            <p
                              dir={pParts.primaryLine.dir}
                              lang={pParts.primaryLine.lang}
                              className="text-sm font-semibold text-[#18181B]"
                            >
                              {pParts.primaryLine.prenom} {pParts.primaryLine.nom}
                              {pParts.primaryLine.nomConjoint && (
                                <span className="font-normal text-[#52525B]">
                                  {' '}({pParts.primaryLine.lang === 'ar' ? 'زوجة' : 'ép.'} {pParts.primaryLine.nomConjoint})
                                </span>
                              )}
                            </p>
                            {pParts.secondaryLine && (
                              <p
                                dir={pParts.secondaryLine.dir}
                                lang={pParts.secondaryLine.lang}
                                className="text-xs text-[#52525B]"
                              >
                                {pParts.secondaryLine.prenom} {pParts.secondaryLine.nom}
                                {pParts.secondaryLine.nomConjoint && (
                                  <span> ({pParts.secondaryLine.lang === 'ar' ? 'زوجة' : 'ép.'} {pParts.secondaryLine.nomConjoint})</span>
                                )}
                              </p>
                            )}
                          </>
                        );
                      })()}
                      <p className="text-[#52525B]">
                        {tombe.carre} · {tombe.regionCarre}
                      </p>
                      <p className="text-[#52525B] tabular-nums">
                        Naissance : {formatFrenchDate(tombe.dateNaissance)} · Décès :{' '}
                        {formatFrenchDate(tombe.dateDeces)}
                      </p>
                      {tombe.notes && <p className="text-[#3F3F46]">Repère : {tombe.notes}</p>}
                      {typeof tombe.gpsAccuracy === 'number' && (
                        <p
                          className={`text-[11px] font-medium tabular-nums ${
                            tombe.gpsAccuracy > 5 ? 'text-[#B45309]' : 'text-[#15803D]'
                          }`}
                        >
                          {tombe.gpsAccuracy > 5
                            ? `Précision GPS : ±${tombe.gpsAccuracy} m — À vérifier (> 5 m)`
                            : `Précision GPS : ±${tombe.gpsAccuracy} m (optimale)`}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            const rowBi = getBilingualDisplayParts(tombe);
            return (
              <div
                key={tombe.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {tombe.statut === 'non_identifiee' ? (
                      <h2 className="font-semibold text-base text-[#18181B]">
                        Tombe non identifiée
                      </h2>
                    ) : (
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <h2
                          dir={rowBi.primaryLine.dir}
                          lang={rowBi.primaryLine.lang}
                          className="font-semibold text-base text-[#18181B]"
                        >
                          {rowBi.primaryLine.prenom} {rowBi.primaryLine.nom}
                          {rowBi.primaryLine.nomConjoint && (
                            <span className="text-xs font-medium text-[#52525B]">
                              {' '}({rowBi.primaryLine.lang === 'ar' ? 'زوجة' : 'ép.'} {rowBi.primaryLine.nomConjoint})
                            </span>
                          )}
                        </h2>
                        {rowBi.secondaryLine && (
                          <span
                            dir={rowBi.secondaryLine.dir}
                            lang={rowBi.secondaryLine.lang}
                            className="text-xs font-medium text-[#52525B]"
                          >
                            {rowBi.secondaryLine.prenom} {rowBi.secondaryLine.nom}
                            {rowBi.secondaryLine.nomConjoint && (
                              <span> ({rowBi.secondaryLine.lang === 'ar' ? 'زوجة' : 'ép.'} {rowBi.secondaryLine.nomConjoint})</span>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                    <span className="text-[#D4D0C5]" aria-hidden="true">·</span>
                    {tombe.statut === 'valide' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D]">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Validée</span>
                      </span>
                    ) : tombe.statut === 'non_identifiee' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B]">
                        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sans nom · À identifier</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#92400E]">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>En attente</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#52525B] tabular-nums">
                    <span className="font-medium text-[#27272A]">{tombe.carre}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tombe.regionCarre}</span>
                    {tombe.statut !== 'non_identifiee' && (
                      <>
                        {tombe.dateNaissance && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Né(e) : {formatFrenchDate(tombe.dateNaissance)}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>Décès : {formatFrenchDate(tombe.dateDeces)}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {tombe.latitude.toFixed(5)}, {tombe.longitude.toFixed(5)}
                    </span>
                    {typeof tombe.gpsAccuracy === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            tombe.gpsAccuracy > 5 ? 'text-[#B45309]' : 'text-[#15803D]'
                          }`}
                        >
                          {tombe.gpsAccuracy > 5
                            ? `GPS ±${tombe.gpsAccuracy} m (à vérifier)`
                            : `GPS ±${tombe.gpsAccuracy} m`}
                        </span>
                      </>
                    )}
                  </div>

                  {tombe.notes && <p className="text-xs text-[#3F3F46]">{tombe.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === tombe.id}
                    onClick={() => handleToggleStatus(tombe)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      tombe.statut === 'en_attente'
                        ? 'bg-[#14532D] hover:bg-[#166534] text-white'
                        : 'bg-[#F4F3EE] hover:bg-[#E4E2DC] text-[#18181B]'
                    }`}
                  >
                    {tombe.statut === 'en_attente' ? 'Valider' : 'Mettre en attente'}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(tombe)}
                    className="min-h-[40px] px-3 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] rounded-xl text-xs font-semibold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Modifier</span>
                  </button>

                  {confirmDeleteId === tombe.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === tombe.id}
                        onClick={() => handleDelete(tombe.id)}
                        className="min-h-[40px] px-3 py-2 bg-[#991B1B] hover:bg-[#7F1D1D] text-white rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] px-2.5 py-2 bg-white border border-[#D4D0C5] text-[#52525B] rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(tombe.id)}
                      className="min-h-[40px] px-3 py-2 bg-white hover:bg-[#FEF2F2] border border-[#D4D0C5] hover:border-[#DC2626]/40 rounded-xl text-xs font-semibold text-[#991B1B] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Supprimer</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editingTombe && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D4D0C5] rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="p-5 border-b border-[#E4E2DC] flex items-center justify-between">
              <h2 id="edit-modal-title" className="font-display text-xl font-semibold text-[#18181B]">
                Modifier la fiche
              </h2>
              <button
                type="button"
                onClick={() => setEditingTombe(null)}
                className="p-2 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#F4F3EE] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              {editStatut !== 'non_identifiee' && (
                <BilingualIdentityFields
                  key={editingTombe.id}
                  includeNotes
                  idPrefix="admin-edit"
                  values={editIdentity}
                  onChange={setEditIdentity}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">
                    Date de naissance
                  </label>
                  <input
                    type="date"
                    value={editNaissance}
                    onChange={(e) => setEditNaissance(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">
                    Date de décès
                  </label>
                  <input
                    type="date"
                    value={editDeces}
                    onChange={(e) => setEditDeces(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Carré</label>
                  <select
                    value={editCarre}
                    onChange={(e) => setEditCarre(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  >
                    {CARRE_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">
                    Région / Allée
                  </label>
                  <input
                    type="text"
                    required
                    value={editRegion}
                    onChange={(e) => setEditRegion(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={editLat}
                    onChange={(e) => setEditLat(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={editLng}
                    onChange={(e) => setEditLng(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {typeof editingTombe.gpsAccuracy === 'number' && (
                <div
                  className={`p-2.5 rounded-xl border text-xs font-medium tabular-nums ${
                    editingTombe.gpsAccuracy > 5
                      ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
                      : 'bg-[#F0FDF4] border-[#86EFAC] text-[#166534]'
                  }`}
                >
                  {editingTombe.gpsAccuracy > 5
                    ? `Signalé pour vérification : Précision GPS lors du relevé = ±${editingTombe.gpsAccuracy} m (> 5 m)`
                    : `Précision GPS relevée sur le terrain : ±${editingTombe.gpsAccuracy} m`}
                </div>
              )}

              {editStatut === 'non_identifiee' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#27272A] mb-1">
                      Repère visuel (FR)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={editIdentity.notesFr ?? ''}
                      onChange={(e) =>
                        setEditIdentity((prev) => ({ ...prev, notesFr: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#27272A] mb-1">
                      معلم بصري (AR)
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={editIdentity.notesAr ?? ''}
                      onChange={(e) =>
                        setEditIdentity((prev) => ({ ...prev, notesAr: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">Statut</label>
                <select
                  value={editStatut}
                  onChange={(e) => setEditStatut(e.target.value as TombeStatut)}
                  className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                >
                  <option value="valide">Validée</option>
                  <option value="non_identifiee">Sans nom (non identifiée)</option>
                  <option value="en_attente">En attente</option>
                </select>
              </div>

              <div className="pt-3 border-t border-[#E4E2DC] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingTombe(null)}
                  className="min-h-[42px] px-4 py-2 bg-white border border-[#D4D0C5] rounded-xl text-sm font-semibold text-[#18181B] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busyId === editingTombe.id}
                  className="min-h-[42px] px-5 py-2 bg-[#14532D] hover:bg-[#166534] text-white rounded-xl text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SystemDiagnosticModal
        isOpen={diagnosticModalOpen}
        onClose={() => setDiagnosticModalOpen(false)}
      />
    </main>
  );
}
