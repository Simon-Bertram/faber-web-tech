import type {
  Bottleneck,
  ManualTask,
  RecommendationPlan,
  SoftwareUsed,
} from "@faber-web/api/lib/questionnaire/plan";
import {
  bottleneckOptions,
  manualTaskOptions,
  softwareUsedOptions,
} from "@faber-web/api/lib/questionnaire/plan";
import { gsap } from "gsap";

import { orpc } from "./orpc";
import {
  getTurnstileResponse,
  renderTurnstileWidget,
  resetTurnstileWidget,
} from "./turnstile";

const TOTAL_STEPS = 4;
const TURNSTILE_ACTION = "questionnaire";
const TURNSTILE_SELECTOR = "#booster-turnstile";

type Step = 1 | 2 | 3 | 4;

interface Answers {
  bottleneck: Bottleneck | null;
  manualTask: ManualTask | null;
  softwareUsed: SoftwareUsed | null;
}

interface BoosterUi {
  backButton: HTMLButtonElement;
  emailInput: HTMLInputElement;
  form: HTMLFormElement;
  formError: HTMLElement;
  honeypotInput: HTMLInputElement;
  progressFill: HTMLElement;
  progressLabel: HTMLElement;
  resultBody: HTMLElement;
  resultCta: HTMLAnchorElement;
  resultHeadline: HTMLElement;
  resultPanel: HTMLElement;
  stepStatus: HTMLElement;
  submitButton: HTMLButtonElement;
}

/** Cloudflare Workers types clash with DOM HTML*Element; cast via unknown. */
function asEl<T extends HTMLElement>(value: Element | null): T | null {
  return value as unknown as T | null;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isOrpcMessage(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("message" in error)) {
    return;
  }

  const { message } = error;

  return typeof message === "string" && message.length > 0
    ? message
    : undefined;
}

function readUi(root: HTMLElement): BoosterUi | null {
  const progressFill = asEl<HTMLElement>(
    root.querySelector("[data-booster-progress-fill]")
  );

  const progressLabel = asEl<HTMLElement>(
    root.querySelector("[data-booster-progress-label]")
  );

  const stepStatus = asEl<HTMLElement>(
    root.querySelector("[data-booster-status]")
  );

  const resultPanel = asEl<HTMLElement>(
    root.querySelector("[data-booster-result]")
  );

  const resultHeadline = asEl<HTMLElement>(
    root.querySelector("[data-booster-result-headline]")
  );

  const resultBody = asEl<HTMLElement>(
    root.querySelector("[data-booster-result-body]")
  );

  const resultCta = asEl<HTMLAnchorElement>(
    root.querySelector("[data-booster-result-cta]")
  );

  const formError = asEl<HTMLElement>(
    root.querySelector("[data-booster-form-error]")
  );

  const emailInput = asEl<HTMLInputElement>(
    root.querySelector("[data-booster-email]")
  );

  const honeypotInput = asEl<HTMLInputElement>(
    root.querySelector("[data-booster-honeypot]")
  );

  const submitButton = asEl<HTMLButtonElement>(
    root.querySelector("[data-booster-submit]")
  );

  const backButton = asEl<HTMLButtonElement>(
    root.querySelector("[data-booster-back]")
  );

  const form = asEl<HTMLFormElement>(root.querySelector("[data-booster-form]"));

  if (
    !(
      progressFill &&
      progressLabel &&
      stepStatus &&
      resultPanel &&
      resultHeadline &&
      resultBody &&
      resultCta &&
      formError &&
      emailInput &&
      honeypotInput &&
      submitButton &&
      backButton &&
      form
    )
  ) {
    return null;
  }

  return {
    backButton,
    emailInput,
    form,
    formError,
    honeypotInput,
    progressFill,
    progressLabel,
    resultBody,
    resultCta,
    resultHeadline,
    resultPanel,
    stepStatus,
    submitButton,
  };
}

export function initAiBoosterQuestionnaire(root: HTMLElement): void {
  const ui = readUi(root);

  if (!ui) {
    return;
  }

  bindAiBoosterQuestionnaire(ui, root);
}

function bindAiBoosterQuestionnaire(ui: BoosterUi, root: HTMLElement): void {
  const panels = [...root.querySelectorAll("[data-booster-step]")]
    .map((panel) => asEl<HTMLElement>(panel))
    .filter((panel): panel is HTMLElement => panel !== null);

  const answers: Answers = {
    bottleneck: null,
    manualTask: null,
    softwareUsed: null,
  };

  let step: Step = 1;
  let turnstileWidgetId: string | undefined;
  let isSubmitting = false;
  let turnstileReady: Promise<string> | undefined;
  let transition: gsap.core.Timeline | undefined;

  const optionLists: Record<1 | 2 | 3, { id: string; label: string }[]> = {
    1: bottleneckOptions,
    2: manualTaskOptions,
    3: softwareUsedOptions,
  };

  for (const panel of panels) {
    const stepNumber = Number(panel.dataset.boosterStep);

    if (stepNumber !== 1 && stepNumber !== 2 && stepNumber !== 3) {
      continue;
    }

    const list = asEl<HTMLElement>(
      panel.querySelector("[data-booster-options]")
    );

    if (!list) {
      continue;
    }

    for (const option of optionLists[stepNumber]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "min-h-12 w-full rounded-xl border border-(--border-subtle) bg-(--bg-canvas) px-4 py-3 text-left font-medium text-(--text-primary) text-sm transition-colors hover:border-(--primary)/40 hover:bg-(--primary-container)/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--primary) aria-checked:border-(--primary) aria-checked:bg-(--primary-container) aria-checked:text-(--primary)";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", "false");
      button.dataset.optionId = option.id;
      button.textContent = option.label;
      button.addEventListener("click", () => {
        selectOption(stepNumber, option.id);
      });
      // Workers HTMLRewriter Element merges into DOM Element and shadows append().
      list.appendChild(button);
    }
  }

  function setProgress(nextStep: Step, animate: boolean): void {
    const ratio = nextStep / TOTAL_STEPS;
    ui.progressLabel.textContent = `Step ${nextStep} of ${TOTAL_STEPS}`;
    ui.stepStatus.textContent = `Step ${nextStep} of ${TOTAL_STEPS}`;

    if (!(animate && !prefersReducedMotion())) {
      gsap.set(ui.progressFill, {
        scaleX: ratio,
        transformOrigin: "left center",
      });

      return;
    }

    gsap.to(ui.progressFill, {
      duration: 0.35,
      ease: "power2.out",
      scaleX: ratio,
      transformOrigin: "left center",
    });
  }

  function panelFor(stepNumber: Step): HTMLElement | undefined {
    return panels.find(
      (panel) => Number(panel.dataset.boosterStep) === stepNumber
    );
  }

  function activatePanel(nextStep: Step): void {
    step = nextStep;
    ui.backButton.classList.toggle("invisible", step === 1);
    setProgress(nextStep, true);

    if (nextStep === 4) {
      ensureTurnstile();
      ui.emailInput.focus();

      return;
    }

    const next = panelFor(nextStep);
    asEl<HTMLButtonElement>(
      next?.querySelector("[data-booster-options] button") ?? null
    )?.focus();
  }

  function showPanel(nextStep: Step, direction: 1 | -1): void {
    const current = panelFor(step);
    const next = panelFor(nextStep);

    if (!(current && next) || nextStep === step) {
      return;
    }

    transition?.kill();

    if (prefersReducedMotion()) {
      current.classList.add("hidden");
      current.setAttribute("aria-hidden", "true");
      next.classList.remove("hidden");
      next.setAttribute("aria-hidden", "false");
      activatePanel(nextStep);

      return;
    }

    transition = gsap.timeline({
      onComplete: () => {
        activatePanel(nextStep);
        transition = undefined;
      },
    });

    transition
      .to(current, {
        duration: 0.18,
        ease: "power1.in",
        opacity: 0,
        x: direction * -16,
      })
      .add(() => {
        current.classList.add("hidden");
        current.setAttribute("aria-hidden", "true");
        gsap.set(current, { clearProps: "opacity,x" });
        next.classList.remove("hidden");
        next.setAttribute("aria-hidden", "false");
        gsap.set(next, { opacity: 0, x: direction * 16 });
      })
      .to(next, {
        duration: 0.22,
        ease: "power2.out",
        opacity: 1,
        x: 0,
      })
      .set(next, { clearProps: "opacity,x" });
  }

  function selectOption(stepNumber: 1 | 2 | 3, optionId: string): void {
    const panel = panelFor(stepNumber);

    if (!panel) {
      return;
    }

    for (const button of panel.querySelectorAll(
      "[data-booster-options] button"
    )) {
      const optionButton = asEl<HTMLButtonElement>(button);

      if (!optionButton) {
        continue;
      }

      optionButton.setAttribute(
        "aria-checked",
        optionButton.dataset.optionId === optionId ? "true" : "false"
      );
    }

    if (stepNumber === 1) {
      answers.bottleneck = optionId as Bottleneck;
      showPanel(2, 1);

      return;
    }

    if (stepNumber === 2) {
      answers.manualTask = optionId as ManualTask;
      showPanel(3, 1);

      return;
    }

    answers.softwareUsed = optionId as SoftwareUsed;
    showPanel(4, 1);
  }

  function ensureTurnstile(): void {
    turnstileReady ??= renderTurnstileWidget(
      TURNSTILE_SELECTOR,
      TURNSTILE_ACTION
    ).then((widgetId) => {
      turnstileWidgetId = widgetId;

      return widgetId;
    });
  }

  function showResult(plan: RecommendationPlan): void {
    for (const panel of panels) {
      panel.classList.add("hidden");
      panel.setAttribute("aria-hidden", "true");
    }

    ui.backButton.classList.add("hidden");
    ui.progressLabel.textContent = "Plan unlocked";
    ui.stepStatus.textContent = "Your plan is ready";
    gsap.set(ui.progressFill, { scaleX: 1, transformOrigin: "left center" });

    ui.resultHeadline.textContent = plan.headline;
    ui.resultBody.textContent = plan.body;
    ui.resultCta.href = plan.contactHref;
    ui.resultPanel.classList.remove("hidden");
    ui.resultPanel.setAttribute("aria-hidden", "false");

    if (!prefersReducedMotion()) {
      gsap.fromTo(
        ui.resultPanel,
        { opacity: 0, y: 12 },
        { duration: 0.35, ease: "power2.out", opacity: 1, y: 0 }
      );
    }
  }

  ui.backButton.addEventListener("click", () => {
    if (isSubmitting || step === 1) {
      return;
    }

    ui.formError.textContent = "";
    ui.formError.classList.add("hidden");
    showPanel((step - 1) as Step, -1);
  });

  ui.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await handleSubmit();
  });

  async function handleSubmit(): Promise<void> {
    if (isSubmitting) {
      return;
    }

    ui.formError.textContent = "";
    ui.formError.classList.add("hidden");

    if (!(answers.bottleneck && answers.manualTask && answers.softwareUsed)) {
      ui.formError.textContent =
        "Please answer each question before continuing.";
      ui.formError.classList.remove("hidden");

      return;
    }

    const email = ui.emailInput.value.trim();

    if (email.length === 0) {
      ui.formError.textContent = "Enter your email to unlock the plan.";
      ui.formError.classList.remove("hidden");
      ui.emailInput.focus();

      return;
    }

    isSubmitting = true;
    ui.submitButton.disabled = true;
    ui.submitButton.textContent = "Unlocking…";

    try {
      ensureTurnstile();
      const widgetId = await turnstileReady;
      const turnstileToken = getTurnstileResponse(widgetId ?? "");

      if (!turnstileToken) {
        throw new Error("Complete the verification check, then try again.");
      }

      const result = await orpc.questionnaire.submit({
        bottleneck: answers.bottleneck,
        companyWebsite: ui.honeypotInput.value,
        email,
        manualTask: answers.manualTask,
        softwareUsed: answers.softwareUsed,
        turnstileToken,
      });

      showResult(result.recommendation);
    } catch (error) {
      ui.formError.textContent =
        isOrpcMessage(error) ?? "Unable to unlock your plan. Please try again.";
      ui.formError.classList.remove("hidden");
      resetTurnstileWidget(turnstileWidgetId);
      ui.submitButton.disabled = false;
      ui.submitButton.textContent = "Send me the plan";
    } finally {
      isSubmitting = false;
    }
  }

  gsap.set(ui.progressFill, {
    scaleX: 1 / TOTAL_STEPS,
    transformOrigin: "left center",
  });
  setProgress(1, false);
  ui.backButton.classList.add("invisible");
}
