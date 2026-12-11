import fs from 'node:fs/promises';
import path from 'node:path';
import type { KeepAliveBotStatus } from '../types.ts';
import { runSupabaseKeepAliveHeartbeat } from './supabaseStore.ts';

const BOT_STATE_PATH = path.resolve(process.cwd(), 'data', 'keepalive_bot.json');
export const KEEP_ALIVE_INTERVAL_HOURS = 24;
const KEEP_ALIVE_INTERVAL_MS = KEEP_ALIVE_INTERVAL_HOURS * 60 * 60 * 1000;

interface PersistedBotState {
  lastRunAt: string | null;
  lastTrigger: KeepAliveBotStatus['lastTrigger'];
  lastStatus: KeepAliveBotStatus['lastStatus'];
  lastMessage: string;
  totalRuns: number;
  recordsChecked: number;
  recordsSynced: number;
  heartbeatWritten: boolean;
}

const DEFAULT_PERSISTED_STATE: PersistedBotState = {
  lastRunAt: null,
  lastTrigger: null,
  lastStatus: 'idle',
  lastMessage: 'Bot 24h initialisé — en attente du prochain cycle de synchronisation.',
  totalRuns: 0,
  recordsChecked: 0,
  recordsSynced: 0,
  heartbeatWritten: false,
};

let isRunning = false;
let nextRunTimestamp: number | null = null;
let scheduledTimer: ReturnType<typeof setTimeout> | null = null;
let onSyncedCallback: ((status: KeepAliveBotStatus) => void) | null = null;

async function readPersistedState(): Promise<PersistedBotState> {
  try {
    const raw = await fs.readFile(BOT_STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedBotState>;
    return {
      ...DEFAULT_PERSISTED_STATE,
      ...parsed,
      totalRuns: typeof parsed.totalRuns === 'number' ? parsed.totalRuns : 0,
      recordsChecked: typeof parsed.recordsChecked === 'number' ? parsed.recordsChecked : 0,
      recordsSynced: typeof parsed.recordsSynced === 'number' ? parsed.recordsSynced : 0,
      heartbeatWritten: Boolean(parsed.heartbeatWritten),
    };
  } catch {
    return { ...DEFAULT_PERSISTED_STATE };
  }
}

async function writePersistedState(state: PersistedBotState): Promise<void> {
  await fs.mkdir(path.dirname(BOT_STATE_PATH), { recursive: true });
  await fs.writeFile(BOT_STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function buildStatus(persisted: PersistedBotState): KeepAliveBotStatus {
  return {
    enabled: true,
    intervalHours: KEEP_ALIVE_INTERVAL_HOURS,
    running: isRunning,
    lastRunAt: persisted.lastRunAt,
    nextRunAt: nextRunTimestamp ? new Date(nextRunTimestamp).toISOString() : null,
    lastTrigger: persisted.lastTrigger,
    lastStatus: persisted.lastStatus,
    lastMessage: persisted.lastMessage,
    totalRuns: persisted.totalRuns,
    recordsChecked: persisted.recordsChecked,
    recordsSynced: persisted.recordsSynced,
    heartbeatWritten: persisted.heartbeatWritten,
  };
}

function scheduleNextRun(delayMs: number) {
  if (scheduledTimer) {
    clearTimeout(scheduledTimer);
    scheduledTimer = null;
  }
  const safeDelay = Math.max(5_000, delayMs);
  nextRunTimestamp = Date.now() + safeDelay;

  scheduledTimer = setTimeout(() => {
    runKeepAliveSyncNow('auto_24h')
      .catch((err) => {
        console.warn('[Bot 24h Supabase] Erreur inattendue:', err);
      })
      .finally(() => {
        scheduleNextRun(KEEP_ALIVE_INTERVAL_MS);
      });
  }, safeDelay);

  // Do not block graceful process shutdown
  if (typeof scheduledTimer.unref === 'function') {
    scheduledTimer.unref();
  }
}

export async function getKeepAliveBotStatus(): Promise<KeepAliveBotStatus> {
  const persisted = await readPersistedState();
  return buildStatus(persisted);
}

/**
 * Executes a full 24h Supabase keep-alive + synchronization cycle immediately.
 * Even when local and remote datasets are identical, performs an authenticated
 * read + idempotent write heartbeat so Supabase Free Tier never pauses.
 */
export async function runKeepAliveSyncNow(
  trigger: NonNullable<KeepAliveBotStatus['lastTrigger']>,
): Promise<KeepAliveBotStatus> {
  if (isRunning) {
    return getKeepAliveBotStatus();
  }

  isRunning = true;
  const previous = await readPersistedState();
  const nowIso = new Date().toISOString();

  try {
    const result = await runSupabaseKeepAliveHeartbeat();
    const totalSynced = result.syncedUpserts + result.syncedDeletes;

    let lastStatus: KeepAliveBotStatus['lastStatus'];
    let lastMessage: string;

    if (!result.status.supabaseConfigured) {
      lastStatus = 'local_only';
      lastMessage = `Sauvegarde locale vérifiée (${result.recordsChecked} fiches) — Supabase non encore configuré.`;
    } else if (!result.status.supabaseReachable) {
      lastStatus = 'error';
      lastMessage = `Supabase temporairement injoignable — sauvegarde locale active (${result.recordsChecked} fiches).`;
    } else if (totalSynced > 0) {
      lastStatus = 'ok';
      lastMessage = `Base Supabase active · ${totalSynced} fiche(s) synchronisée(s) sur ${result.recordsChecked} vérifiées.`;
    } else {
      lastStatus = 'ok';
      lastMessage = result.heartbeatWritten
        ? `Base Supabase maintenue active (données identiques : ${result.recordsChecked} fiches vérifiées + écriture anti-pause effectuée).`
        : `Base Supabase maintenue active (${result.recordsChecked} fiches vérifiées).`;
    }

    const nextPersisted: PersistedBotState = {
      lastRunAt: nowIso,
      lastTrigger: trigger,
      lastStatus,
      lastMessage,
      totalRuns: previous.totalRuns + 1,
      recordsChecked: result.recordsChecked,
      recordsSynced: totalSynced,
      heartbeatWritten: result.heartbeatWritten,
    };
    await writePersistedState(nextPersisted);

    // Reset next 24h window from this successful cycle
    scheduleNextRun(KEEP_ALIVE_INTERVAL_MS);

    const status = buildStatus(nextPersisted);
    console.log(`[Bot 24h Supabase | ${trigger}] ${lastMessage}`);
    onSyncedCallback?.(status);
    return status;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Erreur inconnue';
    const nextPersisted: PersistedBotState = {
      ...previous,
      lastRunAt: nowIso,
      lastTrigger: trigger,
      lastStatus: 'error',
      lastMessage: `Échec du cycle anti-pause : ${errMsg}`,
      totalRuns: previous.totalRuns + 1,
      recordsSynced: 0,
      heartbeatWritten: false,
    };
    await writePersistedState(nextPersisted);
    scheduleNextRun(KEEP_ALIVE_INTERVAL_MS);
    console.warn(`[Bot 24h Supabase | ${trigger}] ${nextPersisted.lastMessage}`);
    return buildStatus(nextPersisted);
  } finally {
    isRunning = false;
  }
}

/**
 * Starts the 24-hour automatic keep-alive & sync scheduler on server boot.
 * Runs shortly after boot if >24h elapsed since the last recorded run, then every 24h.
 */
export async function startSupabaseKeepAliveBot(
  onSynced?: (status: KeepAliveBotStatus) => void,
): Promise<void> {
  onSyncedCallback = onSynced ?? null;
  const persisted = await readPersistedState();

  const lastTs = persisted.lastRunAt ? Date.parse(persisted.lastRunAt) : NaN;
  const elapsed = Number.isFinite(lastTs) ? Date.now() - lastTs : Infinity;

  if (elapsed >= KEEP_ALIVE_INTERVAL_MS) {
    // Run shortly after startup (8s) so boot remains instant
    nextRunTimestamp = Date.now() + 8_000;
    scheduledTimer = setTimeout(() => {
      runKeepAliveSyncNow('startup')
        .catch(() => {
          // Handled inside runKeepAliveSyncNow
        });
    }, 8_000);
    if (typeof scheduledTimer.unref === 'function') {
      scheduledTimer.unref();
    }
  } else {
    const remaining = KEEP_ALIVE_INTERVAL_MS - elapsed;
    scheduleNextRun(remaining);
  }
}
