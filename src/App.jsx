
import React, { lazy, Suspense, useEffect, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useParams,
  useLocation
} from "react-router-dom";

import Navbar from "./Navbar";
import ProtectedRoute from "./ProtectedRoute";
import { useGigNova } from "./context/GigNovaContext";

// Lazy-loaded pages
const Home = lazy(() => import("./Home"));
const BrowseGigs = lazy(() => import("./BrowseGigs"));
const PostGig = lazy(() => import("./PostGig"));
const About = lazy(() => import("./About"));
const Contact = lazy(() => import("./Contact"));
const Login = lazy(() => import("./Login"));
const Signup = lazy(() => import("./signup"));
const Dashboard = lazy(() => import("./Dashboard"));
const Profile = lazy(() => import("./MyProfile"));
const Projects = lazy(() => import("./Projects"));
const Reviews = lazy(() => import("./Reviews"));
const Chat = lazy(() => import("./Chat"));
const FindFreelancers = lazy(() => import("./FindFreelancers"));
const Invitations = lazy(() => import("./Invitations"));
const PaymentCenter = lazy(() => import("./PaymentCenter"));
const FreelancerEarnings = lazy(() => import("./FreelancerEarnings"));
const Notifications = lazy(() => import("./Notifications"));
const GigDetailsRoute = lazy(() => import("./GigDetailsRoute"));
const SavedGigs = lazy(() => import("./SavedGigs"));
const NotFound = lazy(() => import("./NotFound"));
const AdminRoute = lazy(() => import("./AdminRoute"));
const SupportChat = lazy(() => import("./SupportChat"));

const sameId = (a, b) =>
  a != null &&
  b != null &&
  String(a).trim().toLowerCase() ===
    String(b).trim().toLowerCase();

const PAGE_PATHS = {
  home: "/",
  browse: "/browse",
  gigs: "/browse",
  saved: "/saved",
  "saved-gigs": "/saved",
  freelancers: "/freelancers",
  "find-freelancers": "/freelancers",
  invitations: "/invitations",
  notifications: "/notifications",
  payments: "/payments",
  earnings: "/earnings",
  "freelancer-earnings": "/earnings",
  post: "/post",
  about: "/about",
  contact: "/contact",
  login: "/login",
  signup: "/signup",
  dashboard: "/dashboard",
  profile: "/profile",
  projects: "/projects",
  reviews: "/reviews",
  "project-chat": "/projects"
};

function PageLoader() {
  return (
    <main
      style={{
        minHeight: "60vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "18px"
      }}
    >
      Loading page...
    </main>
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    user,
    setUser,
    logoutUser,
    gigs = [],
    addGig,
    deleteGig,
    proposals = [],
    addProposal,
    acceptProposal,
    rejectProposal,
    projects = [],
    updateProjectStatus,
    reviews = [],
    addReview,
    storageError
  } = useGigNova();


  const [logoutPending, setLogoutPending] = useState(false);

useEffect(() => {
  if (!logoutPending || location.pathname !== "/") return;

  logoutUser();
  setLogoutPending(false);
}, [logoutPending, location.pathname, logoutUser]);

  // Navigation connection for Navbar and other pages
  const setPage = (page) => {
    if (typeof page !== "string") return;

    navigate(
      PAGE_PATHS[page] ||
      (page.startsWith("/") ? page : "/")
    );
  };

  // Login connection
  const handleLogin = (loggedInUser) => {
    setUser(loggedInUser);
    navigate("/dashboard");
  };

  // Logout connection
  const handleLogout = () => {
  setLogoutPending(true);
  navigate("/", { replace: true });
};

  // Add gig connection
  const handleAddGig = async (gig) => {
    if (!String(gig?.title || "").trim()) return;
    await addGig(gig);
  };

  // Gig details navigation
  const handleViewGig = (gig) => {
    if (gig?.id == null) return;

    navigate(`/gigs/${encodeURIComponent(gig.id)}`, {
      state: { gig }
    });
  };

  // Project chat navigation
  const openProjectChat = (project) => {
    if (project?.id == null) return;

    navigate(
      `/project-chat/${encodeURIComponent(project.id)}`
    );
  };

  const protect = (element) => (
    <ProtectedRoute>{element}</ProtectedRoute>
  );

  const isAdminRoute =
    location.pathname.startsWith("/admin");

  return (
    <>
      {/* Navbar keeps its original working props */}
      <Navbar
        setPage={setPage}
        user={user}
        logout={handleLogout}
        onLogout={handleLogout}
      />

      {storageError && (
        <div
          role="alert"
          style={{
            padding: "12px 6%",
            background: "#fff3e0",
            color: "#8a4b08"
          }}
        >
          {String(storageError)}
        </div>
      )}

      {/* Page loading boundary */}
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route
            path="/"
            element={
              <Home
                setPage={setPage}
                onViewGig={handleViewGig}
              />
            }
          />

          <Route
            path="/browse"
            element={
              <BrowseGigs
                gigs={gigs.filter(
                  (g) =>
                    !g.status ||
                    String(g.status).toLowerCase() === "open"
                )}
                onView={handleViewGig}
                onViewGig={handleViewGig}
              />
            }
          />

          <Route
            path="/gigs/:gigId"
            element={<GigDetailsRoute />}
          />

          <Route
            path="/saved"
            element={<SavedGigs />}
          />

          <Route
            path="/freelancers"
            element={
              <FindFreelancers
                proposals={proposals}
                projects={projects}
                reviews={reviews}
              />
            }
          />

          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <Login
                  onNavigate={setPage}
                  onLoginSuccess={handleLogin}
                />
              )
            }
          />

          <Route
            path="/signup"
            element={
              user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <Signup onNavigate={setPage} />
              )
            }
          />

          <Route
            path="/about"
            element={<About setPage={setPage} />}
          />

          <Route
            path="/contact"
            element={<Contact />}
          />

          <Route
            path="/post"
            element={
              protect(
                <PostGig onAddGig={handleAddGig} />
              )
            }
          />

          <Route
            path="/dashboard"
            element={
              protect(
                <Dashboard
                  user={user}
                  gigs={gigs}
                  proposals={proposals}
                  projects={projects}
                  reviews={reviews}
                  onDeleteGig={deleteGig}
                  onAcceptProposal={acceptProposal}
                  onRejectProposal={rejectProposal}
                  onViewGig={handleViewGig}
                  setPage={setPage}
                  onOpenProjects={() => navigate("/projects")}
                  onOpenPayments={() => navigate("/payments")}
                />
              )
            }
          />

          <Route
            path="/profile"
            element={
              protect(
                <Profile
                  user={user}
                  reviews={reviews}
                  setPage={setPage}
                />
              )
            }
          />

          <Route
            path="/projects"
            element={
              protect(
                <Projects
                  user={user}
                  projects={projects}
                  gigs={gigs}
                  proposals={proposals}
                  onUpdateStatus={updateProjectStatus}
                  onOpenChat={openProjectChat}
                />
              )
            }
          />

          <Route
            path="/reviews"
            element={
              protect(
                <Reviews
                  user={user}
                  projects={projects}
                  reviews={reviews}
                  onAddReview={addReview}
                />
              )
            }
          />

          <Route
            path="/invitations"
            element={
              protect(
                <Invitations setPage={setPage} />
              )
            }
          />

          <Route
            path="/notifications"
            element={
              protect(
                <Notifications setPage={setPage} />
              )
            }
          />

          <Route
            path="/payments"
            element={
              protect(
                <PaymentCenter
                  user={user}
                  projects={projects}
                />
              )
            }
          />

          <Route
            path="/earnings"
            element={
              protect(<FreelancerEarnings />)
            }
          />

          <Route
            path="/project-chat/:projectId"
            element={
              protect(
                <ProjectChatRoute
                  user={user}
                  gigs={gigs}
                  proposals={proposals}
                  projects={projects}
                />
              )
            }
          />

          <Route
            path="/project-chat"
            element={
              <Navigate to="/projects" replace />
            }
          />

          <Route
            path="/admin"
            element={<AdminRoute />}
          />

          <Route
            path="*"
            element={<NotFound />}
          />
        </Routes>
      </Suspense>

      {user && !isAdminRoute && (
        <Suspense fallback={null}>
          <SupportChat />
        </Suspense>
      )}
    </>
  );
}

function ProjectChatRoute({
  user,
  gigs,
  proposals,
  projects
}) {
  const { projectId } = useParams();
  const navigate = useNavigate();

  const project = projects.find(
    (item) => sameId(item.id, projectId)
  );

  if (!project) {
    return (
      <main style={{ padding: "50px 6%" }}>
        <h2>Project not found</h2>
        <button
          type="button"
          onClick={() => navigate("/projects")}
        >
          Back to Projects
        </button>
      </main>
    );
  }

  const gig =
    gigs.find((item) =>
      sameId(
        item.id,
        project.gigId ?? project.gig?.id
      )
    ) ||
    project.gig || {
      id: project.gigId || project.id,
      title:
        project.title ||
        project.projectTitle ||
        "Direct Hire Project",
      clientEmail:
        project.clientEmail ||
        project.client?.email ||
        ""
    };

  const proposal =
    proposals.find(
      (item) =>
        sameId(
          item.id,
          project.proposalId ?? project.proposal?.id
        ) ||
        (
          sameId(item.gigId, gig.id) &&
          String(item.status || "").toLowerCase() === "accepted"
        )
    ) ||
    project.proposal || {
      id: project.proposalId || project.id,
      gigId: gig.id,
      freelancerEmail:
        project.freelancerEmail ||
        project.freelancer?.email ||
        "",
      status: "accepted"
    };

  return (
    <Chat
      projectId={project.id}
      user={user}
      gig={gig}
      proposal={proposal}
      onBack={() => navigate("/projects")}
      onOpenPayments={() => navigate("/payments")}
    />
  );
}
