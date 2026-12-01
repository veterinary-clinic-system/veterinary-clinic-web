import { COMMON_SYMPTOM_LABEL_VI } from '@/types/enums';
import { formatCurrency, formatWeekdayDateTimeVN } from '@/utils/format';
import { displayPetName } from '@/utils/pet-name';
import { SummaryRow } from '../SummaryRow';
import { BookingForm } from '../use-booking-form';

export function StepConfirm({ form }: { form: BookingForm }) {
  const { branch, service, doctor, schedule, owner, pet, symptoms, payment, result } = form;

  return (
    <section aria-labelledby="buoc-xac-nhan">
      <h2 id="buoc-xac-nhan" className="text-lg font-semibold text-foreground">
        Xác nhận thông tin đặt lịch
      </h2>

      <dl className="mt-4 rounded-xl border border-border bg-surface p-4 text-sm">
        <SummaryRow label="Chi nhánh" value={branch.selected?.branchName} />
        <SummaryRow
          label="Dịch vụ"
          value={
            service.selected
              ? `${service.selected.item.itemName} (${formatCurrency(service.selected.item.unitPrice)})`
              : undefined
          }
        />
        <SummaryRow
          label="Bác sĩ"
          value={doctor.id ? doctor.selected?.fullName : 'Để phòng khám sắp xếp'}
        />
        <SummaryRow
          label="Thời gian"
          value={
            schedule.selectedSlot
              ? formatWeekdayDateTimeVN(schedule.selectedSlot.startAt)
              : undefined
          }
        />
        <SummaryRow
          label="Người đặt"
          value={`${owner.fullName} - ${owner.phone}${owner.email ? ` - ${owner.email}` : ''}`}
        />
        <SummaryRow
          label="Thú cưng"
          value={
            pet.mode === 'existing'
              ? pet.selectedExisting
                ? displayPetName(pet.selectedExisting.name)
                : undefined
              : pet.newPet.name.trim()
                ? `${pet.newPet.name.trim()} (thú cưng mới)`
                : undefined
          }
        />
        <SummaryRow
          label="Triệu chứng"
          value={
            symptoms.common.length > 0
              ? symptoms.common.map((s) => COMMON_SYMPTOM_LABEL_VI[s]).join(', ')
              : 'Không có'
          }
        />
        {symptoms.other && <SummaryRow label="Lý do khám" value={symptoms.other} />}
        <SummaryRow
          label="Ảnh đính kèm"
          value={`${symptoms.photos.filter((p) => p.status === 'done').length} ảnh`}
        />
        <SummaryRow
          label="Video đính kèm"
          value={`${symptoms.videos.filter((v) => v.status === 'done').length} video`}
        />
      </dl>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-foreground">Hình thức thanh toán</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-4 ${payment.option === 'AT_CLINIC' ? 'border-primary bg-primary/5' : 'border-border'}`}
          >
            <input
              type="radio"
              name="booking-payment"
              value="AT_CLINIC"
              checked={payment.option === 'AT_CLINIC'}
              onChange={() => payment.setOption('AT_CLINIC')}
              className="mt-1 h-4 w-4 shrink-0 accent-primary"
            />
            <span className="min-w-0">
              <span className="block font-medium text-foreground">Thanh toán tại phòng khám</span>
              <span className="mt-1 block text-xs text-muted">
                Thanh toán sau khi hoàn tất buổi khám.
              </span>
            </span>
          </label>
          <label
            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-4 ${payment.option === 'SEPAY_QR' ? 'border-primary bg-primary/5' : 'border-border'}`}
          >
            <input
              type="radio"
              name="booking-payment"
              value="SEPAY_QR"
              checked={payment.option === 'SEPAY_QR'}
              onChange={() => payment.setOption('SEPAY_QR')}
              className="mt-1 h-4 w-4 shrink-0 accent-primary"
            />
            <span className="min-w-0">
              <span className="block font-medium text-foreground">Thanh toán ngay bằng QR</span>
              <span className="mt-1 block text-xs text-muted">
                Thanh toán trước phí dịch vụ; chi phí phát sinh thanh toán sau.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      { }
      {result.submitError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {result.submitError}
        </p>
      )}
    </section>
  );
}
