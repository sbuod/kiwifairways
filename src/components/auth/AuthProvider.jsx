import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../lib/supabase';

// Create the context that will hold our auth state
const AuthContext = createContext();

// Custom hook to use the auth context
// This makes it easy to access auth data from any component
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Friendly messages shown on the login page when a sign-in doesn't go through
const NOT_ALLOWED_NOTICE =
  "That Google account hasn't been invited yet. If you were invited, please sign in with the account your invitation was for.";
const SIGN_IN_FAILED_NOTICE = "Sign-in wasn't completed. Please try again.";
const CHECK_FAILED_NOTICE = "We couldn't check your account just now. Please refresh the page to try again.";

// When Google sign-in is refused or cancelled, Supabase sends the visitor back
// with the reason in the address. Read it straight away, before it's cleared.
const readSignInError = () => {
  if (typeof window === 'undefined') return null;
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const get = (key) => hash.get(key) || query.get(key);
  if (!get('error') && !get('error_code')) return null;
  return get('error_code') === 'signup_disabled' ? NOT_ALLOWED_NOTICE : SIGN_IN_FAILED_NOTICE;
};
const signInError = readSignInError();

// The main provider component that wraps our app
export const AuthProvider = ({ children }) => {
  const router = useRouter();

  // The Google account that signed in, whether or not it's allowed to be here
  const [sessionUser, setSessionUser] = useState(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  // Result of the profile check: { userId, allowed }
  const [access, setAccess] = useState(null);

  // Message for the login page, or null
  const [notice, setNotice] = useState(null);

  // Check if user is already logged in when the app starts
  // Supabase keeps the session in the browser's localStorage
  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSessionUser(session?.user ?? null);
      setSessionLoaded(true);
    });

    // Listen for auth changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionUser(session?.user ?? null);
    });

    // Cleanup subscription on unmount
    return () => subscription.unsubscribe();
  }, []);

  // Send refused or cancelled sign-ins to the login page with a message
  useEffect(() => {
    if (!signInError || !router.isReady) return;
    router.replace('/login').then(() => setNotice(signInError));
    // Only once, when the page first loads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  // Only accounts with a row in user_profiles may stay signed in, and only the
  // site owner can add rows (in Supabase). This check is for a friendly message;
  // private data is protected by the database's own rules.
  const sessionUserId = sessionUser?.id;
  useEffect(() => {
    if (!sessionUserId) return;
    let active = true;

    async function checkProfile() {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('id')
        .eq('id', sessionUserId)
        .maybeSingle();
      if (!active) return;

      setAccess({ userId: sessionUserId, allowed: !error && !!data });

      if (error) {
        console.error('Profile check failed:', error);
        setNotice(CHECK_FAILED_NOTICE);
      } else if (!data) {
        setNotice(NOT_ALLOWED_NOTICE);
        await supabase.auth.signOut({ scope: 'local' });
        router.replace('/login');
      } else {
        setNotice(null);
      }
    }

    checkProfile();
    return () => {
      active = false;
    };
    // router changes on navigation; the check only depends on who signed in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUserId]);

  const checked = !!sessionUser && access?.userId === sessionUser.id;
  const user = checked && access.allowed ? sessionUser : null;
  const loading = !sessionLoaded || (!!sessionUser && !checked);

  // Function to log a user in with Google OAuth
  const login = async () => {
    setNotice(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
        // Always let the visitor pick which Google account to use
        queryParams: { prompt: 'select_account' },
      }
    });
    if (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  // Function to log a user out
  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('Logout error:', error);
    }
  };

  // The values we want to make available to all child components
  const authValue = {
    user: user,                    // The current user object (null if not logged in)
    login: login,                  // Function to initiate Google OAuth login
    logout: logout,                // Function to log out
    loading: loading,              // Boolean - are we still loading or checking?
    isAuthenticated: user !== null, // Boolean - is someone allowed logged in?
    notice: notice                 // Message to show on the login page, or null
  };

  return (
    <AuthContext.Provider value={authValue}>
      {children}
    </AuthContext.Provider>
  );
};
