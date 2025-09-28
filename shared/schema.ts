import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, jsonb, boolean, index, decimal, pgEnum } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Enums for better type safety
export const difficultyLevel = pgEnum('difficulty_level', ['beginner', 'intermediate', 'advanced']);
export const paymentStatus = pgEnum('payment_status', ['pending', 'completed', 'failed', 'refunded']);
export const accessSessionStatus = pgEnum('access_session_status', ['active', 'expired', 'cancelled']);

// Session storage table - Required for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// Users table - Updated for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Topics table - Educational subjects
export const topics = pgTable("topics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description").notNull(),
  content: text("content").notNull(), // Main educational content
  price: decimal("price", { precision: 10, scale: 2 }).notNull().default('200.00'), // 200 KSh
  difficultyLevel: difficultyLevel("difficulty_level").notNull().default('beginner'),
  thumbnailUrl: varchar("thumbnail_url"),
  subject: varchar("subject").notNull(), // e.g., 'math', 'physics', 'chemistry'
  estimatedDuration: integer("estimated_duration").notNull().default(60), // in minutes
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Purchases table - Track M-Pesa payments
export const purchases = pgTable("purchases", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  topicId: varchar("topic_id").notNull().references(() => topics.id, { onDelete: 'cascade' }),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default('KES'),
  paymentStatus: paymentStatus("payment_status").notNull().default('pending'),
  
  // M-Pesa transaction details
  mpesaTransactionId: varchar("mpesa_transaction_id").unique(),
  mpesaReceiptNumber: varchar("mpesa_receipt_number"),
  mpesaPhoneNumber: varchar("mpesa_phone_number"),
  mpesaTransactionDate: timestamp("mpesa_transaction_date"),
  
  // Purchase metadata
  expiresAt: timestamp("expires_at").notNull(), // When the purchase expires (24 hours from creation)
  purchasedAt: timestamp("purchased_at").defaultNow(),
  
  // Additional transaction data
  transactionMetadata: jsonb("transaction_metadata"), // Store additional M-Pesa response data
});

// Access sessions table - Manage timed access (1 hour per session)
export const accessSessions = pgTable("access_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  topicId: varchar("topic_id").notNull().references(() => topics.id, { onDelete: 'cascade' }),
  purchaseId: varchar("purchase_id").notNull().references(() => purchases.id, { onDelete: 'cascade' }),
  
  startTime: timestamp("start_time").notNull().defaultNow(),
  expiryTime: timestamp("expiry_time").notNull(), // 1 hour from start_time
  status: accessSessionStatus("status").notNull().default('active'),
  
  // Security and tracking
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  lastActivity: timestamp("last_activity").defaultNow(),
  
  // Content progress tracking
  progressPercentage: integer("progress_percentage").default(0), // 0-100
  timeSpentMinutes: integer("time_spent_minutes").default(0),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  purchases: many(purchases),
  accessSessions: many(accessSessions),
}));

export const topicsRelations = relations(topics, ({ many }) => ({
  purchases: many(purchases),
  accessSessions: many(accessSessions),
}));

export const purchasesRelations = relations(purchases, ({ one, many }) => ({
  user: one(users, {
    fields: [purchases.userId],
    references: [users.id],
  }),
  topic: one(topics, {
    fields: [purchases.topicId],
    references: [topics.id],
  }),
  accessSessions: many(accessSessions),
}));

export const accessSessionsRelations = relations(accessSessions, ({ one }) => ({
  user: one(users, {
    fields: [accessSessions.userId],
    references: [users.id],
  }),
  topic: one(topics, {
    fields: [accessSessions.topicId],
    references: [topics.id],
  }),
  purchase: one(purchases, {
    fields: [accessSessions.purchaseId],
    references: [purchases.id],
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTopicSchema = createInsertSchema(topics).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertPurchaseSchema = createInsertSchema(purchases).omit({
  id: true,
  purchasedAt: true,
});

export const insertAccessSessionSchema = createInsertSchema(accessSessions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  startTime: true,
});

// Select schemas and types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type Topic = typeof topics.$inferSelect;
export type InsertTopic = z.infer<typeof insertTopicSchema>;

export type Purchase = typeof purchases.$inferSelect;
export type InsertPurchase = z.infer<typeof insertPurchaseSchema>;

export type AccessSession = typeof accessSessions.$inferSelect;
export type InsertAccessSession = z.infer<typeof insertAccessSessionSchema>;
