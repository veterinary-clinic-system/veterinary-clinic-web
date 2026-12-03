import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { petsApi } from '@/api/pets.api';
import { Avatar, Badge, DataColumn, DataTable, PageHeader, SearchInput } from '@/components/basic';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { Pet } from '@/types/models';
import { isDeletedPhone, maskDeletedPhone } from '@/utils/format';
import { petAgeLabel } from '@/zones/owner/components/pet-display';

const LIMIT = 20;

export function PatientsSearchPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);

  const query = useQuery({
    queryKey: ['pets-search', debouncedSearch, page],
    queryFn: () => petsApi.search({ search: debouncedSearch || undefined, page, limit: LIMIT }),
    
    placeholderData: (prev) => prev,
  });

  const columns: DataColumn<Pet>[] = [
    {
      key: 'name',
      header: 'Thú cưng',
      render: (pet) => (
        <span className="flex max-w-[215px] items-center gap-2.5">
          <Avatar name={pet.name} src={pet.avatarUrl} size="xs" className="shrink-0" />
          <span className="min-w-0">
            <span title={pet.name} className="block truncate font-semibold text-primary">
              {pet.name}
            </span>
            <span className="block truncate font-mono text-xs font-normal text-muted">
              {pet.petCode}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'breed',
      header: 'Giống loài',
      render: (pet) => {
        const speciesAge = [pet.breed?.species?.speciesName, petAgeLabel(pet.birthDate)]
          .filter(Boolean)
          .join(' · ');
        return (
          <span className="block max-w-[205px]">
            <span title={pet.breed?.breedName ?? undefined} className="block truncate font-medium text-foreground">
              {pet.breed?.breedName ?? '—'}
            </span>
            <span title={speciesAge || undefined} className="block truncate text-xs text-muted">
              {speciesAge}
            </span>
          </span>
        );
      },
    },
    {
      key: 'alerts',
      header: 'Lưu ý',
      hideBelow: 'md',
      render: (pet) =>
        pet.allergies.length > 0 || pet.chronicConditions.length > 0 ? (
          <span className="flex flex-wrap gap-1">
            {pet.allergies.length > 0 && <Badge variant="destructive">Dị ứng</Badge>}
            {pet.chronicConditions.length > 0 && <Badge variant="warning">Mãn tính</Badge>}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'microchip',
      header: 'Microchip',
      hideBelow: 'lg',
      className: 'font-mono text-xs text-muted',
      render: (pet) => (
        <span title={pet.microchipId ?? undefined} className="block max-w-[160px] truncate">
          {pet.microchipId ?? '—'}
        </span>
      ),
    },
    {
      key: 'owner',
      header: 'Chủ nuôi',
      render: (pet) => (
        <span className="block max-w-[210px]">
          <span title={pet.owner?.fullName ?? undefined} className="block truncate font-medium text-foreground">
            {pet.owner?.fullName ?? '—'}
          </span>
          {pet.owner?.phone &&
            (isDeletedPhone(pet.owner.phone) ? (
              <span className="block truncate text-xs italic text-muted">
                {maskDeletedPhone(pet.owner.phone)}
              </span>
            ) : (
              <a
                href={`tel:${pet.owner.phone.replace(/\s/g, '')}`}
                onClick={(event) => event.stopPropagation()}
                className="block truncate text-xs text-primary hover:underline tabular-nums"
              >
                {pet.owner.phone}
              </a>
            ))}
        </span>
      ),
    },
  ];

  const searching = debouncedSearch.trim().length > 0;

  return (
    <div className="flex flex-col gap-stack">
      <PageHeader
        title="Hồ sơ thú cưng"
        description="Tìm theo mã hồ sơ, số microchip, tên thú cưng hoặc số điện thoại chủ nuôi."
      />

      <DataTable
        columns={columns}
        data={query.data?.data ?? []}
        getRowId={(pet) => pet.id}
        loading={query.isLoading}
        error={query.isError}
        onRetry={() => void query.refetch()}
        page={query.data?.page}
        limit={query.data?.limit}
        total={query.data?.total}
        onPageChange={setPage}
        onRowClick={(pet) => navigate(`/staff/patients/${pet.id}`)}
        emptyTitle={searching ? 'Không tìm thấy hồ sơ nào' : 'Nhập từ khóa để tìm hồ sơ'}
        emptyDescription={
          searching
            ? 'Thử tìm bằng số điện thoại chủ nuôi - đây là cách tra cứu chắc chắn nhất khi khách gọi tới.'
            : 'Mã hồ sơ, số microchip, tên thú cưng hoặc số điện thoại chủ nuôi đều tìm được.'
        }
        toolbar={
          <SearchInput
            value={search}
            onValueChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            autoFocus
            label="Tìm hồ sơ thú cưng"
            placeholder="Mã hồ sơ, microchip, tên bé hoặc SĐT chủ nuôi..."
            className="w-full sm:w-96"
          />
        }
      />
    </div>
  );
}
