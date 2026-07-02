/**
 * AppLayout.jsx — Shell component wrapping all authenticated pages.
 *
 * Structure:
 *   ┌────────────────────────────────────────────────────────┐
 *   │ Sidebar (fixed 240px) │ Navbar (top, sticky)           │
 *   │                       │────────────────────────────────│
 *   │                       │                                │
 *   │                       │    {children}                  │
 *   │                       │                                │
 *   └───────────────────────┴────────────────────────────────┘
 *
 * Responsibilities:
 *   1. Provides OrgContext (fetches org list once, shared with Sidebar + pages)
 *   2. Renders Sidebar (fixed left)
 *   3. Renders Navbar (sticky top, right of sidebar)
 *   4. Renders page content in the main area (right of sidebar, below navbar)
 *   5. Manages the "Create Organization" modal (shared between Sidebar and Dashboard)
 *
 * Why manage the modal here instead of in DashboardPage?
 *   The Sidebar's "New organization" button must open the create org modal.
 *   If the modal lived in DashboardPage, the Sidebar couldn't open it.
 *   By lifting the modal state to AppLayout, both Sidebar and DashboardPage
 *   can trigger it via the onCreateOrg prop and onOrgCreated callback.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { OrgProvider, useOrgs } from '../../context/OrgContext';
import { SkeletonStyles } from '../ui/Skeleton';
import api from '../../services/api';

/**
 * Inner layout — consumes OrgContext (must be inside OrgProvider).
 */
const AppLayoutInner = ({ children }) => {
  const navigate = useNavigate();
  const { refreshOrgs } = useOrgs();

  // State for the "Create Organization" modal
  const [createOrgOpen, setCreateOrgOpen] = useState(false);

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#0D1117' }}>
      {/* Inject skeleton animation keyframes globally */}
      <SkeletonStyles />

      {/* Sidebar: fixed position, does not scroll with content */}
      <Sidebar onCreateOrg={() => setCreateOrgOpen(true)} />

      {/* Main area: offset left by sidebar width */}
      <div style={{ marginLeft: '240px' }}>
        {/* Navbar: sticky at top of scrollable area */}
        <Navbar />

        {/* Page content */}
        <main className="p-6 min-h-[calc(100vh-56px)]">
          {/* min-h subtracts navbar height so short pages still fill the screen */}
          {children}
        </main>
      </div>

      {/* Create Organization Modal — rendered at this level so Sidebar can open it */}
      <CreateOrgModal
        isOpen={createOrgOpen}
        onClose={() => setCreateOrgOpen(false)}
        onSuccess={(org) => {
          refreshOrgs();                   // re-fetch orgs so sidebar updates
          setCreateOrgOpen(false);
          toast.success(`"${org.name}" created!`);
          navigate(`/orgs/${org._id}`);   // take user to the new org
        }}
      />
    </div>
  );
};

/**
 * AppLayout — outer wrapper that provides OrgContext before rendering the inner layout.
 * This ensures OrgContext is available to Sidebar, Navbar, and all page children.
 *
 * @param {React.ReactNode} children - The page component to render in the content area
 */
const AppLayout = ({ children }) => (
  <OrgProvider>
    <AppLayoutInner>
      {children}
    </AppLayoutInner>
  </OrgProvider>
);

// ─── CREATE ORG MODAL ─────────────────────────────────────────────────────────

/**
 * CreateOrgModal — Modal form for creating a new organization.
 * Lifted into AppLayout so both Sidebar and DashboardPage can trigger it.
 *
 * @param {boolean}  isOpen    - Whether to show the modal
 * @param {Function} onClose   - Called when cancelled
 * @param {Function} onSuccess - Called with the new org object on success
 */
const CreateOrgModal = ({ isOpen, onClose, onSuccess }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Reset form when modal opens
  const handleClose = () => {
    setName('');
    setDescription('');
    setErrors({});
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Client-side validation
    const newErrors = {};
    if (!name.trim()) newErrors.name = 'Organization name is required';
    else if (name.trim().length < 2) newErrors.name = 'Name must be at least 2 characters';
    else if (name.trim().length > 100) newErrors.name = 'Name cannot exceed 100 characters';
    if (description.length > 500) newErrors.description = 'Description cannot exceed 500 characters';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.post('/orgs/', { name: name.trim(), description: description.trim() });
      const { organization } = response.data.data;
      // Reset form
      setName('');
      setDescription('');
      setErrors({});
      onSuccess(organization);
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to create organization';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Create organization" size="sm">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Name"
          type="text"
          value={name}
          onChange={e => {
            setName(e.target.value);
            if (errors.name) setErrors(prev => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
          placeholder="e.g. NSUT Team, Acme Corp"
          autoFocus
        />

        <Input
          label="Description"
          type="text"
          value={description}
          onChange={e => {
            setDescription(e.target.value);
            if (errors.description) setErrors(prev => ({ ...prev, description: undefined }));
          }}
          error={errors.description}
          placeholder="Optional — what is this team for?"
          helperText={!errors.description ? 'Optional, up to 500 characters' : undefined}
        />

        {/* Form actions */}
        <div className="flex gap-2 justify-end pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={isSubmitting}>
            Create organization
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default AppLayout;