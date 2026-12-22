# MesaQR Orders

[![CI](https://github.com/vejjeto/mesaqr-orders/actions/workflows/ci.yml/badge.svg)](https://github.com/vejjeto/mesaqr-orders/actions/workflows/ci.yml)

![Vista previa de MesaQR Orders en modo oscuro](./docs/preview.png)

**Menú digital QR por mesa, pedidos directos sin comisiones (mesa y WhatsApp), generador de tarjetas QR imprimibles en SVG y Kitchen Display System (KDS) en tiempo real vía SSE (`<100ms`).**

MesaQR Orders elimina las comisiones del 25–30% de las apps de entrega para restaurantes independientes. El cliente escanea el QR de su mesa (`/m/brasa-urbana?table=4`), personaliza modificadores, envía el pedido directo a cocina o confirma por WhatsApp, y la pantalla de cocina recibe el ticket al instante mediante Server-Sent Events sin necesidad de WebSockets ni brokers externos en despliegue single-node.

## Arquitectura del Sistema

```mermaid
flowchart LR
  Guest["Cliente Móvil (/m/brasa-urbana?table=4)"] -->|"POST /api/orders (Zod + BEGIN IMMEDIATE)"| API["Next.js 15 Route Handlers"]
  Guest -->|"Checkout Pickup/Delivery"| WA["wa.me WhatsApp Pre-llenado"]
  API -->|"Valida stock (409 si agotado) + centavos enteros"| DB[("SQLite WAL · node:sqlite + Drizzle")]
  API -->|"publish(order:created / order:updated)"| Broker["KdsBroker (In-Memory SSE)"]
  Broker -->|"GET /api/kds/stream (text/event-stream, 15s keep-alive)"| KDS["Cocina en Vivo KDS (/demo)"]
  KDS -->|"PATCH /api/orders/:id/status"| API
  KDS -->|"PATCH /api/menu/:id/availability"| API
  KDS -->|"GET /api/qr/table/:table"| QR["SVG QR Imprimible por Mesa"]
  Ops["Prometheus / Healthchecks"] -->|"GET /api/health, /api/ready, /api/metrics"| API
```

## Decisiones de Arquitectura (ADRs)

### ADR-01: Dinero exclusivamente en centavos enteros (`INTEGER`) calculados en servidor
- **Decisión:** `price_cents`, `unit_price_cents`, `line_total_cents`, `subtotal_cents` y `total_cents` se almacenan como enteros en SQLite y se calculan únicamente en servidor (`src/core/pricing.ts`) a partir del catálogo oficial y los modificadores validados.
- **Motivo:** Evita errores de precisión IEEE-754 (`0.1 + 0.2 !== 0.3`) y cierra ataques de manipulación de precios desde el cliente.

### ADR-02: Transacciones `BEGIN IMMEDIATE` con rechazo HTTP `409` para platillos agotados
- **Decisión:** `createOrder` envuelve la verificación de `is_available === 1` y la inserción de `orders` + `order_items` en una transacción SQLite `BEGIN IMMEDIATE`. Si cocina agotó un platillo en 1 clic, el API responde con RFC 7807 `409 Conflict` (`ITEM_SOLD_OUT`).
- **Motivo:** Garantiza consistencia inmediata entre la operación de cocina y los comensales sin condiciones de carrera ni pedidos imposibles de preparar.

### ADR-03: Server-Sent Events (SSE) sobre `ReadableStream` en lugar de WebSockets
- **Decisión:** `/api/kds/stream` expone un flujo `text/event-stream` unidireccional con heartbeat cada 15s y reconexión nativa de `EventSource`, respaldado por un `KdsBroker` compartido en proceso.
- **Motivo:** KDS solo necesita push servidor→pantalla (las mutaciones son `PATCH` HTTP estándar). SSE atraviesa proxies HTTP/2 sin infraestructura extra y entrega tickets en `<100ms`.

## Arranque en 3 Pasos

```bash
# 1. Instalar dependencias y copiar variables de entorno
pnpm install && cp .env.example .env

# 2. Crear esquema SQLite WAL y cargar restaurante demo (Brasa Urbana Kitchen)
pnpm db:migrate && pnpm db:seed

# 3. Levantar en http://localhost:3012
pnpm dev
```

Rutas principales:
- **Control Center + KDS en Vivo:** `http://localhost:3012/` y `http://localhost:3012/demo`
- **Menú Móvil QR (Mesa 4):** `http://localhost:3012/m/brasa-urbana?table=4`
- **Tarjeta QR SVG Imprimible:** `http://localhost:3012/api/qr/table/4`
- **Documentación OpenAPI:** `http://localhost:3012/api/docs` y `http://localhost:3012/api/openapi.json`

## Observabilidad y Contratos

| Endpoint | Formato | Propósito |
| --- | --- | --- |
| `GET /api/health` | `application/json` | Liveness probe + uptime + `x-request-id` |
| `GET /api/ready` | `application/json` / `503 problem+json` | Readiness probe verificando lectura real de SQLite WAL |
| `GET /api/metrics` | `text/plain; version=0.0.4` | Gauges Prometheus (`mesaqr_db_ready`, `mesaqr_menu_items_total`, `mesaqr_orders_total`, `mesaqr_kds_active_orders`, `mesaqr_kds_sse_clients`) |
| `GET /api/openapi.json` | `application/json` | Especificación OpenAPI 3.1.0 |
| `GET /api/docs` | `text/html` | Referencia rápida de endpoints sin scripts externos (CSP estricta) |

Todos los errores del API siguen **RFC 7807** (`application/problem+json`) con `code` estable y correlación `x-request-id`.

## Evolución Honesta: 100 → 100k Pedidos/Día

| Dimensión | Hoy (1–10 locales, 100–2k pedidos/día) | Al escalar (100k pedidos/día, multi-instancia) |
| --- | --- | --- |
| **Base de datos** | SQLite WAL embebido (`node:sqlite`), cero latencia de red y costo operativo mínimo. | Migrar a PostgreSQL con índices compuestos por `(restaurant_id, status, created_at)` y read replicas para analítica. |
| **Tiempo real KDS** | `KdsBroker` en memoria dentro de un proceso Node.js (ideal para 1 contenedor). | Respaldar el broker con Redis Pub/Sub o NATS para fan-out entre múltiples réplicas HTTP detrás de un balanceador. |
| **Multi-tenancy y Auth** | Demo abierta sin muro de login; aislamiento por `restaurant_id` en esquema. | Añadir RBAC por sucursal (Dueño / Cocina / Mesero), firma HMAC en tokens de mesa y rate limiting por IP/mesa. |
| **Impresión térmica** | Pantalla KDS web + descarga SVG de QRs de mesa. | Bridge ESC/POS local o WebUSB/PrintNode para comandas automáticas en impresoras térmicas de 80mm. |
