// client/src/pages/dashboard/Dashboard.jsx
import React from "react";
import { Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import DonorDashboard from "./DonorDashboard";
import CreatorDashboard from "./CreatorDashboard";
import AdminDashboard from "./AdminDashboard";

const Dashboard = () => {
  const { user } = useAuth();

  // This is the default content for /dashboard (index route)
  const defaultDashboard =
    user?.role === "admin" ? (
      <AdminDashboard />
    ) : user?.role === "creator" ? (
      <CreatorDashboard />
    ) : (
      <DonorDashboard />
    );

  return (
    <main className="min-h-[60vh] bg-bg-soft-blue py-10">
      <div className="container-custom space-y-6">
        {/* Top heading / stats wrapper */}
        <header>
          <h1 className="text-2xl font-bold text-text-primary mb-1">
            Welcome back{user?.firstName ? `, ${user.firstName}` : ""} 👋
          </h1>
          <p className="text-text-secondary text-sm">
            Here’s a quick overview of your activity on DonorHub.
          </p>
        </header>

        {/* Nested routes will render here (e.g. /dashboard/donor, /dashboard/admin) */}
        {/* When there is no more specific child route (just /dashboard),
            <Outlet /> will render the <Route index ...> from App.jsx.
        */}
        <section>
          <Outlet />
        </section>
      </div>
    </main>
  );
};

export default Dashboard;
