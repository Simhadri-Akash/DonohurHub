// snippet only – attach to your Admin dashboard page
const [filters, setFilters] = useState({
  search: '',
  creatorEmail: '',
  category: 'all',
  sortBy: 'createdAt',
  sortOrder: 'desc',
});

const fetchPending = async () => {
  const res = await adminAPI.getPendingCampaigns({
    search: filters.search || undefined,
    creatorEmail: filters.creatorEmail || undefined,
    category: filters.category === 'all' ? undefined : filters.category,
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder,
    page,
  });
  // ...
};
