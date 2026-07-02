/**
 * passport.js — Google OAuth 2.0 strategy configuration.
 *
 * What Passport does:
 *   Passport is an authentication middleware library.
 *   A "strategy" is a plugin that knows how to authenticate with one specific provider.
 *   passport-google-oauth20 handles: building the Google authorization URL,
 *   exchanging the authorization code for an access token, calling Google's
 *   user info API, and returning the profile to our verify callback.
 *
 * Our job (the verify callback):
 *   Receive the Google profile.
 *   Find or create the user in our MongoDB.
 *   Call done(null, user) to signal success, or done(error) to signal failure.
 *
 * Account linking logic:
 *   Scenario A: User logs in with Google for the first time → create new user.
 *   Scenario B: User already used Google login before → find by googleId, return user.
 *   Scenario C: User registered with email/password, now tries Google with same email
 *               → link the accounts: add googleId to existing document.
 *   This means one real person always has one account, regardless of login method.
 */

const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('../models/User');

// ─── GOOGLE STRATEGY ──────────────────────────────────────────────────────────
// passport.use() registers a strategy instance with Passport.
// The string 'google' is how this strategy is referenced in routes:
//   passport.authenticate('google', ...) ← that 'google' string matches here.
passport.use(
  new GoogleStrategy(
    {
      // These come from .env — never hardcode OAuth credentials.
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL,

      // scope is defined here OR in the authenticate call.
      // We define it in the route call so it is visible where the route is defined.
    },

    // ── VERIFY CALLBACK ─────────────────────────────────────────────────────
    // Passport calls this function AFTER completing the OAuth exchange.
    // Parameters provided by Passport:
    //   accessToken  — Google access token. Can call Google APIs on user's behalf.
    //                  We do NOT store this — we only need it to get the profile (done here).
    //   refreshToken — Token to get a new access token when it expires.
    //                  We do NOT store this — we do not need ongoing Google API access.
    //   profile      — The user's Google profile data. Contains everything we need.
    //   done         — Callback: done(null, user) = success, done(error) = failure.
    async (accessToken, refreshToken, profile, done) => {
      try {
        // ── EXTRACT DATA FROM GOOGLE PROFILE ──────────────────────────────
        // profile.id is Google's unique stable identifier for this Google account.
        // It never changes, even if the user changes their email or name.
        const googleId = profile.id;

        // profile.emails is an array because Google accounts can have multiple emails.
        // [0] is the primary email. The ?. is optional chaining — safe access in case
        // the array is empty (very rare but defensive programming).
        const email = profile.emails?.[0]?.value;

        // profile.displayName is the user's full name on their Google account.
        // Fallback to 'User' if Google somehow does not provide it.
        const name = profile.displayName || 'User';

        // profile.photos is an array of profile picture URLs.
        // Google profile photos are public URLs — we store the URL, not the image.
        const avatar = profile.photos?.[0]?.value || '';

        // Validate that we actually received an email.
        // Very rarely, a Google account has no verified email (mostly old accounts).
        if (!email) {
          return done(
            new Error(
              'No email returned from Google. Please ensure your Google account has a verified email address.'
            ),
            null
          );
        }

        // ── SCENARIO B: RETURNING GOOGLE USER ─────────────────────────────
        // Check if this Google account has logged in before by searching for googleId.
        // This is the fastest path — a simple indexed lookup on googleId.
        let user = await User.findOne({ googleId });
        if (user) {
          // User found. done(null, user) tells Passport: "authentication succeeded,
          // here is the user object." Passport attaches it to req.user.
          return done(null, user);
        }

        // ── SCENARIO C: EXISTING EMAIL/PASSWORD USER TRIES GOOGLE ─────────
        // No document has this googleId yet. Check if the email exists (from a
        // previous email/password registration).
        user = await User.findOne({ email: email.toLowerCase() });
        if (user) {
          // Account linking: this person already has a DevSync account registered
          // with the same email. Add their googleId to that existing account.
          // Now they can log in with either email/password or Google — same account.
          user.googleId = googleId;

          // Only update avatar if they do not already have one.
          // We do not override a custom avatar they may have set.
          if (!user.avatar) {
            user.avatar = avatar;
          }

          // save() triggers the pre-save hook. But isModified('password') will be
          // false here (we are only changing googleId and possibly avatar),
          // so bcrypt hashing does NOT run — no risk of corrupting the password.
          await user.save();
          return done(null, user);
        }

        // ── SCENARIO A: BRAND NEW USER ─────────────────────────────────────
        // Neither googleId nor email exists in our database.
        // Create a completely new user document.
        // Note: No password field — Google OAuth users authenticate via Google.
        // The password field remains undefined, which is valid (not required in schema).
        user = await User.create({
          googleId,
          name,
          email: email.toLowerCase(),
          avatar,
        });

        return done(null, user);
      } catch (error) {
        // If anything goes wrong (DB error, etc.), pass the error to Passport.
        // Passport will redirect to the failure URL we define in the route.
        return done(error, null);
      }
    }
  )
);

// ─── SESSION SERIALIZATION ────────────────────────────────────────────────────
// Passport needs these two functions to store/retrieve users in the session.
// We use the session ONLY during the OAuth handshake (state CSRF verification).
// Once we generate our JWT, we never use the session again.
//
// serializeUser: called when Passport stores user in session after OAuth consent.
//   We only store the user's _id string — minimal session data.
passport.serializeUser((user, done) => {
  // user.id is the string form of the MongoDB ObjectId (_id)
  // Mongoose adds a virtual 'id' getter that returns _id.toString() automatically.
  done(null, user.id);
});

// deserializeUser: called when Passport reads user from session on subsequent requests.
// In our case this is only called during the brief OAuth callback handling.
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

// Export the configured passport instance.
// server.js imports this and calls app.use(passport.initialize()) to activate it.
module.exports = passport;