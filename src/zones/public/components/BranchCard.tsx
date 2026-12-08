import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Icon } from '@/components/basic';
import { Branch } from '@/types/models';
import {
  DEFAULT_BRANCH_IMAGE,
  getBranchFallbackImage,
  resolveBranchImage,
} from '@/utils/branch-image';
import { groupOpeningHours } from '@/utils/opening-hours';

export function BranchCard({ branch }: { branch: Branch }) {
  const navigate = useNavigate();
  const hours = groupOpeningHours(branch.openingHours ?? []);
  const fallbackSrc = getBranchFallbackImage(branch);
  const preferredSrc = resolveBranchImage(branch);
  const [failedSrcs, setFailedSrcs] = useState<string[]>([]);

  const resolvedSrc = !failedSrcs.includes(preferredSrc)
    ? preferredSrc
    : !failedSrcs.includes(fallbackSrc)
      ? fallbackSrc
      : DEFAULT_BRANCH_IMAGE;

  return (
    <article className="garden-branch-card flex flex-col rounded-xl border border-border bg-surface p-5">
      <div className="mb-4 aspect-[16/9] w-full overflow-hidden rounded-xl border border-border/60 bg-surface-muted">
        <img
          src={resolvedSrc}
          alt={branch.branchName}
          loading="lazy"
          onError={() => {
            if (resolvedSrc !== DEFAULT_BRANCH_IMAGE && !failedSrcs.includes(resolvedSrc)) {
              setFailedSrcs((prev) => [...prev, resolvedSrc]);
            }
          }}
          className="h-full w-full object-cover"
        />
      </div>

      <h3 className="text-base font-semibold text-foreground">{branch.branchName}</h3>
      {branch.description && <p className="mt-1.5 text-sm text-muted">{branch.description}</p>}

      <dl className="mt-4 flex-1 space-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="sr-only">Địa chỉ</dt>
          <Icon name="map-pin" className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <dd className="min-w-0 break-words text-foreground">{branch.address}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="sr-only">Điện thoại</dt>
          <Icon name="phone" className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <dd className="min-w-0 break-words">
            <a href={`tel:${branch.phone.replace(/\s/g, '')}`} className="text-primary hover:underline">
              {branch.phone}
            </a>
          </dd>
        </div>
        {hours.length > 0 && (
          <div className="flex gap-2">
            <dt className="sr-only">Giờ mở cửa</dt>
            <Icon name="clock" className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <dd className="min-w-0 space-y-0.5 text-foreground">
              {hours.map((group) => (
                <p key={group.days}>
                  <span className="whitespace-nowrap">{group.days}:</span>{' '}
                  {group.time.split(', ').map((range, idx, all) => (
                    <span key={range}>
                      <span className="whitespace-nowrap tabular-nums">{range}</span>
                      {idx < all.length - 1 ? ', ' : ''}
                    </span>
                  ))}
                </p>
              ))}
            </dd>
          </div>
        )}
      </dl>

      <Button
        variant="secondary"
        size="sm"
        className="mt-5 self-start"
        onClick={() => navigate('/booking', { state: { branchId: branch.id } })}
      >
        Đặt lịch tại chi nhánh này
      </Button>
    </article>
  );
}
