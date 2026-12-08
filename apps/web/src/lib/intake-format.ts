export function contentTypeForFile(file: File): string {
  if (file.type) {
    return file.type;
  }

  const name = file.name.toLowerCase();

  if (name.endsWith(".png")) {
    return "image/png";
  }

  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) {
    return "image/jpeg";
  }

  if (name.endsWith(".gif")) {
    return "image/gif";
  }

  if (name.endsWith(".webp")) {
    return "image/webp";
  }

  if (name.endsWith(".svg")) {
    return "image/svg+xml";
  }

  if (name.endsWith(".pdf")) {
    return "application/pdf";
  }

  if (name.endsWith(".zip")) {
    return "application/zip";
  }

  if (name.endsWith(".doc")) {
    return "application/msword";
  }

  if (name.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  if (name.endsWith(".txt")) {
    return "text/plain";
  }

  return file.type || "application/octet-stream";
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatBytes(size: number): string {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "missing": {
      return "Missing";
    }

    case "submitted": {
      return "Submitted";
    }

    case "needs_help": {
      return "Needs help";
    }

    case "needs_revision": {
      return "Needs revision";
    }

    case "accepted": {
      return "Accepted";
    }

    default: {
      return status.replaceAll("_", " ");
    }
  }
}

export function statusIcon(status: string): string {
  switch (status) {
    case "missing": {
      return "○";
    }

    case "submitted": {
      return "◎";
    }

    case "needs_help": {
      return "?";
    }

    case "needs_revision": {
      return "!";
    }

    case "accepted": {
      return "✓";
    }

    default: {
      return "•";
    }
  }
}

export interface IntakeProgressView {
  acceptedCount: number;
  awaitingAdmin: number;
  awaitingClient: number;
  onboardingComplete: boolean;
  requiredTotal: number;
  submittedOrBeyond: number;
}

export function bannerCopy(
  progress: IntakeProgressView,
  viewer: "client" | "admin"
): {
  detail: string;
  tone: "action" | "review" | "done" | "empty";
  title: string;
} {
  if (progress.requiredTotal === 0) {
    return {
      detail: "No intake items yet.",
      title: "Intake not started",
      tone: "empty",
    };
  }

  if (progress.onboardingComplete) {
    return {
      detail:
        "Once all required items are accepted, we lock in your build kickoff date.",
      title: "Onboarding complete",
      tone: "done",
    };
  }

  if (viewer === "client" && progress.awaitingClient > 0) {
    return {
      detail: "Jump to the checklist below to submit or revise items.",
      title: `Action needed: ${progress.awaitingClient} item${
        progress.awaitingClient === 1 ? "" : "s"
      } waiting on you`,
      tone: "action",
    };
  }

  if (viewer === "admin" && progress.awaitingAdmin > 0) {
    return {
      detail: "Review submitted items and accept or request a revision.",
      title: `Action needed: ${progress.awaitingAdmin} item${
        progress.awaitingAdmin === 1 ? "" : "s"
      } waiting on you`,
      tone: "action",
    };
  }

  if (progress.submittedOrBeyond === progress.requiredTotal) {
    return {
      detail:
        viewer === "client"
          ? "All required items received — Faber Web Tech is reviewing them."
          : "All required items are in. Accept each item to complete onboarding.",
      title:
        viewer === "client"
          ? "With Faber Web Tech: all intake items received"
          : "Ready for review",
      tone: "review",
    };
  }

  return {
    detail: `${progress.submittedOrBeyond} of ${progress.requiredTotal} required submitted · ${progress.acceptedCount} accepted`,
    title: "Intake in progress",
    tone: "review",
  };
}
