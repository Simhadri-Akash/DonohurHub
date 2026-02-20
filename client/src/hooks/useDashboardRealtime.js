// client/src/hooks/useDashboardRealtime.js (example)
import { useEffect } from 'react';
import { useSocket } from '../context/SocketContext'; // adapt to your socket context
// or import socket directly if you have it exported

export default function useDashboardRealtime(setStats, setRecentDonation) {
  const socket = useSocket(); // replace with however you access socket in your app

  useEffect(() => {
    if (!socket) return;

    // join the dashboard room (server handles join)
    socket.emit('join-dashboard');

    // receive aggregated stats
    const onStats = (data) => {
      // data: { totalDonated, donationCount, avgDonation }
      setStats((prev) => ({
        ...prev,
        totalDonated: data.totalDonated,
        donationCount: data.donationCount,
        avgDonation: data.avgDonation,
      }));
    };

    // receive single donation event (useful for animation or toast)
    const onDonation = (donation) => {
      // donation: { donationId, campaignId, amount, donorName, createdAt }
      setRecentDonation(donation); // you can push into list or show toast
    };

    socket.on('dashboard:stats', onStats);
    socket.on('donation:received', onDonation);

    // request initial stats (optional) — the server could emit on join,
    // but if not, you can fetch /api/donations/stats instead.
    socket.emit('health-check'); // optional keepalive

    return () => {
      socket.off('dashboard:stats', onStats);
      socket.off('donation:received', onDonation);
      socket.emit('leave-dashboard');
    };
  }, [socket, setStats, setRecentDonation]);
}
