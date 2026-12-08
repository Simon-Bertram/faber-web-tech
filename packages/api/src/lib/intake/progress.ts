import type { IntakeStatus } from "./constants";

export interface IntakeProgressInput {
  required: boolean;
  status: string;
}

export interface IntakeProgress {
  acceptedCount: number;
  awaitingAdmin: number;
  awaitingClient: number;
  onboardingComplete: boolean;
  requiredTotal: number;
  submittedOrBeyond: number;
}

function asStatus(value: string): IntakeStatus | null {
  if (
    value === "missing" ||
    value === "submitted" ||
    value === "needs_help" ||
    value === "accepted" ||
    value === "needs_revision"
  ) {
    return value;
  }

  return null;
}

export function computeIntakeProgress(
  items: IntakeProgressInput[]
): IntakeProgress {
  const required = items.filter((item) => item.required);
  let acceptedCount = 0;
  let submittedOrBeyond = 0;
  let awaitingClient = 0;
  let awaitingAdmin = 0;

  for (const item of required) {
    const status = asStatus(item.status);

    if (!status) {
      awaitingClient += 1;
      continue;
    }

    if (status === "accepted") {
      acceptedCount += 1;
      submittedOrBeyond += 1;
      continue;
    }

    if (status === "submitted" || status === "needs_help") {
      submittedOrBeyond += 1;
      awaitingAdmin += 1;
      continue;
    }

    if (status === "missing" || status === "needs_revision") {
      awaitingClient += 1;
    }
  }

  return {
    acceptedCount,
    awaitingAdmin,
    awaitingClient,
    onboardingComplete:
      required.length > 0 && acceptedCount === required.length,
    requiredTotal: required.length,
    submittedOrBeyond,
  };
}
