import QRCode from "qrcode";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function parseTableNumber(raw: string): number | null {
  if (!/^\d{1,2}$/.test(raw.trim())) {
    return null;
  }
  const num = Number.parseInt(raw.trim(), 10);
  if (num < 1 || num > 99) {
    return null;
  }
  return num;
}

export function buildTableMenuUrl(
  baseUrl: string,
  slug: string,
  tableNumber: number,
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  return `${normalizedBase}/m/${encodeURIComponent(slug)}?table=${tableNumber}`;
}

export interface TableQrOptions {
  baseUrl: string;
  slug: string;
  restaurantName: string;
  tableNumber: number;
  accentColor?: string;
}

export async function generateTableQrSvg(
  options: TableQrOptions,
): Promise<string> {
  const menuUrl = buildTableMenuUrl(
    options.baseUrl,
    options.slug,
    options.tableNumber,
  );
  const accent = /^#[0-9a-fA-F]{6}$/.test(options.accentColor ?? "")
    ? (options.accentColor as string)
    : "#f97316";

  const rawQrSvg = await QRCode.toString(menuUrl, {
    type: "svg",
    margin: 1,
    width: 210,
    errorCorrectionLevel: "M",
    color: {
      dark: "#09090b",
      light: "#ffffff",
    },
  });

  const innerQr = rawQrSvg
    .replace(/<\?xml[^>]*\?>/g, "")
    .replace(/<svg[^>]*>/, "")
    .replace(/<\/svg>/, "");
  const viewBoxMatch = rawQrSvg.match(/viewBox="([^"]+)"/);
  const qrViewBox = viewBoxMatch?.[1] ?? "0 0 33 33";

  const safeName = escapeXml(options.restaurantName);
  const safeUpperName = escapeXml(options.restaurantName.toUpperCase());
  const safeUrl = escapeXml(menuUrl.replace(/^https?:\/\//, ""));

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="420" viewBox="0 0 320 420" role="img" aria-label="QR Mesa ${options.tableNumber} ${safeName}">`,
    `<rect width="320" height="420" rx="24" fill="#09090b"/>`,
    `<rect x="10" y="10" width="300" height="400" rx="18" fill="#18181b" stroke="#27272a" stroke-width="1.5"/>`,
    `<rect x="24" y="24" width="272" height="6" rx="3" fill="${accent}"/>`,
    `<text x="160" y="58" text-anchor="middle" fill="#a1a1aa" font-family="Inter, system-ui, sans-serif" font-size="12" font-weight="600" letter-spacing="1.6">${safeUpperName}</text>`,
    `<text x="160" y="92" text-anchor="middle" fill="#fafafa" font-family="Inter, system-ui, sans-serif" font-size="28" font-weight="800">MESA ${options.tableNumber}</text>`,
    `<rect x="50" y="110" width="220" height="220" rx="16" fill="#ffffff"/>`,
    `<svg x="60" y="120" width="200" height="200" viewBox="${qrViewBox}">${innerQr}</svg>`,
    `<text x="160" y="362" text-anchor="middle" fill="#fafafa" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="600">Escanea para ordenar sin esperas</text>`,
    `<text x="160" y="384" text-anchor="middle" fill="${accent}" font-family="JetBrains Mono, monospace" font-size="10">${safeUrl}</text>`,
    "</svg>",
  ].join("");
}
