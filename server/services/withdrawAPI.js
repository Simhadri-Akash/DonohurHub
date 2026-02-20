import api from "./apiInstance";

export const withdrawAPI = {
  requestWithdrawal: (data) => api.post("/withdrawals/request", data),
  approveWithdrawal: (id, data) => api.post(`/withdrawals/approve/${id}`, data),
  rejectWithdrawal: (id, data) => api.post(`/withdrawals/reject/${id}`, data),
  getMyWithdrawals: () => api.get("/withdrawals/my"),
  getCreatorBalance: () => api.get("/wallet/balance"),
  getAllRequests: () => api.get("/admin/withdrawals"),
};
