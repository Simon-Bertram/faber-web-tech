import type { RouterClient } from "@orpc/server";

import { adminAccessRouter } from "./admin/access";
import { adminClientsRouter } from "./admin/clients";
import { adminIntakeRouter } from "./admin/intake";
import { adminMilestonesRouter } from "./admin/milestones";
import { adminProjectsRouter } from "./admin/projects";
import { adminRequirementsRouter } from "./admin/requirements";
import { clientIntakeRouter } from "./client/intake";
import { clientProjectsRouter } from "./client/projects";
import { healthRouter } from "./health";
import { meRouter } from "./me";
import { questionnaireRouter } from "./questionnaire";

export const appRouter = {
  admin: {
    access: adminAccessRouter,
    clients: adminClientsRouter,
    intake: adminIntakeRouter,
    milestones: adminMilestonesRouter,
    projects: adminProjectsRouter,
    requirements: adminRequirementsRouter,
  },
  client: {
    intake: clientIntakeRouter,
    projects: clientProjectsRouter,
  },
  healthCheck: healthRouter.check,
  me: meRouter,
  questionnaire: questionnaireRouter,
};

export type AppRouter = typeof appRouter;

export type AppRouterClient = RouterClient<typeof appRouter>;
