import api from './apiInstance';

export const adminWithdrawAPI = {
  getAll: () => api.get("/admin/withdrawals"),
  approve: (id, message) =>
    api.post(`/admin/withdrawals/approve/${id}`, { message }),
  reject: (id, message) =>
    api.post(`/admin/withdrawals/reject/${id}`, { message }),
};
