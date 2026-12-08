import { intakeAsset, intakeItem } from "@faber-web/db/schema/portal";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { protectedProcedure } from "../../index";
import { newId } from "../../lib/ids";
import { assertProjectAccess } from "../../lib/intake/access";
import {
  CLIENT_EDITABLE_STATUSES,
  isAllowedContentType,
  MAX_INTAKE_ASSET_BYTES,
} from "../../lib/intake/constants";
import type { IntakeStatus } from "../../lib/intake/constants";
import { scheduleIntakeNotification } from "../../lib/intake/notify";
import { listIntakeForProject } from "../../lib/intake/queries";
import {
  buildIntakeSignedUrl,
  mintIntakeSignedToken,
} from "../../lib/intake/signed-url";

const SECRET_LIKE_TOKEN = /^[A-Za-z0-9+/=_-]+$/u;

function looksLikePasswordDump(value: string): boolean {
  const lowered = value.toLowerCase();

  if (lowered.includes("password:")) {
    return true;
  }

  // Reject very short high-entropy single tokens that look like pasted secrets.
  const trimmed = value.trim();

  if (
    trimmed.length >= 8 &&
    trimmed.length <= 64 &&
    !trimmed.includes(" ") &&
    !trimmed.includes("/") &&
    !trimmed.includes(".") &&
    SECRET_LIKE_TOKEN.test(trimmed)
  ) {
    return true;
  }

  return false;
}

async function loadEditableItem(
  db: Parameters<typeof assertProjectAccess>[0],
  itemId: string,
  userId: string,
  isAdmin: boolean
) {
  const [item] = await db
    .select()
    .from(intakeItem)
    .where(eq(intakeItem.id, itemId))
    .limit(1);

  if (!item) {
    throw new ORPCError("NOT_FOUND", { message: "Intake item not found" });
  }

  await assertProjectAccess(db, item.projectId, userId, isAdmin);

  if (item.status === "accepted") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Accepted items cannot be edited by clients",
    });
  }

  if (!CLIENT_EDITABLE_STATUSES.has(item.status as IntakeStatus)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "This intake item cannot be edited right now",
    });
  }

  return item;
}

export const clientIntakeRouter = {
  confirmUpload: protectedProcedure
    .input(
      z.object({
        assetId: z.string().min(1),
        clientNote: z.string().trim().max(2000).optional(),
        contentType: z.string().min(1),
        filename: z.string().trim().min(1).max(255),
        intakeItemId: z.string().min(1),
        objectKey: z.string().min(1),
        sizeBytes: z.number().int().positive().max(MAX_INTAKE_ASSET_BYTES),
      })
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const isAdmin = context.session.user.role === "admin";

      const item = await loadEditableItem(
        context.db,
        input.intakeItemId,
        userId,
        isAdmin
      );

      if (item.kind !== "file") {
        throw new ORPCError("BAD_REQUEST", {
          message: "Uploads are only allowed for file intake items",
        });
      }

      if (!isAllowedContentType(input.contentType)) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Unsupported file type",
        });
      }

      const expectedPrefix = `projects/${item.projectId}/intake/${item.id}/`;

      if (
        !(
          input.objectKey.startsWith(expectedPrefix) &&
          input.objectKey.endsWith(`/${input.assetId}`)
        )
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Invalid object key for this intake item",
        });
      }

      const object = await context.bindings.INTAKE_ASSETS.head(input.objectKey);

      if (!object) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Upload not found in storage. Try uploading again.",
        });
      }

      if (object.size !== input.sizeBytes) {
        await context.bindings.INTAKE_ASSETS.delete(input.objectKey);
        throw new ORPCError("BAD_REQUEST", {
          message: "Uploaded file size did not match the declared size",
        });
      }

      const previousStatus = item.status;

      const [asset] = await context.db
        .insert(intakeAsset)
        .values({
          contentType: input.contentType,
          filename: input.filename,
          id: input.assetId,
          intakeItemId: item.id,
          objectKey: input.objectKey,
          sizeBytes: input.sizeBytes,
          uploaderUserId: userId,
        })
        .returning();

      const [updated] = await context.db
        .update(intakeItem)
        .set({
          adminComment:
            previousStatus === "needs_revision" ? null : item.adminComment,
          clientNote:
            input.clientNote === undefined ? item.clientNote : input.clientNote,
          status: "submitted" satisfies IntakeStatus,
        })
        .where(eq(intakeItem.id, item.id))
        .returning();

      if (previousStatus !== "submitted") {
        scheduleIntakeNotification({
          adminEmails: context.adminEmails,
          corsOrigin: context.bindings.CORS_ORIGIN,
          db: context.db,
          email: context.bindings.EMAIL,
          itemLabel: item.label,
          kind: "client_submitted",
          projectId: item.projectId,
        });
      }

      return { asset, item: updated };
    }),

  deleteAsset: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const isAdmin = context.session.user.role === "admin";

      const [asset] = await context.db
        .select()
        .from(intakeAsset)
        .where(eq(intakeAsset.id, input.id))
        .limit(1);

      if (!asset) {
        throw new ORPCError("NOT_FOUND", { message: "Asset not found" });
      }

      const item = await loadEditableItem(
        context.db,
        asset.intakeItemId,
        userId,
        isAdmin
      );

      await context.bindings.INTAKE_ASSETS.delete(asset.objectKey);
      await context.db.delete(intakeAsset).where(eq(intakeAsset.id, asset.id));

      const remaining = await context.db
        .select({ id: intakeAsset.id })
        .from(intakeAsset)
        .where(eq(intakeAsset.intakeItemId, item.id))
        .limit(1);

      if (remaining.length === 0 && item.kind === "file") {
        await context.db
          .update(intakeItem)
          .set({ status: "missing" satisfies IntakeStatus })
          .where(eq(intakeItem.id, item.id));
      }

      return { id: asset.id };
    }),

  getDownloadUrl: protectedProcedure
    .input(z.object({ assetId: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const isAdmin = context.session.user.role === "admin";

      const [asset] = await context.db
        .select()
        .from(intakeAsset)
        .where(eq(intakeAsset.id, input.assetId))
        .limit(1);

      if (!asset) {
        throw new ORPCError("NOT_FOUND", { message: "Asset not found" });
      }

      const [item] = await context.db
        .select()
        .from(intakeItem)
        .where(eq(intakeItem.id, asset.intakeItemId))
        .limit(1);

      if (!item) {
        throw new ORPCError("NOT_FOUND", { message: "Intake item not found" });
      }

      await assertProjectAccess(context.db, item.projectId, userId, isAdmin);

      const { expiresAt, token } = await mintIntakeSignedToken(
        context.bindings.BETTER_AUTH_SECRET,
        {
          assetId: asset.id,
          contentType: asset.contentType,
          method: "GET",
          objectKey: asset.objectKey,
          sizeBytes: asset.sizeBytes,
        }
      );

      return {
        expiresAt,
        url: buildIntakeSignedUrl(context.bindings.BETTER_AUTH_URL, token),
      };
    }),

  list: protectedProcedure
    .input(z.object({ projectId: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const isAdmin = context.session.user.role === "admin";
      await assertProjectAccess(context.db, input.projectId, userId, isAdmin);

      return listIntakeForProject(context.db, input.projectId);
    }),

  mintUploadUrl: protectedProcedure
    .input(
      z.object({
        contentType: z.string().min(1),
        filename: z.string().trim().min(1).max(255),
        intakeItemId: z.string().min(1),
        sizeBytes: z.number().int().positive().max(MAX_INTAKE_ASSET_BYTES),
      })
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const isAdmin = context.session.user.role === "admin";

      const item = await loadEditableItem(
        context.db,
        input.intakeItemId,
        userId,
        isAdmin
      );

      if (item.kind !== "file") {
        throw new ORPCError("BAD_REQUEST", {
          message: "Uploads are only allowed for file intake items",
        });
      }

      if (!isAllowedContentType(input.contentType)) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Unsupported file type",
        });
      }

      const assetId = newId();
      const objectKey = `projects/${item.projectId}/intake/${item.id}/${assetId}`;

      const { expiresAt, token } = await mintIntakeSignedToken(
        context.bindings.BETTER_AUTH_SECRET,
        {
          assetId,
          contentType: input.contentType,
          method: "PUT",
          objectKey,
          sizeBytes: input.sizeBytes,
        }
      );

      return {
        assetId,
        contentType: input.contentType,
        expiresAt,
        filename: input.filename,
        objectKey,
        sizeBytes: input.sizeBytes,
        url: buildIntakeSignedUrl(context.bindings.BETTER_AUTH_URL, token),
      };
    }),

  requestHelp: protectedProcedure
    .input(
      z.object({
        clientNote: z.string().trim().min(1).max(2000),
        id: z.string().min(1),
      })
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const isAdmin = context.session.user.role === "admin";

      const item = await loadEditableItem(
        context.db,
        input.id,
        userId,
        isAdmin
      );

      if (!item.required) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Need-help is only for required intake items",
        });
      }

      const [row] = await context.db
        .update(intakeItem)
        .set({
          clientNote: input.clientNote,
          status: "needs_help" satisfies IntakeStatus,
        })
        .where(eq(intakeItem.id, item.id))
        .returning();

      scheduleIntakeNotification({
        adminEmails: context.adminEmails,
        comment: input.clientNote,
        corsOrigin: context.bindings.CORS_ORIGIN,
        db: context.db,
        email: context.bindings.EMAIL,
        itemLabel: item.label,
        kind: "client_needs_help",
        projectId: item.projectId,
      });

      return row;
    }),

  submit: protectedProcedure
    .input(
      z.object({
        clientNote: z.string().trim().max(2000).optional(),
        id: z.string().min(1),
        linkUrl: z.url().optional(),
        sharedViaPasswordManager: z.boolean().optional(),
        textValue: z.string().trim().max(20_000).optional(),
      })
    )
    // Intake submit branches on kind/validation paths; keep as one handler.
    // oxlint-disable-next-line eslint/complexity -- intentional multi-kind submit flow
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const isAdmin = context.session.user.role === "admin";

      const item = await loadEditableItem(
        context.db,
        input.id,
        userId,
        isAdmin
      );

      if (item.kind === "file") {
        throw new ORPCError("BAD_REQUEST", {
          message: "File items are submitted by uploading assets",
        });
      }

      if (
        item.kind === "text" &&
        (!input.textValue || input.textValue.trim().length === 0)
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Text value is required",
        });
      }

      if (item.kind === "link" && !input.linkUrl) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Link URL is required",
        });
      }

      if (item.kind === "credential_handoff") {
        const note = input.textValue?.trim() ?? "";
        const link = input.linkUrl;
        const shared = input.sharedViaPasswordManager === true;

        if (!(note || link || shared)) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "Provide a short note, a link, or confirm shared via password manager",
          });
        }

        if (note && looksLikePasswordDump(note)) {
          throw new ORPCError("BAD_REQUEST", {
            message:
              "Do not paste passwords here. Share credentials via a password manager and confirm below.",
          });
        }
      }

      const previousStatus = item.status;

      const [row] = await context.db
        .update(intakeItem)
        .set({
          adminComment:
            previousStatus === "needs_revision" ? null : item.adminComment,
          clientNote:
            input.clientNote === undefined ? item.clientNote : input.clientNote,
          linkUrl: input.linkUrl === undefined ? item.linkUrl : input.linkUrl,
          sharedViaPasswordManager:
            input.sharedViaPasswordManager === undefined
              ? item.sharedViaPasswordManager
              : input.sharedViaPasswordManager,
          status: "submitted" satisfies IntakeStatus,
          textValue:
            input.textValue === undefined ? item.textValue : input.textValue,
        })
        .where(eq(intakeItem.id, item.id))
        .returning();

      if (previousStatus !== "submitted") {
        scheduleIntakeNotification({
          adminEmails: context.adminEmails,
          corsOrigin: context.bindings.CORS_ORIGIN,
          db: context.db,
          email: context.bindings.EMAIL,
          itemLabel: item.label,
          kind: "client_submitted",
          projectId: item.projectId,
        });
      }

      return row;
    }),
};
