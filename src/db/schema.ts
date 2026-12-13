import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  serial,
  index,
} from "drizzle-orm/pg-core";

export const orderStatusEnum = pgEnum("order_status", [
  "pending_payment",
  "paid",
  "printing",
  "printed",
  "failed",
  "failed_partial",
]);

export const orderFileStatusEnum = pgEnum("order_file_status", [
  "pending",
  "printed",
  "failed",
]);

export const printerCapabilityEnum = pgEnum("printer_capability", [
  "bw",
  "color",
  "both",
]);

export type OrderStatus = (typeof orderStatusEnum.enumValues)[number];
export type OrderFileStatus = (typeof orderFileStatusEnum.enumValues)[number];
export type PrinterCapability = (typeof printerCapabilityEnum.enumValues)[number];

export const printers = pgTable("printers", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: text("name").notNull(),
  capability: printerCapabilityEnum("capability").notNull().default("both"),
  paperSize: varchar("paper_size", { length: 32 }).notNull().default("A4"),
  description: text("description").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pickupCode: varchar("pickup_code", { length: 12 }).notNull().unique(),
    fileKey: text("file_key").notNull().default(""),
    originalName: text("original_name").notNull(),
    pages: integer("pages").notNull(),
    copies: integer("copies").notNull().default(1),
    color: boolean("color").notNull().default(false),
    amountPaise: integer("amount_paise").notNull(),
    status: orderStatusEnum("status").notNull().default("pending_payment"),
    paymentStatus: varchar("payment_status", { length: 24 })
      .notNull()
      .default("pending"),
    cashfreeOrderId: text("cashfree_order_id"),
    cashfreePaymentId: text("cashfree_payment_id"),
    paymentSessionId: text("payment_session_id"),
    assignedPrinterId: varchar("assigned_printer_id", { length: 64 }),
    targetPrinterId: varchar("target_printer_id", { length: 64 }),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    printedAt: timestamp("printed_at", { withTimezone: true }),
  },
  (table) => [
    index("orders_status_idx").on(table.status),
    index("orders_created_at_idx").on(table.createdAt),
    index("orders_cashfree_order_id_idx").on(table.cashfreeOrderId),
  ]
);

export const orderFiles = pgTable(
  "order_files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fileKey: text("file_key").notNull(),
    originalName: text("original_name").notNull(),
    totalPages: integer("total_pages").notNull().default(1),
    pages: integer("pages").notNull(),
    pageRange: text("page_range").notNull().default("all"),
    sortOrder: integer("sort_order").notNull().default(0),
    status: orderFileStatusEnum("status").notNull().default("pending"),
    errorMessage: text("error_message"),
    printedAt: timestamp("printed_at", { withTimezone: true }),
  },
  (table) => [
    index("order_files_order_sort_idx").on(table.orderId, table.sortOrder),
    index("order_files_status_idx").on(table.status),
  ]
);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  bwRatePaise: integer("bw_rate_paise").notNull().default(200),
  colorRatePaise: integer("color_rate_paise").notNull().default(1000),
  maxFileMb: integer("max_file_mb").notNull().default(25),
  costPerPagePaise: integer("cost_per_page_paise").notNull().default(50),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const webhookEvents = pgTable("webhook_events", {
  eventKey: varchar("event_key", { length: 160 }).primaryKey(),
  eventType: varchar("event_type", { length: 64 }).notNull(),
  cashfreeOrderId: text("cashfree_order_id").notNull(),
  cfPaymentId: text("cf_payment_id"),
  paymentStatus: varchar("payment_status", { length: 32 }),
  processedAt: timestamp("processed_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type PrinterRow = typeof printers.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderFile = typeof orderFiles.$inferSelect;
export type NewOrderFile = typeof orderFiles.$inferInsert;
export type Settings = typeof settings.$inferSelect;
export type Admin = typeof admins.$inferSelect;
