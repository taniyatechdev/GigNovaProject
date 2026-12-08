
import React from 'react';

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from 'vitest';

import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react';

import {
  GigNovaProvider,
  useGigNova,
} from './GigNovaContext';

// Clean up after every test
afterEach(() => {
  cleanup();
});

// Reset LocalStorage before every test
beforeEach(() => {
  localStorage.clear();
});

// Component for testing GigNova Context
function ContextTestComponent() {
  const {
    user,
    setUser,
    logoutUser,
    gigs,
    addGig,
  } = useGigNova();

  const [actionError, setActionError] = React.useState('');

  const testUser = {
    id: 101,
    name: 'Test User',
    email: 'test@example.com',
  };

  const handleAddGig = () => {
    try {
      addGig({
        title: 'Integration Test Gig',
        description: 'This is a test gig description.',
      });

      setActionError('');
    } catch (error) {
      setActionError(error.message);
    }
  };

  return (
    <div>
      <p data-testid="user-status">
        {user ? user.email : 'Guest'}
      </p>

      <button onClick={() => setUser(testUser)}>
        Login
      </button>

      <button onClick={logoutUser}>
        Logout
      </button>

      <button onClick={handleAddGig}>
        Add Test Gig
      </button>

      <p data-testid="gig-count">
        {gigs.length}
      </p>

      <p data-testid="action-error">
        {actionError}
      </p>

      <ul>
        {gigs.map((gig) => (
          <li key={gig.id}>
            {gig.title}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Render component inside GigNovaProvider
function renderContext() {
  return render(
    <GigNovaProvider>
      <ContextTestComponent />
    </GigNovaProvider>
  );
}

describe('GigNova Context Integration Tests', () => {

  it('starts with Guest when no user is stored', () => {
    renderContext();

    expect(screen.getByTestId('user-status'))
      .toHaveTextContent('Guest');
  });

  it('updates the user after login', async () => {
    renderContext();

    fireEvent.click(
      screen.getByRole('button', { name: 'Login' })
    );

    expect(screen.getByTestId('user-status'))
      .toHaveTextContent('test@example.com');

    await waitFor(() => {
      expect(
        JSON.parse(
          localStorage.getItem('gignovaLoggedIn')
        )
      ).toEqual({
        id: 101,
        name: 'Test User',
        email: 'test@example.com',
      });
    });
  });

  it('logs out the user and saves null in LocalStorage', async () => {
    renderContext();

    fireEvent.click(
      screen.getByRole('button', { name: 'Login' })
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Logout' })
    );

    expect(screen.getByTestId('user-status'))
      .toHaveTextContent('Guest');

    await waitFor(() => {
      expect(
        JSON.parse(
          localStorage.getItem('gignovaLoggedIn')
        )
      ).toBeNull();
    });
  });

  it('restores the saved user when the provider mounts', () => {
    const savedUser = {
      id: 202,
      name: 'Saved User',
      email: 'saved@example.com',
    };

    localStorage.setItem(
      'gignovaLoggedIn',
      JSON.stringify(savedUser)
    );

    renderContext();

    expect(screen.getByTestId('user-status'))
      .toHaveTextContent('saved@example.com');
  });

  it('creates a new gig for a logged-in user', async () => {
    renderContext();

    fireEvent.click(
      screen.getByRole('button', { name: 'Login' })
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Add Test Gig' })
    );

    expect(
      await screen.findByText('Integration Test Gig')
    ).toBeInTheDocument();

    await waitFor(() => {
      const savedGigs = JSON.parse(
        localStorage.getItem('gignovaGigs')
      );

      expect(
        savedGigs.some(
          (gig) => gig.title === 'Integration Test Gig'
        )
      ).toBe(true);
    });
  });

  it('shows an error if addGig is called without login', () => {
    renderContext();

    fireEvent.click(
      screen.getByRole('button', { name: 'Add Test Gig' })
    );

    expect(screen.getByTestId('action-error'))
      .toHaveTextContent(
        'Please log in before posting a gig.'
      );
  });

});
