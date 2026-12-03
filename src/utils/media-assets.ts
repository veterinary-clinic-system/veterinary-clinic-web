/**
 * Gốc URL ảnh trên S3 (qua CloudFront). Đặt VITE_MEDIA_BASE_URL, hoặc để trống khi API chạy sau
 * CloudFront: ảnh nằm cùng tên miền ở /media/*. Không có (máy dev) thì dùng bản trong `public/`.
 */
function mediaBaseUrl(): string | undefined {
  const explicit = import.meta.env.VITE_MEDIA_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const api = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!api?.startsWith('https://')) return undefined;
  try {
    const url = new URL(api);
    return url.hostname.endsWith('.cloudfront.net') ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

const mediaBase = mediaBaseUrl();

/** Tài sản tĩnh đi kèm build Web (`public/<path>`), luôn phục vụ trực tiếp từ origin Web (không đi qua CloudFront). */
export function publicAsset(relativePath: string): string {
  const path = relativePath.replace(/^\/+/, '');
  return `/${path}`;
}

/** Ảnh tĩnh dùng chung: khóa `media/web/<path>` trên S3, hoặc `public/<path>` khi chạy local. */
export function mediaImage(relativePath: string): string {
  const path = relativePath.replace(/^\/+/, '');
  if (mediaBase) return `${mediaBase}/media/web/${path}`;
  return `/${path}`;
}

export const DEFAULT_USER_IMAGE = mediaImage('images/default-user.svg');
export const DEFAULT_STAFF_IMAGE = mediaImage('images/default-staff.svg');
export const DEFAULT_ITEM_IMAGE = mediaImage('images/default-item.svg');
