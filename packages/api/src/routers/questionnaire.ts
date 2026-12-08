import { aiQuestionnaireLeads } from "@faber-web/db/schema/leads";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { publicProcedure } from "../index";
import { newId } from "../lib/ids";
import {
  bottleneckSchema,
  decoyRecommendation,
  manualTaskSchema,
  resolveRecommendation,
  softwareUsedSchema,
} from "../lib/questionnaire/plan";
import { verifyTurnstileToken } from "../lib/verify-turnstile";

const QUESTIONNAIRE_TURNSTILE_ACTION = "questionnaire";
const TURNSTILE_DENIED_MESSAGE = "Bot verification failed. Please try again.";

const recommendationOutputSchema = z.object({
  body: z.string(),
  contactHref: z.string(),
  headline: z.string(),
  strategyId: z.string(),
});

function clientIp(headers: Headers): string | undefined {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    undefined
  );
}

export const questionnaireRouter = {
  submit: publicProcedure
    .input(
      z.object({
        bottleneck: bottleneckSchema,
        companyWebsite: z.string().max(500).optional().default(""),
        email: z.string().trim().email().max(254),
        manualTask: manualTaskSchema,
        softwareUsed: softwareUsedSchema,
        turnstileToken: z.string().min(1).max(2048),
      })
    )
    .output(
      z.object({
        recommendation: recommendationOutputSchema,
        submitted: z.literal(true),
      })
    )
    .handler(async ({ context, input }) => {
      const { bindings, db, headers, log } = context;

      // Bots fill hidden honeypot fields; pretend success so they get no signal.
      if (input.companyWebsite.trim() !== "") {
        log?.set({
          action: "questionnaire.submit",
          outcome: "honeypot",
        });

        return {
          recommendation: decoyRecommendation(),
          submitted: true as const,
        };
      }

      const turnstile = await verifyTurnstileToken({
        allowedHostnames: bindings.TURNSTILE_HOSTNAMES ?? "",
        expectedAction: QUESTIONNAIRE_TURNSTILE_ACTION,
        remoteip: clientIp(headers),
        secret: bindings.TURNSTILE_SECRET_KEY ?? "",
        token: input.turnstileToken,
      });

      if (!turnstile.ok) {
        log?.set({
          action: "questionnaire.submit",
          outcome: "turnstile_denied",
          reason: turnstile.reason,
        });
        throw new ORPCError("BAD_REQUEST", {
          message: TURNSTILE_DENIED_MESSAGE,
        });
      }

      const recommendation = resolveRecommendation({
        bottleneck: input.bottleneck,
        manualTask: input.manualTask,
        softwareUsed: input.softwareUsed,
      });

      await db.insert(aiQuestionnaireLeads).values({
        aiRecommendationStrategy: recommendation.strategyId,
        bottleneck: input.bottleneck,
        email: input.email.toLowerCase(),
        id: newId(),
        manualTask: input.manualTask,
        softwareUsed: input.softwareUsed,
      });

      log?.set({
        action: "questionnaire.submit",
        outcome: "saved",
        strategy: recommendation.strategyId,
      });

      return {
        recommendation,
        submitted: true as const,
      };
    }),
};
