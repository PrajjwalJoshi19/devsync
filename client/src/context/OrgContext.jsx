/**
 * OrgContext.jsx — Shared organization list state for authenticated pages.
 *
 * Why a context for org list specifically?
 *   Both the Sidebar and DashboardPage need the list of the current user's orgs.
 *   Without a context, each component would independently fetch the same data.
 *   This wastes network requests and causes the sidebar and page to update at
 *   different times (flicker).
 *
 *   With OrgContext:
 *   - One API call for the whole page load
 *   - Sidebar and DashboardPage see the same data simultaneously
 *   - After creating an org, one refreshOrgs() call updates everywhere
 *
 * Placement:
 *   OrgProvider is rendered inside AppLayout, NOT in main.jsx.
 *   It only needs to exist for authenticated pages.
 *   Unauthenticated pages (login, register) don't need the org list.
 *
 * This is the key difference between AuthContext (global — needed everywhere)
 * and OrgContext (scoped — only needed inside authenticated layout).
 */

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

// The context object — null is the default (only used if consumed outside Provider)
const OrgContext = createContext(null);

/**
 * OrgProvider — Fetches and provides the current user's organization list.
 * Render this inside AppLayout so it wraps all authenticated pages.
 *
 * @param {React.ReactNode} children - The page content to wrap
 */
export const OrgProvider = ({ children }) => {
  const [orgs, setOrgs] = useState([]);
  const [orgsLoading, setOrgsLoading] = useState(true);
  const [orgsError, setOrgsError] = useState(null);

  /**
   * Fetches the current user's org list from the API.
   * Wrapped in useCallback so it can be used as a stable dependency
   * and called externally via the refreshOrgs function.
   */
  const fetchOrgs = useCallback(async () => {
    setOrgsLoading(true);
    setOrgsError(null);

    try {
      const response = await api.get('/orgs/mine');
      // Response format: { success: true, data: { organizations: [...] } }
      setOrgs(response.data.data.organizations || []);
    } catch (err) {
      setOrgsError(err.response?.data?.message || 'Failed to load organizations');
    } finally {
      setOrgsLoading(false);
    }
  }, []); // No dependencies — this function never changes

  // Fetch on mount — when the authenticated layout first renders
  useEffect(() => {
    fetchOrgs();
  }, [fetchOrgs]);

  const contextValue = {
    orgs,          // Array of organization objects with role, memberCount, etc.
    orgsLoading,   // true while fetching
    orgsError,     // error message string or null
    refreshOrgs: fetchOrgs, // call this after creating/deleting an org
  };

  return (
    <OrgContext.Provider value={contextValue}>
      {children}
    </OrgContext.Provider>
  );
};

/**
 * useOrgs — hook to read the shared org list from OrgContext.
 * Must be called inside a component wrapped by OrgProvider.
 *
 * @returns {{ orgs, orgsLoading, orgsError, refreshOrgs }}
 */
export const useOrgs = () => {
  const context = useContext(OrgContext);

  if (!context) {
    throw new Error(
      'useOrgs must be called inside OrgProvider (inside AppLayout). ' +
      'Make sure your page uses AppLayout.'
    );
  }

  return context;
};