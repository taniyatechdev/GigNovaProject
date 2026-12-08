
import React from 'react';

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

import {
  render,
  screen,
  cleanup,
} from '@testing-library/react';

import { MemoryRouter } from 'react-router-dom';

import App from './App';
import { GigNovaProvider } from './context/GigNovaContext';

vi.mock('./Navbar', () => ({
  default: () => null,
}));

vi.mock('./Home', () => ({
  default: () => <div>Home Page</div>,
}));

vi.mock('./BrowseGigs', () => ({
  default: () => <div>Browse Gigs Page</div>,
}));

vi.mock('./PostGig', () => ({
  default: () => <div>Post Gig Page</div>,
}));

vi.mock('./About', () => ({
  default: () => <div>About Page</div>,
}));

vi.mock('./Contact', () => ({
  default: () => <div>Contact Page</div>,
}));

vi.mock('./Login', () => ({
  default: () => <div>Login Page</div>,
}));

vi.mock('./signup', () => ({
  default: () => <div>Signup Page</div>,
}));

vi.mock('./Dashboard', () => ({
  default: () => <div>Dashboard Page</div>,
}));

vi.mock('./MyProfile', () => ({
  default: () => <div>Profile Page</div>,
}));

vi.mock('./Projects', () => ({
  default: () => <div>Projects Page</div>,
}));

vi.mock('./Reviews', () => ({
  default: () => <div>Reviews Page</div>,
}));

vi.mock('./Chat', () => ({
  default: () => <div>Chat Page</div>,
}));

vi.mock('./FindFreelancers', () => ({
  default: () => <div>Freelancers Page</div>,
}));

vi.mock('./Invitations', () => ({
  default: () => <div>Invitations Page</div>,
}));

vi.mock('./PaymentCenter', () => ({
  default: () => <div>Payment Center Page</div>,
}));

vi.mock('./FreelancerEarnings', () => ({
  default: () => <div>Earnings Page</div>,
}));

vi.mock('./Notifications', () => ({
  default: () => <div>Notifications Page</div>,
}));

vi.mock('./GigDetailsRoute', () => ({
  default: () => <div>Gig Details Page</div>,
}));

vi.mock('./SavedGigs', () => ({
  default: () => <div>Saved Gigs Page</div>,
}));

vi.mock('./NotFound', () => ({
  default: () => <div>Page Not Found</div>,
}));

vi.mock('./AdminRoute', () => ({
  default: () => <div>Admin Page</div>,
}));

vi.mock('./SupportChat', () => ({
  default: () => null,
}));

// Allow route rendering without authentication in these routing tests
vi.mock('./ProtectedRoute', () => ({
  default: ({ children }) => children,
}));

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <GigNovaProvider>
        <App />
      </GigNovaProvider>
    </MemoryRouter>
  );
}

describe('App Routing Integration', () => {
  it('renders Home page', async () => {
    renderApp('/');
    expect(await screen.findByText('Home Page'))
      .toBeInTheDocument();
  });

  it('renders Browse Gigs page', async () => {
    renderApp('/browse');
    expect(await screen.findByText('Browse Gigs Page'))
      .toBeInTheDocument();
  });

  it('renders Login page', async () => {
    renderApp('/login');
    expect(await screen.findByText('Login Page'))
      .toBeInTheDocument();
  });

  it('renders Signup page', async () => {
    renderApp('/signup');
    expect(await screen.findByText('Signup Page'))
      .toBeInTheDocument();
  });

  it('renders Dashboard route', async () => {
    renderApp('/dashboard');
    expect(await screen.findByText('Dashboard Page'))
      .toBeInTheDocument();
  });

  it('renders Projects route', async () => {
    renderApp('/projects');
    expect(await screen.findByText('Projects Page'))
      .toBeInTheDocument();
  });

  it('renders Payment Center route', async () => {
    renderApp('/payments');
    expect(await screen.findByText('Payment Center Page'))
      .toBeInTheDocument();
  });

  it('renders Admin route', async () => {
    renderApp('/admin');
    expect(await screen.findByText('Admin Page'))
      .toBeInTheDocument();
  });

  it('renders NotFound for unknown routes', async () => {
    renderApp('/unknown-page');
    expect(await screen.findByText('Page Not Found'))
      .toBeInTheDocument();
  });
});
