import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Input } from './Input';

afterEach(cleanup);

function ControlledNumericField({ initial = '0', type = 'number' }: { initial?: string; type?: 'number' | 'text' }) {
  const [value, setValue] = useState(initial);
  return (
    <Input
      label="Giá trị"
      type={type}
      value={value}
      onChange={(event) => setValue(event.target.value)}
    />
  );
}

describe('Input type="number" leading-zero normalization', () => {
  it('removes leading zero immediately when typing a digit after 0', () => {
    render(<ControlledNumericField initial="0" />);
    const input = screen.getByLabelText('Giá trị') as HTMLInputElement;

    expect(input.value).toBe('0');

    fireEvent.change(input, { target: { value: '05' } });
    expect(input.value).toBe('5');

    fireEvent.change(input, { target: { value: '00' } });
    expect(input.value).toBe('0');

    fireEvent.change(input, { target: { value: '0.5' } });
    expect(input.value).toBe('0.5');

    fireEvent.change(input, { target: { value: '00.75' } });
    expect(input.value).toBe('0.75');
  });

  it('does not strip leading zeros on non-number inputs (e.g., phone numbers or codes)', () => {
    render(<ControlledNumericField initial="" type="text" />);
    const input = screen.getByLabelText('Giá trị') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '0911111111' } });
    expect(input.value).toBe('0911111111');
  });
});
