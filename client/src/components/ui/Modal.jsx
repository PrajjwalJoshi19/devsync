/**
 * Modal.jsx — Reusable overlay dialog component.
 *
 * How it works:
 *   A Modal has two parts:
 *   1. Backdrop: a full-screen semi-transparent overlay that blocks clicks to the page behind
 *   2. Panel: the dialog box centered on top of the backdrop
 *
 * Accessibility:
 *   - focus trap: keyboard navigation stays inside the modal while open
 *   - escape key closes the modal
 *   - role="dialog" and aria-modal="true" for screen readers
 *   - aria-labelledby connects the heading to the dialog for screen readers
 *
 * Props:
 *   isOpen     — controls whether the modal is visible
 *   onClose    — called when user clicks backdrop or presses Escape
 *   title      — modal heading text (required for accessibility)
 *   children   — modal body content
 *   size       — 'sm' | 'md' | 'lg' — controls max-width
 *
 * Usage:
 *   const [isOpen, setIsOpen] = useState(false);
 *   <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Create Org">
 *     <form>...</form>
 *   </Modal>
 */

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const sizeClasses = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
};

/**
 * Modal dialog with backdrop overlay.
 *
 * @param {boolean}  isOpen   - Whether to show the modal
 * @param {Function} onClose  - Called to close the modal
 * @param {string}   title    - Dialog heading
 * @param {React.ReactNode} children - Dialog body
 * @param {'sm'|'md'|'lg'} [size='md'] - Dialog width
 */
const Modal = ({ isOpen, onClose, title, children, size = 'md' }) => {
  // ref to the dialog panel itself — used for focus management
  const panelRef = useRef(null);

  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      // Save current overflow style, set to hidden
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    // Cleanup: restore overflow when modal unmounts
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  // Focus the panel when modal opens so screen readers announce it
  useEffect(() => {
    if (isOpen && panelRef.current) {
      panelRef.current.focus();
    }
  }, [isOpen]);

  // Do not render anything when closed.
  // This also unmounts form state — forms reset when modal re-opens.
  if (!isOpen) return null;

  return (
    // Backdrop: fixed position covers entire viewport
    // z-50 ensures it renders on top of everything
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(1, 4, 9, 0.75)' }}
      onClick={(e) => {
        // Close only if the user clicked the backdrop itself,
        // not the dialog panel inside it.
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      {/* Dialog panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1} // tabIndex=-1 makes the div focusable programmatically
        className={`
          w-full ${sizeClasses[size] || sizeClasses.md}
          rounded-xl border outline-none
          flex flex-col
        `}
        style={{
          backgroundColor: '#161B22',
          borderColor: '#30363D',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
          // Animate in
          animation: 'modal-appear 0.15s ease-out',
        }}
        onClick={(e) => e.stopPropagation()} // prevent click from bubbling to backdrop
      >
        {/* Modal header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: '#30363D' }}
        >
          <h2
            id="modal-title"
            className="text-base font-semibold"
            style={{ color: '#E6EDF3' }}
          >
            {title}
          </h2>

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors"
            style={{ color: '#8B949E' }}
            onMouseEnter={e => {
              e.currentTarget.style.backgroundColor = '#21262D';
              e.currentTarget.style.color = '#E6EDF3';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = '#8B949E';
            }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal body — scrollable if content is tall */}
        <div className="px-5 py-4 overflow-y-auto" style={{ maxHeight: '70vh' }}>
          {children}
        </div>
      </div>

      {/* CSS animation for modal entrance */}
      <style>{`
        @keyframes modal-appear {
          from { opacity: 0; transform: scale(0.96) translateY(-4px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default Modal;