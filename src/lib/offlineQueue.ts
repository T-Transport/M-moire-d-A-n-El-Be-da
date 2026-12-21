import type { Tombe } from '../types.ts';
import { createPublicTombe } from './phpApi.ts';

const OFFLINE_QUEUE_KEY = 'ain_el_beida_offline_queue_v1';

export interface QueuedTombPayload {
  id: string;
  queuedAt: string;
  body: Record<string, unknown>;
}

export function getOfflineQueue(): QueuedTombPayload[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedTombPayload[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(queue: QueuedTombPayload[]) {
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage errors
  }
}

export function enqueueOfflineContribution(body: Record<string, unknown>): QueuedTombPayload {
  const { statut: _ignoredStatut, ...safeBody } = body;
  const item: QueuedTombPayload = {
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    queuedAt: new Date().toISOString(),
    body: {
      ...safeBody,
      photoUrl: null,
    },
  };
  const next = [...getOfflineQueue(), item];
  saveOfflineQueue(next);
  return item;
}

export async function flushOfflineQueue(): Promise<Tombe[]> {
  const queue = getOfflineQueue();
  if (queue.length === 0 || !navigator.onLine) return [];

  const remaining: QueuedTombPayload[] = [];
  const synced: Tombe[] = [];

  for (const item of queue) {
    try {
      const { statut: _ignoredStatut, ...safeBody } = item.body;
      const { item: saved } = await createPublicTombe({
        ...safeBody,
        photoUrl: null,
      });
      synced.push(saved);
    } catch {
      remaining.push(item);
    }
  }

  saveOfflineQueue(remaining);
  return synced;
}
