import type { Db } from "@faber-web/db";
import { user } from "@faber-web/db/schema/auth";
import { project, projectAccess } from "@faber-web/db/schema/portal";
import { parseAdminEmails } from "@faber-web/env/admin";
import { parseAllowedCorsOrigins } from "@faber-web/env/cors";
import { waitUntil } from "cloudflare:workers";
import { eq } from "drizzle-orm";

const FROM_EMAIL = "contact@faberwebtech.com";
const FROM_NAME = "Faber Web Tech";

export type IntakeNotifyKind =
  | "client_submitted"
  | "client_needs_help"
  | "admin_needs_revision"
  | "admin_accepted";

function portalOrigin(corsOrigin: string): string {
  return parseAllowedCorsOrigins(corsOrigin)[0] ?? "https://faberwebtech.com";
}

function projectUrl(corsOrigin: string, projectId: string): string {
  return `${portalOrigin(corsOrigin)}/dashboard/projects/${projectId}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildMessage(params: {
  itemLabel: string;
  kind: IntakeNotifyKind;
  projectId: string;
  projectName: string;
  corsOrigin: string;
  comment?: string | null;
}): { html: string; subject: string; text: string } {
  const url = projectUrl(params.corsOrigin, params.projectId);
  const safeName = escapeHtml(params.projectName);
  const safeLabel = escapeHtml(params.itemLabel);
  const safeComment = params.comment ? escapeHtml(params.comment) : undefined;

  if (params.kind === "client_submitted") {
    return {
      html: `<p>Client submitted intake item <strong>${safeLabel}</strong> on <strong>${safeName}</strong>.</p><p><a href="${url}">Open project</a></p>`,
      subject: `Intake submitted: ${params.itemLabel} (${params.projectName})`,
      text: `Client submitted intake item "${params.itemLabel}" on ${params.projectName}.\n${url}`,
    };
  }

  if (params.kind === "client_needs_help") {
    return {
      html: `<p>Client needs help with <strong>${safeLabel}</strong> on <strong>${safeName}</strong>.</p>${
        safeComment ? `<p>Note: ${safeComment}</p>` : ""
      }<p><a href="${url}">Open project</a></p>`,
      subject: `Intake needs help: ${params.itemLabel} (${params.projectName})`,
      text: `Client needs help with "${params.itemLabel}" on ${params.projectName}.${
        params.comment ? `\nNote: ${params.comment}` : ""
      }\n${url}`,
    };
  }

  if (params.kind === "admin_needs_revision") {
    return {
      html: `<p>Please revise <strong>${safeLabel}</strong> for <strong>${safeName}</strong>.</p>${
        safeComment ? `<p>${safeComment}</p>` : ""
      }<p><a href="${url}">Open project</a></p>`,
      subject: `Action needed: revise ${params.itemLabel}`,
      text: `Please revise "${params.itemLabel}" for ${params.projectName}.${
        params.comment ? `\n${params.comment}` : ""
      }\n${url}`,
    };
  }

  return {
    html: `<p><strong>${safeLabel}</strong> was accepted on <strong>${safeName}</strong>.</p><p><a href="${url}">Open project</a></p>`,
    subject: `Intake accepted: ${params.itemLabel}`,
    text: `"${params.itemLabel}" was accepted on ${params.projectName}.\n${url}`,
  };
}

async function projectName(db: Db, projectId: string): Promise<string> {
  const [row] = await db
    .select({ name: project.name })
    .from(project)
    .where(eq(project.id, projectId))
    .limit(1);

  return row?.name ?? "Project";
}

async function clientEmails(db: Db, projectId: string): Promise<string[]> {
  const rows = await db
    .select({ email: user.email })
    .from(projectAccess)
    .innerJoin(user, eq(projectAccess.userId, user.id))
    .where(eq(projectAccess.projectId, projectId));

  return [...new Set(rows.map((row) => row.email).filter(Boolean))];
}

export function scheduleIntakeNotification(params: {
  adminEmails: string;
  comment?: string | null;
  corsOrigin: string;
  db: Db;
  email: SendEmail;
  itemLabel: string;
  kind: IntakeNotifyKind;
  projectId: string;
}) {
  waitUntil(
    (async () => {
      const name = await projectName(params.db, params.projectId);

      const message = buildMessage({
        comment: params.comment,
        corsOrigin: params.corsOrigin,
        itemLabel: params.itemLabel,
        kind: params.kind,
        projectId: params.projectId,
        projectName: name,
      });

      const recipients =
        params.kind === "client_submitted" ||
        params.kind === "client_needs_help"
          ? parseAdminEmails(params.adminEmails)
          : await clientEmails(params.db, params.projectId);

      await Promise.all(
        recipients.map((to) =>
          params.email.send({
            from: { email: FROM_EMAIL, name: FROM_NAME },
            html: message.html,
            subject: message.subject,
            text: message.text,
            to,
          })
        )
      );
    })()
  );
}
