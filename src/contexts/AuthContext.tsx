import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, LoginCredentials, RegisterData, AuthResponse } from '../lib/types';
import { authAPI } from '../lib/api';
import { toast } from 'sonner';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<any>;
  register: (data: RegisterData) => Promise<any>;
  logout: () => void;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

// FIXED: Enhanced token management utilities
const TokenManager = {
  getAccessToken: (): string | null => {
    return localStorage.getItem('access_token') || localStorage.getItem('auth_token');
  },
  
  getRefreshToken: (): string | null => {
    return localStorage.getItem('refresh_token');
  },
  
  setTokens: (accessToken: string, refreshToken?: string): void => {
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('auth_token', accessToken); // Keep both for compatibility
    if (refreshToken) {
      localStorage.setItem('refresh_token', refreshToken);
    }
  },
  
  clearTokens: (): void => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user_data');
  },
  
  isTokenExpired: (token: string): boolean => {
    try {
      const tokenData = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Date.now() / 1000;
      return tokenData.exp < (currentTime + 30); // Add 30 second buffer
    } catch {
      return true;
    }
  },
  
  getTokenExpiration: (token: string): number | null => {
    try {
      const tokenData = JSON.parse(atob(token.split('.')[1]));
      return tokenData.exp;
    } catch {
      return null;
    }
  }
};

// Enhanced error handling for auth operations
const handleAuthError = (error: any, operation: string): string => {
  console.error(`${operation} error:`, error);
  
  if (error.response?.data) {
    const backendErrors = error.response.data;
    
    // Handle Django validation errors
    if (typeof backendErrors === 'object') {
      // Check for specific field errors
      if (backendErrors.email && Array.isArray(backendErrors.email)) {
        if (backendErrors.email[0].includes('already exists')) {
          return 'This email address is already registered.';
        }
      }
      
      if (backendErrors.phone_number && Array.isArray(backendErrors.phone_number)) {
        if (backendErrors.phone_number[0].includes('already exists')) {
          return 'This phone number is already registered.';
        }
      }
      
      if (backendErrors.password && Array.isArray(backendErrors.password)) {
        return `Password error: ${backendErrors.password[0]}`;
      }
      
      // Handle non-field errors
      if (backendErrors.detail) {
        return backendErrors.detail;
      }
      
      // Handle generic error message
      if (backendErrors.error) {
        return backendErrors.error;
      }
      
      // Compile all error messages
      const errorMessages: string[] = [];
      Object.keys(backendErrors).forEach(field => {
        if (Array.isArray(backendErrors[field])) {
          errorMessages.push(`${field}: ${backendErrors[field][0]}`);
        } else if (typeof backendErrors[field] === 'string') {
          errorMessages.push(backendErrors[field]);
        }
      });
      
      if (errorMessages.length > 0) {
        return errorMessages.join(', ');
      }
    }
    
    if (typeof backendErrors === 'string') {
      return backendErrors;
    }
  }
  
  // Handle HTTP status codes
  if (error.response?.status === 400) {
    return operation === 'login' ? 'Invalid email or password' : 'Invalid registration data';
  } else if (error.response?.status === 401) {
    return 'Authentication failed. Please login again.';
  } else if (error.response?.status === 403) {
    return 'You do not have permission to perform this action.';
  } else if (error.response?.status === 404) {
    return 'Service not available. Please try again later.';
  } else if (error.response?.status === 429) {
    return 'Too many attempts. Please wait before trying again.';
  } else if (error.response?.status >= 500) {
    return 'Server error. Please try again later.';
  }
  
  // Handle network errors
  if (error.code === 'NETWORK_ERROR' || error.message === 'Network Error') {
    return 'Network error. Please check your internet connection.';
  }
  
  if (error.message) {
    return error.message;
  }
  
  return `${operation} failed. Please try again.`;
};

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [initializationComplete, setInitializationComplete] = useState(false);

  // FIXED: Initialize authentication state with proper error handling
  useEffect(() => {
    initializeAuth();
  }, []);

  const initializeAuth = async (): Promise<void> => {
    try {
      console.log('Initializing authentication...');
      const accessToken = TokenManager.getAccessToken();
      const refreshToken = TokenManager.getRefreshToken();
      
      if (!accessToken || !refreshToken) {
        console.log('No tokens found, user not authenticated');
        setIsLoading(false);
        setInitializationComplete(true);
        return;
      }
      
      // Check if access token is expired
      if (TokenManager.isTokenExpired(accessToken)) {
        console.log('Access token expired, attempting refresh...');
        try {
          await refreshAuth();
        } catch (error) {
          console.error('Token refresh failed during initialization:', error);
          TokenManager.clearTokens();
        }
      } else {
        console.log('Access token valid, loading user profile...');
        await loadUserProfile();
      }
    } catch (error) {
      console.error('Auth initialization failed:', error);
      TokenManager.clearTokens();
    } finally {
      setIsLoading(false);
      setInitializationComplete(true);
    }
  };

  const loadUserProfile = async (): Promise<void> => {
    try {
      console.log('Loading user profile...');
      // Try to get user data from API
      const userData = await authAPI.getProfile();
      console.log('User profile loaded:', userData);
      setUser(userData);
      localStorage.setItem('user_data', JSON.stringify(userData));
    } catch (error) {
      console.error('Failed to load user profile:', error);
      
      // Fallback to cached user data if available
      const cachedUser = localStorage.getItem('user_data');
      if (cachedUser) {
        try {
          const parsedUser = JSON.parse(cachedUser);
          console.log('Using cached user data:', parsedUser);
          setUser(parsedUser);
        } catch (parseError) {
          console.error('Failed to parse cached user data:', parseError);
          TokenManager.clearTokens();
        }
      } else {
        console.log('No cached user data, clearing tokens');
        TokenManager.clearTokens();
        throw error;
      }
    }
  };

  const refreshAuth = async (): Promise<void> => {
    if (isRefreshing) {
      console.log('Refresh already in progress, skipping...');
      return;
    }
    
    try {
      setIsRefreshing(true);
      console.log('Starting token refresh...');
      const refreshToken = TokenManager.getRefreshToken();
      
      if (!refreshToken) {
        throw new Error('No refresh token available');
      }
      
      const response = await authAPI.refreshToken();
      
      if (response.access) {
        console.log('Token refreshed successfully');
        TokenManager.setTokens(response.access, response.refresh);
        await loadUserProfile();
      } else {
        throw new Error('Invalid token refresh response');
      }
    } catch (error) {
      console.error('Token refresh failed:', error);
      logout();
      throw error;
    } finally {
      setIsRefreshing(false);
    }
  };

  const login = async (credentials: LoginCredentials): Promise<any> => {
    try {
      console.log('Starting login process...');
      setIsLoading(true);
      const response: AuthResponse & any = await authAPI.login(credentials);
      
      if (response.access_token || response.access) {
        const accessToken = response.access_token || response.access;
        const refreshToken = response.refresh_token || response.refresh;
        
        console.log('Login successful, storing tokens...');
        // Store tokens
        TokenManager.setTokens(accessToken!, refreshToken);
        
        // Set user data
        if (response.user) {
          console.log('Setting user from login response:', response.user);
          setUser(response.user);
          localStorage.setItem('user_data', JSON.stringify(response.user));
        } else {
          // If no user in response, fetch profile
          console.log('No user in response, fetching profile...');
          await loadUserProfile();
        }
        
        toast.success('Welcome back!', {
          description: `Good to see you again, ${response.user?.first_name || 'there'}!`
        });
      } else {
        throw new Error('Invalid login response: No access token received');
      }
      return response;
    } catch (error: any) {
      const errorMessage = handleAuthError(error, 'Login');
      toast.error('Login Failed', {
        description: errorMessage
      });
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (data: RegisterData): Promise<any> => {
    try {
      console.log('Starting registration process...');
      setIsLoading(true);
      const response: AuthResponse & any = await authAPI.register(data);
      
      if (response.access_token || response.access) {
        const accessToken = response.access_token || response.access;
        const refreshToken = response.refresh_token || response.refresh;
        
        console.log('Registration successful, storing tokens...');
        // Store tokens
        TokenManager.setTokens(accessToken!, refreshToken);
        
        // Set user data
        if (response.user) {
          console.log('Setting user from registration response:', response.user);
          setUser(response.user);
          localStorage.setItem('user_data', JSON.stringify(response.user));
        } else {
          // Create minimal user object from registration data if not provided
          const minimalUser: User = {
            id: response.user_id || `temp_${Date.now()}`,
            email: data.email,
            first_name: data.first_name,
            last_name: data.last_name,
            user_type: data.user_type,
            preferred_language: data.preferred_language || 'rw',
            email_verified: false,
            phone_verified: false,
            phone_number: data.phone_number,
            date_joined: new Date().toISOString()
          };
          console.log('Created minimal user from registration data:', minimalUser);
          setUser(minimalUser);
          localStorage.setItem('user_data', JSON.stringify(minimalUser));
        }
        
        toast.success('Account Created!', {
          description: `Welcome to BizMap Rwanda, ${data.first_name}! Your account has been created successfully.`
        });
      } else {
        // Handle case where registration succeeds but no immediate login
        toast.success('Registration Successful!', {
          description: 'Your account has been created. Please check your email for verification.'
        });
      }
      return response;
    } catch (error: any) {
      const errorMessage = handleAuthError(error, 'Registration');
      toast.error('Registration Failed', {
        description: errorMessage
      });
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = (): void => {
    console.log('Logging out user...');
    // Call logout API if available
    try {
      authAPI.logout().catch(console.error);
    } catch (error) {
      console.error('Logout API call failed:', error);
    }
    
    // Clear local storage
    TokenManager.clearTokens();
    setUser(null);
    
    toast.success('Logged out successfully', {
      description: 'Hope to see you again soon!'
    });
  };

  const updateUser = (updatedUser: User): void => {
    console.log('Updating user data:', updatedUser);
    setUser(updatedUser);
    localStorage.setItem('user_data', JSON.stringify(updatedUser));
  };

  const refreshUser = async (): Promise<void> => {
    try {
      console.log('Refreshing user data...');
      await loadUserProfile();
    } catch (error) {
      console.error('Failed to refresh user data:', error);
      // Don't logout on refresh failure, just log the error
    }
  };

  // FIXED: Auto-refresh token before expiration with better timing
  useEffect(() => {
    if (!initializationComplete || !user) return;

    const checkTokenExpiration = () => {
      const accessToken = TokenManager.getAccessToken();
      if (accessToken && user) {
        const expiration = TokenManager.getTokenExpiration(accessToken);
        if (expiration) {
          const currentTime = Date.now() / 1000;
          const timeUntilExpiration = expiration - currentTime;
          
          // Refresh token if it expires in less than 5 minutes
          if (timeUntilExpiration < 300 && timeUntilExpiration > 0) {
            console.log('Token expiring soon, refreshing...');
            refreshAuth().catch(console.error);
          }
        }
      }
    };

    // Check immediately and then every minute
    checkTokenExpiration();
    const interval = setInterval(checkTokenExpiration, 60000);
    
    return () => clearInterval(interval);
  }, [user, initializationComplete]);

  const value: AuthContextType = {
    user,
    isLoading: isLoading || isRefreshing,
    isAuthenticated: !!user && !!TokenManager.getAccessToken(),
    login,
    register,
    logout,
    updateUser,
    refreshUser,
    refreshAuth
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Enhanced role checking hook
export const useRole = () => {
  const { user } = useAuth();
  
  return {
    isCustomer: user?.user_type === 'customer',
    isBusinessOwner: user?.user_type === 'business_owner',
    isAdmin: user?.user_type === 'admin',
    canManageBusinesses: user?.user_type === 'business_owner' || user?.user_type === 'admin',
    userType: user?.user_type,
    hasPermission: (permission: string): boolean => {
      // Implement permission checking logic based on user type or roles
      switch (permission) {
        case 'manage_businesses':
          return user?.user_type === 'business_owner' || user?.user_type === 'admin';
        case 'view_admin_panel':
          return user?.user_type === 'admin';
        case 'create_business':
          return user?.user_type === 'business_owner';
        default:
          return false;
      }
    }
  };
};

// Hook to check authentication status with loading state
export const useAuthStatus = () => {
  const { isAuthenticated, isLoading } = useAuth();
  
  return {
    isAuthenticated,
    isLoading,
    isReady: !isLoading // True when auth state is fully determined
  };
};