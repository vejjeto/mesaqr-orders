import type { KdsEvent } from "./types";

export type KdsListener = (event: KdsEvent) => void;

export class KdsBroker {
  private readonly listeners = new Set<KdsListener>();

  subscribe(listener: KdsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  publish(event: KdsEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Isolate failing SSE streams so other KDS screens stay live.
      }
    }
  }

  getSubscriberCount(): number {
    return this.listeners.size;
  }

  clear(): void {
    this.listeners.clear();
  }
}

export function formatSseEvent(event: KdsEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

const globalForBroker = globalThis as typeof globalThis & {
  __mesaqrKdsBroker?: KdsBroker | undefined;
};

// Share one broker across Next.js route bundles in the same Node process.
export const kdsBroker: KdsBroker =
  globalForBroker.__mesaqrKdsBroker ??
  (() => {
    const instance = new KdsBroker();
    globalForBroker.__mesaqrKdsBroker = instance;
    return instance;
  })();
