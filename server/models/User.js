/**
 * User.js — Mongoose schema and model for the users collection.
 *
 * This file does four things:
 *   1. Defines the shape and validation rules for a user document
 *   2. Adds a pre-save hook to hash passwords automatically before every save
 *   3. Adds a comparePassword instance method for login verification
 *   4. Overrides toJSON to strip sensitive fields from API responses
 *
 * PRE-SAVE HOOK PATTERN EXPLANATION:
 *   Mongoose 5+ middleware can signal completion in two ways:
 *     Callback style: function(next) { ...; next(); }
 *     Promise style:  async function() { ... }  ← Mongoose awaits the Promise
 *
 *   Using BOTH simultaneously (async function(next) { ...; next(); }) is a bug:
 *   Mongoose gets the "done" signal twice — once from next() and once from
 *   the Promise resolving. This causes double-execution or internal errors.
 *
 *   We use pure Promise style throughout: async function, no next parameter, no next() call.
 *   When the async function returns, Mongoose automatically proceeds.
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// ─── SCHEMA DEFINITION ────────────────────────────────────────────────────────
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
      maxlength: [50, 'Name cannot exceed 50 characters'],
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      // unique: true → MongoDB creates a unique index on email.
      // No two documents can have the same email value.
      // Does NOT imply required — you need required: true separately.
      lowercase: true,
      // lowercase: true → Mongoose converts value to lowercase before saving.
      // Prevents "P@gmail.com" and "p@gmail.com" being two different accounts.
      trim: true,
      match: [
        /^\S+@\S+\.\S+$/,
        'Please provide a valid email address',
      ],
    },

    password: {
      type: String,
      minlength: [6, 'Password must be at least 6 characters long'],
      // No required: true — Google OAuth users have no password.
      select: false,
      // select: false → this field is EXCLUDED from all query results by default.
      // To include it: User.findOne({ email }).select('+password')
      // Purpose: prevents accidental password hash exposure in API responses.
    },

    googleId: {
      type: String,
      unique: true,
      sparse: true,
      // sparse: true → unique index ignores documents where field is null/undefined.
      // Without sparse: only ONE document can have googleId=undefined (the index treats
      // undefined as a value). With sparse: unlimited documents can have no googleId,
      // but any actual googleId string must be unique across the collection.
    },

    avatar: {
      type: String,
      default: '',
      // Empty string = no custom avatar.
      // Frontend generates an initials-based avatar from the user's name.
    },
  },
  {
    timestamps: true,
    // Mongoose auto-adds:
    //   createdAt: set once when document is first inserted
    //   updatedAt: updated on every subsequent save() call
  }
);

// ─── PRE-SAVE HOOK ────────────────────────────────────────────────────────────
// Runs automatically before EVERY .save() and .create() call.
//
// PATTERN: async function with NO next parameter.
// Mongoose 5+ awaits the returned Promise. When the async function returns
// (either via explicit return or falling off the end), Mongoose proceeds.
// Do NOT mix this with calling next() — that signals completion twice.
//
// MUST be a regular function (not arrow function).
// Arrow functions do not have their own 'this'.
// Inside Mongoose hooks, 'this' = the document being saved.
// An arrow function would make 'this' undefined — the hook would crash.
userSchema.pre('save', async function () {
  // isModified('password') returns true when:
  //   A) This is a brand new user document being saved for the first time
  //      (all fields are considered "modified" on first save)
  //   B) An existing user explicitly changed their password
  //
  // isModified('password') returns false when:
  //   An existing user updated another field (name, avatar) and called save().
  //   The password field did not change — we must NOT re-hash it.
  //
  // WHY THIS CHECK IS CRITICAL:
  //   If you skip it: updating a user's name triggers save() which re-hashes
  //   the already-hashed password. bcrypt(bcrypt(password)) is not reversible
  //   to the original. Every subsequent login fails. All users locked out permanently.
  if (!this.isModified('password')) {
    return; // Just return. The async function resolves, Mongoose proceeds to save.
  }

  // Hash the plain text password with bcrypt.
  // 12 rounds = 2^12 = 4096 iterations of the compression function.
  // ~200ms on a modern CPU. Slow by design — makes brute-force attacks expensive.
  // this.password is currently the plain text string the user provided.
  // After this line, this.password is the 60-character bcrypt hash string.
  this.password = await bcrypt.hash(this.password, 12);

  // Async function returns here. Mongoose sees the Promise resolved. Proceeds to save.
  // The hashed string is now what gets stored in MongoDB — never the plain text.
});

// ─── INSTANCE METHOD: comparePassword ─────────────────────────────────────────
// Available on every user document instance: user.comparePassword(plainText)
//
// Called during login to verify the submitted password against the stored hash.
// We cannot reverse bcrypt — we re-hash the input with the stored salt and compare.
userSchema.methods.comparePassword = async function (candidatePassword) {
  // bcrypt.compare(plain, storedHash):
  //   1. Extracts the salt from storedHash (the salt is embedded in the hash string)
  //   2. Hashes candidatePassword with that same salt
  //   3. Compares the result to storedHash
  //   4. Returns true if they match, false otherwise
  //
  // 'this.password' is the stored bcrypt hash.
  // It is available here because the login controller uses .select('+password')
  // to override select: false for that specific query.
  return bcrypt.compare(candidatePassword, this.password);
};

// ─── toJSON OVERRIDE ─────────────────────────────────────────────────────────
// Called automatically by JSON.stringify() when Express serializes a response.
// When you write: res.json({ user }) — Express calls JSON.stringify which calls
// user.toJSON(). This is our last line of defense against password leaks.
//
// Belt-and-suspenders design:
//   select: false  → password excluded from most queries
//   toJSON          → password excluded even if accidentally included in a query
//   Two independent mechanisms: both would have to fail for a password to leak.
userSchema.methods.toJSON = function () {
  // toObject() converts the Mongoose Document to a plain JavaScript object (POJO).
  // Without this, you are working with a Mongoose proxy object that has special
  // behavior. toObject() gives you a clean, inspectable object.
  const userObject = this.toObject();

  // Delete sensitive/internal fields before the object gets serialized to JSON.
  delete userObject.password; // the bcrypt hash — never expose
  delete userObject.__v;      // Mongoose internal version key — implementation detail

  return userObject;
};

// ─── MODEL ────────────────────────────────────────────────────────────────────
// mongoose.model('User', userSchema):
//   - Binds the schema to the 'users' collection (Mongoose auto-pluralizes + lowercases)
//   - Registers the model globally in Mongoose — accessible app-wide
//   - Returns a Model class with static methods: find, findOne, findById, create, etc.
const User = mongoose.model('User', userSchema);

module.exports = User;