/**
 * Organization.js — Mongoose schema for the organizations collection.
 *
 * An organization is the top-level tenant in DevSync.
 * Everything (projects, tasks, activity) belongs to an organization.
 *
 * Slug:
 *   A URL-safe identifier generated from the org name.
 *   Example: "DevSync Team" → "devsync-team"
 *   If "devsync-team" is taken: "devsync-team-1", "devsync-team-2", etc.
 *   Generated automatically in a pre-save hook. Never modified after creation.
 *   Slugs are useful for human-readable URLs: /orgs/devsync-team instead of /orgs/6650a1b2...
 */

const mongoose = require('mongoose');

// ─── SLUG HELPER ──────────────────────────────────────────────────────────────
/**
 * Converts a string into a URL-safe slug.
 * @param {string} name - The organization name
 * @returns {string} A lowercase, hyphenated, alphanumeric-only slug
 */
const generateSlugFromName = (name) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, '') // remove everything except letters, numbers, whitespace
    .replace(/\s+/g, '-')        // replace one or more whitespace characters with a hyphen
    .replace(/-+/g, '-')         // collapse multiple consecutive hyphens into one
    .replace(/^-+|-+$/g, '');    // remove any leading or trailing hyphens
};

// ─── SCHEMA ───────────────────────────────────────────────────────────────────
const orgSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Organization name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },

    slug: {
      type: String,
      unique: true,
      // Set by the pre-save hook. Never set manually by controllers.
      // unique: true creates a MongoDB unique index on this field.
      lowercase: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },

    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Organization must have an owner'],
      // ref: 'User' enables Mongoose .populate() on this field.
      // Calling org.populate('ownerId') replaces the ObjectId with the full User document.
    },
  },
  {
    timestamps: true,
    // Adds: createdAt (when org was created), updatedAt (last modification).
    // Managed by Mongoose, never set manually.
  }
);

// ─── PRE-SAVE HOOK: AUTO-GENERATE SLUG ────────────────────────────────────────
// Runs before every .save() and .create() call.
// Pure async style (no next parameter) — Mongoose awaits the returned Promise.
//
// Slug generation only happens when creating a NEW organization (this.isNew).
// Once a slug is set, it never changes — it is part of the org's permanent identity.
// Changing a slug would break bookmarked URLs and any external references.
orgSchema.pre('save', async function () {
  if (!this.isNew) return; // Slug is immutable after creation

  // Generate the base slug from the org name.
  // Fallback to 'org' if the name is entirely non-alphanumeric (e.g., "!!!").
  const baseSlug = generateSlugFromName(this.name) || 'org';

  let slug = baseSlug;
  let counter = 1;

  // Ensure uniqueness. Keep trying with incrementing counter suffix until
  // we find a slug that does not already exist in the database.
  //
  // this.constructor refers to the Organization model class.
  // We cannot write 'Organization.findOne' here because the Organization
  // variable is not yet defined at the point this hook is declared
  // (it is defined two lines after the schema, after this hook is registered).
  // this.constructor correctly references the model after it is compiled.
  //
  // eslint-disable-next-line no-await-in-loop — necessary sequential check
  while (await this.constructor.findOne({ slug })) {
    slug = `${baseSlug}-${counter}`;
    counter++;
  }

  this.slug = slug;
});

// ─── MODEL ────────────────────────────────────────────────────────────────────
const Organization = mongoose.model('Organization', orgSchema);

module.exports = Organization;