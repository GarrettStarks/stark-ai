export type PhotoCrop = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const MIN = 0.08;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function units(value: number) {
  return Math.round(clamp(value, 0, 1) * 10000);
}

function cropFromUnits(x: number, y: number, width: number, height: number): PhotoCrop {
  return { x: x / 10000, y: y / 10000, width: width / 10000, height: height / 10000 };
}

export function clampCrop(crop: PhotoCrop): PhotoCrop {
  let width = units(crop.width);
  let height = units(crop.height);
  const min = units(MIN);
  width = Math.max(min, Math.min(10000, width));
  height = Math.max(min, Math.min(10000, height));
  let x = units(crop.x);
  let y = units(crop.y);
  if (x + width > 10000) x = 10000 - width;
  if (y + height > 10000) y = 10000 - height;
  if (x < 0) x = 0;
  if (y < 0) y = 0;
  return cropFromUnits(x, y, width, height);
}

export function cropToStore(crop: PhotoCrop): PhotoCrop | null {
  const next = clampCrop(crop);
  if (next.x <= 0.004 && next.y <= 0.004 && next.width >= 0.996 && next.height >= 0.996) return null;
  return next;
}

export function readPhotoCrop(value: unknown): PhotoCrop | null {
  let record = value;
  if (typeof record === "string") {
    try {
      record = JSON.parse(record) as unknown;
    } catch {
      return null;
    }
  }
  if (!record || typeof record !== "object") return null;
  const row = record as Record<string, unknown>;
  const x = number(row.x);
  const y = number(row.y);
  const width = number(row.width);
  const height = number(row.height);
  if (x == null || y == null || width == null || height == null) return null;
  if (x < 0 || y < 0 || width <= 0 || height <= 0 || x > 1 || y > 1) return null;
  const xu = units(x);
  const yu = units(y);
  let wu = units(width);
  let hu = units(height);
  if (xu + wu > 10000) wu = 10000 - xu;
  if (yu + hu > 10000) hu = 10000 - yu;
  if (wu <= 0 || hu <= 0) return null;
  return cropFromUnits(xu, yu, wu, hu);
}

function number(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}
