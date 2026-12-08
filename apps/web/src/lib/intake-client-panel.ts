import {
  bannerCopy,
  contentTypeForFile,
  escapeHtml,
  formatBytes,
  statusIcon,
  statusLabel,
} from "./intake-format";
import { hydrateIntakeThumbnails } from "./intake-thumbs";
import { orpc } from "./orpc";

const fieldClass =
  "min-h-11 w-full rounded border border-(--border-subtle) bg-(--bg-canvas) px-4 py-2.5 text-(--text-primary) placeholder:text-(--text-muted) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--primary)";

type IntakeDetail = Awaited<ReturnType<typeof orpc.client.intake.list>>;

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

function assetCard(asset: IntakeItem["assets"][number], canEdit: boolean) {
  const isImage = asset.contentType.startsWith("image/");

  return `
      <li class="flex flex-wrap items-center gap-3 rounded-lg border border-(--border-subtle) bg-(--bg-canvas) px-3 py-2" data-asset-id="${asset.id}">
        ${
          isImage
            ? `<img alt="" class="h-12 w-12 rounded object-cover" data-thumb-for="${asset.id}" src="" />`
            : `<span class="flex h-12 w-12 items-center justify-center rounded bg-(--bg-surface-elevated) font-mono text-(--text-muted) text-xs">FILE</span>`
        }
        <div class="min-w-0 flex-1">
          <p class="truncate text-(--text-primary) text-sm">${escapeHtml(asset.filename)}</p>
          <p class="text-(--text-muted) text-xs">${formatBytes(asset.sizeBytes)} · ${new Date(asset.createdAt).toLocaleString()}</p>
        </div>
        ${
          canEdit
            ? `<button class="min-h-11 text-rose-600 text-xs dark:text-rose-400" data-delete-asset="${asset.id}" type="button">Remove</button>`
            : ""
        }
      </li>`;
}

function acceptedBody(item: IntakeItem) {
  const parts = [
    `<p class="text-(--text-secondary) text-sm">Accepted — no further client edits.</p>`,
  ];

  if (item.assets.length > 0) {
    parts.push(
      `<ul class="space-y-2">${item.assets.map((asset) => assetCard(asset, false)).join("")}</ul>`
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

  return parts.join("");
}

function revisionAlert(item: IntakeItem) {
  if (!(item.status === "needs_revision" && item.adminComment)) {
    return "";
  }

  return `<div class="rounded-lg border border-rose-500/50 bg-rose-500/10 p-3 text-rose-900 text-sm dark:text-rose-100" role="alert">
            <p class="font-medium">Needs revision</p>
            <p class="mt-1">${escapeHtml(item.adminComment)}</p>
          </div>`;
}

function helpButton(item: IntakeItem) {
  if (!item.required) {
    return "";
  }

  return `<button class="min-h-11 rounded border border-(--border-subtle) px-4 text-sm" data-need-help="${item.id}" type="button">I don't have this / need help</button>`;
}

function noteField(item: IntakeItem) {
  return `<label class="block font-medium text-(--text-primary) text-sm" for="note-${item.id}">Note (optional)</label>
        <textarea class="${fieldClass}" data-client-note="${item.id}" id="note-${item.id}" rows="2">${escapeHtml(item.clientNote ?? "")}</textarea>`;
}

function fileControls(item: IntakeItem) {
  return `${revisionAlert(item)}
        <ul class="space-y-2" data-asset-list="${item.id}">
          ${
            item.assets.length === 0
              ? `<li class="text-(--text-muted) text-sm">No files uploaded yet.</li>`
              : item.assets.map((asset) => assetCard(asset, true)).join("")
          }
        </ul>
        <div class="space-y-2">
          <label class="block font-medium text-(--text-primary) text-sm" for="file-${item.id}">Upload file</label>
          <input accept="image/*,.pdf,.zip,.doc,.docx,.txt,.svg" class="${fieldClass}" data-file-input="${item.id}" id="file-${item.id}" type="file" />
          ${noteField(item)}
          <p class="text-(--text-muted) text-xs" data-upload-status="${item.id}"></p>
        </div>
        ${helpButton(item)}`;
}

function textControls(item: IntakeItem) {
  return `${revisionAlert(item)}
        <label class="block font-medium text-(--text-primary) text-sm" for="text-${item.id}">Your response</label>
        <textarea class="${fieldClass}" data-text-value="${item.id}" id="text-${item.id}" rows="4">${escapeHtml(item.textValue ?? "")}</textarea>
        ${noteField(item)}
        <div class="flex flex-wrap gap-2">
          <button class="inline-flex min-h-11 items-center rounded bg-(--primary) px-4 font-semibold text-sm text-white hover:bg-(--primary-hover)" data-submit-item="${item.id}" type="button">Submit</button>
          ${helpButton(item)}
        </div>`;
}

function linkControls(item: IntakeItem) {
  return `${revisionAlert(item)}
        <label class="block font-medium text-(--text-primary) text-sm" for="link-${item.id}">Link URL</label>
        <input class="${fieldClass}" data-link-url="${item.id}" id="link-${item.id}" type="url" value="${escapeHtml(item.linkUrl ?? "")}" />
        ${noteField(item)}
        <div class="flex flex-wrap gap-2">
          <button class="inline-flex min-h-11 items-center rounded bg-(--primary) px-4 font-semibold text-sm text-white hover:bg-(--primary-hover)" data-submit-item="${item.id}" type="button">Submit</button>
          ${helpButton(item)}
        </div>`;
}

function credentialControls(item: IntakeItem) {
  return `${revisionAlert(item)}
      <label class="block font-medium text-(--text-primary) text-sm" for="text-${item.id}">Short note (no passwords)</label>
      <textarea class="${fieldClass}" data-text-value="${item.id}" id="text-${item.id}" rows="3">${escapeHtml(item.textValue ?? "")}</textarea>
      <label class="block font-medium text-(--text-primary) text-sm" for="link-${item.id}">Optional link</label>
      <input class="${fieldClass}" data-link-url="${item.id}" id="link-${item.id}" type="url" value="${escapeHtml(item.linkUrl ?? "")}" />
      <label class="flex min-h-11 items-center gap-2 text-(--text-primary) text-sm">
        <input data-shared-pm="${item.id}" type="checkbox" ${item.sharedViaPasswordManager ? "checked" : ""} />
        Shared via password manager
      </label>
      ${noteField(item)}
      <div class="flex flex-wrap gap-2">
        <button class="inline-flex min-h-11 items-center rounded bg-(--primary) px-4 font-semibold text-sm text-white hover:bg-(--primary-hover)" data-submit-item="${item.id}" type="button">Submit</button>
        ${helpButton(item)}
      </div>`;
}

function itemControls(item: IntakeItem) {
  if (item.status === "accepted") {
    return acceptedBody(item);
  }

  if (item.kind === "file") {
    return fileControls(item);
  }

  if (item.kind === "text") {
    return textControls(item);
  }

  if (item.kind === "link") {
    return linkControls(item);
  }

  return credentialControls(item);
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

async function uploadFile(params: {
  file: File;
  intakeList: HTMLElement;
  intakeLive: HTMLElement;
  itemId: string;
  projectId: string;
  refresh: () => Promise<void>;
}) {
  const { file, intakeList, intakeLive, itemId, refresh } = params;
  setItemError(intakeList, intakeLive, itemId, null);

  const status = intakeList.querySelector(
    `[data-upload-status="${itemId}"]`
  ) as HTMLElement | null;

  const note = (
    intakeList.querySelector(
      `[data-client-note="${itemId}"]`
    ) as HTMLTextAreaElement | null
  )?.value;

  try {
    if (status) {
      status.textContent = "Uploading…";
    }

    intakeLive.textContent = "Uploading file";

    const minted = await orpc.client.intake.mintUploadUrl({
      contentType: contentTypeForFile(file),
      filename: file.name,
      intakeItemId: itemId,
      sizeBytes: file.size,
    });

    const put = await fetch(minted.url, {
      body: file,
      headers: { "Content-Type": minted.contentType },
      method: "PUT",
    });

    if (!put.ok) {
      throw new Error("Upload failed. Please try again.");
    }

    await orpc.client.intake.confirmUpload({
      assetId: minted.assetId,
      clientNote: note,
      contentType: minted.contentType,
      filename: minted.filename,
      intakeItemId: itemId,
      objectKey: minted.objectKey,
      sizeBytes: minted.sizeBytes,
    });
    intakeLive.textContent = "File uploaded";
    await refresh();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    setItemError(intakeList, intakeLive, itemId, message);

    if (status) {
      status.textContent = "";
    }
  }
}

function wireIntake(params: {
  intakeList: HTMLElement;
  intakeLive: HTMLElement;
  items: IntakeItem[];
  projectId: string;
  refresh: () => Promise<void>;
}) {
  const { intakeList, intakeLive, items, projectId, refresh } = params;

  for (const input of intakeList.querySelectorAll("[data-file-input]")) {
    input.addEventListener("change", (event) => {
      const { target } = event;

      if (!(target instanceof HTMLInputElement)) {
        return;
      }

      const itemId = target.dataset.fileInput ?? "";
      const file = target.files?.[0];

      if (!file) {
        return;
      }

      uploadFile({
        file,
        intakeList,
        intakeLive,
        itemId,
        projectId,
        refresh,
      })
        .catch(() => {})
        .finally(() => {
          target.value = "";
        });
    });
  }

  for (const button of intakeList.querySelectorAll("[data-delete-asset]")) {
    button.addEventListener("click", () => {
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const id = button.dataset.deleteAsset ?? "";
      orpc.client.intake
        .deleteAsset({ id })
        .then(async () => {
          intakeLive.textContent = "File removed";
          await refresh();
        })
        .catch(() => {});
    });
  }

  for (const button of intakeList.querySelectorAll("[data-submit-item]")) {
    button.addEventListener("click", () => {
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const itemId = button.dataset.submitItem ?? "";
      const item = items.find((entry) => entry.id === itemId);

      if (!item) {
        return;
      }

      setItemError(intakeList, intakeLive, itemId, null);

      const clientNote = (
        intakeList.querySelector(
          `[data-client-note="${itemId}"]`
        ) as HTMLTextAreaElement | null
      )?.value;

      const textValue = (
        intakeList.querySelector(
          `[data-text-value="${itemId}"]`
        ) as HTMLTextAreaElement | null
      )?.value;

      const linkUrl = (
        intakeList.querySelector(
          `[data-link-url="${itemId}"]`
        ) as HTMLInputElement | null
      )?.value;

      const sharedViaPasswordManager = (
        intakeList.querySelector(
          `[data-shared-pm="${itemId}"]`
        ) as HTMLInputElement | null
      )?.checked;

      orpc.client.intake
        .submit({
          clientNote,
          id: itemId,
          linkUrl: linkUrl || undefined,
          sharedViaPasswordManager,
          textValue,
        })
        .then(async () => {
          intakeLive.textContent = "Item submitted";
          await refresh();
        })
        .catch((error: unknown) => {
          setItemError(
            intakeList,
            intakeLive,
            itemId,
            error instanceof Error ? error.message : "Unable to submit"
          );
        });
    });
  }

  for (const button of intakeList.querySelectorAll("[data-need-help]")) {
    button.addEventListener("click", () => {
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const itemId = button.dataset.needHelp ?? "";

      const noteEl = intakeList.querySelector(
        `[data-client-note="${itemId}"]`
      ) as HTMLTextAreaElement | null;

      const clientNote = noteEl?.value.trim() ?? "";

      if (!clientNote) {
        setItemError(
          intakeList,
          intakeLive,
          itemId,
          "Add a short note explaining what you need help with."
        );
        noteEl?.focus();

        return;
      }

      orpc.client.intake
        .requestHelp({ clientNote, id: itemId })
        .then(async () => {
          intakeLive.textContent = "Help request sent";
          await refresh();
        })
        .catch((error: unknown) => {
          setItemError(
            intakeList,
            intakeLive,
            itemId,
            error instanceof Error
              ? error.message
              : "Unable to send help request"
          );
        });
    });
  }
}

export function renderClientIntake(params: {
  intake: IntakeDetail;
  intakeBanner: HTMLElement;
  intakeBannerDetail: HTMLElement;
  intakeBannerJump: HTMLElement;
  intakeBannerTitle: HTMLElement;
  intakeList: HTMLElement;
  intakeLive: HTMLElement;
  intakeProgress: HTMLElement;
  projectId: string;
  refresh: () => Promise<void>;
}) {
  const {
    intake,
    intakeBanner,
    intakeBannerDetail,
    intakeBannerJump,
    intakeBannerTitle,
    intakeList,
    intakeLive,
    intakeProgress,
    projectId,
    refresh,
  } = params;

  const { items, progress } = intake;
  const copy = bannerCopy(progress, "client");
  intakeBanner.hidden = false;
  intakeBanner.className = `scroll-mt-24 rounded-xl border p-5 ${bannerToneClass(copy.tone)}`;
  intakeBannerTitle.textContent = copy.title;
  intakeBannerDetail.textContent = copy.detail;
  intakeBannerJump.hidden = copy.tone === "empty" || copy.tone === "done";

  intakeProgress.textContent =
    progress.requiredTotal === 0
      ? "No intake items yet."
      : `${progress.submittedOrBeyond} of ${progress.requiredTotal} required submitted · ${progress.acceptedCount} accepted`;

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
          <span class="inline-flex items-center gap-1 rounded-full border border-(--border-subtle) px-2.5 py-1 font-mono text-(--text-primary) text-xs" title="${statusLabel(item.status)}">
            <span aria-hidden="true">${statusIcon(item.status)}</span>
            ${statusLabel(item.status)}
          </span>
        </div>
        ${itemControls(item)}
        <p class="text-rose-600 text-sm dark:text-rose-400" data-item-error="${item.id}" hidden></p>
      </article>`
    )
    .join("");

  wireIntake({ intakeList, intakeLive, items, projectId, refresh });
  hydrateIntakeThumbnails(intakeList).catch(() => {});
}
