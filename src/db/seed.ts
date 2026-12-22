import type { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { getRawDb } from "./index";
import { runMigrations } from "./migrate";

export const DEFAULT_RESTAURANT_ID = "rest_brasa_urbana";
export const DEFAULT_RESTAURANT_SLUG = "brasa-urbana";

interface SeedModifier {
  id: string;
  name: string;
  priceCents: number;
}

interface SeedMenuItem {
  id: string;
  category: string;
  name: string;
  description: string;
  priceCents: number;
  modifiers: SeedModifier[];
  isAvailable: number;
  prepMinutes: number;
}

const SEED_MENU_ITEMS: SeedMenuItem[] = [
  {
    id: "item_smash_brasa",
    category: "Burgers",
    name: "Smashed Brasa Burger",
    description:
      "Doble carne angus sellada a la plancha, cheddar añejo, cebolla caramelizada y salsa secreta en pan brioche.",
    priceCents: 1350,
    modifiers: [
      { id: "mod_extra_queso", name: "Extra queso cheddar", priceCents: 150 },
      { id: "mod_sin_cebolla", name: "Sin cebolla", priceCents: 0 },
      { id: "mod_papas_trufadas", name: "Papas trufadas", priceCents: 350 },
    ],
    isAvailable: 1,
    prepMinutes: 10,
  },
  {
    id: "item_smokehouse_bbq",
    category: "Burgers",
    name: "Smokehouse BBQ Double",
    description:
      "Doble medallón ahumado, tocino crujiente, aros de cebolla y glaseado BBQ bourbon.",
    priceCents: 1550,
    modifiers: [
      { id: "mod_extra_queso", name: "Extra queso cheddar", priceCents: 150 },
      { id: "mod_tocino", name: "Doble tocino ahumado", priceCents: 225 },
      { id: "mod_papas_trufadas", name: "Papas trufadas", priceCents: 350 },
    ],
    isAvailable: 1,
    prepMinutes: 12,
  },
  {
    id: "item_pollo_chipotle",
    category: "Burgers",
    name: "Crispy Pollo Chipotle",
    description:
      "Pechuga crujiente marinada en suero de leche, ensalada fresca de col y alioli de chipotle.",
    priceCents: 1250,
    modifiers: [
      { id: "mod_extra_queso", name: "Extra queso cheddar", priceCents: 150 },
      { id: "mod_sin_cebolla", name: "Sin cebolla", priceCents: 0 },
      { id: "mod_papas_trufadas", name: "Papas trufadas", priceCents: 350 },
    ],
    isAvailable: 1,
    prepMinutes: 9,
  },
  {
    id: "item_tacos_arrachera",
    category: "Tacos & Bowls",
    name: "Tacos de Arrachera (3 pzas)",
    description:
      "Arrachera marinada al carbón sobre tortilla de maíz azul, guacamole rústico y cebolla encurtida.",
    priceCents: 1400,
    modifiers: [
      { id: "mod_extra_queso", name: "Costra de queso", priceCents: 175 },
      { id: "mod_sin_cebolla", name: "Sin cebolla", priceCents: 0 },
      {
        id: "mod_salsa_habanero",
        name: "Salsa habanero tatemada",
        priceCents: 50,
      },
    ],
    isAvailable: 1,
    prepMinutes: 8,
  },
  {
    id: "item_tacos_birria",
    category: "Tacos & Bowls",
    name: "Quesabirria Crunch (3 pzas)",
    description:
      "Tacos dorados rellenos de birria de res braseada 8 horas, queso oaxaca y consomé caliente.",
    priceCents: 1350,
    modifiers: [
      { id: "mod_extra_consome", name: "Consomé extra", priceCents: 150 },
      { id: "mod_sin_cebolla", name: "Sin cebolla", priceCents: 0 },
      { id: "mod_aguacate", name: "Aguacate fresco", priceCents: 200 },
    ],
    isAvailable: 1,
    prepMinutes: 10,
  },
  {
    id: "item_bowl_salmon",
    category: "Tacos & Bowls",
    name: "Bowl de Salmón a la Brasa",
    description:
      "Salmón sellado con glaseado teriyaki, arroz jazmín, edamame, aguacate y ajonjolí tostado.",
    priceCents: 1600,
    modifiers: [
      { id: "mod_aguacate", name: "Aguacate extra", priceCents: 200 },
      { id: "mod_sin_cebolla", name: "Sin cebolla", priceCents: 0 },
      { id: "mod_salsa_spicy", name: "Mayo spicy", priceCents: 75 },
    ],
    isAvailable: 1,
    prepMinutes: 12,
  },
  {
    id: "item_limonada_frutos",
    category: "Bebidas",
    name: "Limonada de Frutos Rojos",
    description:
      "Limón recién exprimido con infusión natural de frambuesa, zarzamora y menta.",
    priceCents: 450,
    modifiers: [
      { id: "mod_mineral", name: "Con agua mineral", priceCents: 50 },
      { id: "mod_sin_azucar", name: "Sin azúcar añadida", priceCents: 0 },
    ],
    isAvailable: 1,
    prepMinutes: 3,
  },
  {
    id: "item_agua_maracuya",
    category: "Bebidas",
    name: "Agua Fresca de Maracuyá",
    description:
      "Pulpa natural de maracuyá y toque de hierbabuena servida bien fría.",
    priceCents: 400,
    modifiers: [
      { id: "mod_mineral", name: "Con agua mineral", priceCents: 50 },
      { id: "mod_sin_azucar", name: "Sin azúcar añadida", priceCents: 0 },
    ],
    isAvailable: 1,
    prepMinutes: 2,
  },
  {
    id: "item_cold_brew",
    category: "Bebidas",
    name: "Cold Brew Tónica Cítrica",
    description:
      "Extracción en frío de café de altura sobre agua tónica artesanal y twist de naranja.",
    priceCents: 500,
    modifiers: [
      { id: "mod_shot_extra", name: "Shot doble", priceCents: 125 },
      { id: "mod_sin_azucar", name: "Sin jarabe", priceCents: 0 },
    ],
    isAvailable: 1,
    prepMinutes: 3,
  },
  {
    id: "item_churros_cajeta",
    category: "Postres",
    name: "Churros con Cajeta Quemada",
    description:
      "Cuatro churros recién hechos espolvoreados con azúcar de canela y dip tibio de cajeta.",
    priceCents: 650,
    modifiers: [
      {
        id: "mod_helado_vainilla",
        name: "Bola de helado vainilla",
        priceCents: 200,
      },
      {
        id: "mod_dip_chocolate",
        name: "Dip extra de chocolate",
        priceCents: 100,
      },
    ],
    isAvailable: 1,
    prepMinutes: 6,
  },
  {
    id: "item_volcan_choco",
    category: "Postres",
    name: "Volcán de Chocolate 70%",
    description:
      "Bizcocho tibio de cacao oscuro con centro fundido y crumble de avellana.",
    priceCents: 750,
    modifiers: [
      {
        id: "mod_helado_vainilla",
        name: "Bola de helado vainilla",
        priceCents: 200,
      },
    ],
    isAvailable: 1,
    prepMinutes: 8,
  },
  {
    id: "item_cheesecake_guayaba",
    category: "Postres",
    name: "Cheesecake Vasco de Guayaba",
    description:
      "Tarta de queso horneada a alta temperatura con compota artesanal de guayaba rosa.",
    priceCents: 700,
    modifiers: [
      { id: "mod_frutos_rojos", name: "Topping frutos rojos", priceCents: 125 },
    ],
    isAvailable: 1,
    prepMinutes: 4,
  },
];

interface SeedOrderItem {
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPriceCents: number;
  modifiers: SeedModifier[];
}

interface SeedOrder {
  id: string;
  orderCode: string;
  orderType: "table" | "pickup" | "delivery";
  tableNumber: string | null;
  customerName: string;
  customerPhone: string;
  status: "new" | "preparing" | "ready" | "delivered";
  notes: string;
  minutesAgo: number;
  items: SeedOrderItem[];
}

const SEED_ORDERS: SeedOrder[] = [
  {
    id: "ord_seed_1041",
    orderCode: "ORD-1041",
    orderType: "table",
    tableNumber: "4",
    customerName: "Mesa 4 · Sofía",
    customerPhone: "",
    status: "new",
    notes: "Servir bebidas primero",
    minutesAgo: 2,
    items: [
      {
        menuItemId: "item_smash_brasa",
        itemName: "Smashed Brasa Burger",
        quantity: 2,
        unitPriceCents: 1350,
        modifiers: [
          {
            id: "mod_extra_queso",
            name: "Extra queso cheddar",
            priceCents: 150,
          },
          { id: "mod_papas_trufadas", name: "Papas trufadas", priceCents: 350 },
        ],
      },
      {
        menuItemId: "item_limonada_frutos",
        itemName: "Limonada de Frutos Rojos",
        quantity: 2,
        unitPriceCents: 450,
        modifiers: [],
      },
    ],
  },
  {
    id: "ord_seed_1042",
    orderCode: "ORD-1042",
    orderType: "pickup",
    tableNumber: null,
    customerName: "Mateo Ruiz",
    customerPhone: "+525598765432",
    status: "new",
    notes: "Paso en 12 min · WhatsApp",
    minutesAgo: 4,
    items: [
      {
        menuItemId: "item_tacos_birria",
        itemName: "Quesabirria Crunch (3 pzas)",
        quantity: 2,
        unitPriceCents: 1350,
        modifiers: [
          { id: "mod_extra_consome", name: "Consomé extra", priceCents: 150 },
        ],
      },
      {
        menuItemId: "item_agua_maracuya",
        itemName: "Agua Fresca de Maracuyá",
        quantity: 1,
        unitPriceCents: 400,
        modifiers: [],
      },
    ],
  },
  {
    id: "ord_seed_1043",
    orderCode: "ORD-1043",
    orderType: "table",
    tableNumber: "7",
    customerName: "Mesa 7 · Diego",
    customerPhone: "",
    status: "preparing",
    notes: "Término medio en la arrachera",
    minutesAgo: 8,
    items: [
      {
        menuItemId: "item_tacos_arrachera",
        itemName: "Tacos de Arrachera (3 pzas)",
        quantity: 2,
        unitPriceCents: 1400,
        modifiers: [
          {
            id: "mod_salsa_habanero",
            name: "Salsa habanero tatemada",
            priceCents: 50,
          },
        ],
      },
      {
        menuItemId: "item_cold_brew",
        itemName: "Cold Brew Tónica Cítrica",
        quantity: 1,
        unitPriceCents: 500,
        modifiers: [],
      },
    ],
  },
  {
    id: "ord_seed_1044",
    orderCode: "ORD-1044",
    orderType: "delivery",
    tableNumber: null,
    customerName: "Valeria Mendoza",
    customerPhone: "+525544332211",
    status: "preparing",
    notes: "Calle Roma 214, depto 3B",
    minutesAgo: 11,
    items: [
      {
        menuItemId: "item_smokehouse_bbq",
        itemName: "Smokehouse BBQ Double",
        quantity: 1,
        unitPriceCents: 1550,
        modifiers: [
          { id: "mod_papas_trufadas", name: "Papas trufadas", priceCents: 350 },
        ],
      },
      {
        menuItemId: "item_churros_cajeta",
        itemName: "Churros con Cajeta Quemada",
        quantity: 1,
        unitPriceCents: 650,
        modifiers: [],
      },
    ],
  },
  {
    id: "ord_seed_1045",
    orderCode: "ORD-1045",
    orderType: "table",
    tableNumber: "2",
    customerName: "Mesa 2 · Camila",
    customerPhone: "",
    status: "ready",
    notes: "Sin cebolla en el bowl",
    minutesAgo: 15,
    items: [
      {
        menuItemId: "item_bowl_salmon",
        itemName: "Bowl de Salmón a la Brasa",
        quantity: 2,
        unitPriceCents: 1600,
        modifiers: [
          { id: "mod_sin_cebolla", name: "Sin cebolla", priceCents: 0 },
          { id: "mod_aguacate", name: "Aguacate extra", priceCents: 200 },
        ],
      },
      {
        menuItemId: "item_limonada_frutos",
        itemName: "Limonada de Frutos Rojos",
        quantity: 2,
        unitPriceCents: 450,
        modifiers: [],
      },
    ],
  },
  {
    id: "ord_seed_1046",
    orderCode: "ORD-1046",
    orderType: "pickup",
    tableNumber: null,
    customerName: "Lucas Herrera",
    customerPhone: "+525566778899",
    status: "ready",
    notes: "Servilletas extra por favor",
    minutesAgo: 19,
    items: [
      {
        menuItemId: "item_pollo_chipotle",
        itemName: "Crispy Pollo Chipotle",
        quantity: 2,
        unitPriceCents: 1250,
        modifiers: [
          {
            id: "mod_extra_queso",
            name: "Extra queso cheddar",
            priceCents: 150,
          },
        ],
      },
      {
        menuItemId: "item_volcan_choco",
        itemName: "Volcán de Chocolate 70%",
        quantity: 1,
        unitPriceCents: 750,
        modifiers: [
          {
            id: "mod_helado_vainilla",
            name: "Bola de helado vainilla",
            priceCents: 200,
          },
        ],
      },
    ],
  },
  {
    id: "ord_seed_1047",
    orderCode: "ORD-1047",
    orderType: "table",
    tableNumber: "9",
    customerName: "Mesa 9 · Andrés",
    customerPhone: "",
    status: "delivered",
    notes: "",
    minutesAgo: 38,
    items: [
      {
        menuItemId: "item_smash_brasa",
        itemName: "Smashed Brasa Burger",
        quantity: 3,
        unitPriceCents: 1350,
        modifiers: [
          {
            id: "mod_extra_queso",
            name: "Extra queso cheddar",
            priceCents: 150,
          },
        ],
      },
      {
        menuItemId: "item_cheesecake_guayaba",
        itemName: "Cheesecake Vasco de Guayaba",
        quantity: 2,
        unitPriceCents: 700,
        modifiers: [],
      },
    ],
  },
  {
    id: "ord_seed_1048",
    orderCode: "ORD-1048",
    orderType: "delivery",
    tableNumber: null,
    customerName: "Elena Torres",
    customerPhone: "+525511223344",
    status: "delivered",
    notes: "Timbre 4 · WhatsApp directo",
    minutesAgo: 55,
    items: [
      {
        menuItemId: "item_tacos_arrachera",
        itemName: "Tacos de Arrachera (3 pzas)",
        quantity: 2,
        unitPriceCents: 1400,
        modifiers: [],
      },
      {
        menuItemId: "item_tacos_birria",
        itemName: "Quesabirria Crunch (3 pzas)",
        quantity: 1,
        unitPriceCents: 1350,
        modifiers: [],
      },
      {
        menuItemId: "item_churros_cajeta",
        itemName: "Churros con Cajeta Quemada",
        quantity: 2,
        unitPriceCents: 650,
        modifiers: [],
      },
    ],
  },
];

export function seedDatabase(raw?: DatabaseSync): void {
  const db = raw ?? getRawDb();
  runMigrations(db);

  db.exec("BEGIN IMMEDIATE;");
  try {
    db.prepare(
      `INSERT OR IGNORE INTO restaurants (
        id, slug, name, tagline, whatsapp_number, currency, table_count, accent_color
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      DEFAULT_RESTAURANT_ID,
      DEFAULT_RESTAURANT_SLUG,
      "Brasa Urbana Kitchen",
      "Parrilla urbana, pedidos QR en mesa y cocina en vivo sin comisiones",
      "+525512345678",
      "USD",
      12,
      "#f97316",
    );

    const insertItem = db.prepare(
      `INSERT OR IGNORE INTO menu_items (
        id, restaurant_id, category, name, description, price_cents, modifiers_json, is_available, prep_minutes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const item of SEED_MENU_ITEMS) {
      insertItem.run(
        item.id,
        DEFAULT_RESTAURANT_ID,
        item.category,
        item.name,
        item.description,
        item.priceCents,
        JSON.stringify(item.modifiers),
        item.isAvailable,
        item.prepMinutes,
      );
    }

    const existingOrderCount = db
      .prepare("SELECT COUNT(*) as count FROM orders")
      .get() as { count: number } | undefined;

    if ((existingOrderCount?.count ?? 0) === 0) {
      const insertOrder = db.prepare(
        `INSERT OR IGNORE INTO orders (
          id, order_code, restaurant_id, order_type, table_number, customer_name,
          customer_phone, status, subtotal_cents, total_cents, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const insertOrderItem = db.prepare(
        `INSERT OR IGNORE INTO order_items (
          id, order_id, menu_item_id, item_name, quantity, unit_price_cents, modifiers_json, line_total_cents
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      const now = Date.now();
      for (const order of SEED_ORDERS) {
        const computedLines = order.items.map((line, index) => {
          const modsTotal = line.modifiers.reduce(
            (sum, m) => sum + m.priceCents,
            0,
          );
          const lineTotalCents =
            (line.unitPriceCents + modsTotal) * line.quantity;
          return {
            ...line,
            id: `${order.id}_li_${index + 1}`,
            lineTotalCents,
          };
        });
        const subtotalCents = computedLines.reduce(
          (sum, line) => sum + line.lineTotalCents,
          0,
        );
        const createdIso = new Date(
          now - order.minutesAgo * 60_000,
        ).toISOString();
        const updatedIso = new Date(
          now - Math.max(0, order.minutesAgo - 1) * 60_000,
        ).toISOString();

        insertOrder.run(
          order.id,
          order.orderCode,
          DEFAULT_RESTAURANT_ID,
          order.orderType,
          order.tableNumber,
          order.customerName,
          order.customerPhone,
          order.status,
          subtotalCents,
          subtotalCents,
          order.notes,
          createdIso,
          updatedIso,
        );

        for (const line of computedLines) {
          insertOrderItem.run(
            line.id,
            order.id,
            line.menuItemId,
            line.itemName,
            line.quantity,
            line.unitPriceCents,
            JSON.stringify(line.modifiers),
            line.lineTotalCents,
          );
        }
      }
    }

    db.exec("COMMIT;");
  } catch (error) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // Already rolled back.
    }
    throw error;
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  seedDatabase();
  console.info("[mesaqr-orders] Database seeded successfully.");
}
