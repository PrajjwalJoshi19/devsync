/**
 * useSocket.js — Custom hook for Socket.io connection management.
 *
 * What this hook does:
 *   1. Creates a Socket.io connection with JWT auth and orgId when mounted
 *   2. Joins the org's room so we receive real-time events
 *   3. Cleans up (disconnects) when the component unmounts or orgId changes
 *   4. Returns the socket instance so components can attach event listeners
 *
 * Usage in a page component:
 *   const socket = useSocket(orgId);
 *
 *   useEffect(() => {
 *     if (!socket) return;
 *
 *     const handleMemberAdded = ({ membership }) => {
 *       setMembers(prev => [...prev, membership]);
 *     };
 *
 *     socket.on('member:added', handleMemberAdded);
 *
 *     // IMPORTANT: always clean up listeners on unmount
 *     return () => socket.off('member:added', handleMemberAdded);
 *   }, [socket]);
 *
 * Why return the socket directly instead of wrapping events?
 *   Different components need different events.
 *   Wrapping every possible event in the hook couples it to specific features.
 *   Returning the socket gives components full flexibility.
 *   The component is responsible for attaching and cleaning up its own listeners.
 *
 * Why use useRef for the socket?
 *   useRef stores a value that persists across renders without causing re-renders.
 *   If we stored the socket in useState, every event would cause a re-render
 *   (since socket emits events and useState triggers renders).
 *   We only need the socket reference — not the socket's state — to trigger renders.
 *   useState for the `connected` flag is appropriate because UI should reflect connection status.
 */

import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

// The Socket.io server URL — same host as our API but without the /api/v1 path.
// VITE_API_URL = 'http://localhost:5000/api/v1'
// Socket server = 'http://localhost:5000'
const SOCKET_URL = import.meta.env.VITE_API_URL?.replace('/api/v1', '') || 'http://localhost:5000';

/**
 * Manages a Socket.io connection for a specific organization room.
 *
 * @param {string|null} orgId - The MongoDB _id of the org room to join.
 *                              Pass null to not connect (e.g., on dashboard with no active org).
 * @returns {object|null}       The Socket.io socket instance, or null if not connected.
 */
const useSocket = (orgId) => {
  // socketRef holds the Socket.io instance — using ref so changes don't cause re-renders
  const socketRef = useRef(null);

  // connected state drives the UI — components can show online/offline indicators
  const [connected, setConnected] = useState(false);

  // Expose the socket instance so components can attach event listeners
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    // Do not connect if orgId is not provided.
    // The dashboard page shows multiple orgs — it doesn't need a socket connection.
    // Individual org pages connect with their specific orgId.
    if (!orgId) return;

    const token = localStorage.getItem('token');
    if (!token) return; // Cannot authenticate without a token

    // Create the Socket.io connection.
    // The auth object is sent in the WebSocket handshake.
    // The server's io.use() middleware reads socket.handshake.auth.
    const newSocket = io(SOCKET_URL, {
      auth: {
        token,   // JWT for authentication in the Socket.io middleware
        orgId,   // Which org room to auto-join on connection
      },
      // Reconnection settings
      reconnection: true,           // auto-reconnect on disconnect
      reconnectionAttempts: 5,      // try 5 times before giving up
      reconnectionDelay: 1000,      // start with 1 second delay
      reconnectionDelayMax: 10000,  // max 10 seconds between retries
    });

    socketRef.current = newSocket;
    setSocket(newSocket);

    // Connection events
    newSocket.on('connect', () => {
      setConnected(true);
    });

    newSocket.on('disconnect', (reason) => {
      setConnected(false);
      // reason can be: 'transport close', 'server namespace disconnect', etc.
      console.log(`[Socket] Disconnected: ${reason}`);
    });

    newSocket.on('connect_error', (err) => {
      // Connection failed (bad token, server down, etc.)
      console.error('[Socket] Connection error:', err.message);
    });

    // Cleanup: disconnect when component unmounts or orgId changes.
    // If orgId changes (navigating from one org to another):
    //   1. This cleanup runs, disconnecting the old org's socket
    //   2. The effect re-runs with the new orgId, creating a new connection
    return () => {
      newSocket.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnected(false);
    };
  }, [orgId]); // Re-run when orgId changes

  return socket;
  // Note: connected state is not returned — components use socket.connected directly
  // or listen to 'connect'/'disconnect' events on the socket.
  // We keep it local in this hook. If a component needs it, they can listen themselves.
};

export default useSocket;