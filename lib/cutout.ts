const MAX_EDGE = 1600;

export async function prepareClosetPhoto(
  file: Blob,
  onStatus?: (message: string) => void,
): Promise<{ original: Blob; cutout: Blob }> {
  onStatus?.("Removing the background. The first photo can take a moment.");
  const original = await limitSize(file);
  const { removeBackground } = await import("@imgly/background-removal");
  let transparent: Blob;
  try {
    transparent = await removeBackground(original, {
      model: "isnet_quint8",
      device: "cpu",
      proxyToWorker: false,
      output: { format: "image/png", quality: 0.92 },
      progress: () => {
        onStatus?.("Removing the background. The first photo can take a moment.");
      },
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Background removal failed.";
    throw new Error(detail);
  }
  onStatus?.("Placing it on white.");
  const cutout = await placeOnWhite(transparent);
  return { original, cutout };
}

async function limitSize(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Couldn't read that photo.");
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("Couldn't read that photo.");
  return blob;
}

async function placeOnWhite(png: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(png);
  const source = document.createElement("canvas");
  source.width = bitmap.width;
  source.height = bitmap.height;
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    throw new Error("Couldn't prepare the photo.");
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data, width, height } = ctx.getImageData(0, 0, source.width, source.height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) throw new Error("Couldn't find the item in that photo. Try again with the item filling more of the frame.");
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const pad = Math.max(24, Math.round(Math.max(cropW, cropH) * 0.08));
  const out = document.createElement("canvas");
  out.width = cropW + pad * 2;
  out.height = cropH + pad * 2;
  const outCtx = out.getContext("2d");
  if (!outCtx) throw new Error("Couldn't prepare the photo.");
  outCtx.fillStyle = "#ffffff";
  outCtx.fillRect(0, 0, out.width, out.height);
  outCtx.drawImage(source, minX, minY, cropW, cropH, pad, pad, cropW, cropH);
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't prepare the photo.");
  return blob;
}
