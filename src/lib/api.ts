// Professional API layer for BusiMap Rwanda - Full Django Backend Integration
import { Business, BusinessCategory, User, LoginCredentials, RegisterData } from './types';
import { API_BASE_URL, log, logError } from './config';

// HTTP request helper with Django-specific auth and error handling
const makeRequest = async (endpoint: string, options: RequestInit = {}) => {
  const token = localStorage.getItem('auth_token');
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    log(`Making request to: ${API_BASE_URL}${endpoint}`);
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      
      // Handle Django error format
      if (errorData.error && errorData.message) {
        logError('Django API Error:', errorData);
        throw new Error(errorData.message);
      }
      
      // Handle validation errors
      if (errorData.details) {
        const errorMessages = Object.values(errorData.details).flat();
        logError('Django Validation Error:', errorData.details);
        throw new Error(errorMessages.join(', '));
      }
      
      logError('HTTP Error:', response.status, errorData);
      throw new Error(errorData.message || errorData.detail || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    log(`Request successful:`, endpoint);
    return data;
  } catch (error) {
    if (error instanceof TypeError && error.message.includes('fetch')) {
      // Network error - likely backend is not running
      logError('Network error - backend may not be running:', error);
      throw new Error('Backend service is not available. Please ensure the Django server is running.');
    }
    logError('API request failed:', error);
    throw error;
  }
};

// File upload helper for multipart/form-data
const makeFileRequest = async (endpoint: string, formData: FormData, options: RequestInit = {}) => {
  const token = localStorage.getItem('auth_token');
  const headers = {
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      ...options,
      headers,
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || errorData.detail || `HTTP ${response.status}: ${response.statusText}`);
    }

    return response.json();
  } catch (error) {
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new Error('Backend service is not available. Please ensure the Django server is running.');
    }
    throw error;
  }
};

// Authentication API - Django Backend Compatible
export const authAPI = {
  login: async (credentials: LoginCredentials) => {
    const response = await makeRequest('/api/auth/login/', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    
    if (response.access) {
      localStorage.setItem('auth_token', response.access);
      localStorage.setItem('refresh_token', response.refresh);
      localStorage.setItem('user_data', JSON.stringify(response.user || response));
    }
    
    return response;
  },

  register: async (data: RegisterData) => {
    const response = await makeRequest('/api/auth/register/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    
    // Registration may not return tokens immediately (email verification required)
    if (response.access) {
      localStorage.setItem('auth_token', response.access);
      localStorage.setItem('refresh_token', response.refresh);
      localStorage.setItem('user_data', JSON.stringify(response.user || response));
    }
    
    return response;
  },

  refreshToken: async () => {
    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }
    
    const response = await makeRequest('/api/auth/token/refresh/', {
      method: 'POST',
      body: JSON.stringify({ refresh: refreshToken }),
    });
    
    if (response.access) {
      localStorage.setItem('auth_token', response.access);
      if (response.refresh) {
        localStorage.setItem('refresh_token', response.refresh);
      }
    }
    
    return response;
  },

  logout: () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user_data');
  },

  getProfile: async () => {
    return makeRequest('/api/auth/profile/');
  },

  updateProfile: async (data: Partial<User>) => {
    return makeRequest('/api/auth/profile/', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  partialUpdateProfile: async (data: Partial<User>) => {
    return makeRequest('/api/auth/profile/', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  changePassword: async (data: { current_password: string; new_password: string; confirm_password: string }) => {
    return makeRequest('/api/auth/change-password/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  requestPhoneVerification: async (phone_number: string) => {
    return makeRequest('/api/auth/phone/request-verification/', {
      method: 'POST',
      body: JSON.stringify({ phone_number }),
    });
  },

  verifyPhone: async (data: { phone_number: string; verification_code: string }) => {
    return makeRequest('/api/auth/phone/verify/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  requestEmailVerification: async () => {
    return makeRequest('/api/auth/email/resend-verification/', {
      method: 'POST',
    });
  },

  verifyEmail: async (token: string) => {
    return makeRequest('/api/auth/email/verify/', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  resetPassword: async (email: string) => {
    return makeRequest('/api/auth/password-reset/', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPasswordConfirm: async (data: { new_password: string; confirm_password: string; token: string }) => {
    return makeRequest('/api/auth/password-reset-confirm/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getLoginHistory: async (params: { page?: number; page_size?: number } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/auth/login-history/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  checkPhoneAvailable: async (phone_number: string) => {
    return makeRequest('/api/auth/check-phone/', {
      method: 'POST',
      body: JSON.stringify({ phone_number }),
    });
  },
};

// Business API - Django Backend Compatible
export const businessAPI = {
  getCategories: async (params: { ordering?: string } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/businesses/categories/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getBusinesses: async (params: {
    search?: string;
    business_category?: string;
    province?: string;
    district?: string;
    price_range?: string;
    verification_status?: string;
    min_rating?: number;
    is_featured?: boolean;
    amenities?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/businesses/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getNearbyBusinesses: async (params: {
    latitude: number;
    longitude: number;
    radius?: number;
    search?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/businesses/nearby/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getBusinessDetail: async (businessId: string) => {
    return makeRequest(`/api/businesses/${businessId}/`);
  },

  createBusiness: async (data: any) => {
    return makeRequest('/api/businesses/create/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateBusiness: async (businessId: string, data: any) => {
    return makeRequest(`/api/businesses/${businessId}/update/`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  partialUpdateBusiness: async (businessId: string, data: any) => {
    return makeRequest(`/api/businesses/${businessId}/update/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  getBusinessReviews: async (businessId: string, params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/businesses/${businessId}/reviews/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  createReview: async (businessId: string, data: {
    rating_score: number;
    review_text?: string;
    service_rating?: number;
    quality_rating?: number;
    value_rating?: number;
    is_verified_purchase?: boolean;
    is_anonymous?: boolean;
  }) => {
    return makeRequest(`/api/businesses/${businessId}/reviews/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};

// AI API - Revolutionary AI Features with Voice Support
export const aiAPI = {
  chat: async (data: {
    message: string;
    conversation_id?: string;
    language?: string;
    user_location?: any;
    conversation_context?: any;
  }) => {
    return makeRequest('/api/ai/chat/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getRecommendations: async (data: {
    message?: string;
    conversation_id?: string;
    language?: string;
    user_location?: any;
    conversation_context?: any;
  }) => {
    return makeRequest('/api/ai/recommendations/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  analyzeQuery: async (data: {
    query: string;
    user_context?: any;
  }) => {
    return makeRequest('/api/ai/analyze-query/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getSearchSuggestions: async (data: {
    partial_query: string;
    language?: string;
    category?: string;
  }) => {
    return makeRequest('/api/ai/search-suggestions/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  detectLanguage: async (data: { text: string }) => {
    return makeRequest('/api/ai/detect-language/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  translate: async (data: {
    text: string;
    source_language?: string;
    target_language: string;
  }) => {
    return makeRequest('/api/ai/translate/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getBusinessInsights: async () => {
    return makeRequest('/api/ai/business-insights/');
  },

  getMarketTrends: async () => {
    return makeRequest('/api/ai/market-trends/');
  },

  getConversationContext: async () => {
    return makeRequest('/api/ai/conversation/context/');
  },

  // Voice AI Features
  startVoiceConversation: async (data: {
    success?: boolean;
    session_id?: string;
    audio_data?: string;
    text?: string;
    error?: string;
  }) => {
    return makeRequest('/api/ai/voice/start/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  continueVoiceConversation: async (data: {
    success?: boolean;
    session_id: string;
    audio_data?: string;
    text?: string;
    error?: string;
  }) => {
    return makeRequest('/api/ai/voice/continue/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  endVoiceConversation: async (data: {
    success?: boolean;
    session_id: string;
    audio_data?: string;
    text?: string;
    error?: string;
  }) => {
    return makeRequest('/api/ai/voice/end/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  processVoiceMessage: async (data: {
    success?: boolean;
    session_id?: string;
    audio_data?: string;
    text?: string;
    error?: string;
  }) => {
    return makeRequest('/api/ai/voice/message/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  speechToText: async (data: {
    transcript: string;
    confidence: number;
  }) => {
    return makeRequest('/api/ai/voice/speech-to-text/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  textToSpeech: async (data: {
    audio_url: string;
    duration: number;
  }) => {
    return makeRequest('/api/ai/voice/text-to-speech/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};

// Search API - Django Backend Compatible
export const searchAPI = {
  intelligentSearch: async (data: {
    query: string;
    language?: string;
    location?: any;
    filters?: any;
    sort_by?: string;
    page?: number;
  }) => {
    return makeRequest('/api/search/intelligent/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  quickSearch: async (data: {
    query: string;
    limit?: number;
  }) => {
    return makeRequest('/api/search/quick-search/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  advancedSearch: async (data: {
    query?: string;
    category?: string;
    location?: any;
    price_range?: string;
    rating_min?: number;
    amenities?: string[];
    distance_km?: number;
    sort_by?: string;
    page?: number;
  }) => {
    return makeRequest('/api/search/advanced-search/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getSuggestions: async () => {
    return makeRequest('/api/search/suggestions/');
  },

  getAutocomplete: async () => {
    return makeRequest('/api/search/autocomplete/');
  },

  searchByCategory: async (category: string) => {
    return makeRequest(`/api/search/categories/${category}/`);
  },

  getSearchFilters: async () => {
    return makeRequest('/api/search/filters/');
  },

  getSearchHistory: async () => {
    return makeRequest('/api/search/history/');
  },

  radiusSearch: async () => {
    return makeRequest('/api/search/radius-search/', {
      method: 'POST',
    });
  },

  saveSearch: async () => {
    return makeRequest('/api/search/save-search/', {
      method: 'POST',
    });
  },

  getTrendingSearches: async () => {
    return makeRequest('/api/search/trending/');
  },

  getSearchStats: async () => {
    return makeRequest('/api/search/stats/');
  },

  getSavedSearches: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/search/saved/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  createSavedSearch: async (data: {
    user?: string;
    query_text: string;
    original_language?: string;
    processed_query?: string;
    user_location?: string;
    search_filters?: string;
    search_type?: string;
    results_count?: number;
    clicked_business_ids?: string;
    user_satisfaction?: number;
    response_time_ms?: number;
    search_session_id?: string;
  }) => {
    return makeRequest('/api/search/saved/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getSavedSearch: async (searchId: string) => {
    return makeRequest(`/api/search/saved/${searchId}/`);
  },

  deleteSavedSearch: async (searchId: string) => {
    return makeRequest(`/api/search/saved/${searchId}/`, {
      method: 'DELETE',
    });
  },
};

// Location API - Rwanda Administrative Divisions
export const locationAPI = {
  getProvinces: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/location/provinces/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getProvince: async (provinceId: string) => {
    return makeRequest(`/api/location/provinces/${provinceId}/`);
  },

  getProvinceDistricts: async (provinceId: string, params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/location/provinces/${provinceId}/districts/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getDistricts: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/location/districts/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getDistrict: async (districtId: string) => {
    return makeRequest(`/api/location/districts/${districtId}/`);
  },

  getDistrictSectors: async (districtId: string, params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/location/districts/${districtId}/sectors/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getSectors: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/location/sectors/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getSector: async (sectorId: string) => {
    return makeRequest(`/api/location/sectors/${sectorId}/`);
  },

  getSectorCells: async (sectorId: string, params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/location/sectors/${sectorId}/cells/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getCells: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/location/cells/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getCell: async (cellId: string) => {
    return makeRequest(`/api/location/cells/${cellId}/`);
  },

  geocodeAddress: async (address: string) => {
    return makeRequest('/api/location/geocode/', {
      method: 'POST',
      body: JSON.stringify({ address }),
    });
  },

  reverseGeocode: async (latitude: number, longitude: number) => {
    return makeRequest('/api/location/reverse-geocode/', {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude }),
    });
  },
};

// Analytics API - Business Intelligence & Market Insights
export const analyticsAPI = {
  getBusinessPerformance: async () => {
    return makeRequest('/api/analytics/business-performance/');
  },

  getMarketIntelligence: async () => {
    return makeRequest('/api/analytics/market-intelligence/');
  },

  getMarketTrends: async () => {
    return makeRequest('/api/analytics/market-trends/');
  },

  getSearchAnalytics: async () => {
    return makeRequest('/api/analytics/search-analytics/');
  },

  getUserBehaviorAnalytics: async () => {
    return makeRequest('/api/analytics/user-behavior/');
  },
};

// Payments API - Mobile Money & Payment Processing
export const paymentsAPI = {
  getPaymentMethods: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/payments/methods/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getPaymentMethod: async (methodId: string) => {
    return makeRequest(`/api/payments/methods/${methodId}/`);
  },

  getTransactions: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/payments/transactions/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getTransaction: async (transactionId: string) => {
    return makeRequest(`/api/payments/transactions/${transactionId}/`);
  },

  getTransactionStatus: async (transactionId: string) => {
    return makeRequest(`/api/payments/transactions/${transactionId}/status/`);
  },

  // MTN Mobile Money
  initiateMTNPayment: async (data: {
    amount: number;
    phone_number: string;
    business_id?: string;
    transaction_type?: string;
    description?: string;
  }) => {
    return makeRequest('/api/payments/momo/initiate/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  handleMTNCallback: async () => {
    return makeRequest('/api/payments/momo/callback/', {
      method: 'POST',
    });
  },

  // Airtel Money
  initiateAirtelPayment: async (data: {
    amount: number;
    phone_number: string;
    business_id?: string;
    transaction_type?: string;
    description?: string;
  }) => {
    return makeRequest('/api/payments/airtel/initiate/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  handleAirtelCallback: async () => {
    return makeRequest('/api/payments/airtel/callback/', {
      method: 'POST',
    });
  },
};

// Transportation API - Mobility Services
export const transportAPI = {
  getVehicleTypes: async () => {
    return makeRequest('/api/transport/vehicle-types/');
  },

  getDrivers: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/transport/drivers/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getDriver: async (driverId: string) => {
    return makeRequest(`/api/transport/drivers/${driverId}/`);
  },

  getDriverLocation: async (driverId: string) => {
    return makeRequest(`/api/transport/drivers/${driverId}/location/`);
  },

  updateDriverLocation: async (driverId: string) => {
    return makeRequest(`/api/transport/drivers/${driverId}/location/`, {
      method: 'POST',
    });
  },

  calculateFare: async () => {
    return makeRequest('/api/transport/fare/calculate/', {
      method: 'POST',
    });
  },

  getRides: async (params: {
    ordering?: string;
    page?: number;
    page_size?: number;
    search?: string;
  } = {}) => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryParams.append(key, value.toString());
      }
    });
    
    const endpoint = `/api/transport/rides/${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    return makeRequest(endpoint);
  },

  getRide: async (rideId: string) => {
    return makeRequest(`/api/transport/rides/${rideId}/`);
  },

  createRide: async (data: {
    pickup_latitude: string;
    pickup_longitude: string;
    pickup_address: string;
    dropoff_latitude: string;
    dropoff_longitude: string;
    dropoff_address: string;
    vehicle_type: string;
    special_instructions?: string;
    passenger_count?: number;
  }) => {
    return makeRequest('/api/transport/rides/create/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  acceptRide: async (rideId: string) => {
    return makeRequest(`/api/transport/rides/${rideId}/accept/`, {
      method: 'POST',
    });
  },

  cancelRide: async (rideId: string) => {
    return makeRequest(`/api/transport/rides/${rideId}/cancel/`, {
      method: 'POST',
    });
  },

  completeRide: async (rideId: string) => {
    return makeRequest(`/api/transport/rides/${rideId}/complete/`, {
      method: 'POST',
    });
  },
};

// Health Check API
export const healthAPI = {
  checkSystemHealth: async () => {
    return makeRequest('/api/health/');
  },
};

// Complete API Export Object
export const api = {
  auth: authAPI,
  business: businessAPI,
  ai: aiAPI,
  search: searchAPI,
  location: locationAPI,
  analytics: analyticsAPI,
  payments: paymentsAPI,
  transport: transportAPI,
  health: healthAPI,
};

// Utility functions
export const getAuthToken = () => localStorage.getItem('auth_token');
export const getRefreshToken = () => localStorage.getItem('refresh_token');
export const getUserData = () => {
  const userData = localStorage.getItem('user_data');
  return userData ? JSON.parse(userData) : null;
};
export const isAuthenticated = () => !!getAuthToken();

// Django-specific error handling
export const handleApiError = (error: any) => {
  console.error('API Error:', error);
  
  // Handle Django authentication errors
  if (error.message?.includes('401') || error.message?.includes('Authentication')) {
    authAPI.logout();
    window.location.href = '/login';
    return 'Session expired. Please login again.';
  }
  
  // Handle Django validation errors
  if (error.message?.includes('validation_error')) {
    return 'Please check your input and try again.';
  }
  
  // Handle Django permission errors
  if (error.message?.includes('403') || error.message?.includes('Permission')) {
    return 'You do not have permission to perform this action.';
  }
  
  // Handle Django not found errors
  if (error.message?.includes('404') || error.message?.includes('Not found')) {
    return 'The requested resource was not found.';
  }
  
  return error.message || 'An unexpected error occurred. Please try again.';
};

// Auto token refresh functionality
export const setupTokenRefresh = () => {
  const token = getAuthToken();
  if (token) {
    // Try to refresh token every 14 minutes (tokens typically expire in 15 minutes)
    setInterval(async () => {
      try {
        await authAPI.refreshToken();
      } catch (error) {
        console.warn('Token refresh failed:', error);
        // If refresh fails, logout user
        authAPI.logout();
        window.location.href = '/login';
      }
    }, 14 * 60 * 1000);
  }
};

// Initialize API with automatic token refresh
if (typeof window !== 'undefined') {
  setupTokenRefresh();
}

export default api;