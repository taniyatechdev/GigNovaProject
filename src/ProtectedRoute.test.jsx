
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

const { mockUseGigNova } = vi.hoisted(() => ({
  mockUseGigNova: vi.fn(),
}));

vi.mock('./context/GigNovaContext', () => ({
  useGigNova: mockUseGigNova,
}));

function LoginTestPage() {
  const location = useLocation();

  return (
    <div>
      Login Page
      <span data-testid="redirect-path">
        {location.state?.from || 'No previous path'}
      </span>
    </div>
  );
}

describe('ProtectedRoute Component', () => {
  beforeEach(() => {
    mockUseGigNova.mockReset();
  });

  it('redirects logged-out users to Login', () => {
    mockUseGigNova.mockReturnValue({ user: null });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Dashboard Page</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginTestPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Page')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard Page')).not.toBeInTheDocument();
  });

  it('preserves the original path during redirect', () => {
    mockUseGigNova.mockReturnValue({ user: null });

    render(
      <MemoryRouter initialEntries={['/payments']}>
        <Routes>
          <Route
            path="/payments"
            element={
              <ProtectedRoute>
                <div>Payment Page</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginTestPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId('redirect-path')).toHaveTextContent('/payments');
  });

  it('allows logged-in users to access protected pages', () => {
    mockUseGigNova.mockReturnValue({
      user: { id: 1, name: 'Test User' },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Dashboard Page</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginTestPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
    expect(screen.queryByText('Login Page')).not.toBeInTheDocument();
  });
});
