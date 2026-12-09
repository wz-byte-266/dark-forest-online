import type { Socket } from 'socket.io-client';
import { socket as roomSocket } from '../socket.js';

export const socket: Socket = roomSocket;

export interface AckResponse<T = Record<string, unknown>> {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
  data?: T;
}

export function emitAck<T = Record<string, unknown>>(
  event: string,
  payload?: unknown
): Promise<AckResponse & T> {
  return new Promise((resolve, reject) => {
    const cb = (error: Error | null, res: AckResponse & T) => {
      if (error) {
        reject(new Error('操作超时，请重试'));
      } else if (res?.ok) {
        resolve(res);
      } else {
        reject(new Error(res?.error || '操作失败'));
      }
    };
    if (payload !== undefined) {
      socket.timeout(5000).emit(event, payload, cb);
    } else {
      socket.timeout(5000).emit(event, cb);
    }
  });
}
