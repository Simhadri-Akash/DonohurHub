// client/src/pages/Team.jsx
import React from "react";

const Team = () => {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <main className="flex-1">
        <div className="container-custom py-12">
          <h1 className="text-4xl font-bold text-text-primary mb-6">
            Our Team
          </h1>
          <p className="text-lg text-text-secondary max-w-3xl mx-auto">
            Meet the people behind DonorHub. This section will showcase team
            members, roles, and their contributions to the platform.
          </p>
        </div>
      </main>
    </div>
  );
};

export default Team;
