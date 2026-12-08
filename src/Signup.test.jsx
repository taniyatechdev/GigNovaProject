
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Signup from './Signup';
import { authService } from './services/authService';

// Mock OTP service
vi.mock('./services/authService', () => ({
  authService: {
    requestSignupOtp: vi.fn(),
    verifySignupOtp: vi.fn(),
  },
}));

// Mock OTP modal for controlled integration testing
vi.mock('./OtpModal', () => ({
  default: ({ isOpen, previewOtp, onVerify, email }) => {
    if (!isOpen) return null;

    return (
      <div data-testid="otp-modal">
        <p>OTP verification for {email}</p>
        <button onClick={() => onVerify(previewOtp)}>
          Use demo OTP
        </button>
      </div>
    );
  },
}));

describe('Signup Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    authService.requestSignupOtp.mockResolvedValue({
      previewOtp: '123456',
    });

    authService.verifySignupOtp.mockResolvedValue({});

    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders the signup form correctly', () => {
    render(<Signup onNavigate={vi.fn()} />);

    expect(
      screen.getByRole('heading', { name: 'Create an Account' })
    ).toBeInTheDocument();

    expect(screen.getByLabelText('Full Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Work Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Register As')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm Password')).toBeInTheDocument();
  });

  it('shows validation errors when required fields are empty', () => {
    render(<Signup onNavigate={vi.fn()} />);

    fireEvent.submit(screen.getByRole('button', {
      name: /Verify Email With OTP/i,
    }).closest('form'));

    expect(screen.getByText('Full name is required.')).toBeInTheDocument();
    expect(screen.getByText('Email address is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(
      screen.getByText('Please confirm your password.')
    ).toBeInTheDocument();
  });

  it('does not request OTP for an invalid email', () => {
    render(<Signup onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Work Email'), {
      target: { value: 'invalid-email' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));

    expect(authService.requestSignupOtp).not.toHaveBeenCalled();

    expect(
      screen.getByText('Please enter a valid email address.')
    ).toBeInTheDocument();
  });

  it('requests OTP and opens the OTP modal', async () => {
    render(<Signup onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Work Email'), {
      target: { value: 'test@example.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));

    expect(
      await screen.findByTestId('otp-modal')
    ).toBeInTheDocument();

    expect(authService.requestSignupOtp).toHaveBeenCalledWith(
      'test@example.com'
    );
  });

  it('verifies OTP and enables account registration', async () => {
    render(<Signup onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Work Email'), {
      target: { value: 'test@example.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));

    fireEvent.click(
      await screen.findByRole('button', { name: 'Use demo OTP' })
    );

    expect(authService.verifySignupOtp).toHaveBeenCalledWith(
      'test@example.com',
      '123456'
    );

    expect(
      await screen.findByText('Email confirmed via 6-digit OTP token.')
    ).toBeInTheDocument();

    expect(
      screen.getByRole('button', {
        name: 'Complete Account Registration',
      })
    ).toBeEnabled();
  });

  it('registers a user successfully after OTP verification', async () => {
    const onNavigate = vi.fn();

    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ message: 'Account created' }),
    });

    render(<Signup onNavigate={onNavigate} />);

    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Test User' },
    });

    fireEvent.change(screen.getByLabelText('Work Email'), {
      target: { value: 'TEST@example.com' },
    });

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Test@1234' },
    });

    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'Test@1234' },
    });

    fireEvent.change(screen.getByLabelText('Register As'), {
      target: { value: 'client' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));

    fireEvent.click(
      await screen.findByRole('button', { name: 'Use demo OTP' })
    );

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Complete Account Registration',
      })
    );

    expect(await screen.findByText(
      'Account created successfully! Redirecting to login...'
    )).toBeInTheDocument();

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/users/register'),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'Test User',
          email: 'test@example.com',
          password: 'Test@1234',
          role: 'client',
        }),
      })
    );
  });

  it('shows an error when registration API fails', async () => {
    fetch.mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Email already exists.' }),
    });

    render(<Signup onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Test User' },
    });

    fireEvent.change(screen.getByLabelText('Work Email'), {
      target: { value: 'test@example.com' },
    });

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Test@1234' },
    });

    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'Test@1234' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));

    fireEvent.click(
      await screen.findByRole('button', { name: 'Use demo OTP' })
    );

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Complete Account Registration',
      })
    );

    expect(
      await screen.findByText('Email already exists.')
    ).toBeInTheDocument();
  });
});
