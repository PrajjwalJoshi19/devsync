/**
 * Sidebar.jsx — Fixed left navigation panel.
 *
 * Structure:
 *   ┌─────────────────────────────┐
 *   │ ⚡ DevSync              (logo) │  ← top branding
 *   ├─────────────────────────────┤
 *   │ ⌂ Dashboard                 │  ← nav items
 *   ├─────────────────────────────┤
 *   │ ORGANIZATIONS               │  ← section header
 *   │ > NSUT Team                 │  ← org nav items
 *   │ > Acme Corp                 │
 *   │ + New organization          │  ← create button
 *   ├─────────────────────────────┤
 *   │ [PJ] Prajjwal          [⤴] │  ← user + logout (bottom)
 *   └─────────────────────────────┘
 *
 * Active state detection:
 *   useLocation() returns the current URL path.
 *   We compare the path to determine which nav item is "active".
 *   Active items get a left border + lighter background + brighter text.
 */

import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Building2, Plus, LogOut, Zap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOrgs } from '../../context/OrgContext';
import Avatar from '../ui/Avatar';
import { Skeleton } from '../ui/Skeleton';

/**
 * Renders the fixed left navigation sidebar.
 * Reads org list from OrgContext (fetched once by OrgProvider in AppLayout).
 *
 * @param {Function} onCreateOrg - Called when user clicks "New organization"
 */
const Sidebar = ({ onCreateOrg }) => {
  const location = useLocation();
  const { user, logout } = useAuth();
  const { orgs, orgsLoading } = useOrgs();

  // Helper: is this path the currently active route?
  const isActive = (path) => {
    if (path === '/dashboard') return location.pathname === '/dashboard';
    return location.pathname.startsWith(path);
  };

  return (
    <div
      className="fixed left-0 top-0 bottom-0 w-60 flex flex-col z-40 border-r"
      style={{
        backgroundColor: '#161B22',
        borderColor: '#30363D',
        width: '240px',
      }}
    >
      {/* ── BRANDING ─────────────────────────────────────────────────── */}
      <div
        className="flex items-center gap-2.5 px-4 h-14 border-b flex-shrink-0"
        style={{ borderColor: '#30363D' }}
      >
        {/* Logo icon */}
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: '#7C6AF7' }}
        >
          <Zap size={14} className="text-white" />
        </div>
        <span
          className="text-sm font-semibold"
          style={{ color: '#E6EDF3' }}
        >
          DevSync
        </span>
      </div>

      {/* ── NAV ITEMS ────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-3 py-3">

        {/* Dashboard link */}
        <NavItem
          to="/dashboard"
          icon={LayoutDashboard}
          label="Dashboard"
          active={isActive('/dashboard')}
        />

        {/* ── ORGANIZATIONS SECTION ─────────────────────────────────── */}
        <div className="mt-4 mb-1 px-2">
          <span
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: '#484F58' }}
          >
            Organizations
          </span>
        </div>

        {/* Loading state: show skeleton items */}
        {orgsLoading && (
          <div className="space-y-1 mt-1">
            {[1, 2].map(i => (
              <div key={i} className="flex items-center gap-2 px-2 py-2">
                <Skeleton className="w-5 h-5 rounded flex-shrink-0" />
                <Skeleton className="h-3.5 flex-1" />
              </div>
            ))}
          </div>
        )}

        {/* Org nav items */}
        {!orgsLoading && orgs.map((org) => (
          <OrgNavItem
            key={org._id}
            org={org}
            active={isActive(`/orgs/${org._id}`)}
          />
        ))}

        {/* "New organization" button */}
        <button
          onClick={onCreateOrg}
          className={`
            w-full flex items-center gap-2.5 px-2 py-2 rounded-lg
            text-sm transition-colors duration-150 mt-0.5
          `}
          style={{ color: '#8B949E' }}
          onMouseEnter={e => {
            e.currentTarget.style.backgroundColor = '#21262D';
            e.currentTarget.style.color = '#E6EDF3';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.color = '#8B949E';
          }}
        >
          <Plus size={16} style={{ color: 'currentColor' }} />
          <span>New organization</span>
        </button>
      </div>

      {/* ── USER SECTION (bottom) ─────────────────────────────────────── */}
      <div
        className="flex items-center gap-2.5 px-3 py-3 border-t flex-shrink-0"
        style={{ borderColor: '#30363D' }}
      >
        <Avatar user={user} size="sm" />

        {/* Name — truncated if long */}
        <div className="flex-1 min-w-0">
          <p
            className="text-sm font-medium truncate"
            style={{ color: '#E6EDF3' }}
          >
            {user?.name}
          </p>
        </div>

        {/* Logout button */}
        <button
          onClick={logout}
          className="w-7 h-7 rounded-md flex items-center justify-center transition-colors flex-shrink-0"
          style={{ color: '#484F58' }}
          title="Sign out"
          onMouseEnter={e => {
            e.currentTarget.style.color = '#F85149';
            e.currentTarget.style.backgroundColor = 'rgba(248,81,73,0.08)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = '#484F58';
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <LogOut size={15} />
        </button>
      </div>
    </div>
  );
};

// ─── SUB-COMPONENTS ───────────────────────────────────────────────────────────

/**
 * NavItem — a single navigation link in the sidebar.
 *
 * @param {string}           to     - URL to navigate to
 * @param {React.ElementType} icon  - Lucide icon component
 * @param {string}           label  - Display text
 * @param {boolean}          active - Whether this item is the current route
 */
const NavItem = ({ to, icon: Icon, label, active }) => (
  <Link
    to={to}
    className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm transition-colors duration-150 relative"
    style={{
      // Active: 2px left border + lighter background + primary text
      // Inactive: no border + transparent background + secondary text
      backgroundColor: active ? '#21262D' : 'transparent',
      color: active ? '#E6EDF3' : '#8B949E',
      // We create the left accent border using box-shadow (no extra DOM element needed)
      boxShadow: active ? 'inset 2px 0 0 #7C6AF7' : 'none',
    }}
    onMouseEnter={e => {
      if (!active) {
        e.currentTarget.style.backgroundColor = '#21262D';
        e.currentTarget.style.color = '#E6EDF3';
      }
    }}
    onMouseLeave={e => {
      if (!active) {
        e.currentTarget.style.backgroundColor = 'transparent';
        e.currentTarget.style.color = '#8B949E';
      }
    }}
  >
    <Icon size={17} />
    <span className="truncate">{label}</span>
  </Link>
);

/**
 * OrgNavItem — sidebar nav item for an organization.
 * Shows a colored dot derived from the org name.
 */
const OrgNavItem = ({ org, active }) => (
  <Link
    to={`/orgs/${org._id}`}
    className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm transition-colors duration-150"
    style={{
      backgroundColor: active ? '#21262D' : 'transparent',
      color: active ? '#E6EDF3' : '#8B949E',
      boxShadow: active ? 'inset 2px 0 0 #7C6AF7' : 'none',
    }}
    onMouseEnter={e => {
      if (!active) {
        e.currentTarget.style.backgroundColor = '#21262D';
        e.currentTarget.style.color = '#E6EDF3';
      }
    }}
    onMouseLeave={e => {
      if (!active) {
        e.currentTarget.style.backgroundColor = 'transparent';
        e.currentTarget.style.color = '#8B949E';
      }
    }}
    title={org.name}
  >
    {/* Org color dot */}
    <span
      className="w-2 h-2 rounded-full flex-shrink-0"
      style={{ backgroundColor: org.color || '#7C6AF7' }}
    />
    <span className="truncate">{org.name}</span>
    {/* Role badge — subtle reminder of your role */}
    {active && org.role && (
      <span
        className="ml-auto text-[10px] px-1.5 py-0.5 rounded flex-shrink-0"
        style={{
          backgroundColor: 'rgba(124,106,247,0.12)',
          color: '#7C6AF7',
        }}
      >
        {org.role}
      </span>
    )}
  </Link>
);

export default Sidebar;