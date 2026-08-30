import { boolean, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const telegramAccounts = pgTable("telegram_accounts", {
  id: integer("id").primaryKey().default(1),
  phoneNumber: text("phone_number").notNull(),
  sessionCiphertext: text("session_ciphertext").notNull(),
  displayName: text("display_name"),
  username: text("username"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const automationEvents = pgTable("automation_events", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  detail: text("detail").notNull(),
  kind: text("kind").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const automationFlows = pgTable("automation_flows", {
  id: integer("id").primaryKey().default(1),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const automationFlowStages = pgTable("automation_flow_stages", {
  id: serial("id").primaryKey(),
  flowId: integer("flow_id")
    .notNull()
    .references(() => automationFlows.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  message: text("message").notNull(),
  waitForResponse: boolean("wait_for_response").notNull().default(true),
  timeoutSeconds: integer("timeout_seconds").notNull().default(30),
});

export type TelegramAccount = typeof telegramAccounts.$inferSelect;
export type AutomationEvent = typeof automationEvents.$inferSelect;
export type AutomationFlow = typeof automationFlows.$inferSelect;
export type AutomationFlowStage = typeof automationFlowStages.$inferSelect;