import {
  users,
  topics,
  purchases,
  accessSessions,
  type User,
  type UpsertUser,
  type Topic,
  type InsertTopic,
  type Purchase,
  type InsertPurchase,
  type AccessSession,
  type InsertAccessSession,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, gte, lt } from "drizzle-orm";

// Interface for storage operations
export interface IStorage {
  // User operations (required for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Topic operations
  getAllTopics(): Promise<Topic[]>;
  getTopic(id: string): Promise<Topic | undefined>;
  getTopicBySubject(subject: string): Promise<Topic | undefined>;
  createTopic(topic: InsertTopic): Promise<Topic>;
  updateTopic(id: string, topic: Partial<InsertTopic>): Promise<Topic | undefined>;
  
  // Purchase operations
  createPurchase(purchase: InsertPurchase): Promise<Purchase>;
  getPurchase(id: string): Promise<Purchase | undefined>;
  getPurchasesByUser(userId: string): Promise<Purchase[]>;
  updatePurchaseStatus(id: string, status: 'pending' | 'completed' | 'failed' | 'refunded', mpesaData?: Partial<Purchase>): Promise<Purchase | undefined>;
  getUserTopicPurchase(userId: string, topicId: string): Promise<Purchase | undefined>;
  
  // Access session operations
  createAccessSession(session: InsertAccessSession): Promise<AccessSession>;
  getActiveAccessSession(userId: string, topicId: string): Promise<AccessSession | undefined>;
  getAccessSession(id: string): Promise<AccessSession | undefined>;
  updateAccessSession(id: string, updates: Partial<AccessSession>): Promise<AccessSession | undefined>;
  expireAccessSession(id: string): Promise<void>;
  getUserAccessSessions(userId: string): Promise<AccessSession[]>;
}

export class DatabaseStorage implements IStorage {
  // User operations (required for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Topic operations
  async getAllTopics(): Promise<Topic[]> {
    return await db.select().from(topics).where(eq(topics.isActive, true)).orderBy(topics.subject);
  }

  async getTopic(id: string): Promise<Topic | undefined> {
    const [topic] = await db.select().from(topics).where(eq(topics.id, id));
    return topic;
  }

  async getTopicBySubject(subject: string): Promise<Topic | undefined> {
    const [topic] = await db.select().from(topics).where(and(
      eq(topics.subject, subject),
      eq(topics.isActive, true)
    ));
    return topic;
  }

  async createTopic(topicData: InsertTopic): Promise<Topic> {
    const [topic] = await db.insert(topics).values(topicData).returning();
    return topic;
  }

  async updateTopic(id: string, topicData: Partial<InsertTopic>): Promise<Topic | undefined> {
    const [topic] = await db
      .update(topics)
      .set({ ...topicData, updatedAt: new Date() })
      .where(eq(topics.id, id))
      .returning();
    return topic;
  }

  // Purchase operations
  async createPurchase(purchaseData: InsertPurchase): Promise<Purchase> {
    const [purchase] = await db.insert(purchases).values(purchaseData).returning();
    return purchase;
  }

  async getPurchase(id: string): Promise<Purchase | undefined> {
    const [purchase] = await db.select().from(purchases).where(eq(purchases.id, id));
    return purchase;
  }

  async getPurchasesByUser(userId: string): Promise<Purchase[]> {
    return await db
      .select()
      .from(purchases)
      .where(eq(purchases.userId, userId))
      .orderBy(desc(purchases.purchasedAt));
  }

  async updatePurchaseStatus(
    id: string,
    status: 'pending' | 'completed' | 'failed' | 'refunded',
    mpesaData?: Partial<Purchase>
  ): Promise<Purchase | undefined> {
    const updateData: any = { paymentStatus: status };
    if (mpesaData) {
      Object.assign(updateData, mpesaData);
    }
    
    const [purchase] = await db
      .update(purchases)
      .set(updateData)
      .where(eq(purchases.id, id))
      .returning();
    return purchase;
  }

  async getUserTopicPurchase(userId: string, topicId: string): Promise<Purchase | undefined> {
    const [purchase] = await db
      .select()
      .from(purchases)
      .where(and(
        eq(purchases.userId, userId),
        eq(purchases.topicId, topicId),
        eq(purchases.paymentStatus, 'completed'),
        gte(purchases.expiresAt, new Date()) // Not expired
      ))
      .orderBy(desc(purchases.purchasedAt))
      .limit(1);
    return purchase;
  }

  // Access session operations
  async createAccessSession(sessionData: InsertAccessSession): Promise<AccessSession> {
    const [session] = await db.insert(accessSessions).values({
      ...sessionData,
      expiryTime: new Date(Date.now() + 60 * 60 * 1000), // 1 hour from now
    }).returning();
    return session;
  }

  async getActiveAccessSession(userId: string, topicId: string): Promise<AccessSession | undefined> {
    const [session] = await db
      .select()
      .from(accessSessions)
      .where(and(
        eq(accessSessions.userId, userId),
        eq(accessSessions.topicId, topicId),
        eq(accessSessions.status, 'active'),
        gte(accessSessions.expiryTime, new Date()) // Not expired
      ))
      .orderBy(desc(accessSessions.createdAt))
      .limit(1);
    return session;
  }

  async getAccessSession(id: string): Promise<AccessSession | undefined> {
    const [session] = await db.select().from(accessSessions).where(eq(accessSessions.id, id));
    return session;
  }

  async updateAccessSession(id: string, updates: Partial<AccessSession>): Promise<AccessSession | undefined> {
    const [session] = await db
      .update(accessSessions)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(accessSessions.id, id))
      .returning();
    return session;
  }

  async expireAccessSession(id: string): Promise<void> {
    await db
      .update(accessSessions)
      .set({ status: 'expired', updatedAt: new Date() })
      .where(eq(accessSessions.id, id));
  }

  async getUserAccessSessions(userId: string): Promise<AccessSession[]> {
    return await db
      .select()
      .from(accessSessions)
      .where(eq(accessSessions.userId, userId))
      .orderBy(desc(accessSessions.createdAt));
  }
}

export const storage = new DatabaseStorage();
