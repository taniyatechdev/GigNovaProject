
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useGigNova } from "./context/GigNovaContext";
import "./PaymentCenter.css";

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/$/, "");

const PAYMENT_METHODS = [
  { value: "upi_demo", label: "UPI Demo", icon: "📱" },
  { value: "card_demo", label: "Card Demo", icon: "💳" },
  { value: "netbanking_demo", label: "Net Banking Demo", icon: "🏦" },
  { value: "wallet_demo", label: "Wallet Demo", icon: "👛" },
];

const same = (a, b) =>
  a != null &&
  b != null &&
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

const currencyOf = (item = {}) => {
  const code = String(
    item.currency || item.bidCurrency || item.budgetCurrency || "INR"
  ).toUpperCase();

  return code === "USD" ? "USD" : "INR";
};

const money = (value, currency = "INR") =>
  new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN");
};

const methodLabel = (method) => {
  const found = PAYMENT_METHODS.find(
    (item) => item.value === String(method || "").toLowerCase()
  );

  return found?.label || String(method || "Mock").toUpperCase();
};

const statusLabel = (status) => {
  const labels = {
    paid: "SUCCESSFUL",
    failed: "FAILED",
    pending: "PENDING",
  };

  return labels[String(status || "").toLowerCase()] || "UNKNOWN";
};

export default function PaymentCenter() {
  const {
    user,
    projects = [],
    payments = [],
    getPaymentQuote,
  } = useGigNova();

  const [selectedId, setSelectedId] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [pendingOrder, setPendingOrder] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [selectedMethod, setSelectedMethod] = useState("upi_demo");

  const clientKey = String(
    user?.email || user?.id || ""
  ).trim().toLowerCase();

  const clientProjects = useMemo(() => {
    if (!user) return [];

    return projects.filter(
      (project) =>
        (
          same(project.clientId, user.id) ||
          same(project.clientId, user.email) ||
          same(project.clientEmail, user.email)
        ) &&
        project.status === "completed"
    );
  }, [projects, user]);

  const selectedProject =
    clientProjects.find((project) =>
      same(project.id, selectedId)
    ) ||
    clientProjects[0] ||
    null;

  const quote = selectedProject
    ? getPaymentQuote?.(selectedProject.id)
    : null;

  const selectedCurrency = currencyOf({
    ...selectedProject,
    currency: quote?.currency || selectedProject?.currency,
  });

  // LOAD TRANSACTION HISTORY
  const refreshTransactions = useCallback(async () => {
    if (!clientKey) return;

    try {
      const response = await fetch(
        `${API_BASE}/api/payments?clientKey=${encodeURIComponent(clientKey)}`
      );

      const data = await response.json();

      if (!response.ok) {
  throw new Error(
    data.error || "Unable to load payment history."
  );
}

// Clear previous error after successful retry
setError("");

setTransactions(
  Array.isArray(data.payments) ? data.payments : []
);
    } catch (err) {
      setError(err.message || "Payment server is unavailable.");
    }
  }, [clientKey]);

  useEffect(() => {
    refreshTransactions();
  }, [refreshTransactions]);

  const myTransactions = useMemo(
    () =>
      transactions.filter(
        (item) =>
          same(item.clientKey, clientKey) &&
          clientProjects.some((project) =>
            same(project.id, item.projectId)
          )
      ),
    [transactions, clientKey, clientProjects]
  );

  const contextPayment = selectedProject
    ? payments.find(
        (item) =>
          same(item.projectId, selectedProject.id) &&
          item.status === "paid" &&
          item.paymentProvider === "mock"
      )
    : null;

  const existingPayment = selectedProject
    ? (
        myTransactions.find(
          (item) =>
            same(item.projectId, selectedProject.id) &&
            item.status === "paid"
        ) || contextPayment
      )
    : null;

  const projectHasProcessedOrder = selectedProject
    ? myTransactions.some(
        (item) =>
          same(item.projectId, selectedProject.id) &&
          ["paid", "failed", "pending"].includes(
            String(item.status || "").toLowerCase()
          )
      )
    : false;

  const filteredHistory = myTransactions.filter((item) => {
    const searchText = search.toLowerCase();

    return (
      String(item.projectTitle || "")
        .toLowerCase()
        .includes(searchText) ||
      String(
        item.transactionId || item.razorpayPaymentId || ""
      )
        .toLowerCase()
        .includes(searchText) ||
      methodLabel(item.method).toLowerCase().includes(searchText) ||
      String(item.status || "").toLowerCase().includes(searchText)
    );
  });

  const totalPaid = myTransactions
    .filter((item) => item.status === "paid")
    .reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0
    );

  const pendingCount = myTransactions.filter(
    (item) => item.status === "pending"
  ).length;

  const failedCount = myTransactions.filter(
    (item) => item.status === "failed"
  ).length;

  // STEP 1: CREATE PAYMENT ORDER
  const handlePayment = async () => {
    if (!selectedProject || !quote || loading) return;

    if (existingPayment) {
      setError("A successful payment is already recorded for this project.");
      return;
    }

    if (projectHasProcessedOrder) {
      setError(
        "A payment transaction has already been processed for this project."
      );
      return;
    }

    if (pendingOrder) {
      setError("Please complete or cancel the pending checkout first.");
      return;
    }

    if (!PAYMENT_METHODS.some((item) => item.value === selectedMethod)) {
      setError("Please select a valid demo payment method.");
      return;
    }

    if (selectedCurrency !== "INR") {
      setError("Mock payments currently support INR projects only.");
      return;
    }

    const amount = Number(quote.total);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("The project payment amount is invalid.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccessMessage("");

    try {
      const orderResponse = await fetch(
        `${API_BASE}/api/payments/create-order`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId: selectedProject.id,
            projectTitle: selectedProject.title,
            clientKey,
            freelancerKey: String(
              selectedProject.freelancerEmail ||
              selectedProject.freelancerId ||
              ""
            ).trim().toLowerCase(),
            freelancerName:
              selectedProject.freelancerName || "Freelancer",
            amount,
            currency: "INR",
            method: selectedMethod,
            quote: {
              base: quote.base,
              lateFee: quote.lateFee,
              submissionPenalty: quote.submissionPenalty,
              freelancerPayout: quote.freelancerPayout,
              paymentDaysLate: quote.paymentDaysLate,
              submissionDaysLate: quote.submissionDaysLate,
              projectDeadline: quote.projectDeadline,
              submittedAt: quote.submittedAt,
            },
          }),
        }
      );

      const orderData = await orderResponse.json();

      if (!orderResponse.ok) {
        throw new Error(
          orderData.error || "Unable to create payment order."
        );
      }

      setPendingOrder({
        orderId: orderData.orderId,
        amount: orderData.amount,
        currency: orderData.currency,
        projectId: selectedProject.id,
        method: selectedMethod,
      });

      setSuccessMessage(
        "Payment order created successfully. Choose a test result below."
      );
    } catch (err) {
      setError(err.message || "Unable to create payment order.");
    } finally {
      setLoading(false);
    }
  };

  // STEP 2: SIMULATE PAYMENT RESULT
  const completeMockPayment = async (outcome) => {
    if (!pendingOrder || loading) return;

    if (!["success", "failure", "pending"].includes(outcome)) {
      setError("Invalid mock payment result.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch(
        `${API_BASE}/api/payments/verify`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            orderId: pendingOrder.orderId,
            outcome,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to process mock payment."
        );
      }

      if (data.payment) {
        setTransactions((current) => [
          data.payment,
          ...current.filter(
            (item) =>
              item.razorpayPaymentId !== data.payment.razorpayPaymentId
          ),
        ]);
      }

      setPendingOrder(null);

await refreshTransactions();

if (outcome === "success") {
  setSuccessMessage(
    "Payment successful! Transaction saved in MySQL."
  );
} else if (outcome === "failure") {
  setError(
    "Simulated payment failure. No money was transferred."
  );
} else {
  setSuccessMessage(
    "Payment is pending confirmation. The pending transaction has been saved in MySQL."
  );
}
    } catch (err) {
      setError(err.message || "Payment processing failed.");
    } finally {
      setLoading(false);
    }
  };

  const cancelPendingPayment = () => {
    if (loading) return;

    setPendingOrder(null);
    setError("");
    setSuccessMessage("Unprocessed mock checkout cancelled.");
  };

  // PRINT RECEIPT
  const printReceipt = (transaction) => {
    const win = window.open("", "_blank", "width=850,height=700");

    if (!win) {
      setError("Allow popups to print the receipt.");
      return;
    }

    const doc = win.document;
    doc.title = "GigNova Payment Receipt";

    const style = doc.createElement("style");

    style.textContent = `
      body {
        font-family: Arial, sans-serif;
        padding: 40px;
        color: #263b2e;
      }
      h1 { color: #398b58; }
      .row {
        display: flex;
        justify-content: space-between;
        gap: 20px;
        padding: 14px 0;
        border-bottom: 1px solid #e5ece6;
      }
      .row strong {
        text-align: right;
        overflow-wrap: anywhere;
      }
      .notice {
        background: #fff3dc;
        padding: 16px;
        border-radius: 10px;
        margin-top: 25px;
        line-height: 1.6;
      }
    `;

    doc.head.appendChild(style);

    const heading = doc.createElement("h1");
    heading.textContent = "GigNova";
    doc.body.appendChild(heading);

    const subtitle = doc.createElement("h2");
    subtitle.textContent = "Mock Payment Receipt";
    doc.body.appendChild(subtitle);

    const addRow = (label, value) => {
      const row = doc.createElement("div");
      row.className = "row";

      const left = doc.createElement("span");
      left.textContent = label;

      const right = doc.createElement("strong");
      right.textContent = String(value ?? "—");

      row.append(left, right);
      doc.body.appendChild(row);
    };

    const currency = transaction.currency || "INR";

    addRow("Project", transaction.projectTitle);
    addRow("Project ID", transaction.projectId);
    addRow(
      "Transaction ID",
      transaction.transactionId || transaction.razorpayPaymentId
    );
    addRow("Order ID", transaction.razorpayOrderId || "—");
    addRow("Payment Method", methodLabel(transaction.method));
    addRow(
      "Project Amount",
      money(transaction.base ?? transaction.baseAmount, currency)
    );
    addRow(
      "Client Late-Payment Fee",
      money(transaction.lateFee, currency)
    );
    addRow(
      "Freelancer Late-Submission Penalty",
      money(transaction.submissionPenalty, currency)
    );
    addRow(
      "Freelancer Net Payout",
      money(transaction.freelancerPayout, currency)
    );
    addRow(
      "Total Paid by Client",
      money(transaction.amount, currency)
    );
    addRow(
      "Payment Date",
      formatDate(transaction.createdAt || transaction.paidAt)
    );
    addRow("Status", statusLabel(transaction.status));
    addRow("Payment Provider", "GigNova Mock Gateway");

    const notice = doc.createElement("p");
    notice.className = "notice";
    notice.textContent =
      "This is a simulated payment transaction for the GigNova educational project. No real money was transferred.";

    doc.body.appendChild(notice);

    win.focus();
    win.print();
  };

  return (
    <div className="gn-payment-page">
      <header className="gn-payment-heading">
        <div>
          <span className="gn-payment-eyebrow">
            GIGNOVA FINANCE
          </span>
          <h1>Payment Center</h1>
          <p>
            MySQL-backed Mock Payment Gateway · Payment simulation
          </p>
        </div>

        <span className="gn-demo-badge">
          MOCK TEST MODE
        </span>
      </header>

      <div className="gn-stats-grid">
        <div className="gn-stat-card">
          <span>Approved Projects</span>
          <h2>{clientProjects.length}</h2>
          <small>Ready for payment</small>
        </div>

        <div className="gn-stat-card">
          <span>Transactions</span>
          <h2>{myTransactions.length}</h2>
          <small>Stored in MySQL</small>
        </div>

        <div className="gn-stat-card">
          <span>Total Successful Payments</span>
          <h2>{money(totalPaid, "INR")}</h2>
          <small>Simulated payments only</small>
        </div>

        <div className="gn-stat-card">
          <span>Pending Payments</span>
          <h2>{pendingCount}</h2>
          <small>Awaiting confirmation</small>
        </div>

        <div className="gn-stat-card">
          <span>Failed Payments</span>
          <h2>{failedCount}</h2>
          <small>Simulated failures</small>
        </div>
      </div>

      <div className="gn-payment-layout">
        <aside className="gn-payment-panel">
          <h3>Approved Projects</h3>

          {clientProjects.length === 0 ? (
            <p className="gn-payment-muted">
              No approved projects found.
            </p>
          ) : (
            clientProjects.map((project) => {
              const paid = myTransactions.some(
                (item) =>
                  same(item.projectId, project.id) &&
                  item.status === "paid"
              );

              return (
                <button
                  key={project.id}
                  type="button"
                  className={`gn-payment-project ${
                    same(project.id, selectedProject?.id)
                      ? "active"
                      : ""
                  }`}
                  onClick={() => {
                    setSelectedId(project.id);
                    setPendingOrder(null);
                    setError("");
                    setSuccessMessage("");
                  }}
                  disabled={loading}
                >
                  <strong>{project.title}</strong>
                  <small>
                    Freelancer: {project.freelancerName || "Assigned"}
                  </small>
                  <small>
                    Currency: {currencyOf(project)}
                  </small>
                  <span>
                    {paid ? "✓ Payment Recorded" : "✓ Work Approved"}
                  </span>
                </button>
              );
            })
          )}
        </aside>

        <main className="gn-payment-panel">
          {!selectedProject ? (
            <div className="gn-payment-empty">
              <h2>No Invoice Available</h2>
              <p>
                Approve freelancer work first to enable payment.
              </p>
            </div>
          ) : (
            <>
              <div className="gn-payment-invoice-top">
                <div>
                  <span className="gn-payment-eyebrow">
                    PROJECT INVOICE
                  </span>
                  <h2>{selectedProject.title}</h2>
                  <p>ID: {selectedProject.id}</p>
                </div>

                <span className="gn-payment-status">
                  Work Approved ✓
                </span>
              </div>

              <div className="gn-payment-details">
                <div>
                  <span>Client</span>
                  <strong>
                    {selectedProject.clientName || "Client"}
                  </strong>
                </div>

                <div>
                  <span>Freelancer</span>
                  <strong>
                    {selectedProject.freelancerName || "Freelancer"}
                  </strong>
                </div>

                <div>
                  <span>Currency</span>
                  <strong>{selectedCurrency}</strong>
                </div>
              </div>

              <div className="gn-payment-summary">
                <div>
                  <span>Project Amount</span>
                  <strong>
                    {money(quote?.base, selectedCurrency)}
                  </strong>
                </div>

                <div>
                  <span>Client Late-Payment Fee</span>
                  <strong>
                    {money(quote?.lateFee, selectedCurrency)}
                  </strong>
                </div>

                <div className="gn-payment-total">
                  <span>Total Payable by Client</span>
                  <strong>
                    {money(quote?.total, selectedCurrency)}
                  </strong>
                </div>
              </div>

              <div className="gn-payment-summary gn-freelancer-payout-summary">
                <h3>Freelancer Payout Breakdown</h3>

                <div>
                  <span>Project Amount</span>
                  <strong>
                    {money(quote?.base, selectedCurrency)}
                  </strong>
                </div>

                <div>
                  <span>Late-Submission Penalty</span>
                  <strong>
                    − {money(
                      quote?.submissionPenalty || 0,
                      selectedCurrency
                    )}
                  </strong>
                </div>

                <div className="gn-payment-total">
                  <span>Freelancer Net Payout</span>
                  <strong>
                    {money(
                      quote?.freelancerPayout ?? quote?.base,
                      selectedCurrency
                    )}
                  </strong>
                </div>

                <p className="gn-payment-muted">
                  The freelancer penalty is deducted from the
                  freelancer payout. It does not increase the
                  client's bill.
                </p>
              </div>

              {existingPayment ? (
                <div className="gn-payment-success">
                  <div className="gn-success-icon">✓</div>
                  <h3>Payment Successful</h3>
                  <p>
                    GigNova Mock Gateway recorded this payment
                    in MySQL.
                  </p>

                  <div className="gn-transaction-details">
                    <div>
                      <span>Transaction ID</span>
                      <strong>
                        {existingPayment.transactionId ||
                          existingPayment.razorpayPaymentId}
                      </strong>
                    </div>

                    <div>
                      <span>Amount Paid</span>
                      <strong>
                        {money(
                          existingPayment.amount,
                          existingPayment.currency || selectedCurrency
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>Payment Method</span>
                      <strong>{methodLabel(existingPayment.method)}</strong>
                    </div>

                    <div>
                      <span>Freelancer Net Payout</span>
                      <strong>
                        {money(
                          existingPayment.freelancerPayout,
                          selectedCurrency
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>Date</span>
                      <strong>
                        {formatDate(
                          existingPayment.createdAt ||
                          existingPayment.paidAt
                        )}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="gn-payment-secondary"
                    onClick={() => printReceipt(existingPayment)}
                  >
                    🧾 Print Payment Receipt
                  </button>
                </div>
              ) : (
                <>
                  {projectHasProcessedOrder && (
                    <div className="gn-payment-summary">
                      <h3>Previous Payment Attempt</h3>
                      <p>
                        A payment transaction has already been recorded
                        for this project. Check Transaction History
                        for its current status.
                      </p>
                    </div>
                  )}

                  {!pendingOrder &&
                    !projectHasProcessedOrder && (
                    <div className="gn-payment-summary">
                      <h3>Select Demo Payment Method</h3>

                      <div className="gn-payment-methods">
                        {PAYMENT_METHODS.map((method) => (
                          <label
                            key={method.value}
                            className={`gn-payment-method ${
                              selectedMethod === method.value
                                ? "active"
                                : ""
                            }`}
                          >
                            <input
                              type="radio"
                              name="paymentMethod"
                              value={method.value}
                              checked={selectedMethod === method.value}
                              onChange={() => {
                                setSelectedMethod(method.value);
                                setError("");
                              }}
                            />
                            <span>{method.icon}</span>
                            <strong>{method.label}</strong>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="gn-payment-security">
                    <span>🔒</span>
                    <div>
                      <strong>GigNova Mock Payment Gateway</strong>
                      <p>
                        This is a simulated payment system connected
                        to your Node.js backend and MySQL database.
                        No card details or real money are involved.
                      </p>
                    </div>
                  </div>

                  {selectedCurrency !== "INR" && (
                    <div className="gn-api-error" role="alert">
                      Mock payments currently support INR projects only.
                    </div>
                  )}

                  {error && (
                    <div className="gn-api-error" role="alert">
                      ⚠ {error}
                    </div>
                  )}

                  {successMessage && (
                    <div className="gn-payment-success" role="status">
                      {successMessage}
                    </div>
                  )}

                  {!pendingOrder && !projectHasProcessedOrder ? (
                    <button
                      type="button"
                      className="gn-payment-primary"
                      disabled={
                        loading ||
                        !quote ||
                        selectedCurrency !== "INR"
                      }
                      onClick={handlePayment}
                    >
                      {loading
                        ? "Creating payment order..."
                        : `Continue to Mock Payment ${money(
                            quote?.total,
                            selectedCurrency
                          )} →`}
                    </button>
                  ) : pendingOrder ? (
                    <div className="gn-payment-summary">
                      <h3>Mock Payment Checkout</h3>

                      <p>
                        Order ID: <code>{pendingOrder.orderId}</code>
                      </p>

                      <div>
                        <span>Payment Method</span>
                        <strong>
                          {methodLabel(pendingOrder.method)}
                        </strong>
                      </div>

                      <div>
                        <span>Payment Amount</span>
                        <strong>
                          {money(
                            pendingOrder.amount,
                            pendingOrder.currency
                          )}
                        </strong>
                      </div>

                      <p className="gn-payment-muted">
                        Choose a simulated outcome. No real payment
                        will be made.
                      </p>

                      <button
                        type="button"
                        className="gn-payment-primary"
                        disabled={loading}
                        onClick={() => completeMockPayment("success")}
                      >
                        {loading
                          ? "Processing..."
                          : "✓ Simulate Payment Success"}
                      </button>

                      <button
                        type="button"
                        className="gn-payment-secondary"
                        disabled={loading}
                        onClick={() => completeMockPayment("failure")}
                      >
                        ✕ Simulate Payment Failure
                      </button>

                      <button
                        type="button"
                        className="gn-payment-secondary"
                        disabled={loading}
                        onClick={() => completeMockPayment("pending")}
                      >
                        ⏳ Simulate Payment Pending
                      </button>

                      <button
                        type="button"
                        className="gn-payment-secondary"
                        disabled={loading}
                        onClick={cancelPendingPayment}
                      >
                        Cancel Checkout
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </>
          )}
        </main>
      </div>

      <section className="gn-payment-panel gn-payment-history">
        <div className="gn-history-heading">
          <div>
            <h2>Transaction History</h2>
            <p>Backend-stored Mock Gateway transactions</p>
          </div>

          <span className="gn-demo-badge">
            MOCK MODE
          </span>
        </div>

        <div className="gn-history-filters">
          <input
            type="text"
            placeholder="Search project, transaction, method or status..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <button
            type="button"
            className="gn-payment-secondary"
            onClick={refreshTransactions}
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="gn-history-empty">
            No mock transactions found.
          </div>
        ) : (
          <div className="gn-payment-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Transaction ID</th>
                  <th>Project</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Receipt</th>
                </tr>
              </thead>

              <tbody>
                {filteredHistory.map((item) => (
                  <tr
                    key={
                      item.razorpayPaymentId ||
                      item.transactionId
                    }
                  >
                    <td>
                      <code>
                        {item.transactionId ||
                          item.razorpayPaymentId}
                      </code>
                    </td>

                    <td>{item.projectTitle}</td>

                    <td>{methodLabel(item.method)}</td>

                    <td>
                      {money(item.amount, item.currency || "INR")}
                    </td>

                    <td>
                      <span
                        className={`gn-history-status gn-status-${String(
                          item.status || "unknown"
                        ).toLowerCase()}`}
                      >
                        {statusLabel(item.status)}
                      </span>
                    </td>

                    <td>{formatDate(item.createdAt)}</td>

                    <td>
                      {item.status === "paid" ? (
                        <button
                          type="button"
                          className="gn-receipt-btn"
                          onClick={() => printReceipt(item)}
                        >
                          Receipt
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="gn-payment-disclaimer">
        GigNova MOCK PAYMENT MODE. All transactions are simulated
        for educational demonstration. No real money is transferred.
      </p>
    </div>
  );
}
