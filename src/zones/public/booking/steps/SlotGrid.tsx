import { SlotStatus } from '@/types/enums';
import { DayAvailability, SlotInfo } from '@/types/models';
import { formatDayMonth, formatWeekday, formatWeekdayDayMonth } from '@/utils/format';
import { slotFitsService } from '../slot-fit';
import { SelectedSlot } from '../types';

export function SlotGrid({
  days,
  serviceDuration,
  selectedSlot,
  onSelect,
}: {
  days: DayAvailability[];
  serviceDuration: number;
  selectedSlot: SelectedSlot | null;
  onSelect: (slot: SelectedSlot) => void;
}) {
  const rowTimes = Array.from(new Set(days.flatMap((d) => d.slots.map((s) => s.start)))).sort();

  return (
    <div className="mt-4 w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain pb-1">
      <table className="w-full min-w-[560px] table-fixed border-collapse text-sm">
        <caption className="sr-only">
          Khung giờ còn trống theo ngày. Ô bị làm mờ là đã qua, đã kín, hoặc không đủ{' '}
          {serviceDuration} phút liên tục cho dịch vụ đã chọn.
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="w-14 whitespace-nowrap border-b border-border p-2 text-left align-bottom text-muted"
            >
              Giờ
            </th>
            {days.map((day) => (
              <th
                key={day.date}
                scope="col"
                title={formatWeekdayDayMonth(day.date)}
                className="border-b border-border px-1 py-2 text-center align-bottom font-medium leading-tight text-foreground"
              >
                <span className="block whitespace-nowrap">{formatWeekday(day.date)}</span>
                <span className="block whitespace-nowrap text-xs font-normal tabular-nums text-muted">
                  {formatDayMonth(day.date)}
                </span>
                {!day.isBranchOpen && (
                  <span className="block whitespace-nowrap text-xs font-normal text-muted">
                    Đóng cửa
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowTimes.map((time) => (
            <tr key={time}>
              <th
                scope="row"
                className="border-b border-border p-2 text-left font-normal text-muted"
              >
                {time}
              </th>
              {days.map((day) => (
                <SlotCell
                  key={day.date}
                  day={day}
                  slot={day.slots.find((s) => s.start === time)}
                  serviceDuration={serviceDuration}
                  isSelected={
                    !!selectedSlot &&
                    selectedSlot.startAt === day.slots.find((s) => s.start === time)?.startAt
                  }
                  onSelect={onSelect}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SlotCell({
  day,
  slot,
  serviceDuration,
  isSelected,
  onSelect,
}: {
  day: DayAvailability;
  slot?: SlotInfo;
  serviceDuration: number;
  isSelected: boolean;
  onSelect: (slot: SelectedSlot) => void;
}) {
  if (!slot) {
    return (
      <td className="border-b border-border p-1 text-center text-muted">
        <span aria-label="Không có khung giờ">—</span>
      </td>
    );
  }

  const isPast = slot.status === SlotStatus.PAST;

  const fits = slotFitsService(day.slots, slot, serviceDuration);
  const isFree = slot.status === SlotStatus.FREE && fits;
  const tooShort = slot.status === SlotStatus.FREE && !fits;

  const reason = isPast
    ? 'Đã qua - chỉ đặt được từ ngày mai'
    : tooShort
      ? `Không đủ ${serviceDuration} phút liên tục cho dịch vụ đã chọn`
      : slot.status === SlotStatus.FREE
        ? undefined
        : 'Khung giờ này không còn trống';

  return (
    <td className="border-b border-border p-1 text-center">
      <button
        type="button"
        disabled={!isFree}
        aria-pressed={isSelected}
        title={reason}
        aria-label={
          `${slot.start} ${formatDayMonth(day.date)}` + (reason ? ` - ${reason}` : '')
        }
        onClick={() => onSelect({ ...slot, dayDate: day.date })}
        className={
          'w-full rounded-lg px-1 py-1.5 text-xs font-medium tabular-nums ' +
          (isSelected
            ? 'bg-primary text-primary-foreground'
            : isFree
              ? 'bg-primary/10 text-primary hover:bg-primary/20'
              : isPast
                ? 'cursor-not-allowed bg-transparent text-muted/40 line-through'
                : 'cursor-not-allowed bg-surface-muted text-muted')
        }
      >
        {slot.start}
      </button>
    </td>
  );
}
