import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { useAuth } from '../contexts/AuthContext';
import { RegisterData } from '../lib/types';
import { MapPin, User, Mail, Lock, Phone, Globe, UserCheck, Eye, EyeOff } from 'lucide-react';

// Enhanced error handling function
const handleRegistrationError = (error: any): Record<string, string> => {
  console.log('Full error object:', error);
  
  if (error.response?.data) {
    const backendErrors = error.response.data;
    const newErrors: Record<string, string> = {};
    
    // Handle Django validation errors
    Object.keys(backendErrors).forEach(field => {
      if (Array.isArray(backendErrors[field])) {
        const errorMessage = backendErrors[field][0];
        
        // Map common Django error messages to user-friendly ones
        if (errorMessage.includes('already exists') && field === 'email') {
          newErrors[field] = 'This email address is already registered. Please use a different email.';
        } else if (errorMessage.includes('already exists') && field === 'phone_number') {
          newErrors[field] = 'This phone number is already registered. Please use a different number.';
        } else if (errorMessage.includes('required')) {
          newErrors[field] = `${field.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())} is required.`;
        } else if (errorMessage.includes("Passwords don't match")) {
          newErrors.confirm_password = 'Passwords do not match.';
        } else if (errorMessage.includes('password')) {
          newErrors.password = 'Password does not meet requirements.';
        } else if (errorMessage.includes('invalid') && field === 'phone_number') {
          newErrors.phone_number = 'Please enter a valid Rwanda phone number format.';
        } else {
          newErrors[field] = errorMessage;
        }
      } else if (typeof backendErrors[field] === 'string') {
        newErrors[field] = backendErrors[field];
      } else if (typeof backendErrors[field] === 'object') {
        const nestedError = backendErrors[field];
        if (Array.isArray(nestedError)) {
          newErrors[field] = nestedError[0];
        } else if (nestedError.message) {
          newErrors[field] = nestedError.message;
        }
      }
    });
    
    return newErrors;
  }
  
  // Handle network or other errors
  if (error.message) {
    if (error.message.includes('Network Error') || error.message.includes('timeout')) {
      return { general: 'Network error. Please check your connection and try again.' };
    }
    return { general: error.message };
  }
  
  return { general: 'Registration failed. Please try again.' };
};

const RegisterPage: React.FC = () => {
  const [formData, setFormData] = useState<RegisterData>({
    email: '',
    password: '',
    confirm_password: '',
    first_name: '',
    last_name: '',
    phone_number: '',
    user_type: 'customer',
    preferred_language: 'rw'
  });
  
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleInputChange = (field: keyof RegisterData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
    // Clear general error when any field changes
    if (errors.general) {
      setErrors(prev => ({ ...prev, general: '' }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    // Required fields
    if (!formData.first_name.trim()) {
      newErrors.first_name = 'First name is required';
    } else if (formData.first_name.trim().length < 2) {
      newErrors.first_name = 'First name must be at least 2 characters';
    }

    if (!formData.last_name.trim()) {
      newErrors.last_name = 'Last name is required';
    } else if (formData.last_name.trim().length < 2) {
      newErrors.last_name = 'Last name must be at least 2 characters';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters long';
    } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one uppercase letter, one lowercase letter, and one number';
    }

    if (!formData.confirm_password) {
      newErrors.confirm_password = 'Please confirm your password';
    } else if (formData.password !== formData.confirm_password) {
      newErrors.confirm_password = 'Passwords do not match';
    }

    // Phone number validation - only validate if provided and not empty
    if (formData.phone_number && formData.phone_number.trim()) {
      // Rwanda phone number validation
      const phoneRegex = /^(\+250|250|0)?[7][0-9]{8}$/;
      const cleanedPhone = formData.phone_number.trim();
      
      // Test without the country code prefix for validation
      const phoneWithoutPrefix = cleanedPhone.replace(/^(\+250|250|0)/, '');
      
      if (!phoneRegex.test(cleanedPhone) || phoneWithoutPrefix.length !== 9) {
        newErrors.phone_number = 'Please enter a valid Rwanda phone number (e.g., +250788123456, 0788123456)';
      }
    }

    // Terms agreement
    if (!agreedToTerms) {
      newErrors.terms = 'You must agree to the terms and conditions';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    try {
      setIsLoading(true);
      setErrors({});
      
      // Prepare registration data - don't send empty phone numbers
      const registrationData: any = {
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        confirm_password: formData.confirm_password,
        preferred_language: formData.preferred_language,
        user_type: formData.user_type,
      };
      
      // Only include phone_number if it's provided and not empty
      if (formData.phone_number && formData.phone_number.trim()) {
        // Normalize phone number before sending
        const normalizedPhone = normalizePhoneNumber(formData.phone_number.trim());
        registrationData.phone_number = normalizedPhone;
      } else {
        // Explicitly set to null if empty to avoid sending empty string
        registrationData.phone_number = null;
      }
      
      console.log('Sending registration data:', registrationData);
      
      const resp: any = await register(registrationData);
      // Store pending credentials to autofill login after email verification
      localStorage.setItem('pending_login', JSON.stringify({
        email: registrationData.email,
        password: registrationData.password
      }));
      // Send user to login with prefill notice
      navigate('/login', { replace: true });
    } catch (error: any) {
      console.error('Registration failed:', error);
      
      const processedErrors = handleRegistrationError(error);
      setErrors(processedErrors);
      
      // Additional specific error handling
      if (error.response?.status === 400) {
        console.log('Validation errors:', processedErrors);
      } else if (error.response?.status === 500) {
        setErrors(prev => ({ 
          ...prev, 
          general: 'Server error. Please try again later.' 
        }));
      } else if (error.code === 'NETWORK_ERROR' || !navigator.onLine) {
        setErrors(prev => ({ 
          ...prev, 
          general: 'No internet connection. Please check your network and try again.' 
        }));
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Helper function to normalize phone number
  const normalizePhoneNumber = (phone: string): string => {
    if (!phone) return '';
    
    // Remove all non-digit characters except +
    const cleaned = phone.replace(/[^\d+]/g, '');
    
    // Convert to standard +250 format
    if (cleaned.startsWith('0') && cleaned.length === 10) {
      return '+250' + cleaned.slice(1);
    } else if (cleaned.startsWith('250') && cleaned.length === 12) {
      return '+' + cleaned;
    } else if (cleaned.startsWith('7') && cleaned.length === 9) {
      return '+250' + cleaned;
    } else if (cleaned.startsWith('+250') && cleaned.length === 13) {
      return cleaned;
    }
    
    return phone; // Return original if pattern doesn't match
  };

  // Helper function to format phone number as user types
  const handlePhoneChange = (value: string) => {
    // Allow only digits and +
    const cleaned = value.replace(/[^\d+]/g, '');
    
    // Auto-format as user types
    if (cleaned.startsWith('+250') && cleaned.length <= 13) {
      handleInputChange('phone_number', cleaned);
    } else if (cleaned.startsWith('250') && cleaned.length <= 12) {
      handleInputChange('phone_number', '+' + cleaned);
    } else if (cleaned.startsWith('0') && cleaned.length <= 10) {
      if (cleaned.length === 10) {
        handleInputChange('phone_number', '+250' + cleaned.slice(1));
      } else {
        handleInputChange('phone_number', cleaned);
      }
    } else if (cleaned.startsWith('7') && cleaned.length <= 9) {
      handleInputChange('phone_number', '+250' + cleaned);
    } else if (cleaned === '+' || cleaned === '') {
      handleInputChange('phone_number', cleaned);
    }
    // Ignore invalid formats
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0D80F2] to-[#102654] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto h-12 w-12 bg-white rounded-lg flex items-center justify-center mb-4">
            <MapPin className="h-8 w-8 text-[#0D80F2]" />
          </div>
          <h2 className="text-3xl font-bold text-white">Join BizMap Rwanda</h2>
          <p className="mt-2 text-sm text-blue-100">
            Create your account to discover local businesses
          </p>
        </div>

        {/* Registration Form */}
        <Card className="shadow-2xl">
          <CardHeader>
            <CardTitle className="text-center text-gray-900">Create Account</CardTitle>
          </CardHeader>
          <CardContent>
            {/* Show general error */}
            {errors.general && (
              <Alert className="mb-4 border-red-200 bg-red-50">
                <AlertDescription className="text-red-700">
                  {errors.general}
                </AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* User Type */}
              <div className="space-y-2">
                <Label htmlFor="user_type" className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4" />
                  Account Type
                </Label>
                <Select
                  value={formData.user_type}
                  onValueChange={(value: 'customer' | 'business_owner') => 
                    handleInputChange('user_type', value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select account type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="customer">Customer - Find businesses</SelectItem>
                    <SelectItem value="business_owner">Business Owner - List my business</SelectItem>
                  </SelectContent>
                </Select>
                {errors.user_type && (
                  <p className="text-sm text-red-600">{errors.user_type}</p>
                )}
              </div>

              {/* Name Fields */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="first_name" className="flex items-center gap-2">
                    <User className="h-4 w-4" />
                    First Name *
                  </Label>
                  <Input
                    id="first_name"
                    type="text"
                    value={formData.first_name}
                    onChange={(e) => handleInputChange('first_name', e.target.value)}
                    placeholder="Jean"
                    className={errors.first_name ? 'border-red-500' : ''}
                    disabled={isLoading}
                  />
                  {errors.first_name && (
                    <p className="text-sm text-red-600">{errors.first_name}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="last_name">Last Name *</Label>
                  <Input
                    id="last_name"
                    type="text"
                    value={formData.last_name}
                    onChange={(e) => handleInputChange('last_name', e.target.value)}
                    placeholder="Damascene"
                    className={errors.last_name ? 'border-red-500' : ''}
                    disabled={isLoading}
                  />
                  {errors.last_name && (
                    <p className="text-sm text-red-600">{errors.last_name}</p>
                  )}
                </div>
              </div>

              {/* Email */}
              <div className="space-y-2">
                <Label htmlFor="email" className="flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Email Address *
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  placeholder="jean@example.com"
                  className={errors.email ? 'border-red-500' : ''}
                  disabled={isLoading}
                />
                {errors.email && (
                  <p className="text-sm text-red-600">{errors.email}</p>
                )}
              </div>

              {/* Phone Number */}
              <div className="space-y-2">
                <Label htmlFor="phone_number" className="flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  Phone Number (Optional)
                </Label>
                <Input
                  id="phone_number"
                  type="tel"
                  value={formData.phone_number}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="+250788123456 or 0788123456"
                  className={errors.phone_number ? 'border-red-500' : ''}
                  disabled={isLoading}
                />
                {errors.phone_number && (
                  <p className="text-sm text-red-600">{errors.phone_number}</p>
                )}
                <p className="text-xs text-gray-500">
                  Rwanda formats: +2507XXXXXXXX, 2507XXXXXXXX, or 07XXXXXXXX
                </p>
              </div>

              {/* Password */}
              <div className="space-y-2">
                <Label htmlFor="password" className="flex items-center gap-2">
                  <Lock className="h-4 w-4" />
                  Password *
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => handleInputChange('password', e.target.value)}
                    placeholder="••••••••"
                    className={errors.password ? 'border-red-500 pr-10' : 'pr-10'}
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-sm text-red-600">{errors.password}</p>
                )}
                <p className="text-xs text-gray-500">
                  Minimum 8 characters with uppercase, lowercase, and number
                </p>
              </div>

              {/* Confirm Password */}
              <div className="space-y-2">
                <Label htmlFor="confirm_password">Confirm Password *</Label>
                <div className="relative">
                  <Input
                    id="confirm_password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={formData.confirm_password}
                    onChange={(e) => handleInputChange('confirm_password', e.target.value)}
                    placeholder="••••••••"
                    className={errors.confirm_password ? 'border-red-500 pr-10' : 'pr-10'}
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    disabled={isLoading}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                </div>
                {errors.confirm_password && (
                  <p className="text-sm text-red-600">{errors.confirm_password}</p>
                )}
              </div>

              {/* Language Preference */}
              <div className="space-y-2">
                <Label htmlFor="preferred_language" className="flex items-center gap-2">
                  <Globe className="h-4 w-4" />
                  Preferred Language
                </Label>
                <Select
                  value={formData.preferred_language}
                  onValueChange={(value: 'en' | 'rw' | 'fr') => 
                    handleInputChange('preferred_language', value)
                  }
                  disabled={isLoading}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rw">🇷🇼 Kinyarwanda</SelectItem>
                    <SelectItem value="en">🇺🇸 English</SelectItem>
                    <SelectItem value="fr">🇫🇷 Français</SelectItem>
                  </SelectContent>
                </Select>
                {errors.preferred_language && (
                  <p className="text-sm text-red-600">{errors.preferred_language}</p>
                )}
              </div>

              {/* Terms and Conditions */}
              <div className="flex items-start space-x-2">
                <Checkbox
                  id="terms"
                  checked={agreedToTerms}
                  onCheckedChange={(checked) => {
                    setAgreedToTerms(checked as boolean);
                    if (errors.terms) {
                      setErrors(prev => ({ ...prev, terms: '' }));
                    }
                  }}
                  disabled={isLoading}
                  className="mt-1"
                />
                <Label htmlFor="terms" className="text-sm leading-relaxed">
                  I agree to the{' '}
                  <Link to="/terms" className="text-[#0D80F2] hover:underline" target="_blank">
                    Terms and Conditions
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" className="text-[#0D80F2] hover:underline" target="_blank">
                    Privacy Policy
                  </Link>
                </Label>
              </div>
              {errors.terms && (
                <p className="text-sm text-red-600">{errors.terms}</p>
              )}

              {/* Submit Button */}
              <Button
                type="submit"
                className="w-full bg-[#0D80F2] hover:bg-blue-700"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Creating Account...
                  </>
                ) : (
                  'Create Account'
                )}
              </Button>
            </form>

            {/* Sign In Link */}
            <div className="mt-6 text-center">
              <p className="text-sm text-gray-600">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-medium text-[#0D80F2] hover:text-blue-700"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Additional Info */}
        <div className="text-center">
          <p className="text-xs text-blue-100">
            By joining BizMap Rwanda, you're connecting with local businesses and helping grow the economy.
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;