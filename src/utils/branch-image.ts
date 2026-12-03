import type { Branch } from '@/types/models';
import { publicAsset } from './media-assets';

export const DEFAULT_BRANCH_IMAGE = publicAsset('images/branches/branch-default.svg');

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

export function getBranchFallbackImage(
  branch: Pick<Branch, 'branchName' | 'address'>,
): string {
  const haystack = normalizeText(`${branch.branchName} ${branch.address ?? ''}`);
  if (/\b(quan\s*1|q\.?\s*1)\b/.test(haystack)) {
    return publicAsset('images/branches/branch-q1.svg');
  }
  if (/\b(quan\s*7|q\.?\s*7)\b/.test(haystack)) {
    return publicAsset('images/branches/branch-q7.svg');
  }
  return DEFAULT_BRANCH_IMAGE;
}

export function resolveBranchImage(
  branch: Pick<Branch, 'branchName' | 'address' | 'imageUrl'>,
): string {
  const custom = branch.imageUrl?.trim();
  if (custom) return custom;
  return getBranchFallbackImage(branch);
}
