import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

afterEach(() => {
  cleanup();
  document.getElementById('modal-root')?.remove();
});

describe('ConfirmDialog (VetCare branded system dialog)', () => {
  it('renders VetCare brand strip, tone metadata, eyebrow, badge, children, and accessible attributes', () => {
    render(
      <ConfirmDialog
        open
        tone="warning"
        eyebrow="Lễ tân · Tiếp nhận lệch ngày"
        title="Check-in lịch hẹn khác ngày?"
        badge={<span>Đến sớm 4 ngày</span>}
        description="Vui lòng kiểm tra lại ngày hẹn với chủ nuôi."
        cancelLabel="Giữ nguyên lịch"
        confirmLabel="Vẫn check-in hôm nay"
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      >
        <div>Thông tin thú cưng Luna</div>
      </ConfirmDialog>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('data-vetcare-dialog-tone')).toBe('warning');
    expect(within(dialog).getByText('VetCare')).toBeTruthy();
    expect(within(dialog).getByText('Lễ tân · Tiếp nhận lệch ngày')).toBeTruthy();
    expect(within(dialog).getByText('Check-in lịch hẹn khác ngày?')).toBeTruthy();
    expect(within(dialog).getByText('Đến sớm 4 ngày')).toBeTruthy();
    expect(within(dialog).getByText('Thông tin thú cưng Luna')).toBeTruthy();
  });

  it('defaults destructive prop to danger tone and calls onConfirm / onCancel', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open
        destructive
        title="Xóa lịch nghỉ?"
        description="Khung giờ sẽ mở lại."
        confirmLabel="Xóa lịch nghỉ"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('data-vetcare-dialog-tone')).toBe('danger');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa lịch nghỉ' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and backdrop click when idle, but blocks dismissal while loading', () => {
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmDialog
        open
        title="Xác nhận"
        description="Mô tả."
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);

    const backdrop = screen.getByRole('dialog').parentElement!;
    fireEvent.mouseDown(backdrop);
    expect(onCancel).toHaveBeenCalledTimes(2);

    rerender(
      <ConfirmDialog
        open
        loading
        title="Xác nhận"
        description="Mô tả."
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement!);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
