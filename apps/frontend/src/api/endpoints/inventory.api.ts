import { apiRequest } from '../client';
import {
  enqueueMutation,
  listQueuedMutations,
  removeQueuedMutation,
  type OfflineMutationItem,
} from '../../shared/offline/queue';
import type {
  ReserveStockRequestDTO,
  ReserveStockResponseDTO,
} from '../../../../packages/contracts/inventory';

export async function reserveStockWithOfflineFallback(
  payload: ReserveStockRequestDTO,
  idempotencyKey: string
): Promise<{ queued: boolean; data?: ReserveStockResponseDTO }> {
  const item: OfflineMutationItem = {
    clientTxId: crypto.randomUUID(),
    idempotencyKey,
    endpoint: '/inventory/reserve',
    method: 'POST',
    payload,
    capturedAt: new Date().toISOString(),
    retryCount: 0,
  };

  if (!navigator.onLine) {
    await enqueueMutation(item);
    return { queued: true };
  }

  try {
    const data = await apiRequest<ReserveStockResponseDTO>('/inventory/reserve', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
    return { queued: false, data };
  } catch {
    await enqueueMutation(item);
    return { queued: true };
  }
}

export async function flushOfflineQueue(): Promise<number> {
  if (!navigator.onLine) return 0;
  const items = await listQueuedMutations();
  let synced = 0;

  for (const item of items) {
    try {
      await apiRequest(item.endpoint, {
        method: item.method,
        body: JSON.stringify(item.payload),
        idempotencyKey: item.idempotencyKey,
      });
      await removeQueuedMutation(item.clientTxId);
      synced += 1;
    } catch {
      break;
    }
  }
  return synced;
}
