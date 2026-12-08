
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import Toast from './Toast';

describe('Toast Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('does not render when message is empty', () => {
    const { container } = render(<Toast message="" onClose={vi.fn()} />);

    expect(container.firstChild).toBeNull();
  });

  it('displays the notification message', () => {
    render(<Toast message="Login successful!" onClose={vi.fn()} />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Login successful!')).toBeInTheDocument();
  });

  it('uses success styling for success notifications', () => {
    render(
      <Toast
        message="Payment successful"
        type="success"
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveClass('auth-toast-success');
  });

  it('uses error styling for error notifications', () => {
    render(
      <Toast
        message="Something went wrong"
        type="error"
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveClass('auth-toast-error');
  });

  it('calls onClose when dismiss button is clicked', () => {
    const onClose = vi.fn();

    render(<Toast message="Hello" onClose={onClose} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Dismiss notification' })
    );

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('automatically closes after the specified duration', () => {
    const onClose = vi.fn();

    render(
      <Toast
        message="Temporary notification"
        duration={2000}
        onClose={onClose}
      />
    );

    act(() => {
      vi.advanceTimersByTime(1999);
    });

    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses info styling by default', () => {
    render(<Toast message="Information" onClose={vi.fn()} />);

    expect(screen.getByRole('alert')).toHaveClass('auth-toast-info');
  });
});
