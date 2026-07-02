/**
 * emailService.js — Transactional email delivery via Gmail SMTP.
 *
 * What Nodemailer does:
 *   Nodemailer is a Node.js library that sends emails via SMTP (Simple Mail Transfer Protocol).
 *   A "transporter" is a connection configuration object that knows which SMTP server
 *   to connect to, and how to authenticate.
 *
 *   We use Gmail's SMTP server (smtp.gmail.com). The 'gmail' service preset in
 *   Nodemailer means we don't need to specify the host/port — Nodemailer knows them.
 *
 * Gmail App Password requirement:
 *   Since 2022, Google requires App Passwords for third-party SMTP access.
 *   Regular Gmail password will fail with "Username and Password not accepted."
 *   App Passwords are 16-char codes generated at: myaccount.google.com/apppasswords
 *   Prerequisites: Gmail account must have 2-Step Verification enabled.
 *
 * Design: All email functions are fire-and-forget with silent failure.
 *   Email is a courtesy notification — if it fails, the operation (adding a member)
 *   is still complete and successful. We log errors but never throw them.
 */

const nodemailer = require('nodemailer');

// ─── TRANSPORTER ──────────────────────────────────────────────────────────────
// createTransport() creates a connection configuration (not an actual connection).
// The actual SMTP connection is made lazily when sendMail() is first called.
// We create this once at module load time and reuse it for all emails.
const transporter = nodemailer.createTransport({
  service: 'gmail',
  // 'gmail' is a Nodemailer service shorthand.
  // It sets: host: 'smtp.gmail.com', port: 465, secure: true automatically.
  auth: {
    user: process.env.EMAIL_USER,          // your Gmail address
    pass: process.env.EMAIL_APP_PASSWORD,  // the 16-char App Password, NOT your Gmail password
  },
});

// ─── EMAIL FUNCTIONS ──────────────────────────────────────────────────────────

/**
 * Sends a notification email to a user who was added to an organization.
 *
 * IMPORTANT: This is a NOTIFICATION, not an invitation.
 *   - The user must already have a DevSync account.
 *   - We are notifying them they were added, not asking them to sign up.
 *   - This function is called AFTER the Membership is successfully created.
 *
 * This function NEVER throws. Failure is logged silently.
 *
 * @param {string} toEmail     - Email address of the user who was added
 * @param {string} orgName     - Name of the organization they were added to
 * @param {string} inviterName - Name of the person who added them
 * @returns {Promise<void>}
 */
const sendMemberAddedEmail = async (toEmail, orgName, inviterName) => {
  // Guard: if email credentials are not in .env, skip silently.
  // This prevents crashes in development before email is configured.
  if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
    console.log('[EmailService] Credentials not configured — skipping member notification email.');
    return;
  }

  const devSyncUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  // mailOptions defines what to send.
  // 'html' is the email body in HTML format — supports styling.
  const mailOptions = {
    from: `"DevSync" <${process.env.EMAIL_USER}>`,
    // from is what appears in the recipient's email client as the sender name.
    to: toEmail,
    subject: `You've been added to ${orgName} on DevSync`,
    html: `
      <div style="font-family: Inter, -apple-system, Arial, sans-serif; max-width: 560px; margin: 0 auto; background-color: #0D1117; color: #E6EDF3; padding: 40px 32px; border-radius: 8px; border: 1px solid #30363D;">
        
        <h1 style="color: #7C6AF7; font-size: 22px; font-weight: 700; margin: 0 0 8px 0;">
          You've been added to a team
        </h1>
        
        <p style="color: #8B949E; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
          <strong style="color: #E6EDF3;">${inviterName}</strong> has added you to 
          <strong style="color: #E6EDF3;">${orgName}</strong> on DevSync.
          You can now access this workspace, collaborate on projects, and manage tasks.
        </p>

        <a href="${devSyncUrl}" style="display: inline-block; background-color: #7C6AF7; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 600;">
          Open DevSync
        </a>

        <hr style="border: none; border-top: 1px solid #30363D; margin: 32px 0;" />
        
        <p style="color: #484F58; font-size: 12px; margin: 0;">
          You received this because your DevSync account was added to an organization.
          If you did not expect this, contact your organization owner.
        </p>

      </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`[EmailService] Member notification sent to ${toEmail}`);
  } catch (error) {
    // Do NOT re-throw. Email failure should never fail the API response.
    // The membership was already created and is fully valid.
    console.error(`[EmailService] Failed to send to ${toEmail}:`, error.message);
  }
};

module.exports = { transporter, sendMemberAddedEmail };