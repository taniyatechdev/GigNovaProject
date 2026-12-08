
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
  fireEvent,
  waitFor,
  cleanup,
  act,
  within,
} from '@testing-library/react';

import PaymentCenter from './PaymentCenter';

const { mockUseGigNova } = vi.hoisted(() => ({
  mockUseGigNova: vi.fn(),
}));

vi.mock('./context/GigNovaContext', () => ({
  useGigNova: mockUseGigNova,
}));

// Test project
const project = {
  id: 'project-1',
  title: 'GigNova Website',
  clientId: 11,
  clientEmail: 'client@example.com',
  clientName: 'Test Client',
  freelancerId: 22,
  freelancerEmail: 'freelancer@example.com',
  freelancerName: 'Test Freelancer',
  status: 'completed',
  currency: 'INR',
};

// Mock payment quote
const quote = {
  base: 1000,
  lateFee: 0,
  submissionPenalty: 0,
  freelancerPayout: 1000,
  paymentDaysLate: 0,
  submissionDaysLate: 0,
  projectDeadline: null,
  submittedAt: null,
  total: 1000,
  currency: 'INR',
};

// Successful transaction fixture
const transaction = {
  clientKey: 'client@example.com',
  projectId: 'project-1',
  projectTitle: 'GigNova Website',
  transactionId: 'TXN-TEST-101',
  razorpayPaymentId: 'PAY-TEST-101',
  method: 'upi_demo',
  amount: 1000,
  currency: 'INR',
  status: 'paid',
  createdAt: '2026-12-08T10:00:00.000Z',
};

// Mock API response helper
const jsonResponse = (data, ok = true) => ({
  ok,
  json: vi.fn().mockResolvedValue(data),
});

let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn();

  vi.stubGlobal('fetch', fetchMock);

  mockUseGigNova.mockReturnValue({
    user: {
      id: 11,
      name: 'Test Client',
      email: 'client@example.com',
    },
    projects: [project],
    payments: [],
    getPaymentQuote: vi.fn(() => quote),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// Render PaymentCenter
function renderPaymentCenter() {
  return render(<PaymentCenter />);
}

describe('PaymentCenter API Integration Tests', () => {

  // TEST 1: Empty transaction history
  it('loads an empty transaction history from the API', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ payments: [] })
    );

    renderPaymentCenter();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    expect(fetchMock.mock.calls[0][0])
      .toContain('/api/payments?clientKey=');

    expect(
      await screen.findByText('No mock transactions found.')
    ).toBeInTheDocument();
  });

  // TEST 2: Successful transaction history
  it('displays transactions after a successful API response', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        payments: [transaction],
      })
    );

    renderPaymentCenter();

    const table = await screen.findByRole('table');

    expect(
      within(table).getByText('TXN-TEST-101')
    ).toBeInTheDocument();

    expect(
      within(table).getByText('GigNova Website')
    ).toBeInTheDocument();

    expect(
      within(table).getByText('UPI Demo')
    ).toBeInTheDocument();

    expect(
      within(table).getByText('SUCCESSFUL')
    ).toBeInTheDocument();
  });

  // TEST 3: API error and successful retry
  it('shows an API error and clears it after a successful retry', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          { error: 'Temporary server error' },
          false
        )
      )
      .mockResolvedValueOnce(
        jsonResponse({
          payments: [transaction],
        })
      );

    renderPaymentCenter();

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent('Temporary server error');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Refresh',
      })
    );

    const table = await screen.findByRole('table');

    expect(
      within(table).getByText('TXN-TEST-101')
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByRole('alert'))
        .not.toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // TEST 4: Payment order loading state
  it('shows loading state while creating a payment order', async () => {
    let resolveOrder;

    const orderPromise = new Promise((resolve) => {
      resolveOrder = resolve;
    });

    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ payments: [] })
      )
      .mockImplementationOnce(() => orderPromise);

    renderPaymentCenter();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Continue to Mock Payment/,
      })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    expect(
      screen.getByRole('button', {
        name: 'Creating payment order...',
      })
    ).toBeDisabled();

    await act(async () => {
      resolveOrder(
        jsonResponse({
          orderId: 'order-test-101',
          amount: 1000,
          currency: 'INR',
        })
      );

      await orderPromise;
    });

    expect(
      await screen.findByText(
        /Payment order created successfully/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText('order-test-101')
    ).toBeInTheDocument();
  });

  // TEST 5: Payment order API failure
  it('shows an error when payment order creation fails', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ payments: [] })
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { error: 'Order service unavailable' },
          false
        )
      );

    renderPaymentCenter();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Continue to Mock Payment/,
      })
    );

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent('Order service unavailable');
  });

  // TEST 6: Successful payment verification
  it('verifies a successful mock payment and refreshes transaction history', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ payments: [] })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          orderId: 'order-success-101',
          amount: 1000,
          currency: 'INR',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          payment: transaction,
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          payments: [transaction],
        })
      );

    renderPaymentCenter();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Continue to Mock Payment/,
      })
    );

    expect(
      await screen.findByText(
        /Payment order created successfully/
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Simulate Payment Success/,
      })
    );

    expect(
      await screen.findByRole('heading', {
        name: 'Payment Successful',
      })
    ).toBeInTheDocument();

    const verifyCall = fetchMock.mock.calls[2];

    expect(verifyCall[0])
      .toContain('/api/payments/verify');

    expect(
      JSON.parse(verifyCall[1].body)
    ).toMatchObject({
      orderId: 'order-success-101',
      outcome: 'success',
    });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });
  });

  // TEST 7: Failed payment verification
  it('handles a failed mock payment correctly', async () => {
    const failedTransaction = {
      ...transaction,
      transactionId: 'TXN-FAILED-101',
      razorpayPaymentId: 'PAY-FAILED-101',
      status: 'failed',
    };

    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ payments: [] })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          orderId: 'order-failed-101',
          amount: 1000,
          currency: 'INR',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          payment: failedTransaction,
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          payments: [failedTransaction],
        })
      );

    renderPaymentCenter();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Continue to Mock Payment/,
      })
    );

    expect(
      await screen.findByText(
        /Payment order created successfully/
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Simulate Payment Failure/,
      })
    );

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(
      'Simulated payment failure. No money was transferred.'
    );

    const verifyCall = fetchMock.mock.calls[2];

    expect(verifyCall[0])
      .toContain('/api/payments/verify');

    expect(
      JSON.parse(verifyCall[1].body)
    ).toMatchObject({
      orderId: 'order-failed-101',
      outcome: 'failure',
    });

    expect(
      await within(screen.getByRole('table')).findByText(
        'TXN-FAILED-101'
      )
    ).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  // TEST 8: Pending payment verification
  it('handles a pending mock payment correctly', async () => {
    const pendingTransaction = {
      ...transaction,
      transactionId: 'TXN-PENDING-101',
      razorpayPaymentId: 'PAY-PENDING-101',
      status: 'pending',
    };

    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ payments: [] })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          orderId: 'order-pending-101',
          amount: 1000,
          currency: 'INR',
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          payment: pendingTransaction,
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          payments: [pendingTransaction],
        })
      );

    renderPaymentCenter();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Continue to Mock Payment/,
      })
    );

    expect(
      await screen.findByText(
        /Payment order created successfully/
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Simulate Payment Pending/,
      })
    );

    expect(
      await screen.findByText(
        /Payment is pending confirmation/
      )
    ).toBeInTheDocument();

    const verifyCall = fetchMock.mock.calls[2];

    expect(verifyCall[0])
      .toContain('/api/payments/verify');

    expect(
      JSON.parse(verifyCall[1].body)
    ).toMatchObject({
      orderId: 'order-pending-101',
      outcome: 'pending',
    });

    expect(
      await within(screen.getByRole('table')).findByText(
        'TXN-PENDING-101'
      )
    ).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

});
