// src/mock/mockCampaigns.js
const mockCampaigns = [
  {
    _id: '1',
    title: 'Clean Water for Rural Communities',
    description:
      'Help us provide clean drinking water to rural communities that lack access to safe water sources. Your donation will help install water purification systems.',
    category: 'Clean Water',
    targetAmount: 500000,
    raisedAmount: 125000,
    donors: 245,
    endDate: '2024-03-15',
    createdBy: { firstName: 'Sarah', lastName: 'Johnson' },
    urgency: 'high',
    image:
      'https://images.unsplash.com/photo-1542332204-1d2a60761a37?w=400&h=300&fit=crop&crop=entropy&auto=format',
    createdAt: '2023-12-01T00:00:00.000Z',
  },
  {
    _id: '2',
    title: 'Education for Every Child',
    description:
      'Support our mission to provide quality education to underprivileged children. Funds will be used for school supplies, books, and teacher training.',
    category: 'Education',
    targetAmount: 750000,
    raisedAmount: 380000,
    donors: 512,
    endDate: '2024-04-20',
    createdBy: { firstName: 'Michael', lastName: 'Chen' },
    urgency: 'medium',
    image:
      'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=400&h=300&fit=crop&crop=entropy&auto=format',
    createdAt: '2023-12-05T00:00:00.000Z',
  },
  {
    _id: '3',
    title: 'Emergency Medical Relief',
    description:
      'Provide immediate medical assistance to communities affected by natural disasters. Your contribution helps deliver critical medical supplies.',
    category: 'Healthcare',
    targetAmount: 300000,
    raisedAmount: 280000,
    donors: 189,
    endDate: '2024-02-10',
    createdBy: { firstName: 'Emma', lastName: 'Wilson' },
    urgency: 'critical',
    image:
      'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=400&h=300&fit=crop&crop=entropy&auto=format',
    createdAt: '2023-12-10T00:00:00.000Z',
  },
]

export default mockCampaigns
