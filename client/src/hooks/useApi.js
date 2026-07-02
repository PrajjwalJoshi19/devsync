/**
 * useApi.js — Custom hook for data fetching with loading, error, and refetch.
 *
 * This hook encapsulates the standard React data fetching pattern:
 *   useState for data / loading / error
 *   useEffect to trigger the fetch on mount
 *   A refetch function to manually re-trigger
 *
 * Usage:
 *   const { data, loading, error, refetch } = useApi(
 *     () => api.get('/orgs/mine').then(r => r.data.data.organizations),
 *     []  // dependencies — when to re-run (empty = only on mount)
 *   );
 *
 * Why pass a function instead of a URL string?
 *   Functions are more flexible — they can call any async logic,
 *   transform the response, handle custom error formats, etc.
 *   A URL string approach would need to know our API format.
 *
 * Why pass deps array?
 *   When fetched data depends on a prop (e.g., orgId from URL params),
 *   we need to re-fetch when that prop changes.
 *   deps works just like useEffect's dependency array.
 *
 * IMPORTANT FOR CALLERS:
 *   Do NOT pass an inline arrow function that captures changing variables.
 *   This creates a new function object every render → infinite loop.
 *   Instead pass stable references or use the deps array:
 *
 *   ✓ Correct — fetchFn is stable, orgId in deps triggers re-fetch:
 *   const fetchFn = useCallback(
 *     () => api.get(`/orgs/${orgId}`).then(r => r.data.data),
 *     [orgId]
 *   );
 *   const { data } = useApi(fetchFn, [orgId]);
 *
 *   ✓ Also correct — inline but deps prevents infinite loop:
 *   const { data } = useApi(() => api.get('/orgs/mine').then(...), []);
 *   The [] ensures the function is only called once even though it's recreated
 *   every render, because useEffect only re-runs when deps change.
 */

import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Fetches data from an async function, managing loading/error/data state.
 *
 * @param {Function} apiFn   - Async function that returns the data to store.
 *                             Should throw on failure (Axios does this automatically).
 * @param {Array}    [deps]  - Dependency array: hook re-fetches when values change.
 *                             Defaults to [] (fetch only once on mount).
 * @returns {{ data, loading, error, refetch }}
 */
const useApi = (apiFn, deps = []) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // useRef stores a mutable value that persists across renders without causing re-renders.
  // We use it to track whether the component is still mounted.
  // This prevents calling setState on an unmounted component (causes React warning).
  const mountedRef = useRef(true);

  // execute is the function that actually runs the API call.
  // We wrap it in useCallback so it has a stable reference.
  // This matters because we pass execute to useEffect as a dependency.
  // If execute were recreated every render, the effect would loop infinitely.
  const execute = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // Call the provided API function
      const result = await apiFn();

      // Only update state if the component is still mounted.
      // If the user navigates away while a request is in flight,
      // the request still completes but we should not update state.
      if (mountedRef.current) {
        setData(result);
      }
    } catch (err) {
      if (mountedRef.current) {
        // Extract the human-readable error message.
        // Our API returns { success: false, message: "..." }
        const message =
          err.response?.data?.message ||
          err.message ||
          'An unexpected error occurred. Please try again.';
        setError(message);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps); // deps controls when execute itself is recreated

  useEffect(() => {
    // Mark as mounted when effect runs (component is in the DOM)
    mountedRef.current = true;

    // Run the fetch
    execute();

    // Cleanup: mark as unmounted when the component leaves the DOM
    return () => {
      mountedRef.current = false;
    };
  }, [execute]); // Re-runs when execute changes (which happens when deps change)

  return {
    data,
    loading,
    error,
    refetch: execute, // expose execute as refetch for manual triggering
  };
};

export default useApi;