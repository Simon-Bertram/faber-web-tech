import type { Db } from "@faber-web/db";
import { project, projectAccess } from "@faber-web/db/schema/portal";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";

export async function assertProjectExists(db: Db, projectId: string) {
  const [existing] = await db
    .select({ id: project.id })
    .from(project)
    .where(eq(project.id, projectId))
    .limit(1);

  if (!existing) {
    throw new ORPCError("NOT_FOUND", { message: "Project not found" });
  }
}

export async function assertProjectAccess(
  db: Db,
  projectId: string,
  userId: string,
  isAdmin: boolean
) {
  if (isAdmin) {
    await assertProjectExists(db, projectId);

    return;
  }

  const [access] = await db
    .select({ id: projectAccess.id })
    .from(projectAccess)
    .where(
      and(
        eq(projectAccess.userId, userId),
        eq(projectAccess.projectId, projectId)
      )
    )
    .limit(1);

  if (!access) {
    throw new ORPCError("FORBIDDEN", {
      message: "You do not have access to this project",
    });
  }
}
