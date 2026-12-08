
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Login from './Login';

describe('Login Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the login form correctly', () => {
    render(<Login />);

    expect(
      screen.getByRole('heading', { name: 'Sign In' })
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText('Email or Username')
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText('Password')
    ).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: 'Sign In to Dashboard' })
    ).toBeInTheDocument();
  });

  it('shows validation errors when form is empty', () => {
    render(<Login />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Sign In to Dashboard' })
    );

    expect(
      screen.getByText('Email or username is required.')
    ).toBeInTheDocument();

    expect(
      screen.getByText('Password is required.')
    ).toBeInTheDocument();
  });

  it('allows user to type email and password', () => {
    render(<Login />);

    fireEvent.change(screen.getByLabelText('Email or Username'), {
      target: { value: 'test@example.com' },
    });

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'test-password' },
    });

    expect(
      screen.getByLabelText('Email or Username')
    ).toHaveValue('test@example.com');

    expect(
      screen.getByLabelText('Password')
    ).toHaveValue('test-password');
  });

  it('toggles password visibility', () => {
    render(<Login />);

    const passwordInput = screen.getByLabelText('Password');

    expect(passwordInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Show' }));

    expect(passwordInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));

    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('navigates to signup when Create Account is clicked', () => {
    const onNavigate = vi.fn();

    render(<Login onNavigate={onNavigate} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Create Account with OTP' })
    );

    expect(onNavigate).toHaveBeenCalledWith('signup');
  });

  it('shows loading state while login request is pending', async () => {
    let resolveFetch;

    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise((resolve) => {
        resolveFetch = resolve;
      }))
    );

    render(<Login />);

    fireEvent.change(screen.getByLabelText('Email or Username'), {
      target: { value: 'test@example.com' },
    });

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'test-password' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Sign In to Dashboard' })
    );

    expect(
      await screen.findByRole('button', { name: 'Signing In...' })
    ).toBeDisabled();

    resolveFetch({
      ok: false,
      json: async () => ({ error: 'Demo test completed.' }),
    });

    await waitFor(() => {
      expect(
        screen.getByText('Demo test completed.')
      ).toBeInTheDocument();
    });
  });
});
