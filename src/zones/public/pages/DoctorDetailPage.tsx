import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { doctorsApi, DoctorPublicShift } from '@/api/doctors.api';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  EmptyState,
  Icon,
  Skeleton,
  SkeletonText,
} from '@/components/basic';
import { specializationLabel } from '@/utils/display';
import { getVnYear } from '@/utils/format';

const DAY_LABEL_VI: Record<number, string> = {
  0: 'Chủ nhật',
  1: 'Thứ Hai',
  2: 'Thứ Ba',
  3: 'Thứ Tư',
  4: 'Thứ Năm',
  5: 'Thứ Sáu',
  6: 'Thứ Bảy',
};

const ORDERED_DAYS = [1, 2, 3, 4, 5, 6, 0];

function formatShiftTime(value: string): string {
  return value.length >= 5 ? value.slice(0, 5) : value;
}

function groupDoctorShifts(shifts: DoctorPublicShift[]) {
  const byDay = new Map<number, string[]>();
  shifts.forEach((shift) => {
    const list = byDay.get(shift.dayOfWeek) ?? [];
    list.push(`${formatShiftTime(shift.startTime)} – ${formatShiftTime(shift.endTime)}`);
    byDay.set(shift.dayOfWeek, list);
  });
  return ORDERED_DAYS.filter((day) => byDay.has(day)).map((day) => ({
    day,
    label: DAY_LABEL_VI[day] ?? `Thứ ${day + 1}`,
    slots: (byDay.get(day) ?? []).sort(),
  }));
}

function experienceLabel(yearOfStart: number | null): string {
  if (!yearOfStart) return 'Đội ngũ chuyên môn VetCare';
  const years = getVnYear() - yearOfStart;
  if (years < 1) return `Bắt đầu hành nghề năm ${yearOfStart}`;
  return `${years} năm kinh nghiệm (từ năm ${yearOfStart})`;
}

export function DoctorDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { fromBooking?: boolean } | null;

  const {
    data: doctor,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['doctors', 'public', id],
    queryFn: () => doctorsApi.getOnePublic(id),
    enabled: Boolean(id),
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="mt-6 h-48 w-full rounded-2xl" />
        <SkeletonText lines={5} className="mt-6" />
      </div>
    );
  }

  if (isError || !doctor) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <EmptyState
          icon="🩺"
          title="Không tìm thấy hồ sơ bác sĩ"
          description="Bác sĩ này có thể đã chuyển công tác hoặc đường dẫn không còn tồn tại."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="secondary" onClick={() => navigate('/doctors')}>
                Xem đội ngũ bác sĩ
              </Button>
              {state?.fromBooking && (
                <Button onClick={() => navigate('/booking', { state: { restoreDraft: true } })}>
                  Quay lại đặt lịch
                </Button>
              )}
            </div>
          }
        />
      </div>
    );
  }

  const groupedShifts = groupDoctorShifts(doctor.shifts ?? []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {state?.fromBooking ? (
          <Link
            to="/booking"
            state={{ restoreDraft: true }}
            className="inline-flex min-h-touch items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
            Quay lại bước đặt lịch
          </Link>
        ) : (
          <Link
            to="/doctors"
            className="inline-flex min-h-touch items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
            Đội ngũ bác sĩ
          </Link>
        )}
      </div>

      <section className="doctor-editorial-card mt-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <Avatar name={doctor.fullName} src={doctor.avatarUrl} size="xl" />
          <div className="min-w-0 flex-1">
            <span className="care-eyebrow">HỒ SƠ BÁC SĨ THÚ Y</span>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {doctor.fullName}
            </h1>
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              <Icon name="clock" className="h-4 w-4 shrink-0" />
              <span>{experienceLabel(doctor.yearOfStart)}</span>
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm text-muted">
              <Icon name="building" className="h-4 w-4 shrink-0" />
              <span>{doctor.branch?.branchName ?? 'Chi nhánh đang cập nhật'}</span>
            </p>

            {doctor.specialization.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Chuyên khoa">
                {doctor.specialization.map((spec) => (
                  <li key={spec}>
                    <Badge>{specializationLabel(spec)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          <Button
            onClick={() =>
              navigate('/booking', {
                state: {
                  ...(state?.fromBooking ? { restoreDraft: true } : {}),
                  doctorId: doctor.id,
                  branchId: doctor.branch?.id,
                },
              })
            }
          >
            <Icon name="calendar" className="h-4 w-4" />
            Đặt lịch với bác sĩ này
          </Button>
          {state?.fromBooking && (
            <Button
              variant="secondary"
              onClick={() => navigate('/booking', { state: { restoreDraft: true } })}
            >
              Tiếp tục đặt lịch hiện tại
            </Button>
          )}
        </div>
      </section>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle as="h2">Chi nhánh làm việc</CardTitle>
          </CardHeader>
          <CardBody className="space-y-2.5 text-sm">
            <p className="font-semibold text-foreground">
              {doctor.branch?.branchName ?? 'Chi nhánh đang cập nhật'}
            </p>
            {doctor.branch?.address && (
              <p className="flex items-start gap-2 text-muted">
                <Icon name="map-pin" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{doctor.branch.address}</span>
              </p>
            )}
            {doctor.branch?.phone && (
              <p className="flex items-center gap-2 text-muted">
                <Icon name="phone" className="h-4 w-4 shrink-0" />
                <a
                  href={`tel:${doctor.branch.phone.replace(/\s/g, '')}`}
                  className="text-primary hover:underline"
                >
                  {doctor.branch.phone}
                </a>
              </p>
            )}
            <p className="pt-2 text-xs text-muted">
              Khách có thể chọn khung giờ còn trống trực tiếp khi đặt lịch — hệ thống tự khớp theo ca
              làm việc và lịch hẹn thực tế của bác sĩ.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2">Lịch trực hàng tuần</CardTitle>
          </CardHeader>
          <CardBody>
            {groupedShifts.length > 0 ? (
              <dl className="divide-y divide-border text-sm">
                {groupedShifts.map((item) => (
                  <div key={item.day} className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0">
                    <dt className="font-medium text-foreground">{item.label}</dt>
                    <dd className="tabular-nums text-muted">{item.slots.join(', ')}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted">
                Lịch trực linh hoạt theo giờ mở cửa chi nhánh. Chọn bác sĩ ở bước đặt lịch để xem
                các khung giờ trống trong tuần.
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
