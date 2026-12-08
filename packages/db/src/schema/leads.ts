import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const aiQuestionnaireLeads = sqliteTable("ai_questionnaire_leads", {
  aiRecommendationStrategy: text("ai_recommendation_strategy").notNull(),
  bottleneck: text("bottleneck").notNull(),
  contacted: integer("contacted", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  email: text("email").notNull(),
  id: text("id").primaryKey(),
  manualTask: text("manual_task").notNull(),
  softwareUsed: text("software_used").notNull(),
});
