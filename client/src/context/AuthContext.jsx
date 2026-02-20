// client/src/context/AuthContext.jsx
import React, { createContext, useContext, useReducer, useEffect } from 'react'
import toast from 'react-hot-toast'
import api from '../services/api'

// Initial state
const initialState = {
  user: null,
  token: localStorage.getItem('donorhub_token'),
  loading: true,
  isInitialized: false,
}

// Action types
const AUTH_ACTIONS = {
  LOGIN_START: 'LOGIN_START',
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_FAILURE: 'LOGIN_FAILURE',
  LOGOUT: 'LOGOUT',
  REGISTER_START: 'REGISTER_START',
  REGISTER_SUCCESS: 'REGISTER_SUCCESS',
  REGISTER_FAILURE: 'REGISTER_FAILURE',
  LOAD_USER_START: 'LOAD_USER_START',
  LOAD_USER_SUCCESS: 'LOAD_USER_SUCCESS',
  LOAD_USER_FAILURE: 'LOAD_USER_FAILURE',
  UPDATE_USER: 'UPDATE_USER',
  CLEAR_ERROR: 'CLEAR_ERROR',
}

// Auth reducer
const authReducer = (state, action) => {
  switch (action.type) {
    case AUTH_ACTIONS.LOGIN_START:
    case AUTH_ACTIONS.REGISTER_START:
    case AUTH_ACTIONS.LOAD_USER_START:
      return {
        ...state,
        loading: true,
        error: null,
      }

    case AUTH_ACTIONS.LOGIN_SUCCESS:
    case AUTH_ACTIONS.REGISTER_SUCCESS:
      return {
        ...state,
        loading: false,
        user: action.payload.user,
        token: action.payload.token,
        isInitialized: true,
        error: null,
      }

    case AUTH_ACTIONS.LOAD_USER_SUCCESS:
      return {
        ...state,
        loading: false,
        user: action.payload,
        isInitialized: true,
        error: null,
      }

    case AUTH_ACTIONS.LOGIN_FAILURE:
    case AUTH_ACTIONS.REGISTER_FAILURE:
    case AUTH_ACTIONS.LOAD_USER_FAILURE:
      return {
        ...state,
        loading: false,
        user: null,
        token: null,
        isInitialized: true,
        error: action.payload,
      }

    case AUTH_ACTIONS.LOGOUT:
      return {
        ...state,
        user: null,
        token: null,
        loading: false,
        error: null,
      }

    case AUTH_ACTIONS.UPDATE_USER:
      return {
        ...state,
        user: {
          ...state.user,
          ...action.payload,
        },
      }

    case AUTH_ACTIONS.CLEAR_ERROR:
      return {
        ...state,
        error: null,
      }

    default:
      return state
  }
}

// Create context
const AuthContext = createContext()

// Auth provider component
export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState)

  // Keep axios + localStorage in sync with token
  useEffect(() => {
    if (state.token) {
      localStorage.setItem('donorhub_token', state.token)
      api.defaults.headers.common['Authorization'] = `Bearer ${state.token}`
    } else {
      localStorage.removeItem('donorhub_token')
      delete api.defaults.headers.common['Authorization']
    }
  }, [state.token])

  // Load user on app start if token exists
  useEffect(() => {
    const loadUser = async () => {
      if (state.token && !state.isInitialized) {
        try {
          dispatch({ type: AUTH_ACTIONS.LOAD_USER_START })
          const response = await api.get('/auth/profile')
          dispatch({
            type: AUTH_ACTIONS.LOAD_USER_SUCCESS,
            payload: response.data.data.user,
          })
        } catch (error) {
          console.error('Failed to load user:', error)
          dispatch({
            type: AUTH_ACTIONS.LOAD_USER_FAILURE,
            payload: error.response?.data?.error || 'Failed to load user',
          })
          localStorage.removeItem('donorhub_token')
        }
      } else if (!state.token && !state.isInitialized) {
        dispatch({
          type: AUTH_ACTIONS.LOAD_USER_SUCCESS,
          payload: null,
        })
      }
    }

    loadUser()
  }, [state.token, state.isInitialized])

  // Login function
  const login = async (credentials) => {
    try {
      dispatch({ type: AUTH_ACTIONS.LOGIN_START })
      const response = await api.post('/auth/login', credentials)

      dispatch({
        type: AUTH_ACTIONS.LOGIN_SUCCESS,
        payload: response.data.data,
      })

      toast.success('Login successful!')
      return response.data.data
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Login failed'
      dispatch({
        type: AUTH_ACTIONS.LOGIN_FAILURE,
        payload: errorMessage,
      })
      toast.error(errorMessage)
      throw error
    }
  }

  // Register function
  const register = async (userData) => {
    try {
      dispatch({ type: AUTH_ACTIONS.REGISTER_START })
      const response = await api.post('/auth/register', userData)

      dispatch({
        type: AUTH_ACTIONS.REGISTER_SUCCESS,
        payload: response.data.data,
      })

      toast.success('Registration successful! Please check your email for verification.')
      return response.data.data
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Registration failed'
      dispatch({
        type: AUTH_ACTIONS.REGISTER_FAILURE,
        payload: errorMessage,
      })
      toast.error(errorMessage)
      throw error
    }
  }

  // Logout function
  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } catch (error) {
      console.error('Logout API call failed:', error)
    } finally {
      dispatch({ type: AUTH_ACTIONS.LOGOUT })
      toast.success('Logged out successfully')
    }
  }

  // Update user profile
  const updateUser = async (userData) => {
    try {
      const response = await api.put('/auth/profile', userData)

      dispatch({
        type: AUTH_ACTIONS.UPDATE_USER,
        payload: response.data.data.user,
      })

      toast.success('Profile updated successfully!')
      return response.data.data
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Profile update failed'
      toast.error(errorMessage)
      throw error
    }
  }

  // Change password
  const changePassword = async (passwordData) => {
    try {
      await api.post('/auth/change-password', passwordData)
      toast.success('Password changed successfully!')
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Password change failed'
      toast.error(errorMessage)
      throw error
    }
  }

  // Forgot password
  const forgotPassword = async (email) => {
    try {
      await api.post('/auth/forgot-password', { email })
      toast.success('Password reset link sent to your email!')
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Failed to send reset link'
      toast.error(errorMessage)
      throw error
    }
  }

  // Reset password
  const resetPassword = async (token, passwordData) => {
    try {
      await api.post('/auth/reset-password', { token, ...passwordData })
      toast.success('Password reset successful!')
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Password reset failed'
      toast.error(errorMessage)
      throw error
    }
  }

  // Resend verification email
  const resendVerification = async () => {
    try {
      await api.post('/auth/resend-verification')
      toast.success('Verification email sent!')
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Failed to send verification email'
      toast.error(errorMessage)
      throw error
    }
  }

  // Clear error
  const clearError = () => {
    dispatch({ type: AUTH_ACTIONS.CLEAR_ERROR })
  }

  // Helper functions
  const hasRole = (role) => state.user?.role === role
  const hasAnyRole = (roles) => roles.includes(state.user?.role)
  const isAuthenticated = () => !!state.token && !!state.user
  const isVerified = () => state.user?.isVerified === true

  const value = {
    ...state,
    login,
    register,
    logout,
    updateUser,
    changePassword,
    forgotPassword,
    resetPassword,
    resendVerification,
    clearError,
    hasRole,
    hasAnyRole,
    isAuthenticated,
    isVerified,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// Custom hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export { AuthContext }
export default AuthContext
