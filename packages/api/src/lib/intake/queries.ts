import type { Db } from "@faber-web/db";
import { intakeAsset, intakeItem } from "@faber-web/db/schema/portal";
import { asc, eq, inArray } from "drizzle-orm";

import { computeIntakeProgress } from "./progress";

export async function listIntakeForProject(db: Db, projectId: string) {
  const items = await db
    .select()
    .from(intakeItem)
    .where(eq(intakeItem.projectId, projectId))
    .orderBy(asc(intakeItem.sortOrder), asc(intakeItem.createdAt));

  if (items.length === 0) {
    return {
      items: [],
      progress: computeIntakeProgress([]),
    };
  }

  const assets = await db
    .select()
    .from(intakeAsset)
    .where(
      inArray(
        intakeAsset.intakeItemId,
        items.map((item) => item.id)
      )
    )
    .orderBy(asc(intakeAsset.createdAt));

  const assetsByItem = new Map<string, typeof assets>();

  for (const asset of assets) {
    const list = assetsByItem.get(asset.intakeItemId) ?? [];
    list.push(asset);
    assetsByItem.set(asset.intakeItemId, list);
  }

  return {
    items: items.map((item) => ({
      ...item,
      assets: assetsByItem.get(item.id) ?? [],
    })),
    progress: computeIntakeProgress(items),
  };
}
