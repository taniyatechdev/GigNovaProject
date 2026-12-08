import React, { useEffect, useMemo, useState } from "react";
import { useGigNova } from "./context/GigNovaContext";
import "./FreelancerEarnings.css";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000").replace(/\/$/, "");
const same = (a, b) => a != null && b != null && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const currencyOf = (item = {}) => {
  const explicit = String(item.currency || item.bidCurrency || item.budgetCurrency || "INR").toUpperCase();
  if (explicit === "USD" || explicit === "INR") return explicit;
  return String(item.budget || "").includes("$") ? "USD" : "INR";
};
const amountOf = (value) => {
  const n = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const money = (value, currency = "INR") => new Intl.NumberFormat(
  currency === "USD" ? "en-US" : "en-IN",
  { style: "currency", currency, maximumFractionDigits: 2 }
).format(Number(value) || 0);
const dateLabel = (date) => {
  if (!date) return "—";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("en-IN");
};

export default function FreelancerEarnings() {
  const { user, projects = [], payments = [], getPaymentQuote = () => null } = useGigNova();
  const [gatewayPayments, setGatewayPayments] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const userKeys = [user?.email, user?.id].filter(Boolean).map((value) => String(value).trim().toLowerCase());

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!userKeys.length) return;
      try {
        const results = await Promise.all(userKeys.map(async (key) => {
          const response = await fetch(`${API_BASE}/api/payments?userKey=${encodeURIComponent(key)}`);
          if (!response.ok) return [];
          const data = await response.json();
          return Array.isArray(data.payments) ? data.payments : [];
        }));
        if (active) {
          const unique = new Map();
          results.flat().forEach((item) => unique.set(item.razorpayPaymentId || item.transactionId, item));
          setGatewayPayments([...unique.values()]);
        }
      } catch {
        // Earnings still show this browser's verified Context records if the backend is offline.
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [user?.email, user?.id]);

  const rows = useMemo(() => projects
    .filter((project) => user && (
      same(project.freelancerId, user.id) ||
      same(project.freelancerId, user.email) ||
      same(project.freelancerEmail, user.email)
    ))
    .map((project) => {
      const transaction = gatewayPayments.find((item) =>
        same(item.projectId, project.id) && item.status === "paid"
      );
      const contextPayment = payments.find((item) =>
        same(item.projectId, project.id) && item.status === "paid" && item.paymentProvider === "razorpay"
      );
      const paid = Boolean(transaction || contextPayment);
      const record = transaction || contextPayment || project;
      const currency = currencyOf(record);
      let quote = null;
      if (!paid && typeof getPaymentQuote === "function") {
        try { quote = getPaymentQuote(project.id); } catch { quote = null; }
      }
      const grossAmount = paid
        ? amountOf(transaction?.base ?? contextPayment?.baseAmount ?? project.budgetAmount ?? project.budget)
        : amountOf(quote?.base ?? project.budgetAmount ?? project.budget);
      const submissionPenalty = paid
        ? amountOf(transaction?.submissionPenalty ?? contextPayment?.submissionPenalty ?? 0)
        : amountOf(quote?.submissionPenalty ?? 0);
      const savedNet = transaction?.freelancerPayout ?? contextPayment?.freelancerPayout;
      const netPayout = savedNet != null
        ? amountOf(savedNet)
        : Math.max(0, grossAmount - submissionPenalty);
      return {
        project, transaction, contextPayment, paid, currency, grossAmount,
        submissionPenalty, netPayout,
        date: transaction?.createdAt || contextPayment?.paidAt || project.createdAt,
        submissionDaysLate: transaction?.submissionDaysLate ?? contextPayment?.submissionDaysLate ?? quote?.submissionDaysLate ?? 0,
      };
    }), [projects, user, gatewayPayments, payments, getPaymentQuote]);

  const visible = rows.filter(({ project, paid }) =>
    (filter === "all" || (filter === "paid" ? paid : !paid)) &&
    [project.title, project.clientName, project.id].some((value) => String(value || "").toLowerCase().includes(search.toLowerCase()))
  );
  const totalFor = (currency, paid) => rows
    .filter((row) => row.currency === currency && row.paid === paid)
    .reduce((sum, row) => sum + row.netPayout, 0);

  return (
    <main className="gn-earnings-page">
      <header className="gn-earnings-header">
        <span className="gn-earnings-eyebrow">GIGNOVA FINANCE</span>
        <h1>Freelancer Earnings</h1>
        <p>Track verified client payments, late-submission deductions and your calculated net payout.</p>
      </header>

      <div className="gn-earnings-stats">
        <div className="gn-earnings-stat"><span>Received · INR (Net)</span><strong>{money(totalFor("INR", true), "INR")}</strong></div>
        <div className="gn-earnings-stat"><span>Received · USD (Net)</span><strong>{money(totalFor("USD", true), "USD")}</strong></div>
        <div className="gn-earnings-stat"><span>Pending · INR (Est. Net)</span><strong>{money(totalFor("INR", false), "INR")}</strong></div>
        <div className="gn-earnings-stat"><span>Pending · USD (Est. Net)</span><strong>{money(totalFor("USD", false), "USD")}</strong></div>
      </div>

      <section className="gn-earnings-panel">
        <div className="gn-earnings-toolbar">
          <div className="gn-earnings-filters">
            {["all", "pending", "paid"].map((value) => (
              <button key={value} type="button" className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>
                {value[0].toUpperCase() + value.slice(1)}
              </button>
            ))}
          </div>
          <input aria-label="Search earnings" placeholder="Search project or client..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>

        {visible.length === 0 ? (
          <div className="gn-earnings-empty">No matching projects found. Accepted proposals and direct hires will appear here.</div>
        ) : (
          <div className="gn-earnings-table-wrap">
            <table className="gn-earnings-table">
              <thead><tr>
                <th>Project</th><th>Client</th><th>Project Status</th><th>Gross Amount</th>
                <th>Late Submission Penalty</th><th>Net Payout</th><th>Payment Status</th><th>Date</th>
              </tr></thead>
              <tbody>{visible.map((row) => (
                <tr key={row.project.id}>
                  <td><strong>{row.project.title}</strong><small>{row.project.id}</small></td>
                  <td>{row.project.clientName || "Client"}</td>
                  <td>{String(row.project.status || "—").replace(/_/g, " ")}</td>
                  <td>{money(row.grossAmount, row.currency)}</td>
                  <td>{money(row.submissionPenalty, row.currency)}{Number(row.submissionDaysLate) > 0 && <small>{row.submissionDaysLate} day(s) late</small>}</td>
                  <td><strong>{money(row.netPayout, row.currency)}</strong></td>
                  <td><span className={row.paid ? "gn-earnings-paid" : "gn-earnings-pending"}>{row.paid ? "Verified / Captured (Test)" : "Pending"}</span></td>
                  <td>{dateLabel(row.date)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <p className="gn-earnings-footnote">
        Net payout = project amount − freelancer late-submission penalty. The deduction is not added to the client's bill. Pending payouts are estimates. Razorpay test payments do not transfer real money, and this screen does not mean a freelancer bank payout has been made.
      </p>
    </main>
  );
}
