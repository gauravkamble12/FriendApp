import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('friendapp_token'));
  const [devVerifyUrl, setDevVerifyUrl] = useState('');
  const [loading, setLoading] = useState(true);

  const clearAuth = useCallback(() => {
    localStorage.removeItem('friendapp_token');
    setToken(null);
    setUser(null);
    setDevVerifyUrl('');
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network errors on logout
    }
    clearAuth();
  }, [clearAuth]);

  useEffect(() => {
    const handleUnauthorized = () => clearAuth();
    window.addEventListener('friendapp:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('friendapp:unauthorized', handleUnauthorized);
  }, [clearAuth]);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      try {
        const { data } = await api.get('/auth/me');
        if (active) setUser(data.user);
      } catch {
        if (active) clearAuth();
      } finally {
        if (active) setLoading(false);
      }
    }

    loadUser();
    return () => {
      active = false;
    };
  }, [token, clearAuth]);

  const login = useCallback(async (identifier, password) => {
    const { data } = await api.post('/auth/login', { identifier, password });
    localStorage.setItem('friendapp_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const loginWithGoogle = useCallback(async (credential) => {
    const { data } = await api.post('/auth/google', { credential });
    localStorage.setItem('friendapp_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const sendPhoneOtp = useCallback(async (phone) => {
    const { data } = await api.post('/auth/phone/send-otp', { phone });
    return data;
  }, []);

  const verifyPhoneOtp = useCallback(async ({ phone, otp, name }) => {
    const { data } = await api.post('/auth/phone/verify-otp', { phone, otp, name });
    localStorage.setItem('friendapp_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('friendapp_token', data.token);
    setToken(data.token);
    setUser(data.user);
    if (data.devVerifyUrl) setDevVerifyUrl(data.devVerifyUrl);
    return data;
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
    } catch {
      // ignore refresh errors
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        devVerifyUrl,
        setDevVerifyUrl,
        login,
        loginWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        register,
        logout,
        clearAuth,
        setUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
