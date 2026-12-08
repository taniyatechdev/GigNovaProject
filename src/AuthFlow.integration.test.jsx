
import React from "react";

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";

import { MemoryRouter, useNavigate } from "react-router-dom";

import App from "./App";
import { GigNovaProvider, useGigNova } from "./context/GigNovaContext";

// Mock Navbar using the actual GigNovaContext.
vi.mock("./Navbar", async () => {
  const React = await import("react");
  const { useGigNova } = await import("./context/GigNovaContext");

  return {
    default: function MockNavbar({ onLogout }) {
      const { user } = useGigNova();

      return React.createElement(
        "nav",
        null,
        React.createElement(
          "span",
          null,
          user?.email || "Guest"
        ),
        user
          ? React.createElement(
              "button",
              { onClick: onLogout },
              "Logout"
            )
          : null
      );
    },
  };
});

// Mock Login updates the real context and navigates to Dashboard.
vi.mock("./Login", async () => {
  const React = await import("react");
  const { useGigNova } = await import("./context/GigNovaContext");
  const { useNavigate } = await import("react-router-dom");

  return {
    default: function MockLogin() {
      const { setUser } = useGigNova();
      const navigate = useNavigate();

      const handleLogin = () => {
        setUser({
          id: 501,
          name: "Integration User",
          email: "integration@example.com",
        });

        navigate("/dashboard", { replace: true });
      };

      return React.createElement(
        "button",
        { onClick: handleLogin },
        "Complete Test Login"
      );
    },
  };
});

// Mock Home page.
vi.mock("./Home", () => ({
  default: () => <div>Home Page</div>,
}));

// Dashboard reads the actual context.
vi.mock("./Dashboard", async () => {
  const React = await import("react");
  const { useGigNova } = await import("./context/GigNovaContext");

  return {
    default: function MockDashboard() {
      const { user } = useGigNova();

      return React.createElement(
        "div",
        null,
        `Dashboard for ${user?.email || "Guest"}`
      );
    },
  };
});

// Mock unrelated pages.
vi.mock("./BrowseGigs", () => ({ default: () => null }));
vi.mock("./PostGig", () => ({ default: () => null }));
vi.mock("./About", () => ({ default: () => null }));
vi.mock("./Contact", () => ({ default: () => null }));
vi.mock("./signup", () => ({ default: () => null }));
vi.mock("./MyProfile", () => ({ default: () => null }));
vi.mock("./Projects", () => ({ default: () => null }));
vi.mock("./Reviews", () => ({ default: () => null }));
vi.mock("./Chat", () => ({ default: () => null }));
vi.mock("./FindFreelancers", () => ({ default: () => null }));
vi.mock("./Invitations", () => ({ default: () => null }));
vi.mock("./PaymentCenter", () => ({ default: () => null }));
vi.mock("./FreelancerEarnings", () => ({ default: () => null }));
vi.mock("./Notifications", () => ({ default: () => null }));
vi.mock("./GigDetailsRoute", () => ({ default: () => null }));
vi.mock("./SavedGigs", () => ({ default: () => null }));
vi.mock("./NotFound", () => ({ default: () => null }));
vi.mock("./AdminRoute", () => ({ default: () => null }));
vi.mock("./SupportChat", () => ({ default: () => null }));

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

function renderApp(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <GigNovaProvider>
        <App />
      </GigNovaProvider>
    </MemoryRouter>
  );
}

describe("GigNova Authentication Integration Flow", () => {
  it("redirects guest users to Login", async () => {
    renderApp("/dashboard");

    expect(
      await screen.findByRole("button", {
        name: "Complete Test Login",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByText(/Dashboard for/)
    ).not.toBeInTheDocument();
  });

  it("logs in and opens Dashboard", async () => {
    renderApp("/dashboard");

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Complete Test Login",
      })
    );

    expect(
      await screen.findByText(
        "Dashboard for integration@example.com"
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText("integration@example.com")
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        JSON.parse(localStorage.getItem("gignovaLoggedIn"))
      ).toEqual({
        id: 501,
        name: "Integration User",
        email: "integration@example.com",
      });
    });
  });

  it("logs out and returns to Home", async () => {
    renderApp("/dashboard");

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Complete Test Login",
      })
    );

    expect(
      await screen.findByText(
        "Dashboard for integration@example.com"
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Logout",
      })
    );

    expect(
      await screen.findByText("Home Page")
    ).toBeInTheDocument();

    expect(
      await screen.findByText("Guest")
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        JSON.parse(localStorage.getItem("gignovaLoggedIn"))
      ).toBeNull();
    });
  });
});
