import { PUBLIC_TURNSTILE_SITEKEY } from "astro:env/client";

/** Public Turnstile sitekey (safe to embed in the browser). */
export const TURNSTILE_SITEKEY = PUBLIC_TURNSTILE_SITEKEY;

interface TurnstileApi {
  getResponse: (widgetId: string) => string;
  render: (
    container: string | HTMLElement,
    options: {
      action?: string;
      sitekey: string;
    }
  ) => string;
  reset: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function waitForTurnstile(
  timeoutMs = 15_000
): Promise<TurnstileApi> {
  if (window.turnstile) {
    return window.turnstile;
  }

  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    await sleep(50);

    if (window.turnstile) {
      return window.turnstile;
    }
  }

  throw new Error("Turnstile failed to load");
}

export async function renderTurnstileWidget(
  containerSelector: string,
  action: string
): Promise<string> {
  const turnstile = await waitForTurnstile();
  return turnstile.render(containerSelector, {
    action,
    sitekey: TURNSTILE_SITEKEY,
  });
}

export function getTurnstileResponse(widgetId: string): string {
  return window.turnstile?.getResponse(widgetId)?.trim() ?? "";
}

export function resetTurnstileWidget(widgetId: string | undefined): void {
  if (widgetId === undefined || !window.turnstile) {
    return;
  }
  window.turnstile.reset(widgetId);
}
