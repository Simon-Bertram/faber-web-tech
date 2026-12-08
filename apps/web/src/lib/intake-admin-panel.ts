import {
  bannerCopy,
  escapeHtml,
  formatBytes,
  statusIcon,
  statusLabel,
} from "./intake-format";
import { hydrateIntakeThumbnails } from "./intake-thumbs";
import { orpc } from "./orpc";

const fieldClass =
  "min-h-11 w-full rounded border border-(--border-subtle) bg-(--bg-canvas) px-4 py-2.5 text-(--text-primary) placeholder:text-(--text-muted) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--primary)";

type IntakeDetail = Awaited<ReturnType<typeof orpc.admin.intake.list>>;

type IntakeItem = IntakeDetail["items"][number];

function bannerToneClass(tone: string) {
  if (tone === "action") {
    return "border-amber-500/50 bg-amber-500/10";
  }

  if (tone === "done") {
    return "border-emerald-500/40 bg-emerald-500/10";
  }

  return "border-(--border-subtle) bg-(--bg-surface)";
}

function setItemError(
  intakeList: HTMLElement,
  intakeLive: HTMLElement,
  itemId: string,
  message: string | null
) {
  const el = intakeList.querySelector(
    `[data-item-error="${itemId}"]`
  ) as HTMLElement | null;

  if (!el) {
    return;
  }

  if (message) {
    el.hidden = false;
    el.textContent = message;
    intakeLive.textContent = message;

    return;
  }

  el.hidden = true;
  el.textContent = "";
}

function itemBody(item: IntakeItem) {
  const parts: string[] = [];

  if (item.clientNote) {
    parts.push(
      `<p class="rounded-lg border border-(--border-subtle) bg-(--bg-canvas) p-3 text-(--text-secondary) text-sm"><span class="font-medium text-(--text-primary)">Client note:</span> ${escapeHtml(item.clientNote)}</p>`
    );
  }

  if (item.adminComment) {
    parts.push(
      `<p class="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm"><span class="font-medium">Revision comment:</span> ${escapeHtml(item.adminComment)}</p>`
    );
  }

  if (item.textValue) {
    parts.push(
      `<p class="whitespace-pre-wrap text-(--text-secondary) text-sm">${escapeHtml(item.textValue)}</p>`
    );
  }

  if (item.linkUrl) {
    parts.push(
      `<a class="text-(--primary) text-sm hover:underline" href="${escapeHtml(item.linkUrl)}" rel="noopener" target="_blank">${escapeHtml(item.linkUrl)}</a>`
    );
  }

  if (item.kind === "credential_handoff") {
    parts.push(
      `<p class="text-(--text-muted) text-xs">Password manager: ${item.sharedViaPasswordManager ? "confirmed" : "not confirmed"}</p>`
    );
  }

  if (item.assets.length > 0) {
    parts.push(
      `<ul class="space-y-2">${item.assets
        .map(
          (asset) => `
              <li class="flex flex-wrap items-center gap-3 rounded-lg border border-(--border-subtle) bg-(--bg-canvas) px-3 py-2">
                ${
                  asset.contentType.startsWith("image/")
                    ? `<img alt="" class="h-12 w-12 rounded object-cover" data-thumb-for="${asset.id}" src="" />`
                    : `<span class="flex h-12 w-12 items-center justify-center rounded bg-(--bg-surface-elevated) font-mono text-(--text-muted) text-xs">FILE</span>`
                }
                <div class="min-w-0 flex-1">
                  <p class="truncate text-(--text-primary) text-sm">${escapeHtml(asset.filename)}</p>
                  <p class="text-(--text-muted) text-xs">${formatBytes(asset.sizeBytes)}</p>
                </div>
              </li>`
        )
        .join("")}</ul>`
    );
  }

  return parts.join("");
}

function reviewActions(item: IntakeItem) {
  const canReview =
    item.status === "submitted" ||
    item.status === "needs_help" ||
    item.status === "needs_revision" ||
    item.status === "accepted";

  if (!canReview) {
    return "";
  }

  return `<button class="inline-flex min-h-11 items-center rounded bg-(--primary) px-3 font-semibold text-sm text-white hover:bg-(--primary-hover)" data-accept="${item.id}" type="button" ${item.status === "accepted" ? "disabled" : ""}>Accept</button>
                 <button class="inline-flex min-h-11 items-center rounded border border-(--border-subtle) px-3 text-sm" data-revise="${item.id}" type="button">Request revision</button>`;
}

function wireIntake(params: {
  intakeList: HTMLElement;
  intakeLive: HTMLElement;
  refresh: () => Promise<void>;
}) {
  const { intakeList, intakeLive, refresh } = params;

  for (const toggle of intakeList.querySelectorAll("[data-required-toggle]")) {
    toggle.addEventListener("change", (event) => {
      const { target } = event;

      if (!(target instanceof HTMLInputElement)) {
        return;
      }

      const id = target.dataset.requiredToggle ?? "";
      orpc.admin.intake
        .update({ id, required: target.checked })
        .then(refresh)
        .catch(() => {});
    });
  }

  for (const button of intakeList.querySelectorAll("[data-accept]")) {
    button.addEventListener("click", () => {
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const id = button.dataset.accept ?? "";
      orpc.admin.intake
        .accept({ id })
        .then(async () => {
          intakeLive.textContent = "Item accepted";
          await refresh();
        })
        .catch((error: unknown) => {
          setItemError(
            intakeList,
            intakeLive,
            id,
            error instanceof Error ? error.message : "Unable to accept"
          );
        });
    });
  }

  for (const button of intakeList.querySelectorAll("[data-revise]")) {
    button.addEventListener("click", () => {
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const id = button.dataset.revise ?? "";

      const panel = intakeList.querySelector(
        `[data-revise-panel="${id}"]`
      ) as HTMLElement | null;

      panel?.classList.toggle("hidden");
    });
  }

  for (const button of intakeList.querySelectorAll("[data-revise-submit]")) {
    button.addEventListener("click", () => {
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const id = button.dataset.reviseSubmit ?? "";

      const textarea = document.querySelector(
        `#revise-${CSS.escape(id)}`
      ) as HTMLTextAreaElement | null;

      const adminComment = textarea?.value.trim() ?? "";

      if (!adminComment) {
        setItemError(intakeList, intakeLive, id, "Add a revision comment.");

        return;
      }

      orpc.admin.intake
        .requestRevision({ adminComment, id })
        .then(async () => {
          intakeLive.textContent = "Revision requested";
          await refresh();
        })
        .catch((error: unknown) => {
          setItemError(
            intakeList,
            intakeLive,
            id,
            error instanceof Error
              ? error.message
              : "Unable to request revision"
          );
        });
    });
  }

  for (const button of intakeList.querySelectorAll("[data-remove-intake]")) {
    button.addEventListener("click", () => {
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const id = button.dataset.removeIntake ?? "";
      orpc.admin.intake
        .remove({ force: true, id })
        .then(async () => {
          intakeLive.textContent = "Item removed";
          await refresh();
        })
        .catch((error: unknown) => {
          setItemError(
            intakeList,
            intakeLive,
            id,
            error instanceof Error ? error.message : "Unable to remove"
          );
        });
    });
  }
}

export function renderAdminIntake(params: {
  intake: IntakeDetail;
  intakeBanner: HTMLElement;
  intakeBannerDetail: HTMLElement;
  intakeBannerTitle: HTMLElement;
  intakeList: HTMLElement;
  intakeLive: HTMLElement;
  intakeProgress: HTMLElement;
  refresh: () => Promise<void>;
}) {
  const {
    intake,
    intakeBanner,
    intakeBannerDetail,
    intakeBannerTitle,
    intakeList,
    intakeLive,
    intakeProgress,
    refresh,
  } = params;

  const { items, progress } = intake;
  const copy = bannerCopy(progress, "admin");
  intakeBanner.hidden = false;
  intakeBanner.className = `scroll-mt-24 rounded-xl border p-5 ${bannerToneClass(copy.tone)}`;
  intakeBannerTitle.textContent = copy.title;
  intakeBannerDetail.textContent = copy.detail;

  intakeProgress.textContent =
    progress.requiredTotal === 0
      ? "No intake items yet."
      : `${progress.submittedOrBeyond} of ${progress.requiredTotal} required submitted · ${progress.acceptedCount} accepted · onboarding ${
          progress.onboardingComplete ? "complete" : "locked"
        }`;

  if (items.length === 0) {
    intakeList.innerHTML =
      '<p class="text-(--text-muted) text-sm">No intake items yet.</p>';

    return;
  }

  intakeList.innerHTML = items
    .map(
      (item) => `
      <article class="space-y-3 rounded-xl border border-(--border-subtle) bg-(--bg-surface) p-5" data-intake-item="${item.id}">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 class="font-medium text-(--text-primary)">${escapeHtml(item.label)}</h3>
            ${
              item.helperText
                ? `<p class="mt-1 text-(--text-secondary) text-sm">${escapeHtml(item.helperText)}</p>`
                : ""
            }
            <p class="mt-1 text-(--text-muted) text-xs">${item.required ? "Required" : "Optional"} · ${escapeHtml(item.kind.replaceAll("_", " "))}</p>
          </div>
          <span class="inline-flex items-center gap-1 rounded-full border border-(--border-subtle) px-2.5 py-1 font-mono text-(--text-primary) text-xs">
            <span aria-hidden="true">${statusIcon(item.status)}</span>
            ${statusLabel(item.status)}
          </span>
        </div>
        ${itemBody(item)}
        <div class="flex flex-wrap items-center gap-2">
          <label class="flex min-h-11 items-center gap-2 text-(--text-primary) text-sm">
            <input data-required-toggle="${item.id}" type="checkbox" ${item.required ? "checked" : ""} />
            Required
          </label>
          ${reviewActions(item)}
          <button class="min-h-11 text-rose-600 text-xs dark:text-rose-400" data-remove-intake="${item.id}" type="button">Remove</button>
        </div>
        <div class="hidden space-y-2" data-revise-panel="${item.id}">
          <label class="block font-medium text-(--text-primary) text-sm" for="revise-${item.id}">Revision comment</label>
          <textarea class="${fieldClass}" id="revise-${item.id}" rows="2"></textarea>
          <button class="inline-flex min-h-11 items-center rounded bg-rose-600 px-3 font-semibold text-sm text-white" data-revise-submit="${item.id}" type="button">Send revision request</button>
        </div>
        <p class="text-rose-600 text-sm dark:text-rose-400" data-item-error="${item.id}" hidden></p>
      </article>`
    )
    .join("");

  wireIntake({ intakeList, intakeLive, refresh });
  hydrateIntakeThumbnails(intakeList).catch(() => {});
}
