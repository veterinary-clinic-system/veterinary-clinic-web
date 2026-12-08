import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { branchesApi } from '@/api/branches.api';
import { catalogApi } from '@/api/catalog.api';
import { doctorsApi } from '@/api/doctors.api';
import { Button, SkeletonCards } from '@/components/basic';
import { BranchCard } from '../components/BranchCard';
import { DoctorCard } from '../components/DoctorCard';
import { SectionHeader } from '../components/SectionHeader';
import { ServiceCard } from '../components/ServiceCard';
import { AiConsultSection } from '../home/AiConsultSection';
import { HomeHero } from '../home/HomeHero';
import { HowItWorks } from '../home/HowItWorks';
import { useHomeReveal } from '../home/useHomeReveal';

export function HomePage() {
  const homeRef = useHomeReveal();
  const {
    data: branches,
    isLoading: branchesLoading,
    isError: branchesError,
    refetch: refetchBranches,
  } = useQuery({
    queryKey: ['branches'],
    queryFn: branchesApi.list,
  });

  const {
    data: doctors,
    isLoading: doctorsLoading,
    isError: doctorsError,
    refetch: refetchDoctors,
  } = useQuery({
    queryKey: ['doctors', 'public', ''],
    queryFn: () => doctorsApi.listPublic(),
  });

  const {
    data: servicesResult,
    isLoading: servicesLoading,
    isError: servicesError,
    refetch: refetchServices,
  } = useQuery({
    queryKey: ['catalog', 'services', 'public'],
    queryFn: () => catalogApi.services({ limit: 100 }),
  });

  const featuredServices = (servicesResult?.data ?? [])
    .filter((service) => service.active && service.item.active)
    .slice(0, 6);
  const featuredDoctors = (doctors ?? []).slice(0, 4);
  const featuredBranches = (branches ?? []).slice(0, 3);

  return (
    <div ref={homeRef} className="pet-home">
      <HomeHero />

      <section id="garden-discover" className="garden-discover mx-auto max-w-6xl px-4">
        <div className="garden-discover-intro">
          <span className="garden-eyebrow">MỖI NGÀY BÊN NHAU, THÊM MỘT ĐIỀU TỐT ĐẸP</span>
          <h2>
            Yêu bé theo cách của bạn.
            <br />
            <em>Chăm sóc bé, để chúng tôi.</em>
          </h2>
        </div>
        <div className="garden-discover-links">
          <Link to="/services">
            <span>01 / KHỎE MẠNH</span>
            <strong>Chăm sóc toàn diện</strong>
            <p>Tìm dịch vụ phù hợp với nhu cầu của bé.</p>
            <b aria-hidden="true">↗</b>
          </Link>
          <Link to="/doctors">
            <span>02 / AN TÂM</span>
            <strong>Gặp người bạn của bé</strong>
            <p>Tìm hiểu bác sĩ trước khi đặt lịch khám.</p>
            <b aria-hidden="true">↗</b>
          </Link>
          <Link to="/chat">
            <span>03 / ĐỒNG HÀNH</span>
            <strong>Lắng nghe điều bạn lo</strong>
            <p>Trò chuyện cùng trợ lý chăm sóc thú cưng.</p>
            <b aria-hidden="true">↗</b>
          </Link>
        </div>
      </section>

      {(servicesLoading || servicesError || featuredServices.length > 0) && (
        <section className="mx-auto max-w-6xl px-4 py-12">
          <SectionHeader
            title="Dịch vụ nổi bật"
            description="Giá công khai, không phát sinh khi chưa được bạn đồng ý."
            linkTo="/services"
            linkLabel="Xem toàn bộ bảng giá"
          />

          {servicesLoading ? (
            <SkeletonCards count={6} label="Đang tải bảng giá dịch vụ" className="mt-8" />
          ) : servicesError ? (
            <SectionLoadError what="bảng giá dịch vụ" onRetry={() => void refetchServices()} />
          ) : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featuredServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </section>
      )}

      <HowItWorks />

      {(doctorsLoading || doctorsError || featuredDoctors.length > 0) && (
        <section className="mx-auto max-w-6xl px-4 py-12">
          <SectionHeader
            title="Đội ngũ bác sĩ"
            description="Bạn có thể chọn đúng bác sĩ khi đặt lịch, hoặc để phòng khám sắp xếp."
            linkTo="/doctors"
            linkLabel="Xem tất cả bác sĩ"
          />

          {doctorsLoading ? (
            <SkeletonCards
              count={4}
              label="Đang tải danh sách bác sĩ"
              className="mt-8 lg:grid-cols-2"
            />
          ) : doctorsError ? (
            <SectionLoadError what="danh sách bác sĩ" onRetry={() => void refetchDoctors()} />
          ) : (
            <div className="mt-8 grid gap-5 lg:grid-cols-2">
              {featuredDoctors.map((doctor) => (
                <DoctorCard key={doctor.id} doctor={doctor} />
              ))}
            </div>
          )}
        </section>
      )}

      {(branchesLoading || branchesError || featuredBranches.length > 0) && (
        <section className="border-t border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <SectionHeader
              title="Hệ thống chi nhánh"
              description="Hồ sơ thú cưng dùng chung giữa các chi nhánh."
              linkTo="/branches"
              linkLabel="Xem tất cả chi nhánh"
            />

            {branchesLoading ? (
              <SkeletonCards count={3} label="Đang tải danh sách chi nhánh" className="mt-8" />
            ) : branchesError ? (
              <SectionLoadError what="danh sách chi nhánh" onRetry={() => void refetchBranches()} />
            ) : (
              <div
                className={
                  featuredBranches.length >= 3
                    ? 'mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3'
                    : featuredBranches.length === 2
                      ? 'mt-8 grid gap-5 sm:grid-cols-2'
                      : 'mt-8 grid max-w-xl gap-5'
                }
              >
                {featuredBranches.map((branch) => (
                  <BranchCard key={branch.id} branch={branch} />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <AiConsultSection />

      <section className="pet-booking-banner border-t border-border bg-primary-soft">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-12">
          <div className="max-w-xl">
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Sẵn sàng đặt lịch cho bé nhà bạn?
            </h2>
            <p className="mt-1.5 text-muted">
              Chọn dịch vụ, chi nhánh và khung giờ phù hợp. Đặt lịch không cần tài khoản.
            </p>
          </div>
          <Link
            to="/booking"
            className="inline-flex min-h-touch items-center rounded-lg bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Đặt lịch khám
          </Link>
        </div>
      </section>
    </div>
  );
}

function SectionLoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div
      role="status"
      className="mt-8 flex flex-col items-start gap-3 rounded-xl border border-border bg-surface-muted px-5 py-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-muted">
        Chưa tải được {what}. Đường truyền có thể đang gián đoạn.
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}
