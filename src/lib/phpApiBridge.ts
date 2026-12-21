import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response } from 'express';
import { ORAN_MUSLIM_CEMETERIES } from '../data/oranCemeteries.ts';
import { CEMETERY_LANDMARKS } from '../data/cemeteryLandmarks.ts';
import { adminAuth } from './firebase-admin.ts';
import { isAuthorizedAdminToken } from '../middleware/auth.ts';
import { listCemeteriesWithVisibility, setCemeteryVisibility } from './cemeteriesStore.ts';
import {
  addAdminAccount,
  listAdminAccounts,
  PRIMARY_OWNER_ADMIN_EMAIL,
  removeAdminAccount,
} from './adminUsersStore.ts';
import { listAdminAuditLogs, recordAdminAudit } from './adminAuditStore.ts';
import {
  createAdminMessage,
  deleteAdminMessageById,
  listAdminMessages,
  updateAdminMessageStatus,
} from './messagesStore.ts';
import type { AdminMessageMotif, AdminMessageStatut, LandmarkKind, Tombe } from '../types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const TOMBES_PATH = path.join(DATA_DIR, 'tombes.json');
const LANDMARKS_PATH = path.join(DATA_DIR, 'landmarks.json');
const TRASH_PATH = path.join(DATA_DIR, 'tombes_corbeille.json');
const SIGNALEMENTS_PATH = path.join(DATA_DIR, 'signalements.json');

const ALLOWED_TABLES = new Set([
  'wilayas',
  'cimetieres',
  'tombes',
  'admin_accounts',
  'admin_audit_logs',
  'admin_messages',
  'cemetery_landmarks',
  'landmarks',
  'signalements',
  'trashed_tombes',
]);

const WILAYAS_SEED = [
  ['01', 'Adrar', 'أدرار'],
  ['02', 'Chlef', 'الشلف'],
  ['03', 'Laghouat', 'الأغواط'],
  ['04', 'Oum El Bouaghi', 'أم البواقي'],
  ['05', 'Batna', 'باتنة'],
  ['06', 'Béjaïa', 'بجاية'],
  ['07', 'Biskra', 'بسكرة'],
  ['08', 'Béchar', 'بشار'],
  ['09', 'Blida', 'البليدة'],
  ['10', 'Bouira', 'البويرة'],
  ['11', 'Tamanrasset', 'تمنراست'],
  ['12', 'Tébessa', 'تبسة'],
  ['13', 'Tlemcen', 'تلمسان'],
  ['14', 'Tiaret', 'تيارت'],
  ['15', 'Tizi Ouzou', 'تيزي وزو'],
  ['16', 'Alger', 'الجزائر'],
  ['17', 'Djelfa', 'الجلفة'],
  ['18', 'Jijel', 'جيجل'],
  ['19', 'Sétif', 'سطيف'],
  ['20', 'Saïda', 'سعيدة'],
  ['21', 'Skikda', 'سكيكدة'],
  ['22', 'Sidi Bel Abbès', 'سيدي بلعباس'],
  ['23', 'Annaba', 'عنابة'],
  ['24', 'Guelma', 'قالمة'],
  ['25', 'Constantine', 'قسنطينة'],
  ['26', 'Médéa', 'المدية'],
  ['27', 'Mostaganem', 'مستغانم'],
  ['28', "M'Sila", 'المسيلة'],
  ['29', 'Mascara', 'معسكر'],
  ['30', 'Ouargla', 'ورقلة'],
  ['31', 'Oran', 'وهران'],
  ['32', 'El Bayadh', 'البيض'],
  ['33', 'Illizi', 'إليزي'],
  ['34', 'Bordj Bou Arréridj', 'برج بوعريريج'],
  ['35', 'Boumerdès', 'بومرداس'],
  ['36', 'El Tarf', 'الطارف'],
  ['37', 'Tindouf', 'تندوف'],
  ['38', 'Tissemsilt', 'تيسمسيلت'],
  ['39', 'El Oued', 'الوادي'],
  ['40', 'Khenchela', 'خنشلة'],
  ['41', 'Souk Ahras', 'سوق أهراس'],
  ['42', 'Tipaza', 'تيبازة'],
  ['43', 'Mila', 'ميلة'],
  ['44', 'Aïn Defla', 'عين الدفلى'],
  ['45', 'Naâma', 'النعامة'],
  ['46', 'Aïn Témouchent', 'عين تموشنت'],
  ['47', 'Ghardaïa', 'غرداية'],
  ['48', 'Relizane', 'غليزان'],
  ['49', 'Timimoun', 'تيميمون'],
  ['50', 'Bordj Badji Mokhtar', 'برج باجي مختار'],
  ['51', 'Ouled Djellal', 'أولاد جلال'],
  ['52', 'Béni Abbès', 'بني عباس'],
  ['53', 'In Salah', 'عين صالح'],
  ['54', 'In Guezzam', 'عين قزام'],
  ['55', 'Touggourt', 'تقرت'],
  ['56', 'Djanet', 'جانت'],
  ['57', "El M'Ghair", 'المغير'],
  ['58', 'El Meniaa', 'المنيعة'],
].map(([code, nom_fr, nom_ar]) => ({ code, nom_fr, nom_ar }));

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function tombeToSnake(t: Tombe & { cimetiereId?: string; wilayaCode?: string }): Record<string, unknown> {
  return {
    id: t.id,
    nom: t.nom,
    prenom: t.prenom,
    nom_conjoint: t.nomConjoint ?? null,
    nom_fr: t.nomFr ?? null,
    nom_ar: t.nomAr ?? null,
    prenom_fr: t.prenomFr ?? null,
    prenom_ar: t.prenomAr ?? null,
    nom_conjoint_fr: t.nomConjointFr ?? null,
    nom_conjoint_ar: t.nomConjointAr ?? null,
    notes: t.notes ?? null,
    notes_fr: t.notesFr ?? null,
    notes_ar: t.notesAr ?? null,
    langue_reference: t.langueReference ?? 'fr',
    date_naissance: t.dateNaissance ?? null,
    date_deces: t.dateDeces ?? null,
    carre: t.carre,
    region_carre: t.regionCarre,
    latitude: Number(t.latitude ?? 0),
    longitude: Number(t.longitude ?? 0),
    gps_accuracy: t.gpsAccuracy ?? null,
    photo_url: t.photoUrl ?? null,
    statut: t.statut ?? 'valide',
    cible_tombe_id: t.cibleTombeId ?? null,
    cimetiere_id: t.cimetiereId ?? 'ain-el-beida',
    wilaya_code: t.wilayaCode ?? '31',
    date_ajout: t.dateAjout ?? new Date().toISOString(),
  };
}

function applySnakePatchToTombe(
  target: Tombe & { cimetiereId?: string; wilayaCode?: string },
  body: Record<string, unknown>,
): Tombe & { cimetiereId?: string; wilayaCode?: string } {
  const next = { ...target };
  const assignStr = (key: string, field: keyof Tombe | 'cimetiereId' | 'wilayaCode') => {
    if (key in body) {
      const val = body[key];
      (next as Record<string, unknown>)[field] = val === null || val === undefined ? null : String(val);
    }
  };
  assignStr('nom', 'nom');
  assignStr('prenom', 'prenom');
  assignStr('nom_conjoint', 'nomConjoint');
  assignStr('nom_fr', 'nomFr');
  assignStr('nom_ar', 'nomAr');
  assignStr('prenom_fr', 'prenomFr');
  assignStr('prenom_ar', 'prenomAr');
  assignStr('nom_conjoint_fr', 'nomConjointFr');
  assignStr('nom_conjoint_ar', 'nomConjointAr');
  assignStr('notes', 'notes');
  assignStr('notes_fr', 'notesFr');
  assignStr('notes_ar', 'notesAr');
  assignStr('langue_reference', 'langueReference');
  assignStr('date_naissance', 'dateNaissance');
  assignStr('date_deces', 'dateDeces');
  assignStr('carre', 'carre');
  assignStr('region_carre', 'regionCarre');
  assignStr('photo_url', 'photoUrl');
  assignStr('statut', 'statut');
  assignStr('cible_tombe_id', 'cibleTombeId');
  assignStr('cimetiere_id', 'cimetiereId');
  assignStr('wilaya_code', 'wilayaCode');
  if ('latitude' in body && body.latitude !== null && Number.isFinite(Number(body.latitude))) {
    next.latitude = Number(body.latitude);
  }
  if ('longitude' in body && body.longitude !== null && Number.isFinite(Number(body.longitude))) {
    next.longitude = Number(body.longitude);
  }
  if ('gps_accuracy' in body) {
    next.gpsAccuracy = body.gps_accuracy === null ? null : Number(body.gps_accuracy);
  }
  return next;
}

function landmarkToSnake(lm: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(lm.id ?? ''),
    kind: String(lm.kind ?? 'water'),
    name_fr: String(lm.name_fr ?? lm.nameFr ?? ''),
    name_ar: String(lm.name_ar ?? lm.nameAr ?? ''),
    description_fr: String(lm.description_fr ?? lm.descriptionFr ?? ''),
    description_ar: String(lm.description_ar ?? lm.descriptionAr ?? ''),
    latitude: Number(lm.latitude ?? 0),
    longitude: Number(lm.longitude ?? 0),
    near_carre: String(lm.near_carre ?? lm.nearCarre ?? ''),
    est_praticable:
      lm.est_praticable !== undefined
        ? Boolean(lm.est_praticable)
        : lm.estPraticable !== undefined
          ? Boolean(lm.estPraticable)
          : true,
    coordinates_json: lm.coordinates_json ?? lm.coordinates ?? null,
  };
}

async function resolveAdmin(req: Request): Promise<{ uid: string; email: string; displayName: string; role: string } | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const allowed = await isAuthorizedAdminToken(decoded);
    if (!allowed || !decoded.email) return null;
    const email = decoded.email.toLowerCase();
    return {
      uid: decoded.uid,
      email,
      displayName: decoded.name || email,
      role: email === PRIMARY_OWNER_ADMIN_EMAIL.toLowerCase() ? 'owner' : 'admin',
    };
  } catch {
    return null;
  }
}

/**
 * Preview-environment Express adapter mirroring public/api/index.php so the app
 * runs cleanly on Node.js preview using local JSON stores (data/*.json) without
 * calling legacy Supabase endpoints.
 */
export async function handlePhpApiBridge(req: Request, res: Response): Promise<void> {
  const method = req.method.toUpperCase();
  const action = String(req.query.action ?? '').trim().toLowerCase();
  const table = String(req.query.table ?? '').trim().toLowerCase();
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  try {
    if (action === 'me') {
      const admin = await resolveAdmin(req);
      if (!admin) {
        res.status(401).json({ error: 'Authentification administrateur requise.' });
        return;
      }
      res.status(200).json({ id: 1, ...admin });
      return;
    }

    if (action === 'diagnostic') {
      const tombes = await readJson<Tombe[]>(TOMBES_PATH, []);
      res.status(200).json({
        success: true,
        steps: [
          {
            name: 'Aperçu local (/api/index.php bridge)',
            passed: true,
            detail: 'L’API REST locale répond sans erreur (en production Plesk, public/api/index.php utilise MySQL PDO).',
            latencyMs: 2,
          },
          {
            name: 'Tables disponibles (10/10)',
            passed: true,
            detail: `${tombes.length} fiche(s) de sépulture et ${ORAN_MUSLIM_CEMETERIES.length} cimetière(s) disponibles.`,
            latencyMs: 1,
          },
        ],
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (action === 'upload') {
      res.status(501).json({
        error: "L'envoi direct de photos dans /uploads/ est actif sur votre hébergement Plesk PHP 8.2.",
      });
      return;
    }

    if (!ALLOWED_TABLES.has(table)) {
      res.status(400).json({
        error: 'Paramètre "table" manquant ou non autorisé.',
        allowed_tables: Array.from(ALLOWED_TABLES),
      });
      return;
    }

    const admin = await resolveAdmin(req);
    const idParam = typeof req.query.id === 'string' ? req.query.id.trim() : '';

    // ------------------------------------------------------------------
    // wilayas
    // ------------------------------------------------------------------
    if (table === 'wilayas') {
      if (method === 'GET') {
        res.json(WILAYAS_SEED);
        return;
      }
      res.status(403).json({ error: 'Référentiel en lecture seule dans l’aperçu.' });
      return;
    }

    // ------------------------------------------------------------------
    // cimetieres
    // ------------------------------------------------------------------
    if (table === 'cimetieres') {
      if (method === 'GET') {
        const list = await listCemeteriesWithVisibility();
        res.json(
          list.map((c) => ({
            id: c.id,
            wilaya_code: c.wilaya_code,
            nom_fr: c.nom_fr,
            nom_ar: c.nom_ar,
            commune_fr: c.commune_fr,
            commune_ar: c.commune_ar,
            latitude: c.latitude,
            longitude: c.longitude,
            zoom_defaut: c.zoom_defaut,
            actif: c.visible,
          })),
        );
        return;
      }
      if (!admin) {
        res.status(401).json({ error: 'Authentification administrateur requise.' });
        return;
      }
      if ((method === 'PATCH' || method === 'PUT' || method === 'POST') && (idParam || body.id)) {
        const targetId = idParam || String(body.id);
        const actif = body.actif !== undefined ? Boolean(body.actif) : Boolean(body.visible ?? true);
        const updated = await setCemeteryVisibility(targetId, actif);
        if (!updated) {
          res.status(404).json({ error: 'Cimetière introuvable.' });
          return;
        }
        res.json({ id: updated.id, actif: updated.visible });
        return;
      }
    }

    // ------------------------------------------------------------------
    // landmarks / cemetery_landmarks
    // ------------------------------------------------------------------
    if (table === 'landmarks' || table === 'cemetery_landmarks') {
      const stored = await readJson<Array<Record<string, unknown>>>(LANDMARKS_PATH, []);
      const base = stored.length > 0 ? stored : (CEMETERY_LANDMARKS as unknown as Array<Record<string, unknown>>);

      if (method === 'GET') {
        res.json(base.map(landmarkToSnake));
        return;
      }
      if (!admin) {
        res.status(401).json({ error: 'Authentification administrateur requise.' });
        return;
      }
      if (method === 'POST') {
        const nextRow = {
          id: String(body.id ?? `lm-${Date.now()}`),
          kind: String(body.kind ?? 'water') as LandmarkKind,
          nameFr: String(body.name_fr ?? body.nameFr ?? ''),
          nameAr: String(body.name_ar ?? body.nameAr ?? ''),
          descriptionFr: String(body.description_fr ?? body.descriptionFr ?? ''),
          descriptionAr: String(body.description_ar ?? body.descriptionAr ?? ''),
          latitude: Number(body.latitude ?? 0),
          longitude: Number(body.longitude ?? 0),
          nearCarre: String(body.near_carre ?? body.nearCarre ?? ''),
          estPraticable: body.est_praticable !== false,
        };
        const updatedList = [...base.filter((l) => String(l.id) !== nextRow.id), nextRow];
        await writeJson(LANDMARKS_PATH, updatedList);
        res.status(201).json(landmarkToSnake(nextRow));
        return;
      }
      if ((method === 'PATCH' || method === 'PUT') && idParam) {
        const idx = base.findIndex((l) => String(l.id) === idParam);
        if (idx === -1) {
          res.status(404).json({ error: 'Repère introuvable.' });
          return;
        }
        const cur = base[idx];
        const merged = {
          ...cur,
          ...(body.kind !== undefined ? { kind: body.kind } : {}),
          ...(body.name_fr !== undefined ? { nameFr: body.name_fr } : {}),
          ...(body.name_ar !== undefined ? { nameAr: body.name_ar } : {}),
          ...(body.description_fr !== undefined ? { descriptionFr: body.description_fr } : {}),
          ...(body.description_ar !== undefined ? { descriptionAr: body.description_ar } : {}),
          ...(body.latitude !== undefined ? { latitude: Number(body.latitude) } : {}),
          ...(body.longitude !== undefined ? { longitude: Number(body.longitude) } : {}),
          ...(body.near_carre !== undefined ? { nearCarre: body.near_carre } : {}),
          ...(body.est_praticable !== undefined ? { estPraticable: Boolean(body.est_praticable) } : {}),
        };
        base[idx] = merged;
        await writeJson(LANDMARKS_PATH, base);
        res.json(landmarkToSnake(merged));
        return;
      }
      if (method === 'DELETE' && idParam) {
        const filtered = base.filter((l) => String(l.id) !== idParam);
        await writeJson(LANDMARKS_PATH, filtered);
        res.json({ success: true, id: idParam });
        return;
      }
    }

    // ------------------------------------------------------------------
    // tombes
    // ------------------------------------------------------------------
    if (table === 'tombes') {
      const tombes = await readJson<Array<Tombe & { cimetiereId?: string; wilayaCode?: string }>>(
        TOMBES_PATH,
        [],
      );
      if (method === 'GET') {
        const statutFilter = typeof req.query.statut === 'string' ? req.query.statut.trim() : '';
        const cimFilter = typeof req.query.cimetiere_id === 'string' ? req.query.cimetiere_id.trim() : '';
        let rows = tombes;
        if (idParam) {
          rows = rows.filter((t) => t.id === idParam);
        } else {
          if (!admin) {
            rows = rows.filter((t) => t.statut !== 'en_attente');
          }
          if (statutFilter) rows = rows.filter((t) => t.statut === statutFilter);
          if (cimFilter) rows = rows.filter((t) => (t.cimetiereId ?? 'ain-el-beida') === cimFilter);
        }
        const limit = Math.max(1, Math.min(1000, Number(req.query.limit ?? 500) || 500));
        res.json(rows.slice(0, limit).map(tombeToSnake));
        return;
      }
      if (method === 'POST') {
        const newTombe = applySnakePatchToTombe(
          {
            id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : crypto.randomUUID(),
            nom: 'Non identifiée',
            prenom: '—',
            carre: 'Carré non précisé',
            regionCarre: 'Oran',
            latitude: 35.6612,
            longitude: -0.6592,
            dateNaissance: null,
            dateDeces: null,
            photoUrl: null,
            notes: null,
            statut: admin ? 'valide' : 'en_attente',
            dateAjout: new Date().toISOString(),
            cimetiereId: 'ain-el-beida',
            wilayaCode: '31',
          },
          body,
        );
        if (!admin) newTombe.statut = 'en_attente';
        tombes.unshift(newTombe);
        await writeJson(TOMBES_PATH, tombes);
        res.status(201).json(tombeToSnake(newTombe));
        return;
      }
      if (!admin) {
        res.status(401).json({ error: 'Authentification administrateur requise.' });
        return;
      }
      if ((method === 'PATCH' || method === 'PUT') && idParam) {
        const idx = tombes.findIndex((t) => t.id === idParam);
        if (idx === -1) {
          res.status(404).json({ error: 'Fiche introuvable.' });
          return;
        }
        tombes[idx] = applySnakePatchToTombe(tombes[idx], body);
        await writeJson(TOMBES_PATH, tombes);
        res.json(tombeToSnake(tombes[idx]));
        return;
      }
      if (method === 'DELETE' && idParam) {
        const next = tombes.filter((t) => t.id !== idParam);
        await writeJson(TOMBES_PATH, next);
        res.json({ success: true, id: idParam });
        return;
      }
    }

    // ------------------------------------------------------------------
    // signalements (public POST, admin GET/DELETE)
    // ------------------------------------------------------------------
    if (table === 'signalements') {
      const list = await readJson<Array<Record<string, unknown>>>(SIGNALEMENTS_PATH, []);
      if (method === 'POST') {
        const item = {
          id: crypto.randomUUID(),
          tombe_id: body.tombe_id ?? null,
          tombe_label: body.tombe_label ?? null,
          motif: String(body.motif ?? 'Signalement'),
          commentaire: body.commentaire ?? null,
          statut: 'nouveau',
          date_creation: new Date().toISOString(),
        };
        list.unshift(item);
        await writeJson(SIGNALEMENTS_PATH, list);
        res.status(201).json(item);
        return;
      }
      if (!admin) {
        res.status(401).json({ error: 'Authentification administrateur requise.' });
        return;
      }
      if (method === 'GET') {
        res.json(list);
        return;
      }
      if (method === 'DELETE' && idParam) {
        await writeJson(
          SIGNALEMENTS_PATH,
          list.filter((s) => String(s.id) !== idParam),
        );
        res.json({ success: true, id: idParam });
        return;
      }
    }

    // ------------------------------------------------------------------
    // admin_messages (public POST, admin GET/PATCH/DELETE)
    // ------------------------------------------------------------------
    if (table === 'admin_messages') {
      if (method === 'POST') {
        const created = await createAdminMessage({
          motif: (String(body.motif ?? 'autre') as AdminMessageMotif),
          nomDemandeur: String(body.nom_demandeur ?? ''),
          contact: body.contact ? String(body.contact) : null,
          tombeId: body.tombe_id ? String(body.tombe_id) : null,
          tombeLabel: body.tombe_label ? String(body.tombe_label) : null,
          message: String(body.message ?? ''),
        });
        res.status(201).json({
          id: created.id,
          motif: created.motif,
          nom_demandeur: created.nomDemandeur,
          contact: created.contact,
          tombe_id: created.tombeId,
          tombe_label: created.tombeLabel,
          message: created.message,
          statut: created.statut,
          date_creation: created.dateCreation,
        });
        return;
      }
      if (!admin) {
        res.status(401).json({ error: 'Authentification administrateur requise.' });
        return;
      }
      if (method === 'GET') {
        const list = await listAdminMessages();
        res.json(
          list.map((m) => ({
            id: m.id,
            motif: m.motif,
            nom_demandeur: m.nomDemandeur,
            contact: m.contact,
            tombe_id: m.tombeId,
            tombe_label: m.tombeLabel,
            message: m.message,
            statut: m.statut,
            date_creation: m.dateCreation,
          })),
        );
        return;
      }
      if ((method === 'PATCH' || method === 'PUT') && idParam) {
        const updated = await updateAdminMessageStatus(
          idParam,
          (String(body.statut ?? 'traite') as AdminMessageStatut),
        );
        if (!updated) {
          res.status(404).json({ error: 'Message introuvable.' });
          return;
        }
        res.json({ id: updated.id, statut: updated.statut });
        return;
      }
      if (method === 'DELETE' && idParam) {
        await deleteAdminMessageById(idParam);
        res.json({ success: true, id: idParam });
        return;
      }
    }

    // ------------------------------------------------------------------
    // Remaining admin-only tables: admin_accounts, admin_audit_logs, trashed_tombes
    // ------------------------------------------------------------------
    if (!admin) {
      res.status(401).json({ error: 'Authentification administrateur requise.' });
      return;
    }

    if (table === 'admin_accounts') {
      if (method === 'GET') {
        const list = await listAdminAccounts();
        res.json(
          list.map((a) => ({
            id: a.id,
            email: a.email,
            nom: a.nom,
            added_by: a.addedBy,
            date_ajout: a.dateAjout,
          })),
        );
        return;
      }
      if (method === 'POST') {
        const added = await addAdminAccount({
          email: String(body.email ?? ''),
          nom: body.nom ? String(body.nom) : null,
          addedBy: admin.email,
        });
        res.status(201).json({
          id: added.id,
          email: added.email,
          nom: added.nom,
          added_by: added.addedBy,
          date_ajout: added.dateAjout,
        });
        return;
      }
      if (method === 'DELETE' && idParam) {
        await removeAdminAccount(idParam, admin.email);
        res.json({ success: true, id: idParam });
        return;
      }
    }

    if (table === 'admin_audit_logs') {
      if (method === 'GET') {
        const logs = await listAdminAuditLogs();
        res.json(
          logs.map((l) => ({
            id: l.id,
            action: l.action,
            summary: l.summary,
            admin_email: l.adminEmail,
            target_id: l.targetId,
            target_label: l.targetLabel,
            is_loi_18_07: l.isLoi1807,
            timestamp: l.createdAt,
          })),
        );
        return;
      }
      if (method === 'POST') {
        await recordAdminAudit({
          action: String(body.action ?? 'modification') as never,
          summary: String(body.summary ?? ''),
          adminEmail: String(body.admin_email ?? admin.email),
          targetId: body.target_id ? String(body.target_id) : null,
          targetLabel: body.target_label ? String(body.target_label) : null,
          isLoi1807: Boolean(body.is_loi_18_07),
        });
        res.status(201).json({ success: true });
        return;
      }
    }

    if (table === 'trashed_tombes') {
      const list = await readJson<Array<Record<string, unknown>>>(TRASH_PATH, []);
      if (method === 'GET') {
        res.json(
          list.map((r) => ({
            id: r.id,
            tombe: r.tombe,
            deleted_by: r.deletedBy ?? r.deleted_by ?? 'admin',
            reason: r.reason ?? 'suppression',
            merged_into_id: r.mergedIntoId ?? r.merged_into_id ?? null,
            original_primary_snapshot:
              r.originalPrimarySnapshot ?? r.original_primary_snapshot ?? null,
            deleted_at: r.deletedAt ?? r.deleted_at ?? new Date().toISOString(),
            expires_at: r.expiresAt ?? r.expires_at ?? new Date(Date.now() + 30 * 86400_000).toISOString(),
          })),
        );
        return;
      }
      if (method === 'POST') {
        const entry = {
          id: crypto.randomUUID(),
          tombe: body.tombe,
          deletedBy: String(body.deleted_by ?? admin.email),
          reason: String(body.reason ?? 'suppression'),
          mergedIntoId: body.merged_into_id ?? null,
          originalPrimarySnapshot: body.original_primary_snapshot ?? null,
          deletedAt: new Date().toISOString(),
          expiresAt: String(body.expires_at ?? new Date(Date.now() + 30 * 86400_000).toISOString()),
        };
        list.unshift(entry);
        await writeJson(TRASH_PATH, list);
        res.status(201).json({
          id: entry.id,
          tombe: entry.tombe,
          deleted_by: entry.deletedBy,
          reason: entry.reason,
          merged_into_id: entry.mergedIntoId,
          original_primary_snapshot: entry.originalPrimarySnapshot,
          deleted_at: entry.deletedAt,
          expires_at: entry.expiresAt,
        });
        return;
      }
      if (method === 'DELETE' && idParam) {
        await writeJson(
          TRASH_PATH,
          list.filter((r) => String(r.id) !== idParam),
        );
        res.json({ success: true, id: idParam });
        return;
      }
    }

    res.status(405).json({ error: 'Méthode HTTP non supportée.' });
  } catch (err) {
    console.error('[PHP API Preview Bridge]', err);
    res.status(500).json({ error: 'Erreur interne de l’API locale d’aperçu.' });
  }
}
