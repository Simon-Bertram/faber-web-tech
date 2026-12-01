export const INTAKE_KINDS = [
  "file",
  "text",
  "link",
  "credential_handoff",
] as const;

export type IntakeKind = (typeof INTAKE_KINDS)[number];

export const INTAKE_STATUSES = [
  "missing",
  "submitted",
  "needs_help",
  "accepted",
  "needs_revision",
] as const;

export type IntakeStatus = (typeof INTAKE_STATUSES)[number];

export const INTAKE_TEMPLATE_IDS = ["brochure", "web_app", "seo"] as const;

export type IntakeTemplateId = (typeof INTAKE_TEMPLATE_IDS)[number];

export const MAX_INTAKE_ASSET_BYTES = 25 * 1024 * 1024;

export const ALLOWED_INTAKE_CONTENT_TYPES = [
  "application/pdf",
  "application/zip",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/svg+xml",
  "image/webp",
  "text/plain",
] as const;

export type AllowedIntakeContentType =
  (typeof ALLOWED_INTAKE_CONTENT_TYPES)[number];

export const SIGNED_URL_TTL_SECONDS = 15 * 60;

export const CLIENT_EDITABLE_STATUSES = new Set<IntakeStatus>([
  "missing",
  "submitted",
  "needs_revision",
  "needs_help",
]);

export function isAllowedContentType(
  value: string
): value is AllowedIntakeContentType {
  return (ALLOWED_INTAKE_CONTENT_TYPES as readonly string[]).includes(value);
}

export function isIntakeStatus(value: string): value is IntakeStatus {
  return (INTAKE_STATUSES as readonly string[]).includes(value);
}
