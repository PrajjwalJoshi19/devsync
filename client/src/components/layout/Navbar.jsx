/**
 * Navbar.jsx — Top navigation bar showing current context and user info.
 *
 * Contents:
 *   Left: breadcrumb showing where you are (Dashboard / Org Name / Project Name)
 *   Right: user avatar with name tooltip
 *
 * Breadcrumb logic:
 *   We parse the URL path and org list to build a readable breadcrumb.
 *   /dashboard → "Dashboard"
 *   /orgs/:orgId → "Dashboard / Org Name"
 *   /projects/:projectId → "Dashboard / Org Name / Project Name"
 *
 * Note: Getting the org name for the breadcrumb requires looking up the orgId
 * from the URL in the orgs list. We read from OrgContext for this.
 */

/**
 * Navbar.jsx — Top navigation bar with breadcrumb and user section.
 *
 * Changes from Session 9:
 *   - buildBreadcrumbs now accepts `locationState` (third parameter)
 *   - For /projects/:projectId: reads orgId, orgName, projectName from
 *     location.state (passed when navigating from OrgPage)
 *   - If state is missing (e.g., user refreshed): falls back to generic "Project"
 *
 * How navigation state for breadcrumbs works:
 *   OrgPage (on project card click):
 *     navigate(`/projects/${project._id}`, {
 *       state: { orgId, orgName, projectName: project.name }
 *     })
 *
 *   Navbar reads location.state and uses orgName/projectName in breadcrumbs.
 *   React Router preserves state during same-session navigation.
 *   State is LOST on page refresh — we gracefully show "Project" as fallback.
 */

import { useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useOrgs } from '../../context/OrgContext';
import Avatar from '../ui/Avatar';
import { ChevronRight } from 'lucide-react';

const Navbar = () => {
  const { user } = useAuth();
  const { orgs } = useOrgs();
  const location = useLocation();

  // Pass location.state to the breadcrumb builder for project names
  const breadcrumbs = buildBreadcrumbs(location.pathname, orgs, location.state);

  return (
    <header
      className="sticky top-0 z-30 flex items-center justify-between px-6 border-b"
      style={{
        backgroundColor: '#161B22',
        borderColor: '#30363D',
        height: '56px',
      }}
    >
      {/* ── BREADCRUMB ───────────────────────────────────────────────── */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5">
        {breadcrumbs.map((crumb, index) => (
          <span key={index} className="flex items-center gap-1.5">
            {index > 0 && (
              <ChevronRight size={14} style={{ color: '#484F58' }} />
            )}
            {crumb.href && index < breadcrumbs.length - 1 ? (
              <Link
                to={crumb.href}
                // Pass existing location.state through so navigating via breadcrumb
                // doesn't lose the project context for deeper navigation
                state={location.state}
                className="text-sm transition-colors"
                style={{ color: '#8B949E' }}
                onMouseEnter={e => e.currentTarget.style.color = '#E6EDF3'}
                onMouseLeave={e => e.currentTarget.style.color = '#8B949E'}
              >
                {crumb.label}
              </Link>
            ) : (
              <span
                className="text-sm font-medium"
                style={{
                  color: index === breadcrumbs.length - 1 ? '#E6EDF3' : '#8B949E',
                }}
              >
                {crumb.label}
              </span>
            )}
          </span>
        ))}
      </nav>

      {/* ── USER SECTION ─────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span
            className="text-sm hidden sm:block"
            style={{ color: '#8B949E' }}
          >
            {user?.name}
          </span>
          <Avatar user={user} size="sm" />
        </div>
      </div>
    </header>
  );
};

// ─── BREADCRUMB BUILDER ───────────────────────────────────────────────────────

/**
 * Builds the breadcrumb trail from the current URL and navigation state.
 *
 * @param {string} pathname      - Current URL path
 * @param {Array}  orgs          - User's org list (for org name lookup)
 * @param {Object} locationState - React Router navigation state (may be null on refresh)
 * @returns {Array<{ label: string, href: string|null }>}
 */
const buildBreadcrumbs = (pathname, orgs, locationState) => {
  const parts = pathname.split('/').filter(Boolean);

  if (parts.length === 0 || parts[0] === 'dashboard') {
    return [{ label: 'Dashboard', href: '/dashboard' }];
  }

  if (parts[0] === 'orgs' && parts[1]) {
    const orgId  = parts[1];
    const org    = orgs.find(o => o._id === orgId);
    const label  = org?.name || 'Organization';

    return [
      { label: 'Dashboard', href: '/dashboard' },
      { label: label,       href: `/orgs/${orgId}` },
    ];
  }

  if (parts[0] === 'projects' && parts[1]) {
    // locationState is set by OrgPage when navigating to a project:
    //   navigate(`/projects/${id}`, { state: { orgId, orgName, projectName } })
    //
    // On direct URL visit or page refresh, locationState is null.
    // We fall back to generic labels gracefully.
    const state       = locationState || {};
    const crumbs = [
      { label: 'Dashboard', href: '/dashboard' },
    ];

    // Add org breadcrumb only if we have the orgId to link to
    if (state.orgId) {
      crumbs.push({
        label: state.orgName || 'Organization',
        href:  `/orgs/${state.orgId}`,
      });
    }

    crumbs.push({
      label: state.projectName || 'Project',
      href:  null,  // current page — not a link
    });

    return crumbs;
  }

  // Fallback: capitalize the first path segment
  return [{
    label: parts[0].charAt(0).toUpperCase() + parts[0].slice(1),
    href:  null,
  }];
};

export default Navbar;