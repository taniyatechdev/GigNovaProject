
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import OtpModal from './OtpModal';

describe('OtpModal Component', () => {
  let onVerify;
  let onResend;
  let onClose;

  beforeEach(() => {
    vi.useFakeTimers();

    onVerify = vi.fn();
    onResend = vi.fn();
    onClose = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  const renderModal = (props = {}) =>
    render(
      <OtpModal
        isOpen={true}
        email="test@example.com"
        onVerify={onVerify}
        onResend={onResend}
        onClose={onClose}
        isVerifying={false}
        previewOtp="123456"
        {...props}
      />
    );

  it('does not render when modal is closed', () => {
    renderModal({ isOpen: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders modal with email and demo OTP', () => {
    renderModal();

    expect(
      screen.getByRole('heading', { name: 'Verify Your Email' })
    ).toBeInTheDocument();

    expect(screen.getByText('test@example.com')).toBeInTheDocument();
    expect(screen.getByText('123456')).toBeInTheDocument();
  });

  it('renders six OTP input fields', () => {
    renderModal();

    for (let i = 1; i <= 6; i++) {
      expect(screen.getByLabelText(`Digit ${i}`)).toBeInTheDocument();
    }
  });

  it('does not allow submission before entering all six digits', () => {
    renderModal();

    expect(
      screen.getByRole('button', { name: 'Confirm & Proceed' })
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', { name: 'Confirm & Proceed' })
    );

    expect(onVerify).not.toHaveBeenCalled();
  });

  it('shows an error when submitting incomplete OTP', () => {
    renderModal();

    const form = screen.getByRole('button', {
      name: 'Confirm & Proceed',
    }).closest('form');

    fireEvent.submit(form);

    expect(
      screen.getByText('Please enter all 6 digits of the code.')
    ).toBeInTheDocument();
  });

  it('accepts numeric digits and moves to the next input', () => {
    renderModal();

    const first = screen.getByLabelText('Digit 1');
    const second = screen.getByLabelText('Digit 2');

    fireEvent.change(first, { target: { value: '1' } });

    expect(first).toHaveValue('1');
    expect(second).toHaveFocus();
  });

  it('does not accept non-numeric characters', () => {
    renderModal();

    const first = screen.getByLabelText('Digit 1');

    fireEvent.change(first, { target: { value: 'a' } });

    expect(first).toHaveValue('');
  });

  it('accepts a six-digit pasted OTP', () => {
    renderModal();

    const first = screen.getByLabelText('Digit 1');

    fireEvent.paste(first.parentElement, {
      clipboardData: {
        getData: () => '123456',
      },
    });

    expect(screen.getByLabelText('Digit 1')).toHaveValue('1');
    expect(screen.getByLabelText('Digit 6')).toHaveValue('6');
  });

  it('calls onVerify with the complete OTP', () => {
    renderModal();

    for (let i = 1; i <= 6; i++) {
      fireEvent.change(screen.getByLabelText(`Digit ${i}`), {
        target: { value: String(i) },
      });
    }

    fireEvent.click(
      screen.getByRole('button', { name: 'Confirm & Proceed' })
    );

    expect(onVerify).toHaveBeenCalledWith('123456');
  });

  it('shows verifying state and disables submission', () => {
    renderModal({ isVerifying: true });

    expect(screen.getByText('Verifying...')).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: /Verifying/i })
    ).toBeDisabled();
  });

  it('calls onClose when close button is clicked', () => {
    renderModal();

    fireEvent.click(
      screen.getByRole('button', { name: 'Close modal' })
    );

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('enables resend after 60 seconds', () => {
    renderModal();

    expect(screen.getByText('Resend in 60s')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60000);
    });

    expect(
      screen.getByRole('button', { name: 'Resend Code' })
    ).toBeInTheDocument();
  });

  it('calls onResend when resend button is clicked', () => {
    renderModal();

    act(() => {
      vi.advanceTimersByTime(60000);
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Resend Code' })
    );

    expect(onResend).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Resend in 60s')).toBeInTheDocument();
  });
});
