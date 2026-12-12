import QRCode from 'qrcode';
import { CEMETERY_PERIMETER, CEMETERY_ZONES } from '../data/cemeteryZones.ts';
import { CEMETERY_ALLEYS, CEMETERY_LANDMARKS } from '../data/cemeteryLandmarks.ts';
import { extractBaseCarreName, formatLifespan } from './geo.ts';
import { translateLocationLabel, type AppLanguage } from './i18n.tsx';
import { getBilingualDisplayParts, type BilingualDisplayLine } from './phonetic.ts';
import type { CemeteryLandmark, MatchingZone, Tombe } from '../types.ts';

function formatBilingualLineText(line: BilingualDisplayLine): string {
  const base = `${line.prenom} ${line.nom}`.trim();
  if (!line.nomConjoint) return base;
  return `${base} (${line.lang === 'ar' ? 'زوجة' : 'épouse'} ${line.nomConjoint})`;
}

export interface OfflineExportPayload {
  lang: AppLanguage;
  searchLabel?: string;
  tombes: Tombe[];
  landmarks?: CemeteryLandmark[];
  matchingZones: MatchingZone[];
  focusedCarre?: string;
}

export type QrExportMode = 'offline_text' | 'share_map_link';

interface CompactSharedRecord {
  n: string; // nom
  p: string; // prenom
  nc?: string; // nomConjoint
  nf?: string; // nomFr
  na?: string; // nomAr
  pf?: string; // prenomFr
  pa?: string; // prenomAr
  ncf?: string; // nomConjointFr
  nca?: string; // nomConjointAr
  lr?: 'fr' | 'ar'; // langueReference
  dn?: string; // dateNaissance
  dd?: string; // dateDeces
  c: string; // carre
  r: string; // regionCarre
  la: number; // latitude
  lo: number; // longitude
  nt?: string; // notes
  u?: 1; // non_identifiee
}

interface CompactSharedEnvelope {
  v: 1;
  q?: string;
  t: CompactSharedRecord[];
}

export interface DecodedOfflineCard {
  searchLabel: string;
  tombes: Tombe[];
  matchingZones: MatchingZone[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForInlineScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function slugifyFilename(value: string): string {
  const cleaned = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'plan-cimetiere';
}

export function buildExportFilename(prefix: string, searchLabel: string | undefined, ext: string): string {
  const datePart = new Date().toISOString().slice(0, 10);
  const queryPart = searchLabel?.trim() ? `-${slugifyFilename(searchLabel)}` : '';
  return `${prefix}-ain-el-beida${queryPart}-${datePart}.${ext}`;
}

/**
 * Builds a 100% offline, human-readable text payload directly inside the QR code.
 * Readable by ANY phone camera in Airplane Mode without internet or launching the app.
 */
export function buildOfflineQrText(payload: OfflineExportPayload): string {
  const { lang, searchLabel, tombes, matchingZones } = payload;
  const isAr = lang === 'ar';
  const lines: string[] = [];

  lines.push(isAr ? 'مقبرة عين البيضاء - وهران' : "CIMETIÈRE D'AÏN EL BEÏDA (ORAN)");

  if (searchLabel?.trim()) {
    lines.push(isAr ? `البحث: ${searchLabel.trim()}` : `Recherche : ${searchLabel.trim()}`);
  }

  if (tombes.length === 0) {
    lines.push(
      isAr
        ? 'خريطة المقبرة الكاملة (103 مربعات)'
        : 'Plan général du cimetière (103 carrés délimités)',
    );
    lines.push('GPS: 35.66080, -0.66120');
    lines.push('https://maps.google.com/?q=35.66080,-0.66120');
    return lines.join('\n');
  }

  if (matchingZones.length > 0) {
    const zoneNames = matchingZones
      .slice(0, 5)
      .map((z) => `${translateLocationLabel(z.carre, lang)} (${z.count})`)
      .join(', ');
    lines.push(isAr ? `المناطق: ${zoneNames}` : `Zones : ${zoneNames}`);
  }

  lines.push('---');

  const maxItems = 7;
  tombes.slice(0, maxItems).forEach((t, idx) => {
    const parts = getBilingualDisplayParts(t);
    const title =
      t.statut === 'non_identifiee'
        ? isAr
          ? 'قبر غير معرّف'
          : 'Tombe non identifiée'
        : formatBilingualLineText(parts.primaryLine);
    const secondary =
      t.statut !== 'non_identifiee' && parts.secondaryLine
        ? formatBilingualLineText(parts.secondaryLine)
        : '';
    const carreLabel = translateLocationLabel(t.carre, lang);
    const lat = t.latitude.toFixed(5);
    const lng = t.longitude.toFixed(5);
    const year = t.dateDeces?.slice(0, 4);
    const yearSuffix = year ? ` (${year})` : '';
    lines.push(`${idx + 1}. ${title}${yearSuffix}`);
    if (secondary) {
      lines.push(`   ${secondary}`);
    }
    lines.push(`   ${carreLabel} | GPS: ${lat}, ${lng}`);
    if (idx < 2) {
      lines.push(`   https://maps.google.com/?q=${lat},${lng}`);
    }
  });

  if (tombes.length > maxItems) {
    const extra = tombes.length - maxItems;
    lines.push(isAr ? `+ ${extra} نتائج أخرى` : `+ ${extra} autre(s) résultat(s)`);
  }

  return lines.join('\n');
}

function base64UrlEncodeUtf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeUtf8(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Builds a compact self-contained URL hash (#carte=...) so opening the shared link
 * or scanning the QR renders the exact map + search results immediately (even offline in PWA).
 */
export function buildShareableOfflineCardUrl(payload: OfflineExportPayload): string {
  const envelope: CompactSharedEnvelope = {
    v: 1,
    q: payload.searchLabel?.trim().slice(0, 60) || undefined,
    t: payload.tombes.slice(0, 12).map((t) => {
      const rec: CompactSharedRecord = {
        n: t.nom.slice(0, 40),
        p: t.prenom.slice(0, 40),
        c: t.carre.slice(0, 40),
        r: t.regionCarre.slice(0, 50),
        la: Number(t.latitude.toFixed(6)),
        lo: Number(t.longitude.toFixed(6)),
      };
      if (t.nomConjoint) rec.nc = t.nomConjoint.slice(0, 40);
      if (t.nomFr) rec.nf = t.nomFr.slice(0, 40);
      if (t.nomAr) rec.na = t.nomAr.slice(0, 40);
      if (t.prenomFr) rec.pf = t.prenomFr.slice(0, 40);
      if (t.prenomAr) rec.pa = t.prenomAr.slice(0, 40);
      if (t.nomConjointFr) rec.ncf = t.nomConjointFr.slice(0, 40);
      if (t.nomConjointAr) rec.nca = t.nomConjointAr.slice(0, 40);
      if (t.langueReference) rec.lr = t.langueReference;
      if (t.dateNaissance) rec.dn = t.dateNaissance.slice(0, 10);
      if (t.dateDeces) rec.dd = t.dateDeces.slice(0, 10);
      if (t.notes) rec.nt = t.notes.slice(0, 80);
      if (t.statut === 'non_identifiee') rec.u = 1;
      return rec;
    }),
  };

  const encoded = base64UrlEncodeUtf8(JSON.stringify(envelope));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#carte=${encoded}`;
}

export function decodeOfflineShareHash(hash: string): DecodedOfflineCard | null {
  try {
    const prefix = '#carte=';
    if (!hash || !hash.startsWith(prefix)) return null;
    const raw = hash.slice(prefix.length).trim();
    if (!raw || raw.length > 6000) return null;

    const parsed = JSON.parse(base64UrlDecodeUtf8(raw)) as Partial<CompactSharedEnvelope>;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.t)) return null;

    const tombes: Tombe[] = [];
    for (let i = 0; i < Math.min(parsed.t.length, 20); i++) {
      const item = parsed.t[i];
      if (!item || typeof item !== 'object') continue;
      const lat = Number(item.la);
      const lng = Number(item.lo);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 35.5 || lat > 35.8 || lng < -0.9 || lng > -0.4) {
        continue;
      }
      const nom = typeof item.n === 'string' ? item.n.trim().slice(0, 100) : '';
      const prenom = typeof item.p === 'string' ? item.p.trim().slice(0, 100) : '';
      const carre = typeof item.c === 'string' ? item.c.trim().slice(0, 80) : 'Carré';
      const regionCarre = typeof item.r === 'string' ? item.r.trim().slice(0, 120) : carre;
      tombes.push({
        id: `offline-shared-${i}-${Math.round(lat * 1e5)}`,
        nom: nom || 'NON IDENTIFIÉE',
        prenom: prenom || '',
        nomConjoint: typeof item.nc === 'string' ? item.nc.trim().slice(0, 80) || null : null,
        nomFr: typeof item.nf === 'string' ? item.nf.trim().slice(0, 80) || null : null,
        nomAr: typeof item.na === 'string' ? item.na.trim().slice(0, 80) || null : null,
        prenomFr: typeof item.pf === 'string' ? item.pf.trim().slice(0, 80) || null : null,
        prenomAr: typeof item.pa === 'string' ? item.pa.trim().slice(0, 80) || null : null,
        nomConjointFr: typeof item.ncf === 'string' ? item.ncf.trim().slice(0, 80) || null : null,
        nomConjointAr: typeof item.nca === 'string' ? item.nca.trim().slice(0, 80) || null : null,
        langueReference: item.lr === 'ar' || item.lr === 'fr' ? item.lr : undefined,
        dateNaissance: typeof item.dn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dn) ? item.dn : null,
        dateDeces: typeof item.dd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dd) ? item.dd : null,
        carre,
        regionCarre,
        latitude: lat,
        longitude: lng,
        photoUrl: null,
        notes: typeof item.nt === 'string' ? item.nt.trim().slice(0, 200) : null,
        statut: item.u === 1 ? 'non_identifiee' : 'valide',
        cibleTombeId: null,
        dateAjout: new Date().toISOString(),
      });
    }

    const zoneMap = new Map<string, MatchingZone>();
    tombes.forEach((t) => {
      const curr = zoneMap.get(t.carre) ?? { carre: t.carre, count: 0, regions: [] };
      curr.count += 1;
      if (t.regionCarre && !curr.regions.includes(t.regionCarre)) {
        curr.regions.push(t.regionCarre);
      }
      zoneMap.set(t.carre, curr);
    });

    return {
      searchLabel: typeof parsed.q === 'string' ? parsed.q.trim().slice(0, 80) : '',
      tombes,
      matchingZones: Array.from(zoneMap.values()).sort((a, b) => b.count - a.count),
    };
  } catch {
    return null;
  }
}

export async function generateQrCodeDataUrl(content: string, width = 320): Promise<string> {
  return QRCode.toDataURL(content, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#14532D',
      light: '#FFFFFF',
    },
  });
}

// Shared accurate projection helper for Cimetière d'Aïn El Beïda
interface MapProjector {
  project: (lat: number, lng: number) => [number, number];
  metersPerPixel: number;
}

function createCemeteryProjector(
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  padding: number,
): MapProjector {
  const cosLat = Math.cos((35.6608 * Math.PI) / 180);
  const allPoints: [number, number][] = [
    ...CEMETERY_PERIMETER,
    ...CEMETERY_ZONES.flatMap((z) => z.coordinates),
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const [lat, lng] of allPoints) {
    const x = lng * cosLat;
    const y = lat;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const spanX = maxX - minX || 1e-4;
  const spanY = maxY - minY || 1e-4;
  const innerW = boxW - padding * 2;
  const innerH = boxH - padding * 2;
  const scale = Math.min(innerW / spanX, innerH / spanY);
  const drawnW = spanX * scale;
  const drawnH = spanY * scale;
  const offsetX = boxX + (boxW - drawnW) / 2;
  const offsetY = boxY + (boxH - drawnH) / 2;

  const project = (lat: number, lng: number): [number, number] => {
    const px = offsetX + (lng * cosLat - minX) * scale;
    const py = offsetY + (maxY - lat) * scale;
    return [px, py];
  };

  // 1 degree latitude ≈ 111,320 meters
  const metersPerPixel = 111320 / scale;
  return { project, metersPerPixel };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

/**
 * Renders a crisp 1600x1120 HD PNG poster of the authentic Cimetière d'Aïn El Beïda plan
 * with all 103 Carrés, highlighted search matches, numbered pins, directory, and embedded QR code.
 * 100% offline, zero CORS issues, ready for download, printing, or WhatsApp sharing.
 */
export async function renderCemeteryMapPoster(
  payload: OfflineExportPayload,
  qrDataUrl: string,
): Promise<{ dataUrl: string; blob: Blob }> {
  const W = 1600;
  const H = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponible.');
  }

  const { lang, searchLabel, tombes, matchingZones } = payload;
  const isAr = lang === 'ar';

  // Background paper
  ctx.fillStyle = '#F7F6F2';
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent line
  ctx.fillStyle = '#14532D';
  ctx.fillRect(0, 0, W, 8);

  // Header band
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 8, W, 108);
  ctx.strokeStyle = '#E4E2DC';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 116);
  ctx.lineTo(W, 116);
  ctx.stroke();

  // Header titles
  ctx.textAlign = 'left';
  ctx.fillStyle = '#18181B';
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    isAr ? 'مقبرة عين البيضاء — وهران (خريطة بدون إنترنت)' : "Cimetière d'Aïn El Beïda — Oran",
    40,
    54,
  );

  ctx.fillStyle = '#52525B';
  ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
  const subtitle =
    tombes.length > 0
      ? isAr
        ? `نتائج البحث${searchLabel ? ` « ${searchLabel} »` : ''} · ${tombes.length} قبر · ${matchingZones.length} مربع مطابق`
        : `Plan & résultats${searchLabel ? ` « ${searchLabel} »` : ''} · ${tombes.length} tombe(s) · ${matchingZones.length} zone(s) correspondante(s)`
      : isAr
        ? 'الخريطة الكاملة للمقبرة · 103 مربعات محددة · قابلة للقراءة والطباعة بدون إنترنت'
        : 'Plan complet du cimetière · 103 carrés délimités · Lisible et partageable hors-ligne';
  ctx.fillText(truncateText(ctx, subtitle, 1080), 40, 88);

  // Right header metadata
  ctx.textAlign = 'right';
  ctx.fillStyle = '#14532D';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(isAr ? 'ذاكرة عين البيضاء' : "Mémoire d'Aïn El Beïda", W - 40, 52);
  ctx.fillStyle = '#71717A';
  ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
  const dateFormatted = new Date().toLocaleDateString(isAr ? 'ar-DZ' : 'fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  ctx.fillText(dateFormatted, W - 40, 82);
  ctx.textAlign = 'left';

  // Map frame (left column)
  const mapX = 36;
  const mapY = 140;
  const mapW = 1030;
  const mapH = 910;

  drawRoundedRect(ctx, mapX, mapY, mapW, mapH, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#D4D0C5';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Soft cartographic grid background inside map frame
  ctx.save();
  drawRoundedRect(ctx, mapX + 1, mapY + 1, mapW - 2, mapH - 2, 19);
  ctx.clip();

  ctx.fillStyle = '#FAF9F5';
  ctx.fillRect(mapX, mapY, mapW, mapH);

  ctx.strokeStyle = '#EFECE6';
  ctx.lineWidth = 1;
  for (let gx = mapX + 40; gx < mapX + mapW; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, mapY);
    ctx.lineTo(gx, mapY + mapH);
    ctx.stroke();
  }
  for (let gy = mapY + 40; gy < mapY + mapH; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(mapX, gy);
    ctx.lineTo(mapX + mapW, gy);
    ctx.stroke();
  }

  const { project, metersPerPixel } = createCemeteryProjector(mapX, mapY + 10, mapW, mapH - 72, 42);

  // Cemetery Perimeter polygon
  ctx.beginPath();
  CEMETERY_PERIMETER.forEach(([lat, lng], idx) => {
    const [px, py] = project(lat, lng);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = '#EFECE2';
  ctx.fill();
  ctx.strokeStyle = '#14532D';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Matching Carrés lookup set (resolves "À côté du Carré XX" -> "Carré XX")
  const matchedBaseNames = new Set(matchingZones.map((z) => extractBaseCarreName(z.carre)));
  tombes.forEach((t) => matchedBaseNames.add(extractBaseCarreName(t.carre)));

  // Draw all 103 Carrés
  CEMETERY_ZONES.forEach((zone) => {
    const isMatch = matchedBaseNames.has(zone.name);
    ctx.beginPath();
    zone.coordinates.forEach(([lat, lng], idx) => {
      const [px, py] = project(lat, lng);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();

    if (isMatch) {
      ctx.fillStyle = 'rgba(22, 163, 74, 0.32)';
      ctx.fill();
      ctx.strokeStyle = '#14532D';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = '#B8B3A6';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Label each Carré with its code
    const [cx, cy] = project(zone.center[0], zone.center[1]);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isMatch) {
      ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#052E16';
      ctx.fillText(`C${zone.code}`, cx, cy);
    } else {
      ctx.font = '600 9px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#6B6A64';
      ctx.fillText(zone.code, cx, cy);
    }
  });

  // Draw authentic OSM internal avenues
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 4]);
  CEMETERY_ALLEYS.forEach((alley) => {
    ctx.beginPath();
    alley.coordinates.forEach(([lat, lng], idx) => {
      const [px, py] = project(lat, lng);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  });
  ctx.restore();

  // Draw calibrated landmarks (entrances, mosque, water points, parkings)
  const posterLandmarks =
    payload.landmarks && payload.landmarks.length > 0 ? payload.landmarks : CEMETERY_LANDMARKS;
  posterLandmarks.forEach((lm) => {
    const [px, py] = project(lm.latitude, lm.longitude);
    const fill =
      lm.kind === 'gate'
        ? '#B45309'
        : lm.kind === 'mosque'
          ? '#14532D'
          : lm.kind === 'water'
            ? '#0284C7'
            : '#334155';
    const badge = lm.kind === 'gate' ? 'E' : lm.kind === 'mosque' ? 'M' : lm.kind === 'parking' ? 'P' : '•';
    ctx.beginPath();
    ctx.arc(px, py, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 8.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, px, py + 0.4);
  });

  // Draw numbered pins for matching tombes
  tombes.slice(0, 30).forEach((t, idx) => {
    const [px, py] = project(t.latitude, t.longitude);
    // Outer halo
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(234, 88, 12, 0.24)';
    ctx.fill();

    // Solid marker circle
    ctx.beginPath();
    ctx.arc(px, py, 11.5, 0, Math.PI * 2);
    ctx.fillStyle = '#EA580C';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Number inside pin
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), px, py + 0.5);
  });

  // Compass rose (top-right inside map frame)
  const compX = mapX + mapW - 56;
  const compY = mapY + 56;
  ctx.beginPath();
  ctx.arc(compX, compY, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.strokeStyle = '#D4D0C5';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(compX, compY - 17);
  ctx.lineTo(compX + 6, compY + 2);
  ctx.lineTo(compX, compY - 2);
  ctx.lineTo(compX - 6, compY + 2);
  ctx.closePath();
  ctx.fillStyle = '#14532D';
  ctx.fill();

  ctx.fillStyle = '#14532D';
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', compX, compY + 13);

  // Scale bar & Legend bar at bottom of map frame
  const legY = mapY + mapH - 56;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fillRect(mapX, legY, mapW, 56);
  ctx.strokeStyle = '#E4E2DC';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mapX, legY);
  ctx.lineTo(mapX + mapW, legY);
  ctx.stroke();

  // Scale bar (200 m)
  const barPx = Math.max(40, Math.min(180, Math.round(200 / metersPerPixel)));
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(mapX + 24, legY + 34);
  ctx.lineTo(mapX + 24 + barPx, legY + 34);
  ctx.moveTo(mapX + 24, legY + 28);
  ctx.lineTo(mapX + 24, legY + 38);
  ctx.moveTo(mapX + 24 + barPx, legY + 28);
  ctx.lineTo(mapX + 24 + barPx, legY + 38);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#27272A';
  ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('0', mapX + 21, legY + 22);
  ctx.fillText('200 m', mapX + 10 + barPx, legY + 22);

  // Legend entries
  let lx = mapX + 24 + barPx + 48;
  const ly = legY + 32;

  ctx.fillStyle = 'rgba(22, 163, 74, 0.35)';
  ctx.strokeStyle = '#14532D';
  ctx.lineWidth = 2;
  ctx.fillRect(lx, ly - 11, 18, 14);
  ctx.strokeRect(lx, ly - 11, 18, 14);
  ctx.fillStyle = '#27272A';
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(isAr ? 'مربع مطابق للبحث' : 'Carré correspondant', lx + 26, ly);

  lx += 205;
  ctx.beginPath();
  ctx.arc(lx + 8, ly - 4, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#EA580C';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('1', lx + 8, ly - 0.5);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27272A';
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(isAr ? 'موقع القبر (مرقّم)' : 'Emplacement de tombe (numéroté)', lx + 24, ly);

  lx += 265;
  ctx.strokeStyle = '#14532D';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 4);
  ctx.lineTo(lx + 20, ly - 4);
  ctx.stroke();
  ctx.fillStyle = '#27272A';
  ctx.fillText(isAr ? 'حدود المقبرة' : 'Périmètre du cimetière', lx + 28, ly);

  ctx.restore();

  // Right Column: Directory & Embedded QR Code
  const panelX = mapX + mapW + 24;
  const panelY = mapY;
  const panelW = W - panelX - 36;
  const panelH = mapH;

  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#D4D0C5';
  ctx.lineWidth = 2;
  ctx.stroke();

  let cursorY = panelY + 34;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#14532D';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    tombes.length > 0
      ? isAr
        ? 'قائمة النتائج والإحداثيات'
        : 'Résultats & Coordonnées GPS'
      : isAr
        ? 'معلومات المقبرة'
        : 'Repères du Cimetière',
    panelX + 24,
    cursorY,
  );
  cursorY += 14;

  ctx.strokeStyle = '#EFECE6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(panelX + 24, cursorY);
  ctx.lineTo(panelX + panelW - 24, cursorY);
  ctx.stroke();
  cursorY += 24;

  const qrBlockH = 224;
  const maxListBottom = panelY + panelH - qrBlockH - 22;

  if (tombes.length === 0) {
    ctx.fillStyle = '#3F3F46';
    ctx.font = '500 15px "Plus Jakarta Sans", system-ui, sans-serif';
    const infoLines = isAr
      ? [
          '• المساحة: 130 هكتارًا — وهران',
          '• 103 مربعات مرقمة على الخريطة',
          '• إحداثيات المركز: 35.66080, -0.66120',
          '• امسح رمز QR أدناه للوصول السريع',
          '  أو لفتح الموقع بدون الحاجة للبحث.',
        ]
      : [
          '• Superficie : 130 hectares — Oran',
          '• 103 carrés délimités et numérotés',
          '• Centre GPS : 35.66080, -0.66120',
          '• Utilisez la recherche par nom de famille',
          '  pour générer une carte ciblée avec',
          '  les emplacements exacts des sépultures.',
        ];
    infoLines.forEach((line) => {
      ctx.fillText(line, panelX + 24, cursorY);
      cursorY += 28;
    });
  } else {
    // Zones line
    if (matchingZones.length > 0) {
      ctx.fillStyle = '#14532D';
      ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      const zonesStr = matchingZones
        .slice(0, 4)
        .map((z) => `${translateLocationLabel(z.carre, lang)} (${z.count})`)
        .join(' · ');
      ctx.fillText(
        truncateText(ctx, `${isAr ? 'المناطق' : 'Zones'} : ${zonesStr}`, panelW - 48),
        panelX + 24,
        cursorY,
      );
      cursorY += 24;
    }

    const rowHeight = 76;
    const maxRows = Math.max(1, Math.floor((maxListBottom - cursorY) / rowHeight));
    const shown = tombes.slice(0, maxRows);

    shown.forEach((t, idx) => {
      // Number badge
      ctx.beginPath();
      ctx.arc(panelX + 36, cursorY + 12, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#EA580C';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), panelX + 36, cursorY + 12.5);

      const parts = getBilingualDisplayParts(t);
      const isUnnamedRow = t.statut === 'non_identifiee';
      const primaryTitle = isUnnamedRow
        ? isAr
          ? 'قبر غير معرّف'
          : 'Tombe non identifiée'
        : formatBilingualLineText(parts.primaryLine);
      const secondaryTitle =
        !isUnnamedRow && parts.secondaryLine
          ? formatBilingualLineText(parts.secondaryLine)
          : '';

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.direction = isUnnamedRow ? (isAr ? 'rtl' : 'ltr') : parts.primaryLine.dir;
      ctx.fillStyle = '#18181B';
      ctx.font = '700 14.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, primaryTitle, panelW - 82), panelX + 58, cursorY + 10);

      let subOffset = 0;
      if (secondaryTitle && parts.secondaryLine) {
        ctx.direction = parts.secondaryLine.dir;
        ctx.fillStyle = '#52525B';
        ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(truncateText(ctx, secondaryTitle, panelW - 82), panelX + 58, cursorY + 27);
        subOffset = 16;
      }

      ctx.direction = isAr ? 'rtl' : 'ltr';
      const zoneLine = `${translateLocationLabel(t.carre, lang)} · ${translateLocationLabel(t.regionCarre, lang)}`;
      ctx.fillStyle = '#14532D';
      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, zoneLine, panelW - 82), panelX + 58, cursorY + 29 + subOffset);

      ctx.direction = 'ltr';
      const lifespan = formatLifespan(t.dateNaissance, t.dateDeces);
      const gpsLine = `${t.latitude.toFixed(5)}, ${t.longitude.toFixed(5)}${lifespan && !isUnnamedRow ? ` · ${lifespan}` : ''}`;
      ctx.fillStyle = '#71717A';
      ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(truncateText(ctx, gpsLine, panelW - 82), panelX + 58, cursorY + 45 + subOffset);
      ctx.restore();

      cursorY += rowHeight;
      if (idx < shown.length - 1) {
        ctx.strokeStyle = '#F4F3EE';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(panelX + 24, cursorY - 6);
        ctx.lineTo(panelX + panelW - 24, cursorY - 6);
        ctx.stroke();
      }
    });

    if (tombes.length > shown.length) {
      ctx.fillStyle = '#52525B';
      ctx.font = '600 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        isAr
          ? `+ ${tombes.length - shown.length} نتائج أخرى (مضمنة في الملف التفاعلي)`
          : `+ ${tombes.length - shown.length} autre(s) fiche(s) dans le fichier HTML hors-ligne`,
        panelX + 24,
        cursorY + 6,
      );
    }
  }

  // Embedded QR Code Card at bottom of right panel
  const qrBoxY = panelY + panelH - qrBlockH - 16;
  drawRoundedRect(ctx, panelX + 20, qrBoxY, panelW - 40, qrBlockH, 16);
  ctx.fillStyle = '#F7F6F2';
  ctx.fill();
  ctx.strokeStyle = '#D4D0C5';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const qrImg = await loadImage(qrDataUrl);
  const qrSize = 180;
  const qrX = panelX + 36;
  const qrY = qrBoxY + (qrBlockH - qrSize) / 2;
  drawRoundedRect(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  const tx = qrX + qrSize + 22;
  const maxTw = panelX + panelW - 36 - tx;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#14532D';
  ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(isAr ? 'رمز QR بدون إنترنت' : 'QR Code Hors-Ligne', tx, qrBoxY + 52);

  ctx.fillStyle = '#3F3F46';
  ctx.font = '500 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  const qrHints = isAr
    ? ['امسح الرمز بأي هاتف', 'لعرض المربعات وإحداثيات', 'GPS فورًا بدون تشغيل', 'التطبيق أو إنترنت.']
    : [
        'Scannez avec l’appareil',
        'photo de n’importe quel',
        'téléphone pour lire les',
        'zones et coordonnées GPS',
        'sans lancer l’application.',
      ];
  qrHints.forEach((line, i) => {
    ctx.fillText(truncateText(ctx, line, maxTw), tx, qrBoxY + 80 + i * 21);
  });

  // Bottom Civic Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#71717A';
  ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    isAr
      ? 'ذاكرة عين البيضاء · مبادرة مواطنة مجانية (القانون رقم 18-07) · وثيقة قابلة للمشاركة والطباعة بدون إنترنت'
      : "Mémoire d'Aïn El Beïda (Oran) · Initiative citoyenne gratuite · Loi n° 18-07 · Plan partageable hors-ligne",
    W / 2,
    H - 22,
  );

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Impossible de générer l’image PNG.'));
    }, 'image/png');
  });

  return { dataUrl, blob };
}

/**
 * Generates a 100% self-contained single-file interactive HTML map + directory + QR code
 * that opens directly in ANY browser offline without launching the application.
 * All dynamic data is strictly HTML- and script-escaped.
 */
export function buildStandaloneOfflineHtml(
  payload: OfflineExportPayload,
  qrDataUrl: string,
): string {
  const { lang, searchLabel, tombes, matchingZones } = payload;
  const isAr = lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';

  const svgW = 1000;
  const svgH = 720;
  const { project } = createCemeteryProjector(0, 0, svgW, svgH, 32);

  const perimeterPoints = CEMETERY_PERIMETER.map(([lat, lng]) => {
    const [x, y] = project(lat, lng);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const matchedBaseNames = new Set(matchingZones.map((z) => extractBaseCarreName(z.carre)));
  tombes.forEach((t) => matchedBaseNames.add(extractBaseCarreName(t.carre)));

  const zonesSvg = CEMETERY_ZONES.map((zone) => {
    const isMatch = matchedBaseNames.has(zone.name);
    const pts = zone.coordinates
      .map(([lat, lng]) => {
        const [x, y] = project(lat, lng);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const [cx, cy] = project(zone.center[0], zone.center[1]);
    return `<g>
      <polygon points="${pts}" fill="${isMatch ? 'rgba(22,163,74,0.34)' : 'rgba(255,255,255,0.78)'}" stroke="${isMatch ? '#14532D' : '#B8B3A6'}" stroke-width="${isMatch ? '2.2' : '0.9'}">
        <title>${escapeHtml(translateLocationLabel(zone.name, lang))}</title>
      </polygon>
      <text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="${isMatch ? '10' : '7.5'}" font-weight="${isMatch ? '700' : '600'}" fill="${isMatch ? '#052E16' : '#6B6A64'}">${escapeHtml(isMatch ? `C${zone.code}` : zone.code)}</text>
    </g>`;
  }).join('\n');

  const alleysSvg = CEMETERY_ALLEYS.map((alley) => {
    const pts = alley.coordinates
      .map(([lat, lng]) => {
        const [x, y] = project(lat, lng);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return `<polyline points="${pts}" fill="none" stroke="rgba(180,83,9,0.55)" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round"><title>${escapeHtml(isAr ? alley.nameAr : alley.nameFr)}</title></polyline>`;
  }).join('\n');

  const htmlLandmarks =
    payload.landmarks && payload.landmarks.length > 0 ? payload.landmarks : CEMETERY_LANDMARKS;
  const landmarksSvg = htmlLandmarks
    .map((lm) => {
      const [px, py] = project(lm.latitude, lm.longitude);
      const fill =
        lm.kind === 'gate'
          ? '#B45309'
          : lm.kind === 'mosque'
            ? '#14532D'
            : lm.kind === 'water'
              ? '#0284C7'
              : '#334155';
      const badge = lm.kind === 'gate' ? 'E' : lm.kind === 'mosque' ? 'M' : lm.kind === 'parking' ? 'P' : '•';
      const title = isAr ? lm.nameAr : lm.nameFr;
      return `<g>
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7" fill="${fill}" stroke="#FFFFFF" stroke-width="1.5" />
        <text x="${px.toFixed(1)}" y="${(py + 0.4).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="8" font-weight="700" fill="#FFFFFF">${badge}</text>
        <title>${escapeHtml(title)}</title>
      </g>`;
    })
    .join('\n');

  const markersSvg = tombes
    .map((t, idx) => {
      const [px, py] = project(t.latitude, t.longitude);
      const parts = getBilingualDisplayParts(t);
      const label =
        t.statut === 'non_identifiee'
          ? isAr
            ? 'قبر غير معرّف'
            : 'Tombe non identifiée'
          : formatBilingualLineText(parts.primaryLine);
      return `<g class="pin" data-idx="${idx}" onclick="selectTomb(${idx})" style="cursor:pointer">
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="15" fill="rgba(234,88,12,0.22)" />
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="10.5" fill="#EA580C" stroke="#FFFFFF" stroke-width="2.2" />
        <text x="${px.toFixed(1)}" y="${(py + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="#FFFFFF">${idx + 1}</text>
        <title>${escapeHtml(`${idx + 1}. ${label} — ${translateLocationLabel(t.carre, lang)}`)}</title>
      </g>`;
    })
    .join('\n');

  const cardsHtml =
    tombes.length === 0
      ? `<p class="empty">${escapeHtml(
          isAr
            ? 'خريطة عامة لمقبرة عين البيضاء (103 مربعات). جميع المربعات مرقمة ومحددة للاستعمال بدون إنترنت.'
            : "Plan général du cimetière d'Aïn El Beïda (103 carrés). Tous les carrés sont numérotés pour une lecture hors-ligne.",
        )}</p>`
      : tombes
          .map((t, idx) => {
            const parts = getBilingualDisplayParts(t);
            const isUnnamedCard = t.statut === 'non_identifiee';
            const title = isUnnamedCard
              ? isAr
                ? 'قبر غير معرّف'
                : 'Tombe non identifiée'
              : formatBilingualLineText(parts.primaryLine);
            const secondary =
              !isUnnamedCard && parts.secondaryLine
                ? formatBilingualLineText(parts.secondaryLine)
                : '';
            const primaryDir = isUnnamedCard ? dir : parts.primaryLine.dir;
            const primaryLang = isUnnamedCard ? lang : parts.primaryLine.lang;
            const carreText = translateLocationLabel(t.carre, lang);
            const regionText = translateLocationLabel(t.regionCarre, lang);
            const lifespan = isUnnamedCard ? '' : formatLifespan(t.dateNaissance, t.dateDeces);
            const lat = t.latitude.toFixed(6);
            const lng = t.longitude.toFixed(6);
            const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
            const geoUrl = `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(title)})`;

            const notesParts: string[] = [];
            const nFr = t.notesFr?.trim();
            const nAr = t.notesAr?.trim();
            if (nFr || nAr) {
              const ordered =
                parts.referenceLang === 'ar'
                  ? [
                      nAr ? { text: nAr, d: 'rtl', l: 'ar' } : null,
                      nFr ? { text: nFr, d: 'ltr', l: 'fr' } : null,
                    ]
                  : [
                      nFr ? { text: nFr, d: 'ltr', l: 'fr' } : null,
                      nAr ? { text: nAr, d: 'rtl', l: 'ar' } : null,
                    ];
              ordered.forEach((item) => {
                if (item) {
                  notesParts.push(
                    `<p class="notes" dir="${item.d}" lang="${item.l}">${escapeHtml(item.text)}</p>`,
                  );
                }
              });
            } else if (t.notes) {
              notesParts.push(`<p class="notes">${escapeHtml(t.notes)}</p>`);
            }

            return `<article class="card" id="tomb-card-${idx}" onclick="selectTomb(${idx})">
              <div class="card-head">
                <span class="num">${idx + 1}</span>
                <div class="card-titles">
                  <h3 dir="${primaryDir}" lang="${primaryLang}">${escapeHtml(title)}</h3>
                  ${secondary && parts.secondaryLine ? `<p class="sub-name" dir="${parts.secondaryLine.dir}" lang="${parts.secondaryLine.lang}">${escapeHtml(secondary)}</p>` : ''}
                  <div class="meta">${escapeHtml(carreText)} · ${escapeHtml(regionText)}${lifespan ? ` · ${escapeHtml(lifespan)}` : ''}</div>
                </div>
              </div>
              ${notesParts.join('\n')}
              <div class="gps-row">
                <code>${lat}, ${lng}</code>
                <div class="links">
                  <a href="${escapeHtml(geoUrl)}">${escapeHtml(isAr ? 'فتح GPS' : 'App GPS')}</a>
                  <a href="${escapeHtml(gmapsUrl)}" target="_blank" rel="noopener noreferrer">Google Maps</a>
                </div>
              </div>
            </article>`;
          })
          .join('\n');

  const safeTitle = escapeHtml(
    isAr
      ? `خريطة مقبرة عين البيضاء${searchLabel ? ` - ${searchLabel}` : ''}`
      : `Plan Cimetière Aïn El Beïda${searchLabel ? ` — ${searchLabel}` : ''}`,
  );
  const safeQrSrc = qrDataUrl.startsWith('data:image/png;base64,') ? qrDataUrl : '';
  const dateStr = escapeHtml(
    new Date().toLocaleDateString(isAr ? 'ar-DZ' : 'fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
  );

  const safeCoordsPayload = safeJsonForInlineScript(
    tombes.map((t) => {
      const [px, py] = project(t.latitude, t.longitude);
      return { x: Number(px.toFixed(1)), y: Number(py.toFixed(1)) };
    }),
  );

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    :root { --bg:#F7F6F2; --card:#FFFFFF; --ink:#18181B; --muted:#52525B; --border:#D4D0C5; --green:#14532D; --orange:#EA580C; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.5; }
    header { background:var(--card); border-top:5px solid var(--green); border-bottom:1px solid var(--border); padding:16px 20px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
    h1 { margin:0; font-size:20px; font-weight:700; }
    .sub { margin:2px 0 0; font-size:13px; color:var(--muted); }
    .actions { display:flex; gap:8px; flex-wrap:wrap; }
    .btn { background:var(--green); color:#fff; border:none; border-radius:10px; padding:9px 14px; font-size:13px; font-weight:600; cursor:pointer; }
    .btn.secondary { background:#fff; color:var(--ink); border:1px solid var(--border); }
    main { max-width:1360px; margin:0 auto; padding:18px; display:grid; grid-template-columns:1.55fr 1fr; gap:18px; }
    @media (max-width:960px) { main { grid-template-columns:1fr; } }
    .panel { background:var(--card); border:1px solid var(--border); border-radius:16px; overflow:hidden; }
    .map-bar { padding:10px 14px; border-bottom:1px solid #EFECE6; display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:12px; color:var(--muted); }
    .zoom-btns { display:flex; gap:6px; }
    .zoom-btns button { min-width:34px; height:34px; border-radius:8px; border:1px solid var(--border); background:#fff; font-weight:700; cursor:pointer; }
    .svg-wrap { background:#FAF9F5; overflow:auto; max-height:72vh; }
    svg { width:100%; height:auto; display:block; transform-origin:center center; transition:transform .2s ease; }
    .list-wrap { padding:16px; display:flex; flex-direction:column; gap:12px; }
    .card { border:1px solid #E4E2DC; border-radius:12px; padding:12px; cursor:pointer; transition:border-color .15s, background .15s; }
    .card.active { border-color:var(--green); background:rgba(20,83,45,.06); }
    .card-head { display:flex; align-items:flex-start; gap:10px; }
    .num { width:26px; height:26px; border-radius:999px; background:var(--orange); color:#fff; font-size:12px; font-weight:700; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; margin-top:2px; }
    .card-titles { flex:1; min-width:0; }
    .card-titles h3 { margin:0; font-size:15px; }
    .sub-name { margin:2px 0 0; font-size:12.5px; color:var(--muted); font-weight:500; }
    .meta { font-size:12.5px; color:var(--green); font-weight:600; margin-top:2px; }
    .notes { margin:8px 0 0; font-size:12.5px; color:var(--muted); }
    .gps-row { margin-top:8px; padding-top:8px; border-top:1px solid #F4F3EE; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; font-size:12px; }
    code { font-family:ui-monospace,SFMono-Regular,monospace; color:#3F3F46; background:#F4F3EE; padding:2px 6px; border-radius:6px; }
    .links { display:flex; gap:10px; }
    .links a { color:var(--green); font-weight:600; text-decoration:none; }
    .links a:hover { text-decoration:underline; }
    .qr-box { margin-top:8px; padding:14px; border:1px solid var(--border); border-radius:14px; background:var(--bg); display:flex; align-items:center; gap:14px; }
    .qr-box img { width:116px; height:116px; background:#fff; padding:6px; border-radius:10px; border:1px solid #E4E2DC; flex-shrink:0; }
    .qr-box p { margin:4px 0 0; font-size:12px; color:var(--muted); }
    .empty { font-size:13px; color:var(--muted); margin:0; }
    footer { text-align:center; padding:14px; font-size:12px; color:var(--muted); }
    @media print { .actions, .zoom-btns { display:none !important; } body { background:#fff; } main { grid-template-columns:1.35fr 1fr; padding:8px; } }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${safeTitle}</h1>
      <p class="sub">${escapeHtml(
        isAr
          ? `نسخة مستقلة قابلة للقراءة بدون إنترنت · ${dateStr}`
          : `Fiche cartographique autonome lisible hors-ligne (sans lancer l'application) · ${dateStr}`,
      )}</p>
    </div>
    <div class="actions">
      <button class="btn" type="button" onclick="window.print()">${escapeHtml(
        isAr ? 'طباعة / PDF' : 'Imprimer / PDF',
      )}</button>
    </div>
  </header>

  <main>
    <section class="panel">
      <div class="map-bar">
        <span>${escapeHtml(
          isAr
            ? 'خريطة المقبرة (103 مربعات) — اضغط على رقم القبر للتحديد'
            : 'Plan vectoriel des 103 carrés — cliquez sur un numéro pour afficher la fiche',
        )}</span>
        <div class="zoom-btns">
          <button type="button" onclick="zoomMap(1.35)" aria-label="Zoom +">+</button>
          <button type="button" onclick="zoomMap(0.75)" aria-label="Zoom -">−</button>
          <button type="button" onclick="resetZoom()" aria-label="Reset">1:1</button>
        </div>
      </div>
      <div class="svg-wrap">
        <svg id="cemetery-svg" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg">
          <polygon points="${perimeterPoints}" fill="#EFECE2" stroke="#14532D" stroke-width="2.8" />
          ${zonesSvg}
          ${alleysSvg}
          ${landmarksSvg}
          ${markersSvg}
        </svg>
      </div>
    </section>

    <section class="panel">
      <div class="list-wrap">
        ${cardsHtml}
        ${
          safeQrSrc
            ? `<div class="qr-box">
          <img src="${safeQrSrc}" alt="QR Code Hors-Ligne" />
          <div>
            <strong>${escapeHtml(isAr ? 'رمز QR بدون إنترنت' : 'QR Code Hors-Ligne')}</strong>
            <p>${escapeHtml(
              isAr
                ? 'امسح هذا الرمز بهاتف آخر لقراءة المربعات وإحداثيات GPS مباشرة دون الحاجة لتطبيق أو اتصال.'
                : "Scannez ce code avec n'importe quel téléphone pour lire les zones et coordonnées GPS sans connexion ni application.",
            )}</p>
          </div>
        </div>`
            : ''
        }
      </div>
    </section>
  </main>

  <footer>${escapeHtml(
    isAr
      ? 'ذاكرة عين البيضاء — وهران · مبادرة مواطنة مجانية (القانون رقم 18-07)'
      : "Mémoire d'Aïn El Beïda — Oran · Initiative citoyenne gratuite · Loi n° 18-07",
  )}</footer>

  <script>
    var scale = 1;
    var pins = ${safeCoordsPayload};
    function zoomMap(factor) {
      scale = Math.max(1, Math.min(4.5, scale * factor));
      document.getElementById('cemetery-svg').style.transform = 'scale(' + scale.toFixed(2) + ')';
    }
    function resetZoom() {
      scale = 1;
      document.getElementById('cemetery-svg').style.transform = 'scale(1)';
    }
    function selectTomb(idx) {
      var cards = document.querySelectorAll('.card');
      cards.forEach(function(el) { el.classList.remove('active'); });
      var target = document.getElementById('tomb-card-' + idx);
      if (target) {
        target.classList.add('active');
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  </script>
</body>
</html>`;
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
