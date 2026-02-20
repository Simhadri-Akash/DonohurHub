// client/src/services/api.js
import axios from 'axios'
import toast from 'react-hot-toast'
import api from './apiInstance';
// Create axios instance with default config

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("donorhub_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);


// Response interceptor to handle common responses
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const { status, data } = error.response
      const url = error.config?.url || ''

      if (status === 401) {
        console.warn('API 401 at', url, data)

        if (!url.includes('/auth/login') && !url.includes('/auth/register')) {
          toast.error(data.error || 'Unauthorized request')
        }
      } else if (status === 403) {
        toast.error('You do not have permission to perform this action.')
      } else if (status === 404) {
        if (!data.error?.includes('Route not found')) {
          toast.error(data.error || 'Resource not found.')
        }
      } else if (status === 429) {
        toast.error('Too many requests. Please try again later.')
      } else if (status === 500) {
        toast.error('Server error. Please try again later.')
      } else {
        const errorMessage = data.error || data.message || 'An error occurred'
        toast.error(errorMessage)
      }
    } else if (error.request) {
      toast.error('Network error. Please check your connection.')
    } else {
      toast.error('An error occurred. Please try again.')
    }

    return Promise.reject(error)
  }
)




// API methods for different endpoints
export const authAPI = {
  // Authentication
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  logout: () => api.post('/auth/logout'),
  profile: () => api.get('/auth/profile'),
  updateProfile: (userData) => api.put('/auth/profile', userData),
  changePassword: (passwordData) => api.post('/auth/change-password', passwordData),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  resendVerification: () => api.post('/auth/resend-verification'),
  verifyEmail: (token) => api.get(`/auth/verify-email/${token}`),
}

export const campaignsAPI = {
  // Campaign CRUD
  getAll: (params = {}) => api.get('/campaigns', { params }),
  getFeatured: () => api.get('/campaigns/featured'),
  getById: (id) => api.get(`/campaigns/${id}`),
  create: (campaignData) => api.post('/campaigns', campaignData),
  update: (id, campaignData) => api.put(`/campaigns/${id}`, campaignData),
  delete: (id) => api.delete(`/campaigns/${id}`),

  // Verification / feature / fraud
  verify: (id, data) => api.post(`/campaigns/${id}/verify`, data),
  feature: (id, data) => api.post(`/campaigns/${id}/feature`, data),
  toggleFraud: (id, reason) => api.post(`/campaigns/${id}/fraud`, { reason }),

  // Audit trail
  getAuditTrail: (id) => api.get(`/campaigns/${id}/audit`),

  // Campaign statistics
  getStats: () => api.get('/campaigns/stats'),
  getCategories: () => api.get('/campaigns/categories'),

  // Campaign images
  uploadImages: (id, formData) =>
    api.post(`/campaigns/${id}/upload-images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  removeImage: (id, imageIndex) =>
    api.delete(`/campaigns/${id}/images/${imageIndex}`),

  // Campaign donations
  getCampaignDonations: (id, params = {}) =>
    api.get(`/donations/campaign/${id}`, { params }),

  // Creator stats
  getCreatorMonthlyRevenue() {
    return api.get('/campaigns/stats/creator-monthly');
  },
  getCreatorOverviewStats() {
    return api.get('/campaigns/stats/creator-overview');
  },
};


export const donationsAPI = {
  getAll: (params = {}) => api.get('/donations', { params }),
  getById: (id) => api.get(`/donations/${id}`),
  createOrder: (donationData) => api.post('/donations', donationData),
  verifyPayment: (paymentData) => api.post('/donations/verify', paymentData),
  getReceipt: (id) => api.get(`/donations/receipt/${id}`),
  refund: (id, data) => api.post(`/donations/${id}/refund`, data),
  getStats: (params = {}) => api.get('/donations/stats', { params }),
  // add any donor-specific endpoint you need
  getDonorStats: (params = {}) => api.get('/donations/stats', { params }),
};


export const adminAPI = {
  // Dashboard
  getDashboard: (params = {}) => api.get('/admin/dashboard', { params }),
  getAnalytics: (params = {}) =>
    api.get('/admin/analytics/overview', { params }),

  // User management
  getUsers: (params = {}) => api.get('/admin/users', { params }),
  updateUserStatus: (id, data) =>
    api.put(`/admin/users/${id}/status`, data),
  updateUserRole: (id, data) =>
    api.put(`/admin/users/${id}/role`, data),
  toggleDonorFraud: (id, payload) =>
    api.post(`/admin/donors/${id}/fraud`, payload),
  // Campaign management
  getCampaigns: (params = {}) => api.get('/admin/campaigns', { params }),
  getPendingCampaigns: (params = {}) =>
    api.get('/admin/campaigns/pending', { params }),
  verifyCampaign: (id, data) => api.post(`/admin/campaigns/${id}/verify`, data),
  setCampaignFeatured: (id, data) =>
    api.post(`/admin/campaigns/${id}/feature`, data),
  getAdminLogs: (params) => api.get('/admin/activity/logs', { params }),
  getFraudHistory: (params) => api.get('/admin/fraud-history', {
    params,
  }),
  // Donation management
  markCampaignFraud: (id, data) =>
    api.post(`/admin/campaigns/${id}/fraud`, data), // { isFraud, reason }
  markDonorFraud: (id, data) =>
    api.post(`/admin/donors/${id}/fraud`, data), // { isFraud, reason }  
  getDonations: (params = {}) => api.get('/admin/donations', { params }),
  getFraudCampaigns: (params = {}) => api.get('/admin/fraud/campaigns', { params }),
  getFraudDonors: (params = {}) => api.get('/admin/fraud/donors', { params }),
  getActivityLogs: (params = {}) => api.get('/admin/activity/logs', { params }),
  // Export
  exportUsers: (params = {}) =>
    api.get('/admin/export/users', { params, responseType: 'blob' }),
  exportDonations: (params = {}) =>
    api.get('/admin/export/donations', { params, responseType: 'blob' }),
};




export const blogAPI = {
  // Blog posts
  getAll: (params = {}) => api.get('/blogs', { params }),
  getById: (id) => api.get(`/blogs/${id}`),
  search: (params = {}) => api.get('/blogs/search', { params }),
  getTags: () => api.get('/blogs/tags'),
  getPopular: (params = {}) => api.get('/blogs/popular', { params }),
  getRecent: (params = {}) => api.get('/blogs/recent', { params }),

  // Admin blog management
  create: (blogData) => api.post('/blogs', blogData),
  update: (id, blogData) => api.put(`/blogs/${id}`, blogData),
  delete: (id) => api.delete(`/blogs/${id}`),
  publish: (id) => api.post(`/blogs/${id}/publish`),
  archive: (id) => api.post(`/blogs/${id}/archive`),

  // Blog interactions
  like: (id) => api.post(`/blogs/${id}/like`),
  unlike: (id) => api.delete(`/blogs/${id}/like`),
  addComment: (id, data) => api.post(`/blogs/${id}/comments`, data),
  approveComment: (id, commentId, data) => api.put(`/blogs/${id}/comments/${commentId}`, data),
  deleteComment: (id, commentId) => api.delete(`/blogs/${id}/comments/${commentId}`),

  // Blog images
  uploadImage: (id, formData) => api.post(`/blogs/${id}/upload-image`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),

  // Admin blog management
  getAllPosts: (params = {}) => api.get('/blogs/admin/all', { params }),
}

// Utility function for file uploads
export const uploadFile = async (file, uploadType = 'general') => {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('type', uploadType)

  try {
    const response = await api.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return response.data
  } catch (error) {
    throw new Error(error.response?.data?.error || 'Upload failed')
  }
}

// Utility function for bulk uploads
export const uploadFiles = async (files, uploadType = 'general') => {
  const formData = new FormData()
  files.forEach(file => {
    formData.append('files', file)
  })
  formData.append('type', uploadType)

  try {
    const response = await api.post('/upload/bulk', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return response.data
  } catch (error) {
    throw new Error(error.response?.data?.error || 'Upload failed')
  }
}
export const withdrawAPI = {
  request: (data) => api.post('/withdrawals/request', data),
  list: (params = {}) => api.get('/admin/withdrawals', { params }),
  approve: (id, data = {}) => api.post(`/withdrawals/approve/${id}`, data),
  reject: (id, data = {}) => api.post(`/withdrawals/reject/${id}`, data),
}

// Utility function for downloading files
export const downloadFile = async (fileUrl, filename = null) => {
  try {
    const response = await api.get(fileUrl, {
      responseType: 'blob'
    })

    const url = window.URL.createObjectURL(new Blob([response.data]))
    const link = document.createElement('a')
    link.href = url

    if (filename) {
      link.setAttribute('download', filename)
    } else {
      // Try to extract filename from Content-Disposition header
      const contentDisposition = response.headers['content-disposition']
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="(.+)"/)
        if (filenameMatch) {
          link.setAttribute('download', filenameMatch[1])
        }
      }
    }

    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  } catch (error) {
    throw new Error(error.response?.data?.error || 'Download failed')
  }
}

// Health check
export const healthCheck = () => api.get('/health')

export default api