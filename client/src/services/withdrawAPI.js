// client/src/services/withdrawAPI.js
import api from './apiInstance';

const tryGet = async (paths = []) => {
  for (const p of paths) {
    try {
      const res = await api.get(p);
      if (res?.status === 200) return res;
    } catch {}
  }
  throw new Error("No withdraw endpoint reachable");
};


// Creator: get wallet balance
export const withdrawAPI = {
  getCreatorBalance: () => api.get('/withdrawals/balance'),

  // Creator: get my withdrawal history
  getMyWithdrawals: () => api.get('/withdrawals/my'),

  // Creator: request withdrawal
  request: (payload) => api.post('/withdrawals/request', payload),

  // Admin: get all withdrawals
  listPending: () => api.get('/admin/withdrawals'),

  // Admin approve
  approve: (id, message) =>
    api.post(`/admin/withdrawals/approve/${id}`, { message }),

  // Admin reject
  reject: (id, message) =>
    api.post(`/admin/withdrawals/reject/${id}`, { message }),
};

export default withdrawAPI;
