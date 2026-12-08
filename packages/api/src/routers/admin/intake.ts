import { intakeAsset, intakeItem } from "@faber-web/db/schema/portal";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { adminProcedure } from "../../index";
import { newId } from "../../lib/ids";
import { assertProjectExists } from "../../lib/intake/access";
import { INTAKE_KINDS, INTAKE_TEMPLATE_IDS } from "../../lib/intake/constants";
import type { IntakeStatus } from "../../lib/intake/constants";
import { scheduleIntakeNotification } from "../../lib/intake/notify";
import { listIntakeForProject } from "../../lib/intake/queries";
import { INTAKE_TEMPLATES } from "../../lib/intake/templates";

const kindSchema = z.enum(INTAKE_KINDS);
const templateSchema = z.enum(INTAKE_TEMPLATE_IDS);

async function deleteAssetsForItem(
  bucket: R2Bucket,
  assets: { id: string; objectKey: string }[]
) {
  await Promise.all(assets.map((asset) => bucket.delete(asset.objectKey)));
}

export const adminIntakeRouter = {
  accept: adminProcedure
    .input(z.object({ id: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select()
        .from(intakeItem)
        .where(eq(intakeItem.id, input.id))
        .limit(1);

      if (!existing) {
        throw new ORPCError("NOT_FOUND", { message: "Intake item not found" });
      }

      if (
        existing.status !== "submitted" &&
        existing.status !== "needs_help" &&
        existing.status !== "needs_revision"
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Only submitted or needs-help items can be accepted",
        });
      }

      const [row] = await context.db
        .update(intakeItem)
        .set({
          adminComment: null,
          status: "accepted" satisfies IntakeStatus,
        })
        .where(eq(intakeItem.id, input.id))
        .returning();

      scheduleIntakeNotification({
        adminEmails: context.adminEmails,
        corsOrigin: context.bindings.CORS_ORIGIN,
        db: context.db,
        email: context.bindings.EMAIL,
        itemLabel: existing.label,
        kind: "admin_accepted",
        projectId: existing.projectId,
      });

      return row;
    }),

  applyTemplate: adminProcedure
    .input(
      z.object({
        projectId: z.string().min(1),
        replaceEmptyOnly: z.boolean().optional(),
        templateId: templateSchema,
      })
    )
    .handler(async ({ context, input }) => {
      await assertProjectExists(context.db, input.projectId);

      const existing = await context.db
        .select({
          id: intakeItem.id,
          status: intakeItem.status,
        })
        .from(intakeItem)
        .where(eq(intakeItem.projectId, input.projectId));

      if (existing.length > 0) {
        const hasProgress = existing.some((item) => item.status !== "missing");

        if (hasProgress) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "This project already has intake submissions. Clear or finish them before applying a template.",
          });
        }

        if (!input.replaceEmptyOnly) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "Intake items already exist. Pass replaceEmptyOnly to replace missing-only items.",
          });
        }

        await context.db
          .delete(intakeItem)
          .where(eq(intakeItem.projectId, input.projectId));
      }

      const template = INTAKE_TEMPLATES[input.templateId];

      const rows = template.items.map((item) => ({
        helperText: item.helperText,
        id: newId(),
        kind: item.kind,
        label: item.label,
        projectId: input.projectId,
        required: item.required,
        sortOrder: item.sortOrder,
        status: "missing" as const,
      }));

      if (rows.length > 0) {
        await context.db.insert(intakeItem).values(rows);
      }

      return listIntakeForProject(context.db, input.projectId);
    }),

  create: adminProcedure
    .input(
      z.object({
        helperText: z.string().trim().max(2000).optional(),
        kind: kindSchema,
        label: z.string().trim().min(1).max(200),
        projectId: z.string().min(1),
        required: z.boolean().optional(),
        sortOrder: z.number().int().optional(),
      })
    )
    .handler(async ({ context, input }) => {
      await assertProjectExists(context.db, input.projectId);

      const [row] = await context.db
        .insert(intakeItem)
        .values({
          helperText: input.helperText ?? null,
          id: newId(),
          kind: input.kind,
          label: input.label,
          projectId: input.projectId,
          required: input.required ?? true,
          sortOrder: input.sortOrder ?? 0,
          status: "missing",
        })
        .returning();

      return row;
    }),

  list: adminProcedure
    .input(z.object({ projectId: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      await assertProjectExists(context.db, input.projectId);

      return listIntakeForProject(context.db, input.projectId);
    }),

  listTemplates: adminProcedure.handler(() =>
    Object.values(INTAKE_TEMPLATES).map((template) => ({
      id: template.id,
      itemCount: template.items.length,
      label: template.label,
    }))
  ),

  remove: adminProcedure
    .input(
      z.object({
        force: z.boolean().optional(),
        id: z.string().min(1),
      })
    )
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select()
        .from(intakeItem)
        .where(eq(intakeItem.id, input.id))
        .limit(1);

      if (!existing) {
        throw new ORPCError("NOT_FOUND", { message: "Intake item not found" });
      }

      const assets = await context.db
        .select({ id: intakeAsset.id, objectKey: intakeAsset.objectKey })
        .from(intakeAsset)
        .where(eq(intakeAsset.intakeItemId, input.id));

      const hasSubmission =
        existing.status !== "missing" ||
        existing.textValue ||
        existing.linkUrl ||
        existing.clientNote ||
        assets.length > 0;

      if (hasSubmission && !input.force) {
        throw new ORPCError("BAD_REQUEST", {
          message:
            "Item has submissions. Pass force to delete after removing stored files.",
        });
      }

      await deleteAssetsForItem(context.bindings.INTAKE_ASSETS, assets);

      await context.db.delete(intakeItem).where(eq(intakeItem.id, input.id));

      return { id: input.id };
    }),

  requestRevision: adminProcedure
    .input(
      z.object({
        adminComment: z.string().trim().min(1).max(2000),
        id: z.string().min(1),
      })
    )
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select()
        .from(intakeItem)
        .where(eq(intakeItem.id, input.id))
        .limit(1);

      if (!existing) {
        throw new ORPCError("NOT_FOUND", { message: "Intake item not found" });
      }

      if (
        existing.status !== "submitted" &&
        existing.status !== "needs_help" &&
        existing.status !== "accepted"
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Item is not ready for a revision request",
        });
      }

      const [row] = await context.db
        .update(intakeItem)
        .set({
          adminComment: input.adminComment,
          status: "needs_revision" satisfies IntakeStatus,
        })
        .where(eq(intakeItem.id, input.id))
        .returning();

      scheduleIntakeNotification({
        adminEmails: context.adminEmails,
        comment: input.adminComment,
        corsOrigin: context.bindings.CORS_ORIGIN,
        db: context.db,
        email: context.bindings.EMAIL,
        itemLabel: existing.label,
        kind: "admin_needs_revision",
        projectId: existing.projectId,
      });

      return row;
    }),

  update: adminProcedure
    .input(
      z.object({
        helperText: z.string().trim().max(2000).nullable().optional(),
        id: z.string().min(1),
        kind: kindSchema.optional(),
        label: z.string().trim().min(1).max(200).optional(),
        required: z.boolean().optional(),
        sortOrder: z.number().int().optional(),
      })
    )
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select()
        .from(intakeItem)
        .where(eq(intakeItem.id, input.id))
        .limit(1);

      if (!existing) {
        throw new ORPCError("NOT_FOUND", { message: "Intake item not found" });
      }

      const [row] = await context.db
        .update(intakeItem)
        .set({
          ...(input.helperText === undefined
            ? {}
            : { helperText: input.helperText }),
          ...(input.kind === undefined ? {} : { kind: input.kind }),
          ...(input.label === undefined ? {} : { label: input.label }),
          ...(input.required === undefined ? {} : { required: input.required }),
          ...(input.sortOrder === undefined
            ? {}
            : { sortOrder: input.sortOrder }),
        })
        .where(eq(intakeItem.id, input.id))
        .returning();

      return row;
    }),
};
