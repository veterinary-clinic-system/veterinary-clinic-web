import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

afterEach(() => {
  cleanup();
  document.getElementById('modal-root')?.remove();
});

describe('Modal width class handling', () => {
  it('applies default max-w-lg when no custom max-w class is provided', () => {
    render(
      <Modal open onClose={vi.fn()} title="Mặc định">
        <p>Nội dung</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.className.split(/\s+/)).toContain('max-w-lg');
  });

  it('omits default max-w-lg when caller passes a custom max-w class like max-w-5xl', () => {
    render(
      <Modal open onClose={vi.fn()} title="Chi tiết phiếu kiểm kê" className="max-w-5xl">
        <p>Bảng kiểm kê</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    const classes = dialog.className.split(/\s+/);
    expect(classes).toContain('max-w-5xl');
    expect(classes).not.toContain('max-w-lg');
  });

  it('omits default max-w-lg for responsive or arbitrary max-w classes', () => {
    render(
      <Modal open onClose={vi.fn()} title="Responsive" className="sm:max-w-4xl p-2">
        <p>Nội dung</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    const classes = dialog.className.split(/\s+/);
    expect(classes).toContain('sm:max-w-4xl');
    expect(classes).not.toContain('max-w-lg');
  });
});
