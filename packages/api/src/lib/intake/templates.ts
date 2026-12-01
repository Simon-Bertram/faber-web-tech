import type { IntakeKind, IntakeTemplateId } from "./constants";

export interface IntakeTemplateItem {
  helperText: string;
  kind: IntakeKind;
  label: string;
  required: boolean;
  sortOrder: number;
}

export interface IntakeTemplate {
  id: IntakeTemplateId;
  items: IntakeTemplateItem[];
  label: string;
}

export const INTAKE_TEMPLATES: Record<IntakeTemplateId, IntakeTemplate> = {
  brochure: {
    id: "brochure",
    items: [
      {
        helperText:
          "SVG or transparent PNG preferred, at least 1000px wide. Include dark and light versions if you have them.",
        kind: "file",
        label: "Logo files",
        required: true,
        sortOrder: 0,
      },
      {
        helperText:
          "Brand colours (hex), fonts, and any existing guidelines PDF or Figma link.",
        kind: "file",
        label: "Brand guidelines / palette",
        required: false,
        sortOrder: 1,
      },
      {
        helperText:
          "Final homepage hero headline and supporting paragraph. Note if anything is still draft.",
        kind: "text",
        label: "Homepage hero copy",
        required: true,
        sortOrder: 2,
      },
      {
        helperText:
          "About / services / contact page copy, or a shared doc link with the full site draft.",
        kind: "link",
        label: "Site copy (doc link)",
        required: true,
        sortOrder: 3,
      },
      {
        helperText:
          "Photos, icons, or illustrations to use on the site. Team headshots welcome.",
        kind: "file",
        label: "Imagery / photos",
        required: true,
        sortOrder: 4,
      },
      {
        helperText:
          "Confirm domain registrar access was shared via a password manager, or leave a short note + help link.",
        kind: "credential_handoff",
        label: "Domain / DNS access",
        required: true,
        sortOrder: 5,
      },
      {
        helperText:
          "Preferred domain for the live site and any redirect domains.",
        kind: "text",
        label: "Preferred domain name(s)",
        required: true,
        sortOrder: 6,
      },
    ],
    label: "Brochure site",
  },
  seo: {
    id: "seo",
    items: [
      {
        helperText:
          "Primary keyword themes and any competitor URLs you care about.",
        kind: "text",
        label: "Target keywords & competitors",
        required: true,
        sortOrder: 0,
      },
      {
        helperText:
          "Link to a content calendar, brief, or draft posts in Google Docs / Notion.",
        kind: "link",
        label: "Content brief / calendar",
        required: true,
        sortOrder: 1,
      },
      {
        helperText: "Logo and brand colours for on-page / social assets.",
        kind: "file",
        label: "Brand assets",
        required: true,
        sortOrder: 2,
      },
      {
        helperText:
          "CMS or analytics access shared via password manager, or a short note on how we should request it.",
        kind: "credential_handoff",
        label: "CMS / analytics access",
        required: true,
        sortOrder: 3,
      },
      {
        helperText: "Existing sitemap, GSC property, or Search Console export.",
        kind: "link",
        label: "Existing SEO tooling links",
        required: false,
        sortOrder: 4,
      },
      {
        helperText: "Any pages that must not change during the engagement.",
        kind: "text",
        label: "Out-of-scope / frozen pages",
        required: false,
        sortOrder: 5,
      },
    ],
    label: "SEO / content",
  },
  web_app: {
    id: "web_app",
    items: [
      {
        helperText: "SVG or PNG logo set. Include favicon source if available.",
        kind: "file",
        label: "Logo & favicon source",
        required: true,
        sortOrder: 0,
      },
      {
        helperText:
          "Link to product brief, user stories, or Figma. Mark anything still changing.",
        kind: "link",
        label: "Product brief / designs",
        required: true,
        sortOrder: 1,
      },
      {
        helperText:
          "Staging or production environment access shared via password manager only — never paste passwords here.",
        kind: "credential_handoff",
        label: "Staging / hosting access",
        required: true,
        sortOrder: 2,
      },
      {
        helperText:
          "Repo URL if we should work in your GitHub/GitLab, plus confirmation of collaborator invite.",
        kind: "link",
        label: "Source repository",
        required: false,
        sortOrder: 3,
      },
      {
        helperText:
          "List third-party services (auth, payments, email, analytics) and who owns each account.",
        kind: "text",
        label: "Integrations inventory",
        required: true,
        sortOrder: 4,
      },
      {
        helperText: "Brand colours, type, and UI kit references.",
        kind: "file",
        label: "Brand / UI kit",
        required: false,
        sortOrder: 5,
      },
      {
        helperText:
          "Must-have flows for launch vs nice-to-have. Helps lock the first milestone.",
        kind: "text",
        label: "Launch scope priorities",
        required: true,
        sortOrder: 6,
      },
    ],
    label: "Web app",
  },
};
