/**
 * DashboardPage.jsx — Main landing page after login.
 *
 * What it shows:
 *   1. Greeting with user's name
 *   2. Stats row: total orgs, total tasks assigned (across all orgs)
 *   3. Organization grid: cards for each org with quick info
 *
 * Data flow:
 *   - Org list comes from OrgContext (fetched in AppLayout, shared)
 *   - Dashboard reads orgs via useOrgs() — no additional API call needed
 *   - "Create org" modal is managed in AppLayout, triggered via UI here
 *
 * Role-based UI:
 *   All users see the same dashboard — it shows THEIR organizations.
 *   Role matters within each org, which is shown on the org card.
 */

import { useNavigate } from 'react-router-dom';
import { Building2, Users, ChevronRight, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOrgs } from '../context/OrgContext';
import AppLayout from '../components/layout/AppLayout';
import { SkeletonCard } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { formatDate } from '../utils/helpers';

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <AppLayout>
      <DashboardContent user={user} navigate={navigate} />
    </AppLayout>
  );
};

/**
 * DashboardContent — rendered inside AppLayout (so it has access to OrgContext via useOrgs).
 * Split from DashboardPage to keep the component clean.
 */
const DashboardContent = ({ user, navigate }) => {
  const { orgs, orgsLoading, orgsError } = useOrgs();

  // Greeting based on time of day
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  // Compute totals from the orgs list
  const totalOrgs = orgs.length;
  const totalMembers = orgs.reduce((sum, org) => sum + (org.memberCount || 0), 0);

  return (
    <div className="max-w-5xl mx-auto">
      {/* ── GREETING HEADER ────────────────────────────────────────── */}
      <div className="mb-8">
        <h1
          className="text-2xl font-bold mb-1"
          style={{ color: '#E6EDF3' }}
        >
          {getGreeting()}, {user?.name?.split(' ')[0]} 👋
        </h1>
        <p className="text-sm" style={{ color: '#8B949E' }}>
          Here's an overview of your workspaces
        </p>
      </div>

      {/* ── STATS ROW ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-8">
        <StatCard
          label="Organizations"
          value={orgsLoading ? '—' : totalOrgs}
          icon={Building2}
          color="#7C6AF7"
        />
        <StatCard
          label="Total members"
          value={orgsLoading ? '—' : totalMembers}
          icon={Users}
          color="#58A6FF"
        />
      </div>

      {/* ── ORGANIZATIONS SECTION ─────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2
            className="text-base font-semibold"
            style={{ color: '#E6EDF3' }}
          >
            My Organizations
          </h2>
          {/* The "New" button here is redundant with the sidebar button,
              but useful for new users who don't know about the sidebar yet. */}
        </div>

        {/* Error state */}
        {orgsError && !orgsLoading && (
          <div
            className="rounded-lg px-4 py-3 text-sm border mb-4"
            style={{
              backgroundColor: 'rgba(248,81,73,0.08)',
              borderColor: 'rgba(248,81,73,0.2)',
              color: '#F85149',
            }}
          >
            Failed to load organizations: {orgsError}
          </div>
        )}

        {/* Loading state: skeleton grid */}
        {orgsLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => <SkeletonCard key={i} />)}
          </div>
        )}

        {/* Empty state: new user with no orgs */}
        {!orgsLoading && !orgsError && orgs.length === 0 && (
          <EmptyState
            icon={Building2}
            heading="No organizations yet"
            subtext="Create your first organization to start collaborating with your team."
          />
        )}

        {/* Org cards grid */}
        {!orgsLoading && orgs.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {orgs.map(org => (
              <OrgCard
                key={org._id}
                org={org}
                onClick={() => navigate(`/orgs/${org._id}`)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ─── STAT CARD ────────────────────────────────────────────────────────────────

/**
 * StatCard — small summary metric card.
 */
const StatCard = ({ label, value, icon: Icon, color }) => (
  <div
    className="rounded-lg p-4 border"
    style={{
      backgroundColor: '#21262D',
      borderColor: '#30363D',
      boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
    }}
  >
    <div className="flex items-start justify-between mb-3">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center"
        style={{ backgroundColor: `${color}18` }}  // 18 = ~10% opacity hex
      >
        <Icon size={16} style={{ color }} />
      </div>
    </div>
    <div
      className="text-2xl font-bold mb-0.5"
      style={{ color: '#E6EDF3' }}
    >
      {value}
    </div>
    <div className="text-xs" style={{ color: '#8B949E' }}>
      {label}
    </div>
  </div>
);

// ─── ORG CARD ─────────────────────────────────────────────────────────────────

/**
 * OrgCard — clickable card representing one organization.
 * Shows: color accent, name, description, member count, user's role.
 */
const OrgCard = ({ org, onClick }) => (
  <button
    onClick={onClick}
    className="text-left w-full rounded-lg p-4 border transition-colors duration-150 group"
    style={{
      backgroundColor: '#21262D',
      borderColor: '#30363D',
      boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
    }}
    onMouseEnter={e => {
      e.currentTarget.style.borderColor = '#484F58';
      e.currentTarget.style.backgroundColor = '#2D333B';
    }}
    onMouseLeave={e => {
      e.currentTarget.style.borderColor = '#30363D';
      e.currentTarget.style.backgroundColor = '#21262D';
    }}
  >
    {/* Color accent bar at top */}
    <div
      className="w-8 h-1 rounded-full mb-3"
      style={{ backgroundColor: org.color || '#7C6AF7' }}
    />

    {/* Org name + arrow */}
    <div className="flex items-start justify-between gap-2 mb-2">
      <h3
        className="font-semibold text-sm leading-snug"
        style={{ color: '#E6EDF3' }}
      >
        {org.name}
      </h3>
      <ChevronRight
        size={15}
        className="flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ color: '#8B949E' }}
      />
    </div>

    {/* Description */}
    {org.description && (
      <p
        className="text-xs mb-3 line-clamp-2"
        style={{ color: '#8B949E' }}
      >
        {org.description}
      </p>
    )}

    {/* Footer: member count + your role */}
    <div className="flex items-center justify-between mt-3">
      <span className="text-xs" style={{ color: '#484F58' }}>
        {org.memberCount} {org.memberCount === 1 ? 'member' : 'members'}
      </span>
      <Badge type="role" value={org.role} />
    </div>
  </button>
);

export default DashboardPage;