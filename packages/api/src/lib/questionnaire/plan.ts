import { z } from "zod";

export const bottleneckValues = [
  "followups_quoting",
  "repetitive_admin",
  "unpublished_content",
  "no_visibility",
] as const;

export const manualTaskValues = [
  "copy_between_tools",
  "same_emails",
  "chase_files",
  "pull_reports",
] as const;

export const softwareUsedValues = [
  "spreadsheets",
  "website_inbox",
  "crm_job_tool",
  "mostly_head",
] as const;

export const bottleneckSchema = z.enum(bottleneckValues);
export const manualTaskSchema = z.enum(manualTaskValues);
export const softwareUsedSchema = z.enum(softwareUsedValues);

export type Bottleneck = z.infer<typeof bottleneckSchema>;

export type ManualTask = z.infer<typeof manualTaskSchema>;

export type SoftwareUsed = z.infer<typeof softwareUsedSchema>;

export interface QuestionnaireOption<T extends string> {
  id: T;
  label: string;
}

export const bottleneckOptions: QuestionnaireOption<Bottleneck>[] = [
  { id: "followups_quoting", label: "Follow-ups and quoting" },
  { id: "repetitive_admin", label: "Repetitive admin" },
  { id: "unpublished_content", label: "Content that never gets published" },
  { id: "no_visibility", label: "I cannot see what is working" },
];

export const manualTaskOptions: QuestionnaireOption<ManualTask>[] = [
  { id: "copy_between_tools", label: "Copy data between tools" },
  { id: "same_emails", label: "Write the same emails over and over" },
  { id: "chase_files", label: "Chase clients for files" },
  { id: "pull_reports", label: "Pull reports by hand" },
];

export const softwareUsedOptions: QuestionnaireOption<SoftwareUsed>[] = [
  { id: "spreadsheets", label: "Spreadsheets" },
  { id: "website_inbox", label: "A website plus inbox" },
  { id: "crm_job_tool", label: "A CRM or job tool" },
  { id: "mostly_head", label: "Mostly my head" },
];

export interface RecommendationPlan {
  body: string;
  contactHref: string;
  headline: string;
  strategyId: string;
}

const CONTACT_HREF = "/contact?interest=ai-automation";

const bottleneckLabel: Record<Bottleneck, string> = {
  followups_quoting: "follow-ups and quoting",
  no_visibility: "seeing what is actually working",
  repetitive_admin: "repetitive admin",
  unpublished_content: "content that stalls before it ships",
};

const manualTaskLabel: Record<ManualTask, string> = {
  chase_files: "chasing clients for files",
  copy_between_tools: "copying data between tools",
  pull_reports: "pulling reports by hand",
  same_emails: "rewriting the same emails",
};

const softwareLabel: Record<SoftwareUsed, string> = {
  crm_job_tool: "your CRM or job tool",
  mostly_head: "the system living mostly in your head",
  spreadsheets: "spreadsheets",
  website_inbox: "your website and inbox",
};

const strategyByBottleneck: Record<
  Bottleneck,
  { firstMove: string; strategyId: string }
> = {
  followups_quoting: {
    firstMove:
      "a quoting-and-follow-up workflow that drafts replies from your notes, tracks who still needs an answer, and nudges the next step without you babysitting a spreadsheet",
    strategyId: "quote_followup_workflow",
  },
  no_visibility: {
    firstMove:
      "a lightweight ops dashboard that pulls a few trusted signals into one view so you can spot stuck work before it costs you a week",
    strategyId: "ops_visibility_dashboard",
  },
  repetitive_admin: {
    firstMove:
      "a small intake-to-handoff workflow that classifies the request, fills the next template, and routes it so the busywork stops living in your evenings",
    strategyId: "admin_intake_workflow",
  },
  unpublished_content: {
    firstMove:
      "a content assist pipeline that turns rough notes into a draft, checks the basics, and leaves you a publish-ready review instead of a blank page",
    strategyId: "content_draft_pipeline",
  },
};

export function resolveRecommendation(input: {
  bottleneck: Bottleneck;
  manualTask: ManualTask;
  softwareUsed: SoftwareUsed;
}): RecommendationPlan {
  const strategy = strategyByBottleneck[input.bottleneck];

  return {
    body: [
      `Your bottleneck is ${bottleneckLabel[input.bottleneck]}, and you are still spending time ${manualTaskLabel[input.manualTask]}.`,
      `Given ${softwareLabel[input.softwareUsed]}, the highest-leverage first step is ${strategy.firstMove}.`,
      "Keep it boring and reliable: one workflow, clear inputs, and a human review before anything customer-facing goes out.",
      "When you are ready, bring this plan to a short call and we can scope the smallest useful build.",
    ].join(" "),
    contactHref: CONTACT_HREF,
    headline: "Your AI first-step plan",
    strategyId: strategy.strategyId,
  };
}

/** Generic plan returned for honeypot traffic so bots learn nothing useful. */
export function decoyRecommendation(): RecommendationPlan {
  return {
    body: "Start with one repetitive handoff you already do every week. Automate the copy-paste and reminders first, keep a human in the loop, then expand only after that path is trustworthy.",
    contactHref: CONTACT_HREF,
    headline: "Your AI first-step plan",
    strategyId: "decoy_generic",
  };
}
