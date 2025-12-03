# DonorHub - MERN Stack Donation Management System

A secure and scalable web-based donation management platform built with the MERN stack (MongoDB, Express.js, React.js, Node.js). DonorHub connects donors with verified campaigns, providing real-time updates, secure payments, and comprehensive analytics.

## 🌟 Features

### Core Functionality
- **User Authentication**: JWT-based secure authentication with role-based access control
- **Campaign Management**: Create, manage, and verify donation campaigns
- **Payment Processing**: Integrated Razorpay payment gateway with real-time updates
- **Real-time Updates**: WebSocket-powered live donation tracking and notifications
- **Admin Dashboard**: Comprehensive analytics and campaign management tools
- **Role-based Access**: Donor, Campaign Creator, and Admin roles with specific permissions

### Technical Features
- **Secure Authentication**: JWT tokens, bcrypt password hashing, email verification
- **File Uploads**: Cloudinary integration for campaign and profile images
- **Email Notifications**: Automated receipts, verification emails, and campaign updates
- **Real-time Features**: Socket.io for live donation updates and notifications
- **Responsive Design**: Mobile-first design with Tailwind CSS
- **API Rate Limiting**: Protection against abuse with configurable rate limits
- **Input Validation**: Comprehensive validation and sanitization

## 🏗️ Architecture

### Backend (Node.js + Express.js)
- **Server**: Express.js with middleware for security and validation
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT with role-based access control
- **File Storage**: Cloudinary for image uploads
- **Payments**: Razorpay integration with webhook handling
- **Email**: Nodemailer for transactional emails
- **Real-time**: Socket.io for WebSocket connections

### Frontend (React.js)
- **Framework**: React 18 with modern hooks
- **Routing**: React Router v6 with protected routes
- **State Management**: Context API for auth and socket management
- **Styling**: Tailwind CSS with custom components
- **UI Components**: Reusable component library
- **API Integration**: Axios with interceptors and error handling

### Database Schema
- **Users**: Authentication, roles, profile management
- **Campaigns**: Campaign details, verification, progress tracking
- **Donations**: Payment records, receipt generation
- **BlogPosts**: Content management system for blog functionality

## 📁 Project Structure

```
donorhub/
├── client/                 # React frontend
│   ├── public/
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── context/        # React Context providers
│   │   ├── pages/          # Page components
│   │   ├── services/       # API services
│   │   ├── hooks/          # Custom React hooks
│   │   ├── utils/          # Utility functions
│   │   ├── App.jsx         # Main App component
│   │   ├── main.jsx        # Application entry point
│   │   └── index.css       # Global styles
│   ├── index.html          # HTML template
│   ├── package.json        # Frontend dependencies
│   └── vite.config.js      # Vite configuration
├── server/                 # Node.js backend
│   ├── config/             # Database and server configuration
│   ├── controllers/        # Route controllers (in routes)
│   ├── middleware/         # Authentication and security middleware
│   ├── models/             # Mongoose database models
│   ├── routes/             # API route definitions
│   ├── services/           # Business logic services
│   ├── utils/              # Utility functions
│   ├── socket.js           # Socket.io configuration
│   ├── server.js           # Express server setup
│   └── package.json        # Backend dependencies
├── .env.example            # Environment variables template
└── README.md               # This file
```

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ and npm
- MongoDB Atlas or local MongoDB instance
- Razorpay account for payment processing
- Cloudinary account for file uploads
- Gmail account for email notifications (optional)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd donorhub
   ```

2. **Set up the backend**
   ```bash
   cd server
   npm install
   cp .env.example .env
   ```

3. **Configure backend environment variables**
   ```bash
   # Edit .env with your configuration
   MONGODB_URI=mongodb+srv://...
   JWT_SECRET=your-super-secret-jwt-key
   RAZORPAY_KEY_ID=your_razorpay_key
   RAZORPAY_KEY_SECRET=your_razorpay_secret
   CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud
   EMAIL_USER=your-gmail@gmail.com
   EMAIL_PASS=your-app-password
   ```

4. **Set up the frontend**
   ```bash
   cd ../client
   npm install
   cp .env.example .env
   ```

5. **Configure frontend environment variables**
   ```bash
   # Edit .env with your configuration
   VITE_API_URL=http://localhost:5000/api
   VITE_SOCKET_URL=http://localhost:5000
   VITE_RAZORPAY_KEY_ID=your_razorpay_key
   ```

6. **Start the development servers**

   Backend (in `server/` directory):
   ```bash
   npm run dev
   ```

   Frontend (in `client/` directory):
   ```bash
   npm run dev
   ```

7. **Access the application**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:5000
   - Health check: http://localhost:5000/api/health

## 🔧 Configuration

### Required Environment Variables

#### Backend (.env)
```env
# Server
PORT=5000
NODE_ENV=development

# Database
MONGODB_URI=mongodb+srv://...

# JWT
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRE=7d

# Razorpay
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...

# Cloudinary
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...

# Email
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-gmail@gmail.com
EMAIL_PASS=your-app-password
EMAIL_FROM_NAME=DonorHub

# CORS
CLIENT_URL=http://localhost:5173
```

#### Frontend (.env)
```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_RAZORPAY_KEY_ID=rzp_test_...
VITE_CLOUDINARY_CLOUD_NAME=...
```

## 📚 API Documentation

### Authentication Endpoints
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/profile` - Get user profile
- `PUT /api/auth/profile` - Update user profile

### Campaign Endpoints
- `GET /api/campaigns` - Get all campaigns
- `GET /api/campaigns/:id` - Get campaign by ID
- `POST /api/campaigns` - Create campaign (creator/admin)
- `PUT /api/campaigns/:id` - Update campaign
- `POST /api/campaigns/:id/verify` - Verify campaign (admin)

### Donation Endpoints
- `POST /api/donations` - Create donation order
- `POST /api/donations/verify` - Verify payment
- `GET /api/donations/receipt/:id` - Get donation receipt

### Admin Endpoints
- `GET /api/admin/dashboard` - Admin dashboard stats
- `GET /api/admin/users` - Manage users
- `GET /api/admin/campaigns` - Manage campaigns
- `GET /api/admin/analytics/overview` - System analytics

## 🛡️ Security Features

- **Authentication**: JWT tokens with expiration
- **Authorization**: Role-based access control
- **Input Validation**: Comprehensive validation and sanitization
- **Rate Limiting**: Protection against brute force attacks
- **CORS**: Configurable cross-origin resource sharing
- **Security Headers**: Helmet.js for security headers
- **Password Security**: bcrypt hashing with salt rounds
- **Email Verification**: Required for account activation
- **Payment Security**: Razorpay signature verification

## 🧪 Testing

The application includes comprehensive error handling and validation:

### Backend Testing
- Input validation with express-validator
- Error handling with custom error classes
- Security middleware testing
- API endpoint validation

### Frontend Testing
- Form validation
- Error boundary implementation
- Loading states and error messages
- Responsive design testing

## 📦 Deployment

### Production Build

1. **Build frontend**
   ```bash
   cd client
   npm run build
   ```

2. **Environment variables for production**
   ```bash
   NODE_ENV=production
   MONGODB_URI=production-mongodb-uri
   JWT_SECRET=production-jwt-secret
   ```

### Deployment Options

- **Frontend**: Vercel, Netlify, or any static hosting service
- **Backend**: Render, Railway, Heroku, or AWS EC2
- **Database**: MongoDB Atlas for production
- **File Storage**: Cloudinary CDN
- **Email**: Production email service

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:
- Email: support@donorhub.com
- Create an issue in the repository
- Check the FAQ section in the application

## 🎯 Roadmap

### Phase 2 Features
- [ ] Blockchain transaction auditing
- [ ] AI-based donor recommendations
- [ ] Advanced analytics dashboard
- [ ] Mobile application
- [ ] International payment gateways
- [ ] Recurring donations
- [ ] Team fundraising
- [ ] Corporate matching programs

### Scalability Improvements
- [ ] Microservices architecture
- [ ] Load balancing
- [ ] Database sharding
- [ ] Redis caching
- [ ] CDN integration

---

Built with ❤️ by the DonorHub Team