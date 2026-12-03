import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatePicker } from './DatePicker';
import { isoDateToDisplay, parseDateInput } from './date-picker-utils';

describe('DatePicker — DD/MM/YYYY mask & Vietnamese calendar popover', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('hiển thị giá trị YYYY-MM-DD dưới dạng DD/MM/YYYY và hỗ trợ gõ mặt nạ + dán ISO', () => {
    const onChange = vi.fn();
    render(<DatePicker label="Từ ngày" value="2026-12-03" onChange={onChange} />);

    const input = screen.getByLabelText('Từ ngày') as HTMLInputElement;
    expect(input.value).toBe('03/12/2026');

    fireEvent.change(input, { target: { value: '05122026' } });
    expect(input.value).toBe('05/12/2026');
    expect(onChange).toHaveBeenCalledWith('2026-12-05');

    fireEvent.change(input, { target: { value: '2026-12-15' } });
    expect(input.value).toBe('15/12/2026');
    expect(onChange).toHaveBeenCalledWith('2026-12-15');
  });

  it('từ chối ngày không tồn tại hoặc ngoài khoảng min/max và hoàn nguyên khi blur', () => {
    const onChange = vi.fn();
    render(
      <DatePicker
        label="Ngày hẹn"
        value="2026-12-10"
        min="2026-12-05"
        max="2026-12-20"
        onChange={onChange}
      />,
    );

    const input = screen.getByLabelText('Ngày hẹn') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '31/02/2026' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input.value).toBe('10/12/2026');

    fireEvent.change(input, { target: { value: '01/12/2026' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input.value).toBe('10/12/2026');

    expect(parseDateInput('29/02/2024')).toBe('2024-02-29');
    expect(parseDateInput('29/02/2026')).toBeNull();
    expect(isoDateToDisplay('2026-01-09')).toBe('09/01/2026');
  });

  it('mở lịch popover tiếng Việt, chọn ngày, chặn ngày ngoài min/max, xóa và đóng bằng ESC/click ngoài', () => {
    const onChange = vi.fn();
    render(
      <DatePicker
        label="Đến ngày"
        value="2026-12-10"
        min="2026-12-08"
        max="2026-12-15"
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mở lịch chọn ngày' }));
    expect(screen.getByRole('dialog', { name: 'Chọn ngày' })).toBeTruthy();
    expect(screen.getByText('T2')).toBeTruthy();
    expect(screen.getByText('CN')).toBeTruthy();

    // Ngày ngoài min/max bị disable
    expect((screen.getByRole('button', { name: '07/12/2026' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: '16/12/2026' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    // Chọn ngày hợp lệ trong lịch
    fireEvent.click(screen.getByRole('button', { name: '12/12/2026' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-12');
    expect(screen.queryByRole('dialog', { name: 'Chọn ngày' })).toBeNull();

    // Mở lại và đóng bằng Escape
    fireEvent.click(screen.getByRole('button', { name: 'Mở lịch chọn ngày' }));
    expect(screen.getByRole('dialog', { name: 'Chọn ngày' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Chọn ngày' })).toBeNull();

    // Mở lại và đóng bằng click ngoài
    fireEvent.click(screen.getByRole('button', { name: 'Mở lịch chọn ngày' }));
    expect(screen.getByRole('dialog', { name: 'Chọn ngày' })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog', { name: 'Chọn ngày' })).toBeNull();

    // Xóa ngày qua nút clear
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ngày' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('không gọi onChange khi focus/blur ô đang truyền chuỗi rỗng value=""', () => {
    const onChange = vi.fn();
    render(<DatePicker label="Ngày sinh" value="" onChange={onChange} />);

    const input = screen.getByLabelText('Ngày sinh') as HTMLInputElement;
    expect(input.value).toBe('');

    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('tự hoàn nguyên DD/MM/YYYY khi xóa trắng rồi blur trên ô mà cha từ chối null', () => {
    function RequiredDateHost() {
      const [date, setDate] = useState('2026-12-10');
      return (
        <DatePicker
          label="Ngày làm việc"
          value={date}
          required
          onChange={(next) => {
            if (next) setDate(next);
          }}
        />
      );
    }

    render(<RequiredDateHost />);
    const input = screen.getByLabelText('Ngày làm việc') as HTMLInputElement;
    expect(input.value).toBe('10/12/2026');

    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');

    fireEvent.blur(input);
    expect(input.value).toBe('10/12/2026');
  });

  it('dán ngày 1 chữ số dạng 3/12/2026 parse đúng sang 2026-12-03 mà không biến dạng', () => {
    const onChange = vi.fn();
    render(<DatePicker label="Ngày khám" value="" onChange={onChange} />);

    const input = screen.getByLabelText('Ngày khám') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '3/12/2026' } });
    expect(input.value).toBe('03/12/2026');
    expect(onChange).toHaveBeenLastCalledWith('2026-12-03');

    // Dán đè một ngày 1 chữ số khác (từ độ dài 10 xuống 8) vẫn parse đúng
    fireEvent.change(input, { target: { value: '5/1/2027' } });
    expect(input.value).toBe('05/01/2027');
    expect(onChange).toHaveBeenLastCalledWith('2027-01-05');

    // Dán ngày không tồn tại không làm biến dạng thành 31/22/026 và hoàn nguyên khi blur
    fireEvent.change(input, { target: { value: '31/2/2026' } });
    expect(input.value).toBe('31/2/2026');
    fireEvent.blur(input);
    expect(input.value).toBe('');
  });
});
