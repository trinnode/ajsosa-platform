import { inspectPrivateObject, promotePrivateObject, quarantinePrivateObject, scanPrivateObject } from "@/lib/storage";

export type ContentAsset = {
  objectKey: string;
  name: string;
  contentType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  fileSize: number;
};

export async function verifyAndPromoteContentMedia(
  userId: string,
  media: ContentAsset[],
  previouslyAttached: ContentAsset[] = [],
): Promise<ContentAsset[]> {
  const existing = new Map(previouslyAttached.map(asset => [asset.objectKey, asset]));
  const prepared: Array<{ asset: ContentAsset; isNew: boolean }> = [];

  for (const asset of media) {
    const retained = existing.get(asset.objectKey);
    if (retained) {
      if (retained.contentType !== asset.contentType || retained.fileSize !== asset.fileSize) {
        throw new Error("MEDIA_MISMATCH");
      }
      prepared.push({ asset: retained, isNew: false });
      continue;
    }

    if (!asset.objectKey.startsWith("staging/content/" + userId + "/")) {
      throw new Error("INVALID_MEDIA_OWNER");
    }

    const actual = await inspectPrivateObject(asset.objectKey);
    if (actual.contentType !== asset.contentType || actual.contentLength !== asset.fileSize || !actual.signatureValid) {
      await quarantinePrivateObject(asset.objectKey, userId).catch(() => undefined);
      throw new Error("MEDIA_MISMATCH");
    }

    const scan = await scanPrivateObject(asset.objectKey);
    if (scan === "INFECTED") {
      await quarantinePrivateObject(asset.objectKey, userId);
      throw new Error("MEDIA_INFECTED");
    }
    prepared.push({ asset, isNew: true });
  }

  const approved: ContentAsset[] = [];
  for (const item of prepared) {
    if (!item.isNew) {
      approved.push(item.asset);
      continue;
    }
    const objectKey = await promotePrivateObject(item.asset.objectKey, userId);
    approved.push({ ...item.asset, objectKey });
  }
  return approved;
}
