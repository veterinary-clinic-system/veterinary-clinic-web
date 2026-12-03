import { afterEach, describe, expect, it, vi } from 'vitest';

async function load() {
  vi.resetModules();
  return import('./media-assets');
}

describe('mediaImage', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses S3 under the CloudFront API domain', async () => {
    vi.stubEnv('VITE_MEDIA_BASE_URL', '');
    vi.stubEnv('VITE_API_BASE_URL', 'https://d123.cloudfront.net/api/v1');
    const { mediaImage, DEFAULT_USER_IMAGE } = await load();
    expect(mediaImage('/images/a.webp')).toBe('https://d123.cloudfront.net/media/web/images/a.webp');
    expect(DEFAULT_USER_IMAGE).toBe('https://d123.cloudfront.net/media/web/images/default-user.svg');
  });

  it('prefers an explicit VITE_MEDIA_BASE_URL', async () => {
    vi.stubEnv('VITE_MEDIA_BASE_URL', 'https://cdn.example.net/');
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:3010/api/v1');
    const { mediaImage } = await load();
    expect(mediaImage('images/a.webp')).toBe('https://cdn.example.net/media/web/images/a.webp');
  });

  it('falls back to the bundled public/ files for a local API', async () => {
    vi.stubEnv('VITE_MEDIA_BASE_URL', '');
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:3010/api/v1');
    const { mediaImage } = await load();
    expect(mediaImage('images/a.webp')).toBe('/images/a.webp');
  });

  it('publicAsset and branch fallback images always resolve to Web origin (never CloudFront)', async () => {
    vi.stubEnv('VITE_MEDIA_BASE_URL', 'https://cdn.example.net/');
    vi.stubEnv('VITE_API_BASE_URL', 'https://d123.cloudfront.net/api/v1');
    const { publicAsset } = await load();
    const { getBranchFallbackImage, resolveBranchImage } = await import('./branch-image');

    expect(publicAsset('images/branches/branch-q1.svg')).toBe('/images/branches/branch-q1.svg');
    expect(publicAsset('/images/branches/branch-q7.svg')).toBe('/images/branches/branch-q7.svg');
    expect(
      getBranchFallbackImage({ branchName: 'VetCare Quận 1', address: '123 Lê Lợi, Q.1' }),
    ).toBe('/images/branches/branch-q1.svg');
    expect(
      getBranchFallbackImage({ branchName: 'VetCare Quận 7', address: '45 Nguyễn Thị Thập' }),
    ).toBe('/images/branches/branch-q7.svg');
    expect(
      resolveBranchImage({ branchName: 'VetCare Thủ Đức', address: 'TP.HCM', imageUrl: '' }),
    ).toBe('/images/branches/branch-default.svg');
    expect(
      resolveBranchImage({
        branchName: 'VetCare Quận 1',
        address: 'Q1',
        imageUrl: 'https://cdn.example.net/media/uploads/q1.jpg',
      }),
    ).toBe('https://cdn.example.net/media/uploads/q1.jpg');
  });
});
