
import React, { useCallback, useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
const PAGE_SIZE = 8;

async function fetchJSON(url, options = {}) {
  const response = await fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Unable to load data.");
  }

  return data;
}

// PAYMENT METHOD LABELS
function formatPaymentMethod(method) {
  const methods = {
    upi_demo: "UPI Demo",
    card_demo: "Card Demo",
    netbanking_demo: "Net Banking Demo",
    wallet_demo: "Wallet Demo",
    mock: "Mock Gateway"
  };

  return methods[String(method || "").toLowerCase()] || "Unknown";
}

export default function AdminDashboard({ onLogout }) {
  const [admin, setAdmin] = useState(null);
  const [payments, setPayments] = useState([]);
  const [users, setUsers] = useState([]);
  const [conversations, setConversations] = useState([]);

  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");

  const [paymentPage, setPaymentPage] = useState(1);
  const [userPage, setUserPage] = useState(1);

  const [selectedPayment, setSelectedPayment] = useState(null);

  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [userActionMessage, setUserActionMessage] = useState("");
  const [userActionError, setUserActionError] = useState("");

  const [selectedConversation, setSelectedConversation] = useState(null);
  const [supportMessages, setSupportMessages] = useState([]);
  const [supportReply, setSupportReply] = useState("");
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportError, setSupportError] = useState("");
  const [supportNotice, setSupportNotice] = useState("");

  // LOAD ADMIN DASHBOARD DATA
  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [adminData, paymentData, userData, supportData] =
        await Promise.all([
          fetchJSON(`${API_BASE}/api/admin/me`),
          fetchJSON(`${API_BASE}/api/admin/payments`),
          fetchJSON(`${API_BASE}/api/admin/users`),
          fetchJSON(`${API_BASE}/api/admin/support/conversations`)
        ]);

      setAdmin(adminData.admin || adminData);

      setPayments(
        Array.isArray(paymentData)
          ? paymentData
          : paymentData.payments || []
      );

      setUsers(
        Array.isArray(userData)
          ? userData
          : userData.users || []
      );

      setConversations(supportData.conversations || []);
    } catch (err) {
      setError(err.message || "Unable to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // LOAD SUPPORT MESSAGES
  const loadSupportMessages = useCallback(async (conversation) => {
    if (!conversation) return;

    setSelectedConversation(conversation);
    setSupportLoading(true);
    setSupportError("");
    setSupportNotice("");

    try {
      const data = await fetchJSON(
        `${API_BASE}/api/admin/support/conversations/${conversation.id}/messages`
      );

      setSupportMessages(data.messages || []);
    } catch (err) {
      setSupportError(err.message);
    } finally {
      setSupportLoading(false);
    }
  }, []);

  // DASHBOARD STATISTICS
  const totalPayments = payments.length;

  const successfulPayments = payments.filter(
    p => p.status?.toLowerCase() === "paid"
  ).length;

  const pendingPayments = payments.filter(
    p => p.status?.toLowerCase() === "pending"
  ).length;

  const failedPayments = payments.filter(
    p => p.status?.toLowerCase() === "failed"
  ).length;

  const totalRevenue = payments
    .filter(p => p.status?.toLowerCase() === "paid")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const totalUsers = users.length;

  const totalClients = users.filter(
    u => u.role?.toLowerCase() === "client"
  ).length;

  const totalFreelancers = users.filter(
    u => u.role?.toLowerCase() === "freelancer"
  ).length;

  const activeUsers = users.filter(
    u => u.is_active === true || Number(u.is_active) === 1
  ).length;

  const inactiveUsers = totalUsers - activeUsers;

  const waitingSupport = conversations.filter(
    c => c.status === "waiting_admin"
  ).length;

  // PAYMENT SEARCH, FILTER AND SORT
  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();

    return payments
      .filter(p => {
        const vals = [
          p.transactionId,
          p.clientKey,
          p.freelancerKey,
          p.projectTitle,
          p.razorpayPaymentId,
          p.method,
          formatPaymentMethod(p.method)
        ];

        return (
          (!q ||
            vals.some(v =>
              String(v || "").toLowerCase().includes(q)
            )) &&
          (statusFilter === "all" ||
            p.status?.toLowerCase() === statusFilter)
        );
      })
      .sort((a, b) => {
        const da = new Date(a.createdAt || 0).getTime();
        const db = new Date(b.createdAt || 0).getTime();

        return sortOrder === "oldest" ? da - db : db - da;
      });
  }, [payments, search, statusFilter, sortOrder]);

  // USER SEARCH, FILTER AND SORT
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();

    return users
      .filter(u => {
        const vals = [u.name, u.email, u.username, u.role];

        const active =
          u.is_active === true || Number(u.is_active) === 1;

        return (
          (!q ||
            vals.some(v =>
              String(v || "").toLowerCase().includes(q)
            )) &&
          (roleFilter === "all" ||
            u.role?.toLowerCase() === roleFilter) &&
          (statusFilter === "all" ||
            (statusFilter === "active" && active) ||
            (statusFilter === "inactive" && !active))
        );
      })
      .sort((a, b) => {
        if (sortOrder === "name") {
          return String(a.name || "").localeCompare(
            String(b.name || "")
          );
        }

        const da = new Date(a.created_at || 0).getTime();
        const db = new Date(b.created_at || 0).getTime();

        return sortOrder === "oldest" ? da - db : db - da;
      });
  }, [users, search, roleFilter, statusFilter, sortOrder]);

  // PAGINATION
  const paymentTotalPages = Math.max(
    1,
    Math.ceil(filteredPayments.length / PAGE_SIZE)
  );

  const userTotalPages = Math.max(
    1,
    Math.ceil(filteredUsers.length / PAGE_SIZE)
  );

  const visiblePayments = filteredPayments.slice(
    (paymentPage - 1) * PAGE_SIZE,
    paymentPage * PAGE_SIZE
  );

  const visibleUsers = filteredUsers.slice(
    (userPage - 1) * PAGE_SIZE,
    userPage * PAGE_SIZE
  );

  function resetFilters() {
    setSearch("");
    setStatusFilter("all");
    setRoleFilter("all");
    setSortOrder("newest");
    setPaymentPage(1);
    setUserPage(1);
  }

  // ACTIVATE / DEACTIVATE USER
  async function handleToggleUser(user) {
    const active =
      user.is_active === true || Number(user.is_active) === 1;

    const next = !active;

    if (
      !window.confirm(
        `Are you sure you want to ${
          next ? "activate" : "deactivate"
        } ${user.name}?`
      )
    ) {
      return;
    }

    setUpdatingUserId(user.id);
    setUserActionMessage("");
    setUserActionError("");

    try {
      const data = await fetchJSON(
        `${API_BASE}/api/admin/users/${user.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ is_active: next })
        }
      );

      setUsers(prev =>
        prev.map(item =>
          item.id === user.id
            ? { ...item, is_active: next }
            : item
        )
      );

      setUserActionMessage(
        data.message || "User status updated."
      );
    } catch (err) {
      setUserActionError(err.message);
    } finally {
      setUpdatingUserId(null);
    }
  }

  // SEND ADMIN SUPPORT REPLY
  async function sendAdminReply(event) {
    event.preventDefault();

    if (!selectedConversation || !supportReply.trim()) {
      return;
    }

    setSupportLoading(true);
    setSupportError("");
    setSupportNotice("");

    try {
      await fetchJSON(
        `${API_BASE}/api/admin/support/conversations/${selectedConversation.id}/reply`,
        {
          method: "POST",
          body: JSON.stringify({
            message: supportReply.trim()
          })
        }
      );

      setSupportReply("");
      setSupportNotice("Reply sent successfully.");

      await loadSupportMessages({
        ...selectedConversation,
        status: "admin"
      });

      const data = await fetchJSON(
        `${API_BASE}/api/admin/support/conversations`
      );

      setConversations(data.conversations || []);
    } catch (err) {
      setSupportError(err.message);
    } finally {
      setSupportLoading(false);
    }
  }

  // UPDATE SUPPORT STATUS
  async function updateConversationStatus(status) {
    if (!selectedConversation) return;

    setSupportLoading(true);
    setSupportError("");
    setSupportNotice("");

    try {
      await fetchJSON(
        `${API_BASE}/api/admin/support/conversations/${selectedConversation.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status })
        }
      );

      setSelectedConversation(prev => ({
        ...prev,
        status
      }));

      const data = await fetchJSON(
        `${API_BASE}/api/admin/support/conversations`
      );

      setConversations(data.conversations || []);

      setSupportNotice(
        `Conversation status changed to ${status.replace("_", " ")}.`
      );
    } catch (err) {
      setSupportError(err.message);
    } finally {
      setSupportLoading(false);
    }
  }

  // LOADING SCREEN
  if (loading) {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <h2>Loading GigNova Admin...</h2>
          <p>Fetching dashboard information from MySQL.</p>
        </div>
      </main>
    );
  }

  // ERROR SCREEN
  if (error) {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <h2>Dashboard Error</h2>
          <p style={{ color: "#b42318" }}>{error}</p>

          <div style={buttonRow}>
            <button style={primaryButton} onClick={loadDashboard}>
              Retry
            </button>

            <button style={secondaryButton} onClick={onLogout}>
              Back to Login
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main style={pageStyle}>
      {/* HEADER */}
      <header style={headerStyle}>
        <div>
          <h1 style={{ marginBottom: 5 }}>
            GigNova Admin Panel
          </h1>

          <p style={{ color: "#667085", margin: 0 }}>
            Welcome, {admin?.email || "Administrator"}
          </p>
        </div>

        <div style={buttonRow}>
          <button style={secondaryButton} onClick={loadDashboard}>
            Refresh Data
          </button>

          <button style={primaryButton} onClick={onLogout}>
            Logout
          </button>
        </div>
      </header>

      {/* NAVIGATION */}
      <nav style={tabsStyle} aria-label="Admin navigation">
        {[
          ["overview", "Overview"],
          ["users", "User Management"],
          ["payments", "Payment Management"],
          ["support", "Support Chats"]
        ].map(([value, label]) => (
          <button
            key={value}
            onClick={() => {
              setActiveTab(value);
              resetFilters();
            }}
            style={{
              ...tabButton,
              ...(activeTab === value ? activeTabButton : {})
            }}
          >
            {label}
            {value === "support" && waitingSupport > 0
              ? ` (${waitingSupport})`
              : ""}
          </button>
        ))}
      </nav>

      {/* OVERVIEW */}
      {activeTab === "overview" && (
        <>
          <h2 style={sectionTitle}>Platform Overview</h2>

          <section style={gridStyle}>
            <StatCard
              title="Total Users"
              value={totalUsers}
              description="Registered accounts"
            />

            <StatCard
              title="Total Clients"
              value={totalClients}
              description="Client accounts"
            />

            <StatCard
              title="Total Freelancers"
              value={totalFreelancers}
              description="Freelancer accounts"
            />

            <StatCard
              title="Active Users"
              value={activeUsers}
              description="Currently active accounts"
            />

            <StatCard
              title="Total Payments"
              value={totalPayments}
              description="Database payment records"
            />

            <StatCard
              title="Total Revenue"
              value={`₹${totalRevenue.toLocaleString("en-IN")}`}
              description="Successful payments only"
            />

            <StatCard
              title="Successful Payments"
              value={successfulPayments}
              description="Payments marked paid"
            />

            <StatCard
              title="Pending Payments"
              value={pendingPayments}
              description="Awaiting completion"
            />

            <StatCard
              title="Waiting Support"
              value={waitingSupport}
              description="Users requesting admin help"
            />
          </section>

          <section style={cardStyle}>
            <h2>Platform Summary</h2>

            <div style={summaryGrid}>
              <SummaryItem
                label="Active Accounts"
                value={activeUsers}
              />

              <SummaryItem
                label="Inactive Accounts"
                value={inactiveUsers}
              />

              <SummaryItem
                label="Failed Payments"
                value={failedPayments}
              />

              <SummaryItem
                label="Payment Success Rate"
                value={
                  totalPayments
                    ? `${Math.round(
                        (successfulPayments / totalPayments) * 100
                      )}%`
                    : "0%"
                }
              />
            </div>
          </section>

          <section style={cardStyle}>
            <h2>Admin Account</h2>
            <p><strong>Email:</strong> {admin?.email}</p>
            <p><strong>Session:</strong> Active</p>
            <p>
              <strong>Authentication:</strong> MySQL-backed admin session
            </p>
            <p><strong>Database:</strong> MySQL</p>
          </section>
        </>
      )}

      {/* USER MANAGEMENT */}
      {activeTab === "users" && (
        <section style={cardStyle}>
          <h2>User Management</h2>

          <p style={mutedText}>
            View and manage registered clients and freelancers.
          </p>

          {userActionMessage && (
            <p style={successMessageStyle} role="status">
              {userActionMessage}
            </p>
          )}

          {userActionError && (
            <p style={errorMessageStyle} role="alert">
              {userActionError}
            </p>
          )}

          <div style={filterStyle}>
            <input
              type="search"
              placeholder="Search name, email or username..."
              value={search}
              onChange={e => {
                setSearch(e.target.value);
                setUserPage(1);
              }}
              style={inputStyle}
            />

            <select
              value={roleFilter}
              onChange={e => {
                setRoleFilter(e.target.value);
                setUserPage(1);
              }}
              style={inputStyle}
            >
              <option value="all">All Roles</option>
              <option value="client">Clients</option>
              <option value="freelancer">Freelancers</option>
            </select>

            <select
              value={statusFilter}
              onChange={e => {
                setStatusFilter(e.target.value);
                setUserPage(1);
              }}
              style={inputStyle}
            >
              <option value="all">All Account Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <select
              value={sortOrder}
              onChange={e => {
                setSortOrder(e.target.value);
                setUserPage(1);
              }}
              style={inputStyle}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Name A-Z</option>
            </select>

            <button style={secondaryButton} onClick={resetFilters}>
              Clear Filters
            </button>
          </div>

          <p style={mutedText}>
            Showing {visibleUsers.length} of {filteredUsers.length} users
          </p>

          {!filteredUsers.length ? (
            <EmptyState message="No matching registered users found." />
          ) : (
            <>
              <div style={tableWrapper}>
                <table style={tableStyle}>
                  <thead>
                    <tr>
                      {[
                        "ID",
                        "Name",
                        "Email",
                        "Role",
                        "Account Status",
                        "Registered On",
                        "Last Login",
                        "Action"
                      ].map(h => (
                        <th key={h} style={cellStyle}>{h}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {visibleUsers.map(user => {
                      const active =
                        user.is_active === true ||
                        Number(user.is_active) === 1;

                      return (
                        <tr key={user.id}>
                          <td style={cellStyle}>{user.id}</td>
                          <td style={cellStyle}>{user.name}</td>
                          <td style={cellStyle}>{user.email}</td>

                          <td style={cellStyle}>
                            <span style={roleBadge(user.role)}>
                              {user.role || "Unknown"}
                            </span>
                          </td>

                          <td style={cellStyle}>
                            <span style={statusBadge(active ? "active" : "inactive")}>
                              {active ? "Active" : "Inactive"}
                            </span>
                          </td>

                          <td style={cellStyle}>
                            {formatDate(user.created_at)}
                          </td>

                          <td style={cellStyle}>
                            {formatDate(user.last_login)}
                          </td>

                          <td style={cellStyle}>
                            <button
                              style={{
                                ...smallButton,
                                background: active ? "#a83232" : "#245c45",
                                opacity: updatingUserId === user.id ? 0.6 : 1
                              }}
                              disabled={updatingUserId === user.id}
                              onClick={() => handleToggleUser(user)}
                            >
                              {updatingUserId === user.id
                                ? "Updating..."
                                : active
                                  ? "Deactivate"
                                  : "Activate"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={userPage}
                totalPages={userTotalPages}
                onPageChange={setUserPage}
              />
            </>
          )}
        </section>
      )}

      {/* PAYMENT MANAGEMENT */}
      {activeTab === "payments" && (
        <section style={cardStyle}>
          <h2>Payment Management</h2>

          <p style={mutedText}>
            Search, filter, sort and inspect payment records.
          </p>

          <div style={filterStyle}>
            <input
              type="search"
              placeholder="Search transaction, client, freelancer, project or method..."
              value={search}
              onChange={e => {
                setSearch(e.target.value);
                setPaymentPage(1);
              }}
              style={inputStyle}
            />

            <select
              value={statusFilter}
              onChange={e => {
                setStatusFilter(e.target.value);
                setPaymentPage(1);
              }}
              style={inputStyle}
            >
              <option value="all">All Payments</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>

            <select
              value={sortOrder}
              onChange={e => {
                setSortOrder(e.target.value);
                setPaymentPage(1);
              }}
              style={inputStyle}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>

            <button style={secondaryButton} onClick={resetFilters}>
              Clear Filters
            </button>
          </div>

          <p style={mutedText}>
            Showing {visiblePayments.length} of {filteredPayments.length} records
          </p>

          {!filteredPayments.length ? (
            <EmptyState message="No matching payment records found." />
          ) : (
            <>
              <div style={tableWrapper}>
                <table style={tableStyle}>
                  <thead>
                    <tr>
                      {[
                        "Payment ID",
                        "Project",
                        "Client",
                        "Freelancer",
                        "Amount",
                        "Payment Method",
                        "Status",
                        "Details"
                      ].map(h => (
                        <th key={h} style={cellStyle}>{h}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {visiblePayments.map((p, i) => (
                      <tr key={p.transactionId || i}>
                        <td style={cellStyle}>
                          {p.transactionId || "—"}
                        </td>

                        <td style={cellStyle}>
                          {p.projectTitle || "—"}
                        </td>

                        <td style={cellStyle}>
                          {p.clientKey || "—"}
                        </td>

                        <td style={cellStyle}>
                          {p.freelancerKey || "—"}
                        </td>

                        <td style={cellStyle}>
                          ₹{Number(p.amount || 0).toLocaleString("en-IN")}
                        </td>

                        <td style={cellStyle}>
                          <span style={methodBadge}>
                            {formatPaymentMethod(p.method)}
                          </span>
                        </td>

                        <td style={cellStyle}>
                          <span style={statusBadge(p.status)}>
                            {p.status || "Unknown"}
                          </span>
                        </td>

                        <td style={cellStyle}>
                          <button
                            style={smallButton}
                            onClick={() => setSelectedPayment(p)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={paymentPage}
                totalPages={paymentTotalPages}
                onPageChange={setPaymentPage}
              />
            </>
          )}
        </section>
      )}

      {/* SUPPORT CHATS */}
      {activeTab === "support" && (
        <section style={cardStyle}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap"
            }}
          >
            <div>
              <h2>Customer Support Chats</h2>
              <p style={mutedText}>
                Read user conversations and reply as an administrator.
              </p>
            </div>

            <button
              style={secondaryButton}
              onClick={async () => {
                try {
                  const d = await fetchJSON(
                    `${API_BASE}/api/admin/support/conversations`
                  );
                  setConversations(d.conversations || []);
                } catch (e) {
                  setSupportError(e.message);
                }
              }}
            >
              Refresh Chats
            </button>
          </div>

          {supportError && (
            <p style={errorMessageStyle} role="alert">
              {supportError}
            </p>
          )}

          {supportNotice && (
            <p style={successMessageStyle} role="status">
              {supportNotice}
            </p>
          )}

          <div className="gn-admin-support-layout">
            <div className="gn-admin-chat-list">
              {!conversations.length ? (
                <EmptyState message="No support conversations yet." />
              ) : (
                conversations.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => loadSupportMessages(c)}
                    className={`gn-admin-chat-item ${
                      selectedConversation?.id === c.id ? "selected" : ""
                    }`}
                  >
                    <strong>{c.user_name} · #{c.id}</strong>
                    <small>{c.user_email}</small>
                    <span>{c.last_message || "No messages yet"}</span>
                    <em>{c.status.replace("_", " ")}</em>
                  </button>
                ))
              )}
            </div>

            <div className="gn-admin-chat-detail">
              {!selectedConversation ? (
                <EmptyState message="Select a conversation to view messages." />
              ) : (
                <>
                  <div className="gn-admin-chat-title">
                    <div>
                      <strong>{selectedConversation.user_name}</strong>
                      <small>
                        {selectedConversation.user_email} · {selectedConversation.subject}
                      </small>
                    </div>

                    <span
                      style={statusBadge(
                        selectedConversation.status === "waiting_admin"
                          ? "pending"
                          : "active"
                      )}
                    >
                      {selectedConversation.status.replace("_", " ")}
                    </span>
                  </div>

                  <div className="gn-admin-chat-messages">
                    {supportLoading && (
                      <p style={mutedText}>Loading...</p>
                    )}

                    {supportMessages.map(m => (
                      <div
                        key={m.id}
                        className={`gn-admin-message ${
                          m.sender_type === "admin"
                            ? "admin"
                            : m.sender_type === "user"
                              ? "user"
                              : "ai"
                        }`}
                      >
                        <small>
                          {m.sender_type === "admin"
                            ? "You (Admin)"
                            : m.sender_type === "user"
                              ? selectedConversation.user_name
                              : "Gemini AI"}
                        </small>

                        <p>{m.message}</p>
                        <time>{formatDate(m.created_at)}</time>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={sendAdminReply} className="gn-admin-reply">
                    <textarea
                      value={supportReply}
                      onChange={e => setSupportReply(e.target.value)}
                      maxLength={2000}
                      placeholder="Write a reply to the user..."
                      rows={3}
                    />

                    <button
                      style={primaryButton}
                      disabled={!supportReply.trim() || supportLoading}
                    >
                      Send Reply
                    </button>
                  </form>

                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      marginTop: 10
                    }}
                  >
                    <button
                      style={secondaryButton}
                      onClick={() => updateConversationStatus("waiting_admin")}
                      disabled={supportLoading}
                    >
                      Keep With Admin
                    </button>

                    <button
                      style={secondaryButton}
                      onClick={() => updateConversationStatus("ai")}
                      disabled={supportLoading}
                    >
                      Return to AI
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {/* PAYMENT DETAILS MODAL */}
      {selectedPayment && (
        <div
          style={modalOverlay}
          onClick={() => setSelectedPayment(null)}
          role="presentation"
        >
          <section
            style={modalStyle}
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-modal-title"
            onClick={e => e.stopPropagation()}
          >
            <div style={modalHeader}>
              <h2 id="payment-modal-title">Payment Details</h2>

              <button
                style={closeButton}
                onClick={() => setSelectedPayment(null)}
                aria-label="Close payment details"
              >
                ×
              </button>
            </div>

            {[
              ["Transaction ID", selectedPayment.transactionId],
              ["Project", selectedPayment.projectTitle],
              ["Client", selectedPayment.clientKey],
              ["Freelancer", selectedPayment.freelancerKey],
              [
                "Amount",
                `₹${Number(selectedPayment.amount || 0).toLocaleString("en-IN")}`
              ],
              ["Payment Method", formatPaymentMethod(selectedPayment.method)],
              ["Status", selectedPayment.status],
              ["Payment Provider", selectedPayment.paymentProvider],
              ["Created At", formatDate(selectedPayment.createdAt)]
            ].map(([label, value]) => (
              <div key={label} style={detailRow}>
                <strong>{label}</strong>
                <span>{value || "—"}</span>
              </div>
            ))}

            <button
              style={{ ...primaryButton, marginTop: 18 }}
              onClick={() => setSelectedPayment(null)}
            >
              Close
            </button>
          </section>
        </div>
      )}

      {/* SUPPORT CHAT STYLING */}
      <style>{`
        .gn-admin-support-layout {
          display: grid;
          grid-template-columns: minmax(220px, 0.85fr) minmax(300px, 1.5fr);
          gap: 16px;
          margin-top: 18px;
        }

        .gn-admin-chat-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 620px;
          overflow: auto;
        }

        .gn-admin-chat-item {
          text-align: left;
          border: 1px solid #e1e5e1;
          border-radius: 9px;
          background: #fff;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 5px;
          cursor: pointer;
          color: #202820;
        }

        .gn-admin-chat-item.selected {
          border: 2px solid #245c45;
          background: #f2f7f3;
        }

        .gn-admin-chat-item small,
        .gn-admin-chat-item em {
          font-size: 11px;
          color: #667085;
        }

        .gn-admin-chat-item span {
          font-size: 13px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .gn-admin-chat-item em {
          text-transform: capitalize;
          font-style: normal;
        }

        .gn-admin-chat-detail {
          border: 1px solid #e1e5e1;
          border-radius: 10px;
          padding: 12px;
          min-width: 0;
        }

        .gn-admin-chat-title {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          align-items: center;
          border-bottom: 1px solid #eee;
          padding-bottom: 10px;
        }

        .gn-admin-chat-title div {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .gn-admin-chat-title small {
          color: #667085;
          font-size: 12px;
        }

        .gn-admin-chat-messages {
          height: 390px;
          overflow: auto;
          padding: 10px;
          background: #f7f8f5;
          margin: 10px 0;
          border-radius: 8px;
        }

        .gn-admin-message {
          max-width: 88%;
          padding: 9px 11px;
          margin: 8px 0;
          border-radius: 10px;
          background: #fff;
          overflow-wrap: anywhere;
        }

        .gn-admin-message.user {
          margin-left: auto;
          background: #e4f1e9;
        }

        .gn-admin-message.admin {
          background: #e9efff;
        }

        .gn-admin-message small,
        .gn-admin-message time {
          display: block;
          font-size: 10px;
          color: #667085;
        }

        .gn-admin-message p {
          white-space: pre-wrap;
          margin: 5px 0;
          font-size: 13px;
          line-height: 1.4;
        }

        .gn-admin-reply {
          display: flex;
          gap: 8px;
          align-items: stretch;
        }

        .gn-admin-reply textarea {
          flex: 1;
          min-width: 0;
          resize: vertical;
          border: 1px solid #d0d5dd;
          border-radius: 8px;
          padding: 10px;
          font: inherit;
        }

        @media(max-width: 760px) {
          .gn-admin-support-layout {
            grid-template-columns: 1fr;
          }

          .gn-admin-chat-list {
            max-height: 250px;
          }

          .gn-admin-chat-messages {
            height: 300px;
          }

          .gn-admin-reply {
            flex-direction: column;
          }
        }
      `}</style>
    </main>
  );
}

// REUSABLE COMPONENTS

function StatCard({ title, value, description }) {
  return (
    <article style={cardStyle}>
      <h3 style={mutedText}>{title}</h3>
      <h2 style={statValue}>{value}</h2>
      <p style={mutedText}>{description}</p>
    </article>
  );
}

function SummaryItem({ label, value }) {
  return (
    <div style={summaryItem}>
      <span style={mutedText}>{label}</span>
      <strong style={{ fontSize: 22 }}>{value}</strong>
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div style={emptyStyle}>
      <h3>No Records Found</h3>
      <p>{message}</p>
    </div>
  );
}

function Pagination({ page, totalPages, onPageChange }) {
  return (
    <div style={paginationStyle}>
      <button
        style={secondaryButton}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </button>

      <span>Page {page} of {totalPages}</span>

      <button
        style={secondaryButton}
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </div>
  );
}

// FORMAT DATE
function formatDate(value) {
  if (!value) return "Never";

  const d = new Date(value);

  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("en-IN");
}

// STATUS BADGE
function statusBadge(status) {
  const value = String(status || "").toLowerCase();

  const colors = {
    paid: ["#d9f2e3", "#17643a"],
    active: ["#d9f2e3", "#17643a"],
    pending: ["#fff0c2", "#805b00"],
    waiting_admin: ["#fff0c2", "#805b00"],
    failed: ["#f5dddd", "#922d2d"],
    inactive: ["#eeeeee", "#555"],
    admin: ["#e5edff", "#2450a4"],
    ai: ["#eeeeee", "#555"]
  };

  const [background, color] = colors[value] || ["#eee", "#555"];

  return {
    display: "inline-block",
    padding: "5px 10px",
    borderRadius: 20,
    background,
    color,
    fontSize: 12,
    fontWeight: 700
  };
}

// PAYMENT METHOD BADGE
const methodBadge = {
  display: "inline-block",
  padding: "5px 10px",
  borderRadius: 20,
  background: "#e5edff",
  color: "#2450a4",
  fontSize: 12,
  fontWeight: 700
};

// ROLE BADGE
function roleBadge(role) {
  const client = role?.toLowerCase() === "client";

  return {
    display: "inline-block",
    padding: "5px 10px",
    borderRadius: 20,
    background: client ? "#e5edff" : "#f1e7ff",
    color: client ? "#2450a4" : "#7036a5",
    fontSize: 12,
    fontWeight: 700
  };
}

// STYLES

const pageStyle = {
  padding: "30px 5%",
  background: "#f5f5f0",
  minHeight: "100vh",
  color: "#202820"
};

const headerStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 15,
  marginBottom: 25
};

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))",
  gap: 18,
  marginBottom: 25
};

const cardStyle = {
  background: "#fff",
  padding: 22,
  borderRadius: 12,
  boxShadow: "0 3px 15px rgba(0,0,0,0.05)",
  marginBottom: 22
};

const sectionTitle = {
  marginTop: 10,
  marginBottom: 18
};

const statValue = {
  fontSize: 29,
  color: "#245c45",
  margin: "12px 0"
};

const mutedText = {
  color: "#667085",
  fontSize: 14
};

const buttonRow = {
  display: "flex",
  gap: 10,
  flexWrap: "wrap"
};

const primaryButton = {
  padding: "11px 19px",
  background: "#245c45",
  color: "#fff",
  border: "none",
  borderRadius: 7,
  cursor: "pointer"
};

const secondaryButton = {
  padding: "10px 15px",
  background: "#fff",
  color: "#245c45",
  border: "1px solid #245c45",
  borderRadius: 7,
  cursor: "pointer"
};

const smallButton = {
  ...primaryButton,
  padding: "7px 13px"
};

const successMessageStyle = {
  padding: 12,
  borderRadius: 7,
  background: "#e5f5eb",
  color: "#17643a"
};

const errorMessageStyle = {
  padding: 12,
  borderRadius: 7,
  background: "#fce8e8",
  color: "#b42318"
};

const tabsStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: 8,
  marginBottom: 25,
  borderBottom: "1px solid #ddd"
};

const tabButton = {
  padding: "12px 18px",
  background: "transparent",
  border: "none",
  borderBottom: "3px solid transparent",
  cursor: "pointer",
  color: "#555",
  fontWeight: 600
};

const activeTabButton = {
  color: "#245c45",
  borderBottom: "3px solid #245c45"
};

const filterStyle = {
  display: "flex",
  flexWrap: "wrap",
  gap: 12,
  margin: "20px 0"
};

const inputStyle = {
  padding: 12,
  border: "1px solid #ccc",
  borderRadius: 7,
  minWidth: 170,
  flex: 1,
  background: "#fff"
};

const tableWrapper = {
  overflowX: "auto",
  width: "100%"
};

const tableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  minWidth: 1050
};

const cellStyle = {
  padding: 12,
  borderBottom: "1px solid #e5e5e5",
  textAlign: "left",
  fontSize: 13,
  whiteSpace: "nowrap"
};

const summaryGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
  gap: 18
};

const summaryItem = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: 15,
  background: "#f7f8f5",
  borderRadius: 8
};

const paginationStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexWrap: "wrap",
  gap: 18,
  marginTop: 22
};

const emptyStyle = {
  textAlign: "center",
  padding: 35,
  color: "#667085",
  background: "#f8f9f6",
  borderRadius: 10
};

const modalOverlay = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.55)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 18,
  zIndex: 1000
};

const modalStyle = {
  background: "#fff",
  borderRadius: 12,
  padding: 24,
  width: "100%",
  maxWidth: 520,
  maxHeight: "85vh",
  overflowY: "auto"
};

const modalHeader = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: 15
};

const closeButton = {
  border: "none",
  background: "transparent",
  fontSize: 28,
  cursor: "pointer"
};

const detailRow = {
  display: "flex",
  justifyContent: "space-between",
  gap: 15,
  padding: "12px 0",
  borderBottom: "1px solid #eee",
  fontSize: 13,
  overflowWrap: "anywhere"
};
