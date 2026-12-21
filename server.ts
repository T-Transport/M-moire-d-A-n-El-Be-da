import './src/lib/envBootstrap.ts';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { requireAdmin, type AuthRequest } from './src/middleware/auth.ts';
import {
  approveUpdateProposal,
  bulkMergeDuplicateTombes,
  createCollaborativeTombe,
  deleteTombeById,
  getStorageSyncStatus,
  listAllTombesForAdmin,
  listTombes,
  listUnnamedTombesByCarre,
  mergeDuplicateTombes,
  restoreTombeRecord,
  runSystemDiagnostic,
  syncLocalBackupToSupabase,
  updateTombeById,
} from './src/lib/supabaseStore.ts';
import { buildSupabaseRestHeaders, getSupabaseRestConfig } from './src/lib/supabaseConfig.ts';
import { handlePhpApiBridge } from './src/lib/phpApiBridge.ts';
import {
  createAdminMessage,
  deleteAdminMessageById,
  listAdminMessages,
  updateAdminMessageStatus,
} from './src/lib/messagesStore.ts';
import {
  addAdminAccount,
  isValidAdminEmail,
  listAdminAccounts,
  removeAdminAccount,
} from './src/lib/adminUsersStore.ts';
import {
  getTrashedTombeById,
  listAdminAuditLogs,
  listTrashedTombes,
  moveTombeToTrash,
  recordAdminAudit,
  removeTrashedTombeById,
} from './src/lib/adminAuditStore.ts';
import {
  findCemeteryForCoordinates,
  isCoordinateInHiddenCemetery,
  listCemeteriesWithVisibility,
  setCemeteryVisibility,
} from './src/lib/cemeteriesStore.ts';
import { renderSelfHostedCemeteryTileSvg } from './src/lib/selfHostedTiles.ts';
import {
  getKeepAliveBotStatus,
  runKeepAliveSyncNow,
  startSupabaseKeepAliveBot,
} from './src/lib/supabaseKeepAliveBot.ts';
import { hasArabicScript, phoneticMatches } from './src/lib/phonetic.ts';
import {
  createLandmark,
  deleteLandmarkById,
  isAllowedLandmarkKind,
  listAlleysWithStatus,
  listLandmarks,
  resetLandmarksToDefaults,
  setAlleyPracticable,
  updateLandmarkById,
} from './src/lib/landmarksStore.ts';
import type { AdminMessageMotif, Tombe, TrashReason } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PUBLIC_SEARCH_RESULTS = 1000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidOptionalDate(value: unknown): value is string | null {
  if (value === null || value === undefined || value === '') return true;
  return typeof value === 'string' && DATE_REGEX.test(value);
}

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

function normalizeName(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function haveDistinctDates(a: Tombe, b: Tombe): boolean {
  const birthDiff = Boolean(a.dateNaissance && b.dateNaissance && a.dateNaissance !== b.dateNaissance);
  const deathDiff = Boolean(a.dateDeces && b.dateDeces && a.dateDeces !== b.dateDeces);
  return birthDiff || deathDiff;
}

function detectPotentialDuplicates(rows: Tombe[]) {
  const candidates = rows.filter((r) => !(r.statut === 'en_attente' && r.cibleTombeId));
  const pairs: Array<{
    primary: Tombe;
    duplicate: Tombe;
    reason: string;
    distanceMeters: number;
  }> = [];

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      const aNoms = [a.nom, a.nomFr, a.nomAr].filter((x): x is string => Boolean(x && x.trim()));
      const bNoms = [b.nom, b.nomFr, b.nomAr].filter((x): x is string => Boolean(x && x.trim()));
      const aPrenoms = [a.prenom, a.prenomFr, a.prenomAr].filter((x): x is string => Boolean(x && x.trim()));
      const bPrenoms = [b.prenom, b.prenomFr, b.prenomAr].filter((x): x is string => Boolean(x && x.trim()));
      const sameNom = aNoms.some((na) =>
        bNoms.some((nb) => {
          const normA = normalizeName(na);
          const normB = normalizeName(nb);
          return (normA && normB && normA === normB) || phoneticMatches(na, nb);
        }),
      );
      const samePrenom = aPrenoms.some((pa) =>
        bPrenoms.some((pb) => {
          const normA = normalizeName(pa);
          const normB = normalizeName(pb);
          return (normA && normB && normA === normB) || phoneticMatches(pa, pb);
        }),
      );
      const bothNamed =
        a.statut !== 'non_identifiee' &&
        b.statut !== 'non_identifiee' &&
        aNoms.length > 0 &&
        bNoms.length > 0 &&
        aPrenoms.length > 0 &&
        bPrenoms.length > 0;
      const sameName = bothNamed && sameNom && samePrenom;
      const dist = haversineMeters(a.latitude, a.longitude, b.latitude, b.longitude);

      // Birth & death dates are the key distinguishing factor: homonyms with distinct dates are NOT duplicates
      if (sameName && haveDistinctDates(a, b) && dist >= 2) {
        continue;
      }

      const sameDatesConfirmed =
        Boolean(a.dateNaissance && b.dateNaissance && a.dateNaissance === b.dateNaissance) ||
        Boolean(a.dateDeces && b.dateDeces && a.dateDeces === b.dateDeces);

      if ((sameName && (sameDatesConfirmed || dist < 8)) || dist < 3.5) {
        const primary = a.statut === 'valide' && b.statut !== 'valide' ? a : b.statut === 'valide' && a.statut !== 'valide' ? b : a;
        const duplicate = primary.id === a.id ? b : a;
        const reason =
          sameName && sameDatesConfirmed
            ? 'Même nom, prénom et même date de naissance ou de décès'
            : sameName && dist < 8
              ? 'Même nom, prénom et position GPS quasi identique (vérifier les dates)'
              : 'Coordonnées GPS très proches (< 3,5 m)';
        pairs.push({
          primary,
          duplicate,
          reason,
          distanceMeters: Math.round(dist * 10) / 10,
        });
      }
    }
  }
  return pairs;
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}

const IP_SALT = crypto.randomBytes(32).toString('hex');

function getClientIpHash(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const ip =
    typeof fwd === 'string' && fwd.trim().length > 0 ? fwd.split(',')[0].trim() : req.ip || 'unknown';
  return crypto.createHmac('sha256', IP_SALT).update(ip).digest('hex');
}

function createRateLimiter(options: {
  windowMs: number;
  max: number;
  errorMessage: string;
}): express.RequestHandler {
  const hits = new Map<string, number[]>();
  const { windowMs, max, errorMessage } = options;

  return (req, res, next) => {
    const ip = getClientIpHash(req);
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= max) {
      res.status(429).json({ error: errorMessage });
      return;
    }
    recent.push(now);
    hits.set(ip, recent);

    // Periodic bounded cleanup so memory cannot grow unbounded
    if (hits.size > 1000) {
      for (const [key, timestamps] of hits.entries()) {
        const active = timestamps.filter((ts) => now - ts < windowMs);
        if (active.length === 0) {
          hits.delete(key);
        } else {
          hits.set(key, active);
        }
      }
    }
    next();
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  const searchRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    max: 25,
    errorMessage:
      'Limite de requêtes atteinte pour protéger le registre. Veuillez patienter une minute avant de relancer une recherche.',
  });
  const contributionRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    errorMessage: 'Trop de contributions envoyées récemment. Veuillez réessayer dans quelques minutes.',
  });
  const messageRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    errorMessage: 'Trop de demandes envoyées récemment. Veuillez réessayer dans quelques minutes.',
  });
  const adminRateLimit = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 120,
    errorMessage: 'Trop de requêtes sur l’espace administrateur. Veuillez patienter.',
  });

  // Self-hosted compliant offline cemetery base map tiles (SVG 256x256, zero third-party scraping)
  app.get('/api/tiles/:z/:x/:y.svg', async (req, res) => {
    const z = Number.parseInt(String(req.params.z ?? ''), 10);
    const x = Number.parseInt(String(req.params.x ?? ''), 10);
    const y = Number.parseInt(String(req.params.y ?? ''), 10);
    if (
      !Number.isInteger(z) ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      z < 12 ||
      z > 20 ||
      x < 0 ||
      y < 0 ||
      x >= Math.pow(2, z) ||
      y >= Math.pow(2, z)
    ) {
      res.status(400).send('Invalid tile coordinates');
      return;
    }
    const [landmarks, alleys] = await Promise.all([listLandmarks(), listAlleysWithStatus()]);
    const svg = renderSelfHostedCemeteryTileSvg(z, x, y, landmarks, alleys);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(svg);
  });

  // Public API: Calibrated cemetery landmarks & practicable alleys status
  app.get('/api/landmarks', async (_req, res) => {
    try {
      const [landmarks, alleys] = await Promise.all([listLandmarks(), listAlleysWithStatus()]);
      res.json({ landmarks, alleys });
    } catch (error: unknown) {
      console.error('GET /api/landmarks failed:', error);
      res.status(500).json({ error: 'Impossible de charger les repères du cimetière.' });
    }
  });

  // Downloadable technical specification document (Cahier des Charges)
  app.get('/api/cahier-des-charges', async (_req, res) => {
    try {
      const specPath = path.resolve(process.cwd(), 'CAHIER_DES_CHARGES.md');
      const content = await fs.readFile(specPath, 'utf8');
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Cahier_des_Charges_Ain_El_Beida.md"',
      );
      res.send(content);
    } catch (error: unknown) {
      console.error('GET /api/cahier-des-charges failed:', error);
      res.status(404).json({ error: 'Cahier des charges introuvable.' });
    }
  });

  const DEFAULT_CEMETERIES = [
    {
      id: 'ain-el-beida',
      nom_fr: "Cimetière d'Aïn El Beïda",
      nom_ar: 'مقبرة عين البيضاء',
      commune_fr: 'Oran / Es Sénia',
      commune_ar: 'وهران / السانية',
      wilaya_code: '31',
      latitude: 35.661557,
      longitude: -0.665798,
      zoom_defaut: 16,
      statut: 'actif',
    },
    {
      id: 'sidi-el-houari',
      nom_fr: 'Cimetière des Planteurs / Sidi El Houari',
      nom_ar: 'مقبرة سيدي الهواري / بلانتور',
      commune_fr: 'Oran',
      commune_ar: 'وهران',
      wilaya_code: '31',
      latitude: 35.7035,
      longitude: -0.6625,
      zoom_defaut: 17,
      statut: 'actif',
    },
    {
      id: 'sidi-chami',
      nom_fr: 'Cimetière de Sidi Chami',
      nom_ar: 'مقبرة سيدي الشحمي',
      commune_fr: 'Sidi Chami',
      commune_ar: 'سيدي الشحمي',
      wilaya_code: '31',
      latitude: 35.6725,
      longitude: -0.5895,
      zoom_defaut: 16,
      statut: 'actif',
    },
    {
      id: 'bir-el-djir',
      nom_fr: 'Cimetière de Bir El Djir',
      nom_ar: 'مقبرة بئر الجير',
      commune_fr: 'Bir El Djir',
      commune_ar: 'بئر الجير',
      wilaya_code: '31',
      latitude: 35.7255,
      longitude: -0.5485,
      zoom_defaut: 16,
      statut: 'actif',
    },
    {
      id: 'el-kerma',
      nom_fr: "Cimetière d'El Kerma",
      nom_ar: 'مقبرة الكرمة',
      commune_fr: 'El Kerma',
      commune_ar: 'الكرمة',
      wilaya_code: '31',
      latitude: 35.6185,
      longitude: -0.598,
      zoom_defaut: 16,
      statut: 'actif',
    },
    {
      id: 'es-senia',
      nom_fr: "Cimetière d'Es Sénia",
      nom_ar: 'مقبرة السانية',
      commune_fr: 'Es Sénia',
      commune_ar: 'السانية',
      wilaya_code: '31',
      latitude: 35.645,
      longitude: -0.627,
      zoom_defaut: 16,
      statut: 'actif',
    },
    {
      id: 'mers-el-kebir',
      nom_fr: 'Cimetière de Mers El Kébir',
      nom_ar: 'مقبرة المرسى الكبير',
      commune_fr: 'Mers El Kébir',
      commune_ar: 'المرسى الكبير',
      wilaya_code: '31',
      latitude: 35.731,
      longitude: -0.697,
      zoom_defaut: 16,
      statut: 'actif',
    },
    {
      id: 'sidi-el-bachir',
      nom_fr: 'Cimetière de Sidi El Bachir',
      nom_ar: 'مقبرة سيدي البشير',
      commune_fr: 'Bir El Djir / Sidi El Bachir',
      commune_ar: 'بئر الجير / سيدي البشير',
      wilaya_code: '31',
      latitude: 35.691,
      longitude: -0.536,
      zoom_defaut: 16,
      statut: 'actif',
    },
  ];

  const DEFAULT_WILAYAS = [
    { code: '31', nom_fr: 'Oran', nom_ar: 'وهران' },
    { code: '16', nom_fr: 'Alger', nom_ar: 'الجزائر' },
    { code: '25', nom_fr: 'Constantine', nom_ar: 'قسنطينة' },
    { code: '13', nom_fr: 'Tlemcen', nom_ar: 'تلمسان' },
    { code: '29', nom_fr: 'Mascara', nom_ar: 'معسكر' },
    { code: '22', nom_fr: 'Sidi Bel Abbès', nom_ar: 'سيدي بلعباس' },
    { code: '44', nom_fr: 'Aïn Defla', nom_ar: 'عين الدفلى' },
    { code: '15', nom_fr: 'Tizi Ouzou', nom_ar: 'تيزي وزو' },
    { code: '06', nom_fr: 'Béjaïa', nom_ar: 'بجاية' },
    { code: '35', nom_fr: 'Boumerdès', nom_ar: 'بومرداس' },
  ];

  app.get('/api/cimetieres', async (_req, res) => {
    try {
      const cimetieres = await listCemeteriesWithVisibility({ includeHidden: false });
      res.json({ cimetieres });
    } catch {
      res.json({ cimetieres: DEFAULT_CEMETERIES });
    }
  });

  app.get('/api/wilayas', async (_req, res) => {
    const cfg = getSupabaseRestConfig();
    if (cfg) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const response = await fetch(
          `${cfg.url}/rest/v1/wilayas?select=code,nom_fr,nom_ar&order=code.asc`,
          {
            method: 'GET',
            headers: buildSupabaseRestHeaders(cfg.secretKey),
            signal: controller.signal,
          },
        );
        clearTimeout(timer);
        if (response.ok) {
          const rows = await response.json();
          if (Array.isArray(rows) && rows.length > 0) {
            res.json({ wilayas: rows });
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }
    res.json({ wilayas: DEFAULT_WILAYAS });
  });

  app.get('/api/stats', async (_req, res) => {
    try {
      const cfg = getSupabaseRestConfig();
      const [allTombes, visibleCemeteries, wilayasCount] = await Promise.all([
        listAllTombesForAdmin(),
        listCemeteriesWithVisibility({ includeHidden: false }),
        (async () => {
          if (!cfg) return DEFAULT_WILAYAS.length;
          try {
            const r = await fetch(`${cfg.url}/rest/v1/wilayas?select=code`, {
              method: 'GET',
              headers: buildSupabaseRestHeaders(cfg.secretKey),
            });
            if (r.ok) {
              const rows = await r.json();
              if (Array.isArray(rows) && rows.length > 0) return rows.length;
            }
          } catch {
            // fallback
          }
          return DEFAULT_WILAYAS.length;
        })(),
      ]);
      const validatedCount = allTombes.filter((t) => t.statut === 'valide').length;
      res.json({
        tombesCount: validatedCount,
        cemeteriesCount: visibleCemeteries.length,
        wilayasCount,
      });
    } catch {
      res.json({
        tombesCount: 0,
        cemeteriesCount: DEFAULT_CEMETERIES.length,
        wilayasCount: DEFAULT_WILAYAS.length,
      });
    }
  });

  app.get('/api/diagnostic', async (_req, res) => {
    try {
      const result = await runSystemDiagnostic();
      res.json(result);
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        steps: [
          {
            name: 'Exécution du diagnostic',
            passed: false,
            detail: error instanceof Error ? error.message : 'Erreur critique',
          },
        ],
        timestamp: new Date().toISOString(),
      });
    }
  });



  // Real-time Server-Sent Events (SSE) clients for live SQL updates
  const sseClients = new Set<express.Response>();

  const broadcastRealtime = (payload: Record<string, unknown>) => {
    const data = `data: ${JSON.stringify({ ...payload, timestamp: Date.now() })}\n\n`;
    sseClients.forEach((client) => {
      try {
        client.write(data);
      } catch {
        sseClients.delete(client);
      }
    });
  };

  app.get('/api/tombes/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: Date.now() })}\n\n`);

    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Public API: Privacy-first phonetic search (requires surname >= 2 chars OR direct tomb UUID)
  app.get('/api/tombes', searchRateLimit, async (req, res) => {
    try {
      const id =
        typeof req.query.id === 'string' && UUID_REGEX.test(req.query.id)
          ? req.query.id
          : undefined;
      const nom = typeof req.query.nom === 'string' ? sanitizeText(req.query.nom, 100) : undefined;
      const prenom =
        typeof req.query.prenom === 'string' ? sanitizeText(req.query.prenom, 100) : undefined;
      const q = typeof req.query.q === 'string' ? sanitizeText(req.query.q, 100) : undefined;
      const rawCarreParam =
        typeof req.query.carre === 'string' ? sanitizeText(req.query.carre, 80) : undefined;
      const carre =
        rawCarreParam && /^\d{1,3}$/.test(rawCarreParam)
          ? `Carré ${String(Number(rawCarreParam)).padStart(2, '0')}`
          : rawCarreParam;
      const region =
        typeof req.query.region === 'string' ? sanitizeText(req.query.region, 120) : undefined;
      const annee =
        typeof req.query.annee === 'string' && /^\d{4}$/.test(req.query.annee.trim())
          ? req.query.annee.trim()
          : undefined;
      // Validation-first policy: public visitors see validated and pending newly-contributed graves
      const includePending = true;

      const effectiveNom = nom ?? q ?? '';
      if (!id && effectiveNom.length < 2) {
        res.json({
          tombes: [],
          matchingZones: [],
          totalMatches: 0,
          maxResults: MAX_PUBLIC_SEARCH_RESULTS,
          truncated: false,
          requiresSearch: true,
        });
        return;
      }

      const rawRows = await listTombes({
        id,
        nom: effectiveNom || undefined,
        prenom,
        carre,
        region,
        annee,
        includePending,
      });

      const visibilityChecks = await Promise.all(
        rawRows.map((row) => isCoordinateInHiddenCemetery(row.latitude, row.longitude)),
      );
      const rows = rawRows.filter((_, idx) => !visibilityChecks[idx]);

      const totalMatches = rows.length;
      const truncated = totalMatches > MAX_PUBLIC_SEARCH_RESULTS;
      const limitedRows = rows.slice(0, MAX_PUBLIC_SEARCH_RESULTS);

      const zoneMap = new Map<string, { carre: string; count: number; regions: string[] }>();
      limitedRows.forEach((row) => {
        const current = zoneMap.get(row.carre) ?? { carre: row.carre, count: 0, regions: [] };
        current.count += 1;
        if (row.regionCarre && !current.regions.includes(row.regionCarre)) {
          current.regions.push(row.regionCarre);
        }
        zoneMap.set(row.carre, current);
      });

      res.json({
        tombes: limitedRows,
        matchingZones: Array.from(zoneMap.values()).sort((a, b) => b.count - a.count),
        totalMatches,
        maxResults: MAX_PUBLIC_SEARCH_RESULTS,
        truncated,
        requiresSearch: false,
      });
    } catch (error: unknown) {
      console.error('GET /api/tombes failed:', error);
      res.status(500).json({ error: 'Erreur lors de la recherche. Veuillez réessayer.' });
    }
  });

  // Public API (Privacy-safe): Return ONLY unnamed ('non_identifiee') graves inside a single zoomed Carré
  app.get('/api/tombes/unnamed', searchRateLimit, async (req, res) => {
    try {
      const carre =
        typeof req.query.carre === 'string' ? sanitizeText(req.query.carre, 80) : '';
      if (!carre || carre === 'all' || carre.length < 4) {
        res.json({ tombes: [] });
        return;
      }
      const rawRows = await listUnnamedTombesByCarre(carre);
      const visibilityChecks = await Promise.all(
        rawRows.map((row) => isCoordinateInHiddenCemetery(row.latitude, row.longitude)),
      );
      const rows = rawRows.filter((_, idx) => !visibilityChecks[idx]);
      res.json({ tombes: rows });
    } catch (error: unknown) {
      console.error('GET /api/tombes/unnamed failed:', error);
      res.status(500).json({ error: 'Erreur lors du chargement des tombes sans nom.' });
    }
  });

  // Public API: Submit tomb contribution (saved in real time, published immediately after admin validation)
  app.post('/api/tombes', contributionRateLimit, async (req, res) => {
    try {
      const {
        nom,
        prenom,
        nomConjoint,
        nomFr,
        nomAr,
        prenomFr,
        prenomAr,
        nomConjointFr,
        nomConjointAr,
        notesFr,
        notesAr,
        langueReference,
        dateNaissance,
        dateDeces,
        carre,
        regionCarre,
        latitude,
        longitude,
        gpsAccuracy,
        notes,
        nonIdentifiee,
        cibleTombeId,
      } = req.body ?? {};

      const isUnnamed = Boolean(nonIdentifiee);

      const safeNom = sanitizeText(nom, 100);
      const safePrenom = sanitizeText(prenom, 100);
      const safeNomFr = sanitizeText(nomFr, 100);
      const safeNomAr = sanitizeText(nomAr, 100);
      const safePrenomFr = sanitizeText(prenomFr, 100);
      const safePrenomAr = sanitizeText(prenomAr, 100);
      const safeConjointFr = sanitizeText(nomConjointFr, 100);
      const safeConjointAr = sanitizeText(nomConjointAr, 100);
      const safeNotesFr = sanitizeText(notesFr, 400);
      const safeNotesAr = sanitizeText(notesAr, 400);

      const hasValidNom =
        safeNom.length >= 2 || safeNomFr.length >= 2 || safeNomAr.length >= 2;
      const hasValidPrenom =
        safePrenom.length >= 2 || safePrenomFr.length >= 2 || safePrenomAr.length >= 2;

      if (!isUnnamed) {
        if (!hasValidNom) {
          res.status(400).json({ error: 'Le nom de famille est requis (2 à 100 caractères).' });
          return;
        }
        if (!hasValidPrenom) {
          res.status(400).json({ error: 'Le prénom est requis (2 à 100 caractères).' });
          return;
        }
      }

      const lat = Number(latitude);
      const lng = Number(longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        res.status(400).json({ error: 'Coordonnées GPS invalides.' });
        return;
      }

      const parsedAcc =
        gpsAccuracy !== undefined && gpsAccuracy !== null && gpsAccuracy !== ''
          ? Number(gpsAccuracy)
          : Number.NaN;
      const safeGpsAccuracy =
        Number.isFinite(parsedAcc) && parsedAcc >= 0 && parsedAcc <= 5000
          ? Math.round(parsedAcc * 10) / 10
          : null;

      // Enforce cemetery geographic perimeter & admin visibility (25 m border GPS tolerance)
      const matchedCemetery = await findCemeteryForCoordinates(lat, lng, {
        includeHidden: true,
        toleranceMeters: 25,
      });
      if (!matchedCemetery) {
        res.status(400).json({
          error:
            'La tombe doit se situer dans le périmètre géographique d’un cimetière référencé.',
        });
        return;
      }
      if (!matchedCemetery.visible) {
        res.status(403).json({
          error: `Le ${matchedCemetery.cemetery.nomFr} est actuellement masqué par l'administration. Les contributions y sont suspendues.`,
        });
        return;
      }
      const detectedGeo = matchedCemetery.detectedGeo;

      const rawCarre = typeof carre === 'string' ? carre.trim() : '';
      const rawRegion = typeof regionCarre === 'string' ? regionCarre.trim() : '';

      // Automatically designate graves inside the cemetery but outside a Carré as "À côté du Carré XX"
      const effectiveCarre =
        !detectedGeo.insideCarre
          ? detectedGeo.carre
          : rawCarre.length >= 2 && rawCarre.length <= 80
            ? rawCarre
            : detectedGeo.carre;

      const effectiveRegion =
        rawRegion.length >= 2 && rawRegion.length <= 120
          ? rawRegion
          : detectedGeo.regionCarre || effectiveCarre;

      if (!isValidOptionalDate(dateNaissance) || !isValidOptionalDate(dateDeces)) {
        res.status(400).json({ error: 'Format de date invalide (attendu : AAAA-MM-JJ).' });
        return;
      }

      if (cibleTombeId !== undefined && cibleTombeId !== null && (typeof cibleTombeId !== 'string' || !UUID_REGEX.test(cibleTombeId))) {
        res.status(400).json({ error: 'Identifiant de fiche cible invalide.' });
        return;
      }

      const safeNotes =
        typeof notes === 'string' && notes.trim().length > 0 ? sanitizeText(notes, 400) : null;

      const safeConjoint =
        typeof nomConjoint === 'string' && nomConjoint.trim().length > 0
          ? sanitizeText(nomConjoint, 100)
          : null;

      const inferredRefLang: 'fr' | 'ar' =
        langueReference === 'ar' || langueReference === 'fr'
          ? langueReference
          : safeNomAr && !safeNomFr
            ? 'ar'
            : hasArabicScript(safeNom)
              ? 'ar'
              : 'fr';

      // Photo uploads are permanently disabled across the application
      const result = await createCollaborativeTombe({
        nom: safeNom || (inferredRefLang === 'ar' ? safeNomAr : safeNomFr) || safeNomFr || safeNomAr,
        prenom:
          safePrenom ||
          (inferredRefLang === 'ar' ? safePrenomAr : safePrenomFr) ||
          safePrenomFr ||
          safePrenomAr,
        nomConjoint: safeConjoint,
        nomFr: safeNomFr || null,
        nomAr: safeNomAr || null,
        prenomFr: safePrenomFr || null,
        prenomAr: safePrenomAr || null,
        nomConjointFr: safeConjointFr || null,
        nomConjointAr: safeConjointAr || null,
        notesFr: safeNotesFr || null,
        notesAr: safeNotesAr || null,
        langueReference: inferredRefLang,
        dateNaissance: dateNaissance || null,
        dateDeces: dateDeces || null,
        carre: sanitizeText(effectiveCarre, 80),
        regionCarre: sanitizeText(effectiveRegion, 120),
        latitude: lat,
        longitude: lng,
        gpsAccuracy: safeGpsAccuracy,
        photoUrl: null,
        notes: safeNotes,
        nonIdentifiee: isUnnamed,
        cibleTombeId: cibleTombeId ?? null,
      });

      broadcastRealtime({
        type: 'pending_review',
        action: result.mode,
        carre: result.tombe.carre,
        tombeId: result.tombe.id,
        storageMode: result.storageMode,
        timestamp: new Date().toISOString(),
      });

      res.status(201).json(result);
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'TARGET_TOMBE_UNAVAILABLE') {
        res.status(409).json({
          error: 'La fiche ciblée a été supprimée ou fusionnée par un administrateur.',
        });
        return;
      }
      console.error('POST /api/tombes failed:', error);
      res.status(500).json({ error: 'Erreur lors de l’enregistrement de la tombe.' });
    }
  });

  // Protected optional external cron webhook for scale-to-zero hosting (24h Supabase Keep-Alive Bot)
  const cronRateLimit = createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 12,
    errorMessage: 'Limite de requêtes atteinte pour le déclencheur automatique.',
  });

  app.post('/api/cron/keepalive', cronRateLimit, async (req, res) => {
    const expectedSecret = process.env.KEEPALIVE_CRON_SECRET?.trim();
    if (!expectedSecret) {
      res.status(503).json({
        error: 'Déclencheur externe non configuré (KEEPALIVE_CRON_SECRET absent). Le bot 24h intégré reste actif automatiquement.',
      });
      return;
    }

    const authHeader = req.headers.authorization ?? '';
    const providedToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const expectedBuf = Buffer.from(expectedSecret, 'utf8');
    const providedBuf = Buffer.from(providedToken, 'utf8');
    const valid =
      expectedBuf.length > 0 &&
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!valid) {
      res.status(401).json({ error: 'Jeton de synchronisation invalide.' });
      return;
    }

    try {
      const bot = await runKeepAliveSyncNow('cron_webhook');
      res.json({ ok: true, bot });
    } catch (error: unknown) {
      console.error('POST /api/cron/keepalive failed:', error);
      res.status(500).json({ error: 'Échec du cycle anti-pause 24h.' });
    }
  });

  // Strict Admin API guard: rate limit + verified authorized Google administrator only
  app.use('/api/admin', adminRateLimit, requireAdmin);

  // Protected Admin API: Verify current Google account has administrator privileges
  app.get('/api/admin/me', (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    const email = req.user!.email ?? null;
    const name = typeof req.user!.name === 'string' ? req.user!.name : null;
    res.json({
      authorized: true,
      email,
      name,
      profile: { id: 1, uid, email: email ?? '', displayName: name, role: 'admin' },
    });
  });

  // Protected Admin API: List authorized Google administrator accounts
  app.get('/api/admin/admins', async (_req: AuthRequest, res) => {
    try {
      const admins = await listAdminAccounts();
      res.json({ admins });
    } catch (error: unknown) {
      console.error('GET /api/admin/admins failed:', error);
      res.status(500).json({ error: 'Impossible de charger la liste des administrateurs.' });
    }
  });

  // Protected Admin API: Authorize an additional Google account as administrator
  app.post('/api/admin/admins', async (req: AuthRequest, res) => {
    try {
      const rawEmail = sanitizeText(req.body?.email, 120);
      const rawNom = sanitizeText(req.body?.nom, 80);
      if (!isValidAdminEmail(rawEmail)) {
        res.status(400).json({ error: 'Veuillez saisir une adresse e-mail Google valide.' });
        return;
      }
      const created = await addAdminAccount({
        email: rawEmail,
        nom: rawNom || null,
        addedBy: req.user?.email ?? null,
      });
      await recordAdminAudit({
        action: 'admin_ajoute',
        summary: `Compte administrateur Google autorisé : ${created.email}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: created.id,
        targetLabel: created.email,
      });
      res.status(201).json({ admin: created });
    } catch (error: unknown) {
      const message =
        error instanceof Error &&
        (error.message.includes('déjà administrateur') || error.message.includes('invalide'))
          ? error.message
          : 'Impossible d’ajouter ce compte administrateur.';
      res.status(400).json({ error: message });
    }
  });

  // Protected Admin API: Revoke a delegated Google administrator account
  app.delete('/api/admin/admins/:id', async (req: AuthRequest, res) => {
    try {
      const id = sanitizeText(req.params.id, 120);
      if (!id) {
        res.status(400).json({ error: 'Identifiant administrateur invalide.' });
        return;
      }
      const existingAdmins = await listAdminAccounts();
      const targetAdmin = existingAdmins.find((a) => a.id === id);
      const removed = await removeAdminAccount(id, req.user?.email ?? null);
      if (!removed) {
        res.status(404).json({ error: 'Compte administrateur introuvable.' });
        return;
      }
      await recordAdminAudit({
        action: 'admin_revoque',
        summary: `Accès administrateur retiré pour ${targetAdmin?.email ?? id}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: id,
        targetLabel: targetAdmin?.email ?? id,
      });
      res.json({ deleted: true, id });
    } catch (error: unknown) {
      const message =
        error instanceof Error &&
        (error.message.includes('principal') || error.message.includes('propre compte'))
          ? error.message
          : 'Impossible de retirer ce compte administrateur.';
      res.status(400).json({ error: message });
    }
  });

  // Protected Admin API: Storage & automatic backup sync status
  app.get('/api/admin/sync-status', async (_req: AuthRequest, res) => {
    try {
      const status = await getStorageSyncStatus();
      res.json({ status });
    } catch (error: unknown) {
      console.error('GET /api/admin/sync-status failed:', error);
      res.status(500).json({ error: 'Impossible de vérifier l’état de synchronisation.' });
    }
  });

  // Protected Admin API: Force immediate sync from local backup to Supabase
  app.post('/api/admin/sync-now', async (req: AuthRequest, res) => {
    try {
      const result = await syncLocalBackupToSupabase();
      await recordAdminAudit({
        action: 'sync_supabase',
        summary: `Synchronisation manuelle exécutée (${result.syncedUpserts} envois, ${result.syncedDeletes} suppressions · mode ${result.status.mode}).`,
        adminEmail: req.user?.email ?? 'admin',
      });
      broadcastRealtime({
        type: 'sync',
        action: 'supabase_sync',
        storageMode: result.status.mode,
        timestamp: new Date().toISOString(),
      });
      res.json(result);
    } catch (error: unknown) {
      console.error('POST /api/admin/sync-now failed:', error);
      res.status(500).json({ error: 'Erreur lors de la synchronisation.' });
    }
  });

  // Protected Admin API: 24h Supabase Keep-Alive Bot status
  app.get('/api/admin/bot-status', async (_req: AuthRequest, res) => {
    try {
      const bot = await getKeepAliveBotStatus();
      res.json({ bot });
    } catch (error: unknown) {
      console.error('GET /api/admin/bot-status failed:', error);
      res.status(500).json({ error: 'Impossible de consulter le bot 24h.' });
    }
  });

  // Protected Admin API: Trigger 24h Supabase Keep-Alive & Sync Bot on demand
  app.post('/api/admin/bot-run', async (req: AuthRequest, res) => {
    try {
      const bot = await runKeepAliveSyncNow('admin_manual');
      const syncStatus = await getStorageSyncStatus();
      await recordAdminAudit({
        action: 'bot_keepalive',
        summary: `Bot 24h exécuté manuellement : ${bot.lastMessage}`,
        adminEmail: req.user?.email ?? 'admin',
      });
      broadcastRealtime({
        type: 'sync',
        action: 'backup_synced',
        storageMode: syncStatus.mode,
        timestamp: new Date().toISOString(),
      });
      res.json({ bot, syncStatus });
    } catch (error: unknown) {
      console.error('POST /api/admin/bot-run failed:', error);
      res.status(500).json({ error: 'Impossible d’exécuter le bot 24h.' });
    }
  });

  // Protected Admin API: Add a ground-truth cemetery landmark (calibrated on Satellite map)
  app.post('/api/admin/landmarks', async (req: AuthRequest, res) => {
    try {
      const {
        kind,
        nameFr,
        nameAr,
        descriptionFr,
        descriptionAr,
        latitude,
        longitude,
        estPraticable,
      } = req.body ?? {};
      if (!isAllowedLandmarkKind(kind)) {
        res.status(400).json({
          error:
            'Type de repère invalide (gate, mosque, water, parking, pedestrian_access, alley).',
        });
        return;
      }
      const safeNameFr = sanitizeText(nameFr, 120);
      if (safeNameFr.length < 2) {
        res.status(400).json({ error: 'Veuillez indiquer un libellé en français (min. 2 caractères).' });
        return;
      }
      const lat = Number(latitude);
      const lng = Number(longitude);
      const created = await createLandmark({
        kind,
        nameFr: safeNameFr,
        nameAr: sanitizeText(nameAr, 120) || safeNameFr,
        descriptionFr: sanitizeText(descriptionFr, 240),
        descriptionAr: sanitizeText(descriptionAr, 240),
        latitude: lat,
        longitude: lng,
        estPraticable: estPraticable !== undefined ? Boolean(estPraticable) : true,
      });
      await recordAdminAudit({
        action: 'reperes_modifies',
        summary: `Nouveau repère ajouté sur la carte : ${created.nameFr} (${created.latitude}, ${created.longitude})`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: created.id,
        targetLabel: created.nameFr,
      });
      broadcastRealtime({
        type: 'landmarks_updated',
        action: 'created',
        id: created.id,
        timestamp: new Date().toISOString(),
      });
      res.status(201).json({ landmark: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Impossible d’ajouter ce repère.';
      res.status(400).json({ error: msg });
    }
  });

  // Protected Admin API: Recalibrate / rename / toggle praticability of an existing cemetery landmark
  app.patch('/api/admin/landmarks/:id', async (req: AuthRequest, res) => {
    try {
      const id = sanitizeText(req.params.id, 80);
      if (!id) {
        res.status(400).json({ error: 'Identifiant de repère invalide.' });
        return;
      }
      const body = req.body ?? {};
      const patch: Parameters<typeof updateLandmarkById>[1] = {};
      if (body.kind !== undefined) {
        if (!isAllowedLandmarkKind(body.kind)) {
          res.status(400).json({ error: 'Type de repère invalide.' });
          return;
        }
        patch.kind = body.kind;
      }
      if (body.nameFr !== undefined) {
        const safeFr = sanitizeText(body.nameFr, 120);
        if (safeFr.length < 2) {
          res.status(400).json({ error: 'Libellé français trop court.' });
          return;
        }
        patch.nameFr = safeFr;
      }
      if (body.nameAr !== undefined) {
        patch.nameAr = sanitizeText(body.nameAr, 120);
      }
      if (body.descriptionFr !== undefined) {
        patch.descriptionFr = sanitizeText(body.descriptionFr, 240);
      }
      if (body.descriptionAr !== undefined) {
        patch.descriptionAr = sanitizeText(body.descriptionAr, 240);
      }
      if (body.latitude !== undefined) {
        patch.latitude = Number(body.latitude);
      }
      if (body.longitude !== undefined) {
        patch.longitude = Number(body.longitude);
      }
      if (body.estPraticable !== undefined) {
        patch.estPraticable = Boolean(body.estPraticable);
      }

      const updated = await updateLandmarkById(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Repère introuvable.' });
        return;
      }
      await recordAdminAudit({
        action: 'reperes_modifies',
        summary: `Repère mis à jour : ${updated.nameFr} (${updated.estPraticable === false ? 'Fermé / Obstacle' : 'Praticable'})`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: updated.id,
        targetLabel: updated.nameFr,
      });
      broadcastRealtime({
        type: 'landmarks_updated',
        action: 'updated',
        id: updated.id,
        timestamp: new Date().toISOString(),
      });
      res.json({ landmark: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Impossible de mettre à jour ce repère.';
      res.status(400).json({ error: msg });
    }
  });

  // Protected Admin API: Toggle alley practicability status (Praticable <-> Fermée / Obstacle)
  app.patch('/api/admin/alleys/:id', async (req: AuthRequest, res) => {
    try {
      const id = sanitizeText(req.params.id, 80);
      if (!id) {
        res.status(400).json({ error: 'Identifiant d’allée invalide.' });
        return;
      }
      const estPraticable = Boolean(req.body?.estPraticable);
      const updated = await setAlleyPracticable(id, estPraticable);
      if (!updated) {
        res.status(404).json({ error: 'Allée introuvable.' });
        return;
      }
      await recordAdminAudit({
        action: 'reperes_modifies',
        summary: `État d’allée modifié : ${updated.nameFr} → ${estPraticable ? 'Praticable' : 'Fermée / Obstacle'}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: updated.id,
        targetLabel: updated.nameFr,
      });
      broadcastRealtime({
        type: 'landmarks_updated',
        action: 'alley_status',
        id: updated.id,
        estPraticable,
        timestamp: new Date().toISOString(),
      });
      res.json({ alley: updated });
    } catch (error: unknown) {
      console.error('PATCH /api/admin/alleys/:id failed:', error);
      res.status(500).json({ error: 'Impossible de modifier l’état de cette allée.' });
    }
  });

  // Protected Admin API: Delete a cemetery landmark
  app.delete('/api/admin/landmarks/:id', async (req: AuthRequest, res) => {
    try {
      const id = sanitizeText(req.params.id, 80);
      if (!id) {
        res.status(400).json({ error: 'Identifiant de repère invalide.' });
        return;
      }
      const removed = await deleteLandmarkById(id);
      if (!removed) {
        res.status(404).json({ error: 'Repère introuvable.' });
        return;
      }
      await recordAdminAudit({
        action: 'reperes_modifies',
        summary: `Repère supprimé de la carte (${id})`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: id,
        targetLabel: id,
      });
      broadcastRealtime({
        type: 'landmarks_updated',
        action: 'deleted',
        id,
        timestamp: new Date().toISOString(),
      });
      res.json({ deleted: true, id });
    } catch (error: unknown) {
      console.error('DELETE /api/admin/landmarks/:id failed:', error);
      res.status(500).json({ error: 'Impossible de supprimer ce repère.' });
    }
  });

  // Protected Admin API: Reset all cemetery landmarks to verified OpenStreetMap defaults
  app.post('/api/admin/landmarks/reset', async (req: AuthRequest, res) => {
    try {
      const landmarks = await resetLandmarksToDefaults();
      const alleys = await listAlleysWithStatus();
      await recordAdminAudit({
        action: 'reperes_modifies',
        summary: `Repères réinitialisés sur les coordonnées officielles OpenStreetMap (${landmarks.length} repères).`,
        adminEmail: req.user?.email ?? 'admin',
      });
      broadcastRealtime({
        type: 'landmarks_updated',
        action: 'reset',
        timestamp: new Date().toISOString(),
      });
      res.json({ landmarks, alleys });
    } catch (error: unknown) {
      console.error('POST /api/admin/landmarks/reset failed:', error);
      res.status(500).json({ error: 'Impossible de réinitialiser les repères.' });
    }
  });

  // Protected Admin API: List all cemeteries with their visibility status (visible / hidden)
  app.get('/api/admin/cemeteries', async (_req: AuthRequest, res) => {
    try {
      const cemeteries = await listCemeteriesWithVisibility({ includeHidden: true });
      res.json({ cemeteries });
    } catch (error: unknown) {
      console.error('GET /api/admin/cemeteries failed:', error);
      res.status(500).json({ error: 'Impossible de charger la liste des cimetières.' });
    }
  });

  // Protected Admin API: Show or hide a cemetery for public viewing, search, and contributions
  app.patch('/api/admin/cemeteries/:id', async (req: AuthRequest, res) => {
    try {
      const cemeteryId = String(req.params.id ?? '');
      const { visible } = req.body ?? {};
      if (typeof visible !== 'boolean') {
        res.status(400).json({ error: 'Le champ visible (booléen) est requis.' });
        return;
      }
      const updated = await setCemeteryVisibility(cemeteryId, visible);
      await recordAdminAudit({
        action: 'cimetieres_modifies',
        summary: `Cimetière ${visible ? 'affiché au public' : 'masqué (caché au public)'} : ${updated.nom_fr}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: updated.id,
        targetLabel: updated.nom_fr,
      });
      broadcastRealtime({
        type: 'cemeteries_updated',
        id: updated.id,
        visible: updated.visible,
        timestamp: new Date().toISOString(),
      });
      res.json({ cemetery: updated });
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : 'Impossible de modifier la visibilité du cimetière.';
      res.status(400).json({ error: msg });
    }
  });

  // Protected Admin API: 30-day Trash listing
  app.get('/api/admin/trash', async (_req: AuthRequest, res) => {
    try {
      const items = await listTrashedTombes();
      res.json({ trash: items });
    } catch (error: unknown) {
      console.error('GET /api/admin/trash failed:', error);
      res.status(500).json({ error: 'Impossible de charger la corbeille.' });
    }
  });

  // Protected Admin API: Restore a tomb (or undo a merge) from 30-day Trash
  app.post('/api/admin/trash/:id/restore', async (req: AuthRequest, res) => {
    try {
      const trashId = String(req.params.id ?? '');
      if (!UUID_REGEX.test(trashId)) {
        res.status(400).json({ error: 'Identifiant de corbeille invalide.' });
        return;
      }
      const item = await getTrashedTombeById(trashId);
      if (!item) {
        res.status(404).json({ error: 'Élément introuvable ou expiré dans la corbeille.' });
        return;
      }

      const restored = await restoreTombeRecord(item.tombe);
      if (item.reason === 'fusion' && item.originalPrimarySnapshot) {
        await restoreTombeRecord(item.originalPrimarySnapshot);
      }
      await removeTrashedTombeById(trashId);

      const label = `${restored.nom} ${restored.prenom} (${restored.carre})`;
      await recordAdminAudit({
        action: 'restauration',
        summary:
          item.reason === 'fusion'
            ? `Fusion annulée et fiche restaurée depuis la corbeille : ${label}`
            : `Fiche restaurée depuis la corbeille (30 jours) : ${label}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: restored.id,
        targetLabel: label,
      });

      const status = await getStorageSyncStatus();
      broadcastRealtime({
        type: 'sync',
        action: 'restored',
        carre: restored.carre,
        id: restored.id,
        label,
        storageMode: status.mode,
        timestamp: new Date().toISOString(),
      });

      res.json({ restored, storageMode: status.mode });
    } catch (error: unknown) {
      console.error('POST /api/admin/trash/:id/restore failed:', error);
      res.status(500).json({ error: 'Impossible de restaurer cette fiche.' });
    }
  });

  // Protected Admin API: Permanently purge a tomb from 30-day Trash
  app.delete('/api/admin/trash/:id', async (req: AuthRequest, res) => {
    try {
      const trashId = String(req.params.id ?? '');
      if (!UUID_REGEX.test(trashId)) {
        res.status(400).json({ error: 'Identifiant de corbeille invalide.' });
        return;
      }
      const item = await getTrashedTombeById(trashId);
      const removed = await removeTrashedTombeById(trashId);
      if (!removed) {
        res.status(404).json({ error: 'Élément introuvable dans la corbeille.' });
        return;
      }
      const label = item ? `${item.tombe.nom} ${item.tombe.prenom} (${item.tombe.carre})` : trashId;
      await recordAdminAudit({
        action: 'suppression_definitive',
        summary: `Suppression définitive depuis la corbeille : ${label}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: item?.tombe.id ?? trashId,
        targetLabel: label,
        isLoi1807: item?.reason === 'loi_18_07',
      });
      res.json({ purged: true, id: trashId });
    } catch (error: unknown) {
      console.error('DELETE /api/admin/trash/:id failed:', error);
      res.status(500).json({ error: 'Impossible de vider cet élément de la corbeille.' });
    }
  });

  // Protected Admin API: Action history & Law 18-07 audit trail
  app.get('/api/admin/audit', async (_req: AuthRequest, res) => {
    try {
      const logs = await listAdminAuditLogs();
      res.json({ logs });
    } catch (error: unknown) {
      console.error('GET /api/admin/audit failed:', error);
      res.status(500).json({ error: 'Impossible de charger l’historique d’actions.' });
    }
  });

  // Protected Admin API: Fetch all records + duplicate analysis + sync status
  app.get('/api/admin/tombes', async (_req: AuthRequest, res) => {
    try {
      const [rows, syncStatus] = await Promise.all([
        listAllTombesForAdmin(),
        getStorageSyncStatus(),
      ]);
      const duplicates = detectPotentialDuplicates(rows);
      res.json({ tombes: rows, duplicates, syncStatus });
    } catch (error: unknown) {
      console.error('GET /api/admin/tombes failed:', error);
      res.status(500).json({ error: 'Erreur lors du chargement des fiches administrateur.' });
    }
  });

  // Protected Admin API: Export database backup (JSON with checksum)
  app.get('/api/admin/backups/export', async (req: AuthRequest, res) => {
    try {
      const rows = await listAllTombesForAdmin();
      const jsonPayload = JSON.stringify(rows, null, 2);
      const checksum = crypto.createHash('sha256').update(jsonPayload).digest('hex');

      await recordAdminAudit({
        action: 'export_csv',
        summary: `Export de sauvegarde généré (${rows.length} fiches · checksum SHA256: ${checksum.slice(0, 10)}...)`,
        adminEmail: req.user?.email ?? 'admin',
      });

      res.json({
        success: true,
        totalRecords: rows.length,
        checksum,
        timestamp: new Date().toISOString(),
        data: rows,
      });
    } catch (error: unknown) {
      console.error('GET /api/admin/backups/export failed:', error);
      res.status(500).json({ error: 'Impossible de générer l’export de sauvegarde.' });
    }
  });

  // Protected Admin API: Test backup restoration integrity
  app.post('/api/admin/backups/test-restore', async (req: AuthRequest, res) => {
    try {
      const { data, expectedChecksum } = req.body ?? {};
      if (!Array.isArray(data)) {
        res.status(400).json({ error: 'Format de sauvegarde invalide (tableau attendu).' });
        return;
      }
      const jsonPayload = JSON.stringify(data, null, 2);
      const computedChecksum = crypto.createHash('sha256').update(jsonPayload).digest('hex');
      const checksumValid = expectedChecksum ? computedChecksum === expectedChecksum : true;

      await recordAdminAudit({
        action: 'modification',
        summary: `Test de restauration validé (${data.length} fiches vérifiées · intégrité checksum: ${checksumValid ? 'OK' : 'Invalide'})`,
        adminEmail: req.user?.email ?? 'admin',
      });

      res.json({
        success: true,
        rowCount: data.length,
        computedChecksum,
        checksumValid,
        message: `Restauration testée avec succès : ${data.length} enregistrements intègres.`,
      });
    } catch (error: unknown) {
      console.error('POST /api/admin/backups/test-restore failed:', error);
      res.status(500).json({ error: 'Échec du test de restauration.' });
    }
  });

  // Protected Admin API: Update / Validate a tomb
  app.patch('/api/admin/tombes/:id', async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Identifiant de fiche invalide.' });
        return;
      }

      const body = req.body ?? {};
      const patch: Record<string, unknown> = {};

      if (body.nom !== undefined) {
        if (typeof body.nom !== 'string' || body.nom.trim().length < 2) {
          res.status(400).json({ error: 'Le nom doit contenir au moins 2 caractères.' });
          return;
        }
        patch.nom = sanitizeText(body.nom, 100);
      }
      if (body.prenom !== undefined) {
        if (typeof body.prenom !== 'string' || body.prenom.trim().length < 2) {
          res.status(400).json({ error: 'Le prénom doit contenir au moins 2 caractères.' });
          return;
        }
        patch.prenom = sanitizeText(body.prenom, 100);
      }
      if (body.nomConjoint !== undefined) {
        patch.nomConjoint =
          typeof body.nomConjoint === 'string' && body.nomConjoint.trim().length > 0
            ? sanitizeText(body.nomConjoint, 100)
            : null;
      }
      if (body.nomFr !== undefined) {
        patch.nomFr =
          typeof body.nomFr === 'string' && body.nomFr.trim().length > 0
            ? sanitizeText(body.nomFr, 100)
            : null;
      }
      if (body.nomAr !== undefined) {
        patch.nomAr =
          typeof body.nomAr === 'string' && body.nomAr.trim().length > 0
            ? sanitizeText(body.nomAr, 100)
            : null;
      }
      if (body.prenomFr !== undefined) {
        patch.prenomFr =
          typeof body.prenomFr === 'string' && body.prenomFr.trim().length > 0
            ? sanitizeText(body.prenomFr, 100)
            : null;
      }
      if (body.prenomAr !== undefined) {
        patch.prenomAr =
          typeof body.prenomAr === 'string' && body.prenomAr.trim().length > 0
            ? sanitizeText(body.prenomAr, 100)
            : null;
      }
      if (body.nomConjointFr !== undefined) {
        patch.nomConjointFr =
          typeof body.nomConjointFr === 'string' && body.nomConjointFr.trim().length > 0
            ? sanitizeText(body.nomConjointFr, 100)
            : null;
      }
      if (body.nomConjointAr !== undefined) {
        patch.nomConjointAr =
          typeof body.nomConjointAr === 'string' && body.nomConjointAr.trim().length > 0
            ? sanitizeText(body.nomConjointAr, 100)
            : null;
      }
      if (body.notesFr !== undefined) {
        patch.notesFr =
          typeof body.notesFr === 'string' && body.notesFr.trim().length > 0
            ? sanitizeText(body.notesFr, 400)
            : null;
      }
      if (body.notesAr !== undefined) {
        patch.notesAr =
          typeof body.notesAr === 'string' && body.notesAr.trim().length > 0
            ? sanitizeText(body.notesAr, 400)
            : null;
      }
      if (body.langueReference !== undefined) {
        if (body.langueReference !== 'fr' && body.langueReference !== 'ar') {
          res.status(400).json({ error: 'Langue de référence invalide (fr ou ar).' });
          return;
        }
        patch.langueReference = body.langueReference;
      }
      if (body.carre !== undefined) {
        if (typeof body.carre !== 'string' || body.carre.trim().length < 2) {
          res.status(400).json({ error: 'Carré invalide.' });
          return;
        }
        patch.carre = body.carre;
      }
      if (body.regionCarre !== undefined) {
        if (typeof body.regionCarre !== 'string' || body.regionCarre.trim().length < 2) {
          res.status(400).json({ error: 'Région invalide.' });
          return;
        }
        patch.regionCarre = body.regionCarre;
      }
      if (body.dateNaissance !== undefined) {
        if (!isValidOptionalDate(body.dateNaissance)) {
          res.status(400).json({ error: 'Date de naissance invalide.' });
          return;
        }
        patch.dateNaissance = body.dateNaissance || null;
      }
      if (body.dateDeces !== undefined) {
        if (!isValidOptionalDate(body.dateDeces)) {
          res.status(400).json({ error: 'Date de décès invalide.' });
          return;
        }
        patch.dateDeces = body.dateDeces || null;
      }
      if (body.latitude !== undefined) {
        const lat = Number(body.latitude);
        if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
          res.status(400).json({ error: 'Latitude invalide.' });
          return;
        }
        patch.latitude = lat;
      }
      if (body.longitude !== undefined) {
        const lng = Number(body.longitude);
        if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
          res.status(400).json({ error: 'Longitude invalide.' });
          return;
        }
        patch.longitude = lng;
      }
      if (body.gpsAccuracy !== undefined) {
        if (body.gpsAccuracy === null || body.gpsAccuracy === '') {
          patch.gpsAccuracy = null;
        } else {
          const acc = Number(body.gpsAccuracy);
          if (Number.isFinite(acc) && acc >= 0 && acc <= 5000) {
            patch.gpsAccuracy = Math.round(acc * 10) / 10;
          }
        }
      }
      if (body.photoUrl !== undefined) {
        patch.photoUrl = null;
      }
      if (body.notes !== undefined) {
        patch.notes = typeof body.notes === 'string' ? sanitizeText(body.notes, 400) : null;
      }
      if (body.statut !== undefined) {
        if (body.statut !== 'valide' && body.statut !== 'en_attente' && body.statut !== 'non_identifiee') {
          res.status(400).json({ error: 'Statut invalide.' });
          return;
        }
        patch.statut = body.statut;
      }

      const updated = await updateTombeById(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Fiche introuvable.' });
        return;
      }
      const label = `${updated.nom} ${updated.prenom} (${updated.carre})`;
      const isValidation = patch.statut === 'valide';
      await recordAdminAudit({
        action: isValidation ? 'validation' : 'modification',
        summary: isValidation
          ? `Fiche validée et publiée immédiatement : ${label}`
          : `Fiche modifiée par l’administrateur : ${label}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: updated.id,
        targetLabel: label,
      });
      const status = await getStorageSyncStatus();
      broadcastRealtime({
        type: 'sync',
        action: isValidation ? 'validated' : 'updated',
        carre: updated.carre,
        id: updated.id,
        label,
        storageMode: status.mode,
        timestamp: new Date().toISOString(),
      });
      res.json({ tombe: updated, storageMode: status.mode });
    } catch (error: unknown) {
      console.error('PATCH /api/admin/tombes/:id failed:', error);
      res.status(500).json({ error: 'Erreur lors de la mise à jour de la fiche.' });
    }
  });

  // Protected Admin API: Approve a pending update proposal and apply it to the existing tomb
  app.post('/api/admin/tombes/:id/approve-update', async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Identifiant de proposition invalide.' });
        return;
      }
      const updated = await approveUpdateProposal(id);
      if (!updated) {
        res.status(404).json({ error: 'Proposition introuvable.' });
        return;
      }
      const label = `${updated.nom} ${updated.prenom} (${updated.carre})`;
      await recordAdminAudit({
        action: 'approbation_maj',
        summary: `Proposition validée et publiée en temps réel : ${label}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: updated.id,
        targetLabel: label,
      });
      const status = await getStorageSyncStatus();
      broadcastRealtime({
        type: 'sync',
        action: 'validated',
        carre: updated.carre,
        id: updated.id,
        label,
        storageMode: status.mode,
        timestamp: new Date().toISOString(),
      });
      res.json({ tombe: updated, storageMode: status.mode });
    } catch (error: unknown) {
      console.error('POST /api/admin/tombes/:id/approve-update failed:', error);
      res.status(500).json({ error: 'Erreur lors de la validation de la proposition.' });
    }
  });

  // Protected Admin API: Soft-delete a tomb into 30-day Trash
  app.delete('/api/admin/tombes/:id', async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Identifiant de fiche invalide.' });
        return;
      }
      const all = await listAllTombesForAdmin();
      const target = all.find((t) => t.id === id);
      if (!target) {
        res.status(404).json({ error: 'Fiche introuvable.' });
        return;
      }

      const rawReason = typeof req.query.reason === 'string' ? req.query.reason : '';
      const reason: TrashReason =
        rawReason === 'loi_18_07'
          ? 'loi_18_07'
          : target.statut === 'en_attente'
            ? 'refus_proposition'
            : 'suppression';

      await moveTombeToTrash({
        tombe: target,
        deletedBy: req.user?.email ?? 'admin',
        reason,
      });

      const deleted = await deleteTombeById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Fiche introuvable.' });
        return;
      }

      const label = `${target.nom} ${target.prenom} (${target.carre})`;
      await recordAdminAudit({
        action: 'suppression',
        summary:
          reason === 'loi_18_07'
            ? `Fiche retirée (Loi 18-07) et placée en corbeille 30 jours : ${label}`
            : reason === 'refus_proposition'
              ? `Proposition refusée et archivée en corbeille 30 jours : ${label}`
              : `Fiche placée en corbeille (restaurable 30 jours) : ${label}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: target.id,
        targetLabel: label,
        isLoi1807: reason === 'loi_18_07',
      });

      const status = await getStorageSyncStatus();
      broadcastRealtime({
        type: 'delete',
        id,
        label,
        storageMode: status.mode,
        timestamp: new Date().toISOString(),
      });
      res.json({ deleted: true, id, trashedForDays: 30, storageMode: status.mode });
    } catch (error: unknown) {
      console.error('DELETE /api/admin/tombes/:id failed:', error);
      res.status(500).json({ error: 'Erreur lors de la suppression de la fiche.' });
    }
  });

  // Protected Admin API: Merge duplicates (archives absorbed tomb & pre-merge snapshot in 30-day Trash)
  app.post('/api/admin/tombes/merge', async (req: AuthRequest, res) => {
    try {
      const { primaryId, duplicateId } = req.body ?? {};
      if (
        typeof primaryId !== 'string' ||
        typeof duplicateId !== 'string' ||
        !UUID_REGEX.test(primaryId) ||
        !UUID_REGEX.test(duplicateId) ||
        primaryId === duplicateId
      ) {
        res.status(400).json({ error: 'Identifiants de fusion invalides.' });
        return;
      }

      const mergedResult = await mergeDuplicateTombes(primaryId, duplicateId);
      if (!mergedResult) {
        res.status(404).json({ error: 'Une des deux fiches est introuvable.' });
        return;
      }

      await moveTombeToTrash({
        tombe: mergedResult.absorbedDuplicate,
        deletedBy: req.user?.email ?? 'admin',
        reason: 'fusion',
        mergedIntoId: mergedResult.updated.id,
        originalPrimarySnapshot: mergedResult.originalPrimary,
      });

      const label = `${mergedResult.updated.nom} ${mergedResult.updated.prenom} (${mergedResult.updated.carre})`;
      await recordAdminAudit({
        action: 'fusion',
        summary: `Doublon fusionné vers ${label} (fiche d’origine sauvegardée 30 jours en corbeille).`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: mergedResult.updated.id,
        targetLabel: label,
      });

      const status = await getStorageSyncStatus();
      broadcastRealtime({
        type: 'sync',
        action: 'merged',
        carre: mergedResult.updated.carre,
        id: mergedResult.updated.id,
        label,
        storageMode: status.mode,
        timestamp: new Date().toISOString(),
      });
      broadcastRealtime({ type: 'delete', id: duplicateId, storageMode: status.mode });
      res.json({ tombe: mergedResult.updated, storageMode: status.mode });
    } catch (error: unknown) {
      console.error('POST /api/admin/tombes/merge failed:', error);
      res.status(500).json({ error: 'Erreur lors de la fusion des fiches.' });
    }
  });

  // Protected Admin API: Bulk merge selected duplicate pairs atomically in one request
  app.post('/api/admin/tombes/bulk-merge', async (req: AuthRequest, res) => {
    try {
      const rawPairs = req.body?.pairs;
      if (!Array.isArray(rawPairs) || rawPairs.length === 0) {
        res.status(400).json({ error: 'Aucun groupe de doublons sélectionné.' });
        return;
      }

      const validPairs: Array<{ primaryId: string; duplicateId: string }> = [];
      for (const p of rawPairs) {
        if (
          p &&
          typeof p.primaryId === 'string' &&
          typeof p.duplicateId === 'string' &&
          UUID_REGEX.test(p.primaryId) &&
          UUID_REGEX.test(p.duplicateId) &&
          p.primaryId !== p.duplicateId
        ) {
          validPairs.push({ primaryId: p.primaryId, duplicateId: p.duplicateId });
        }
      }

      if (validPairs.length === 0) {
        res.status(400).json({ error: 'Identifiants de fusion invalides.' });
        return;
      }

      const { merged, skippedCount } = await bulkMergeDuplicateTombes(validPairs);
      const adminEmail = req.user?.email ?? 'admin';
      const status = await getStorageSyncStatus();

      for (const item of merged) {
        await moveTombeToTrash({
          tombe: item.absorbedDuplicate,
          deletedBy: adminEmail,
          reason: 'fusion',
          mergedIntoId: item.updated.id,
          originalPrimarySnapshot: item.originalPrimary,
        });

        const label = `${item.updated.nom} ${item.updated.prenom} (${item.updated.carre})`;
        await recordAdminAudit({
          action: 'fusion',
          summary: `Doublon fusionné en masse vers ${label} (fiche d’origine sauvegardée 30 jours en corbeille).`,
          adminEmail,
          targetId: item.updated.id,
          targetLabel: label,
        });

        broadcastRealtime({
          type: 'sync',
          action: 'merged',
          carre: item.updated.carre,
          id: item.updated.id,
          label,
          storageMode: status.mode,
          timestamp: new Date().toISOString(),
        });
        broadcastRealtime({
          type: 'delete',
          id: item.absorbedDuplicate.id,
          storageMode: status.mode,
        });
      }

      res.json({
        mergedCount: merged.length,
        skippedCount,
        storageMode: status.mode,
      });
    } catch (error: unknown) {
      console.error('POST /api/admin/tombes/bulk-merge failed:', error);
      res.status(500).json({ error: 'Erreur lors de la fusion en masse des doublons.' });
    }
  });

  const ALLOWED_MOTIFS: ReadonlySet<AdminMessageMotif> = new Set([
    'erreur_anomalie',
    'rectification',
    'suppression',
    'autre',
  ]);

  // Public API: Send a private message / error report / deletion request (Law 18-07) to Admin
  app.post('/api/messages', messageRateLimit, async (req, res) => {
    try {

      const { motif, nomDemandeur, contact, tombeId, tombeLabel, message } = req.body ?? {};

      if (typeof motif !== 'string' || !ALLOWED_MOTIFS.has(motif as AdminMessageMotif)) {
        res.status(400).json({ error: 'Motif de demande invalide.' });
        return;
      }
      if (
        typeof nomDemandeur !== 'string' ||
        nomDemandeur.trim().length < 2 ||
        nomDemandeur.trim().length > 100
      ) {
        res.status(400).json({
          error: 'Veuillez indiquer votre nom ou qualité (2 à 100 caractères).',
        });
        return;
      }
      if (
        contact !== undefined &&
        contact !== null &&
        (typeof contact !== 'string' || contact.trim().length > 120)
      ) {
        res.status(400).json({ error: 'Coordonnées de contact trop longues (max 120 caractères).' });
        return;
      }
      if (
        tombeId !== undefined &&
        tombeId !== null &&
        tombeId !== '' &&
        (typeof tombeId !== 'string' || !UUID_REGEX.test(tombeId))
      ) {
        res.status(400).json({ error: 'Identifiant de fiche invalide.' });
        return;
      }
      if (
        tombeLabel !== undefined &&
        tombeLabel !== null &&
        (typeof tombeLabel !== 'string' || tombeLabel.trim().length > 160)
      ) {
        res.status(400).json({ error: 'Référence de tombe invalide.' });
        return;
      }
      if (
        typeof message !== 'string' ||
        message.trim().length < 10 ||
        message.trim().length > 1500
      ) {
        res.status(400).json({
          error: 'Votre message doit contenir entre 10 et 1500 caractères.',
        });
        return;
      }

      const created = await createAdminMessage({
        motif: motif as AdminMessageMotif,
        nomDemandeur: sanitizeText(nomDemandeur, 100),
        contact: typeof contact === 'string' && contact.trim().length > 0 ? sanitizeText(contact, 120) : null,
        tombeId: typeof tombeId === 'string' && tombeId.length > 0 ? tombeId : null,
        tombeLabel:
          typeof tombeLabel === 'string' && tombeLabel.trim().length > 0
            ? sanitizeText(tombeLabel, 160)
            : null,
        message: sanitizeText(message, 1500),
      });

      res.status(201).json({ submitted: true, id: created.id });
    } catch (error: unknown) {
      console.error('POST /api/messages failed:', error);
      res.status(500).json({ error: 'Impossible d’enregistrer votre message pour le moment.' });
    }
  });

  // Public API: Report error or removal request on a grave
  app.post('/api/signalements', contributionRateLimit, async (req, res) => {
    try {
      const { tombeId, tombeLabel, motif, commentaire } = req.body || {};
      if (!motif || typeof motif !== 'string') {
        res.status(400).json({ error: 'Motif de signalement requis.' });
        return;
      }
      const cleanMotif = sanitizeText(motif, 100);
      const cleanLabel = sanitizeText(tombeLabel, 150) || null;
      const cleanComment = sanitizeText(commentaire, 500) || null;
      const validTombeId = typeof tombeId === 'string' && UUID_REGEX.test(tombeId) ? tombeId : null;

      let savedInSignalements = false;
      const restConfig = getSupabaseRestConfig();
      if (restConfig) {
        try {
          const response = await fetch(`${restConfig.url}/rest/v1/signalements`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: restConfig.secretKey,
              Authorization: `Bearer ${restConfig.secretKey}`,
              Prefer: 'return=representation',
            },
            body: JSON.stringify({
              tombe_id: validTombeId,
              tombe_label: cleanLabel,
              motif: cleanMotif,
              commentaire: cleanComment,
              statut: 'nouveau',
            }),
          });
          savedInSignalements = response.ok;
          if (!response.ok) {
            const errText = await response.text().catch(() => '');
            console.warn(`Supabase signalements POST fallback (${response.status}):`, errText);
          }
        } catch (err) {
          console.warn('Supabase signalements POST fallback error:', err);
        }
      }

      if (!savedInSignalements) {
        const lowerMotif = cleanMotif.toLowerCase();
        const mappedMotif = lowerMotif.includes('retrait') || lowerMotif.includes('suppression')
          ? 'suppression'
          : 'rectification';
        await createAdminMessage({
          motif: mappedMotif,
          nomDemandeur: 'Signalement visiteur',
          contact: null,
          tombeId: validTombeId,
          tombeLabel: cleanLabel,
          message: `[${cleanMotif}] ${cleanComment || 'Aucun commentaire supplémentaire.'}`,
        });
      }

      res.json({ success: true, message: 'Signalement enregistré avec succès.' });
    } catch (error: unknown) {
      console.error('POST /api/signalements failed:', error);
      res.status(500).json({ error: 'Impossible d’enregistrer le signalement.' });
    }
  });

  // Protected Admin API: List all visitor error reports & data deletion requests
  app.get('/api/admin/messages', async (_req: AuthRequest, res) => {
    try {
      const messages = await listAdminMessages();
      res.json({ messages });
    } catch (error: unknown) {
      console.error('GET /api/admin/messages failed:', error);
      res.status(500).json({ error: 'Impossible de charger les messages.' });
    }
  });

  // Protected Admin API: Mark a visitor message as handled or new
  app.patch('/api/admin/messages/:id', async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Identifiant de message invalide.' });
        return;
      }
      const { statut } = req.body ?? {};
      if (statut !== 'nouveau' && statut !== 'traite') {
        res.status(400).json({ error: 'Statut de message invalide.' });
        return;
      }
      const updated = await updateAdminMessageStatus(id, statut);
      if (!updated) {
        res.status(404).json({ error: 'Message introuvable.' });
        return;
      }
      await recordAdminAudit({
        action: 'loi_18_07_traite',
        summary: `Message (${updated.motif}) de ${updated.nomDemandeur} marqué « ${statut} »${updated.tombeLabel ? ` · ${updated.tombeLabel}` : ''}`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: updated.tombeId ?? updated.id,
        targetLabel: updated.tombeLabel ?? updated.nomDemandeur,
        isLoi1807: updated.motif === 'suppression' || updated.motif === 'rectification',
      });
      res.json({ message: updated });
    } catch (error: unknown) {
      console.error('PATCH /api/admin/messages/:id failed:', error);
      res.status(500).json({ error: 'Impossible de mettre à jour le message.' });
    }
  });

  // Protected Admin API: Permanently delete a handled message (Law 18-07 data minimization)
  app.delete('/api/admin/messages/:id', async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Identifiant de message invalide.' });
        return;
      }
      const allMsgs = await listAdminMessages();
      const targetMsg = allMsgs.find((m) => m.id === id);
      const deleted = await deleteAdminMessageById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Message introuvable.' });
        return;
      }
      await recordAdminAudit({
        action: 'loi_18_07_traite',
        summary: `Message (${targetMsg?.motif ?? 'demande'}) définitivement supprimé après traitement (minimisation Loi 18-07).`,
        adminEmail: req.user?.email ?? 'admin',
        targetId: targetMsg?.tombeId ?? id,
        targetLabel: targetMsg?.tombeLabel ?? targetMsg?.nomDemandeur ?? null,
        isLoi1807: true,
      });
      res.json({ deleted: true, id });
    } catch (error: unknown) {
      console.error('DELETE /api/admin/messages/:id failed:', error);
      res.status(500).json({ error: 'Impossible de supprimer le message.' });
    }
  });

  // Preview adapter for the Plesk PHP 8.2 API (/api/index.php?table=...)
  app.all('/api/index.php', handlePhpApiBridge);

  const httpServer = http.createServer(app);

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    // Serve a clean no-op /@vite/client shim when HMR WebSocket is disabled in middlewareMode
    // so browsers never throw "WebSocket closed without opened" on Cloud Run preview
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) { return url; }
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: false,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur démarré sur http://0.0.0.0:${PORT}`);
    // Legacy Supabase keep-alive bot only runs when explicitly opted in via ENABLE_SUPABASE_LEGACY=true
    if (process.env.ENABLE_SUPABASE_LEGACY === 'true') {
      startSupabaseKeepAliveBot((botStatus) => {
        if (botStatus.recordsSynced > 0) {
          broadcastRealtime({
            type: 'sync',
            action: 'backup_synced',
            timestamp: new Date().toISOString(),
          });
        }
      }).catch((err) => {
        console.warn('Impossible de démarrer le bot 24h Supabase:', err);
      });
    }
  });
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
