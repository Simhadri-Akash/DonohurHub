// client/src/context/SocketContext.jsx
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { io } from 'socket.io-client'
import { useAuth } from './AuthContext'
import toast from 'react-hot-toast'

const SocketContext = createContext()

export const SocketProvider = ({ children }) => {
  const { token, isAuthenticated, user } = useAuth()
  const [socket, setSocket] = useState(null)
  const [connected, setConnected] = useState(false)
  const [onlineUsers, setOnlineUsers] = useState(0)
  const reconnectAttempts = useRef(0)
  const maxReconnectAttempts = 5

  useEffect(() => {
    // when not logged in, make sure socket is closed
    if (!isAuthenticated || !token) {
      if (socket) {
        socket.disconnect()
        setSocket(null)
        setConnected(false)
      }
      return
    }

    const socketUrl =
      import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000'

    const newSocket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: maxReconnectAttempts,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      
    })

    // Connection events
    newSocket.on('connect', () => {
      console.log('Connected to WebSocket server')
      setConnected(true)
      reconnectAttempts.current = 0

      // Always join dashboard room
      newSocket.emit('join-dashboard')

      // If this is an admin, (optionally) join a dedicated admin room
      // (make sure server listens for "join-admin" if you use this)
      if (user?.role === 'admin') {
        newSocket.emit('join-admin')
      }
    })

    newSocket.on('disconnect', (reason) => {
      console.log('Disconnected from WebSocket server:', reason)
      setConnected(false)

      if (reason === 'io server disconnect') {
        // Server disconnected us, reconnect manually
        newSocket.connect()
      }
    })

    newSocket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error)
      reconnectAttempts.current++

      if (reconnectAttempts.current >= maxReconnectAttempts) {
        console.error('Max reconnection attempts reached')
        toast.error('Connection lost. Please refresh the page.')
      }
    })

    // Server messages
    newSocket.on('connected', (data) => {
      console.log('WebSocket connection established:', data.message)
      // Optional toast; comment this out if it feels too noisy
      toast.success('Connected to real-time updates')
    })

    newSocket.on('health-response', (data) => {
      console.log('Health check response:', data)
    })

    // Campaign updates
    newSocket.on('campaign-updated', (data) => {
      console.log('Campaign updated:', data)
    })

    newSocket.on('campaign:updated', (data) => {
      console.log('Campaign status updated:', data)
    })

    // Donation updates
    newSocket.on('donation-received', (data) => {
      console.log('New donation received:', data)

      // Show notification for new donation (except for the donor themselves)
      if (data.donorId !== user?._id) {
        toast(
          `${data.donorName} donated ₹${Number(data.amount || 0).toLocaleString(
            'en-IN'
          )} to a campaign!`,
          {
            icon: '💝',
            duration: 4000,
          }
        )
      }
    })

    newSocket.on('donation-updated', (data) => {
      console.log('Donation updated:', data)
    })

    // Dashboard updates
    newSocket.on('dashboard-campaign-update', (data) => {
      console.log('Dashboard campaign update:', data)
    })

    newSocket.on('dashboard-donation-update', (data) => {
      console.log('Dashboard donation update:', data)
    })

    newSocket.on('stats-update', (data) => {
      console.log('Stats update:', data)
      if (typeof data.onlineUsers === 'number') {
        setOnlineUsers(data.onlineUsers)
      }
    })

    // User presence
    newSocket.on('user-joined-campaign', (data) => {
      console.log('User joined campaign:', data)
    })

    newSocket.on('user-left-campaign', (data) => {
      console.log('User left campaign:', data)
    })

    newSocket.on('user-disconnected', (data) => {
      console.log('User disconnected:', data)
    })

    // General notifications
    newSocket.on('notification', (data) => {
      console.log('New notification:', data)
      toast(data.message || 'You have a new notification')
    })

    newSocket.on('system-notification', (data) => {
      console.log('System notification:', data)
      toast(data.message || 'System notification', {
        duration: 6000,
        icon: '🔔',
      })
    })

    // 💼 Admin notifications
    newSocket.on('admin-notification', (data) => {
      if (user?.role !== 'admin') return
      console.log('Admin notification:', data)

      toast(data.title || data.message || 'Admin notification', {
        duration: 6000,
        icon: '🔔',
      })
    })

    // ⚠️ Admin alerts (fraud / suspicious / pending approval)
    newSocket.on('admin-alert', (data) => {
      if (user?.role !== 'admin') return

      console.log('Admin alert:', data)

      let title = 'Admin alert'
      let msg = data.message || 'Admin alert'

      switch (data.type) {
        case 'campaign-pending':
          title = 'New campaign pending approval'
          msg =
            data.message ||
            `New campaign "${data.campaignTitle}" is awaiting your review.`
          break
        case 'fraud-campaign':
          title = 'Fraudulent campaign removed'
          msg =
            data.message ||
            `Campaign "${data.campaignTitle}" was flagged and removed.`
          break
        case 'fraud-donor':
          title = 'Fraudulent donor removed'
          msg =
            data.message ||
            `Donor "${data.donorEmail || data.donorName}" was removed for suspicious activity.`
          break
        case 'suspicious-activity':
          title = 'Suspicious activity detected'
          msg =
            data.message ||
            'Unusual activity was detected on a donor or campaign account.'
          break
        default:
          // generic
          title = data.title || 'Admin alert'
      }

      toast(`${title}: ${msg}`, {
        duration: 7000,
        icon: '⚠️',
        style: {
          background: '#dc2626',
          color: '#fff',
        },
      })
    })

    // Blog updates
    newSocket.on('blog-updated', (data) => {
      console.log('Blog updated:', data)
    })

    // Typing indicators
    newSocket.on('user-typing', (data) => {
      console.log('User typing:', data)
    })

    newSocket.on('user-stopped-typing', (data) => {
      console.log('User stopped typing:', data)
    })

    // Error handling
    newSocket.on('error', (error) => {
      console.error('Socket error:', error)
      toast.error(error.message || 'Connection error')
    })

    setSocket(newSocket)

    // Cleanup on unmount / auth change
    return () => {
      newSocket.disconnect()
      setSocket(null)
      setConnected(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, token, user?._id, user?.role])

  // Manual reconnection function
  const reconnect = () => {
    if (socket) {
      reconnectAttempts.current = 0
      socket.connect()
    }
  }

  // Join campaign room
  const joinCampaign = (campaignId) => {
    if (socket && connected && campaignId) {
      socket.emit('join-campaign', campaignId)
      console.log(`Joined campaign room: ${campaignId}`)
    }
  }

  // Leave campaign room
  const leaveCampaign = (campaignId) => {
    if (socket && connected && campaignId) {
      socket.emit('leave-campaign', campaignId)
      console.log(`Left campaign room: ${campaignId}`)
    }
  }

  // Join dashboard room
  const joinDashboard = () => {
    if (socket && connected) {
      socket.emit('join-dashboard')
      console.log('Joined dashboard room')
    }
  }

  // Leave dashboard room
  const leaveDashboard = () => {
    if (socket && connected) {
      socket.emit('leave-dashboard')
      console.log('Left dashboard room')
    }
  }

  // Send typing indicator
  const startTyping = (campaignId, location = 'comment') => {
    if (socket && connected && campaignId) {
      socket.emit('typing-start', { campaignId, location })
    }
  }

  // Stop typing indicator
  const stopTyping = (campaignId, location = 'comment') => {
    if (socket && connected && campaignId) {
      socket.emit('typing-stop', { campaignId, location })
    }
  }

  // Health check
  const healthCheck = () => {
    if (socket && connected) {
      socket.emit('health-check')
    }
  }

  // Get connection status
  const getConnectionStatus = () => {
    if (!socket) return 'disconnected'
    if (socket.connected) return 'connected'
    return 'connecting'
  }

  const value = {
    socket,
    connected,
    onlineUsers,
    reconnect,
    joinCampaign,
    leaveCampaign,
    joinDashboard,
    leaveDashboard,
    startTyping,
    stopTyping,
    healthCheck,
    getConnectionStatus,
  }

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  )
}

// Custom hook to use socket context
export const useSocket = () => {
  const context = useContext(SocketContext)
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider')
  }
  return context
}

export default SocketContext
