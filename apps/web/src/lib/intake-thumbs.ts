import { orpc } from "./orpc";

export async function hydrateIntakeThumbnails(root: HTMLElement) {
  const images = [
    ...root.querySelectorAll<HTMLImageElement>("[data-thumb-for]"),
  ];

  await Promise.all(
    images.map(async (img) => {
      const assetId = img.dataset.thumbFor;

      if (!assetId) {
        return;
      }

      try {
        const { url } = await orpc.client.intake.getDownloadUrl({ assetId });
        img.src = url;

        if (!img.alt) {
          img.alt = "Uploaded intake image";
        }
      } catch {
        img.remove();
      }
    })
  );
}
