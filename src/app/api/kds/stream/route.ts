import { formatSseEvent, kdsBroker } from "@/core/kds-broker";
import { getRequestId } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HEARTBEAT_INTERVAL_MS = 15_000;

export function GET(request: Request) {
  const requestId = getRequestId(request);
  const encoder = new TextEncoder();

  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          teardown();
        }
      };

      const unsubscribe = kdsBroker.subscribe((event) => {
        safeEnqueue(formatSseEvent(event));
      });

      const heartbeat = setInterval(() => {
        safeEnqueue(`: keep-alive ${new Date().toISOString()}\n\n`);
      }, HEARTBEAT_INTERVAL_MS);

      const teardown = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed.
        }
      };

      cleanup = teardown;
      request.signal.addEventListener("abort", teardown, { once: true });

      safeEnqueue(
        `event: connected\ndata: ${JSON.stringify({
          requestId,
          connectedAt: new Date().toISOString(),
          subscribers: kdsBroker.getSubscriberCount(),
        })}\n\n`,
      );
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "x-request-id": requestId,
    },
  });
}
