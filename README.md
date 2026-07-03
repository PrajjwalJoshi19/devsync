# DevSync

A multi-tenant team collaboration platform where every task update, new member, and status change appears instantly for all connected teammates — no refresh required.

Built as a full-stack portfolio project demonstrating JWT authentication, Google OAuth, role-based access control, real-time WebSockets, and multi-tenant data isolation across a React + Node.js + MongoDB stack.

---

## Live Demo

| | URL |
|---|---|
| **Application** | [https://devsync-ebon.vercel.app](https://devsync-ebon.vercel.app) |
| **API health check** | [https://devsync-api-xirr.onrender.com/api/v1/health](https://devsync-api-xirr.onrender.com/api/v1/health) |

> **Note:** The backend runs on Render's free tier, which spins down after 15 minutes of inactivity. The first request after idle may take 30–50 seconds to wake the server. Subsequent requests are fast.

> **Google OAuth:** Login with Google only works for accounts explicitly added as test users in Google Cloud Console while the app is in Testing status. Email/password login works for anyone.

---

## What It Does

- Register and log in with email/password, or continue with Google
- Create private **organizations** — each with its own members, projects, and tasks
- Three roles per organization: **Owner** (full control, permanent), **Admin** (invite/remove members, manage projects and tasks), **Member** (create and edit assigned tasks)
- Organize work into **Projects** with color coding and archiving
- Manage **Tasks** on a Kanban board (Todo / In Progress / Done) with priority levels, assignees, and due dates
- Every change — status moved, member added, task created — broadcasts live to all connected users via WebSockets
- Full **activity log** per organization, showing who did what and when
- Dashboard with org overview and completion statistics

---

## Tech Stack

| Layer | Technology | Reason |
|---|---|---|
| Frontend framework | React 18 + Vite | Component model for complex UI; Vite's native ES module dev server is significantly faster than webpack-based alternatives |
| Styling | Tailwind CSS | Utility classes enforce a consistent design system without maintaining separate CSS files |
| Client routing | React Router v6 | Protected routes, URL parameter reading, navigation state for breadcrumbs |
| HTTP client | Axios | Request and response interceptors centralize JWT attachment and global 401 handling in one place |
| Real-time client | socket.io-client | Matches the server library exactly; handles reconnection and transport fallback automatically |
| Backend runtime | Node.js + Express | One language across the full stack; Express's middleware chain maps naturally to auth → validation → logic |
| Database | MongoDB + Mongoose | Document model fits the nested org → project → task hierarchy; Mongoose adds schema validation and lifecycle hooks |
| Authentication | JWT (jsonwebtoken) | Stateless tokens scale horizontally without shared session storage; any server instance can verify any token |
| OAuth | Passport.js (Google) | Abstracts the multi-step OAuth 2.0 code exchange into a strategy pattern; account linking built in |
| Password hashing | bcryptjs | Deliberately slow adaptive hash; cost factor 12 makes brute-force economically impractical |
| WebSockets | Socket.io | Organization-scoped rooms with automatic reconnection and HTTP long-polling fallback |
| Email | Nodemailer (Gmail SMTP) | Sends membership notification emails when someone is added to an org |
| Deployment — API | Render.com | Git-connected deploys; free tier runs Node processes (unlike Vercel, which is serverless-only) |
| Deployment — App | Vercel | Global edge CDN for static assets; Git-connected deploys with environment variable injection at build time |
| Database hosting | MongoDB Atlas M0 | Free managed replica set; handles backups, TLS, and IP whitelisting |

---

## Architecture

```text
+-------------------------+       HTTPS / REST (JSON)        +--------------------------+
|        React SPA        |=================================>|       Express API        |
|      (Vercel CDN)       |<=================================|         (Render)         |
+-------------------------+                                  +--------------------------+
       ^             ||                                                   ||
       |             ||                                                   ||
       |             ||             WebSocket (Socket.io)                 ||
       |             +====================================================+|
       |                                                                  ||
       |                                                                  \/
       |                                                     +--------------------------+
       +-----------------------------------------------------|       MongoDB Atlas      |
                                                             |      (M0 Free Tier)      |
                                                             +--------------------------+

**Request lifecycle — moving a task to Done:**

1. React sends `PATCH /api/v1/tasks/:id` with the JWT in the `Authorization` header
2. `protect` middleware verifies the JWT signature and expiry, fetches the current user from MongoDB, attaches as `req.user`
3. `updateTask` controller checks the caller's org membership and role
4. Mongoose updates the Task document; `updatedAt` is set automatically
5. `logActivity()` writes an `ActivityLog` entry and emits `activity:new` over Socket.io
6. Controller emits `task:updated` to the organization's Socket.io room
7. Every browser tab currently viewing that org receives both events and updates its UI state directly — no re-fetch, no refresh

---

## Local Development Setup

### Prerequisites

- Node.js 18 or higher (`node --version`)
- npm 9 or higher (`npm --version`)
- A [MongoDB Atlas](https://cloud.mongodb.com) account with a free M0 cluster
- A [Google Cloud Console](https://console.cloud.google.com) project with OAuth 2.0 credentials

### 1. Clone the repository

```bash
git clone https://github.com/YOURUSERNAME/devsync.git
cd devsync
```

### 2. Set up the backend

```bash
cd server
npm install
cp .env.example .env
```

Open `server/.env` and fill in every variable (see the table below). Then:

```bash
npm run dev
```

The API starts at `http://localhost:5000`. Confirm with:

```bash
curl http://localhost:5000/api/v1/health
```

Expected: `{ "success": true, "data": { "status": "DevSync API is running", ... } }`

### 3. Set up the frontend

Open a second terminal:

```bash
cd client
npm install
cp .env.example .env
```

Open `client/.env` and set `VITE_API_URL=http://localhost:5000/api/v1`. Then:

```bash
npm run dev
```

The app starts at `http://localhost:5173`.

---

## Environment Variables

### `server/.env`

| Variable | Description | Example |
|---|---|---|
| `NODE_ENV` | Runtime environment | `development` |
| `PORT` | Port Express listens on | `5000` |
| `MONGODB_URI` | Atlas connection string — include `/devsync` before the `?` | `mongodb+srv://user:pass@cluster.mongodb.net/devsync?...` |
| `JWT_SECRET` | Random 128-char string for signing tokens | Generate: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `GOOGLE_CLIENT_ID` | From Google Cloud Console → Credentials | `123456789-abc.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | From Google Cloud Console → Credentials | `GOCSPX-...` |
| `GOOGLE_CALLBACK_URL` | Must exactly match the registered redirect URI | `http://localhost:5000/api/v1/auth/google/callback` |
| `EMAIL_USER` | Gmail address for sending notifications | `yourname@gmail.com` |
| `EMAIL_APP_PASSWORD` | 16-char Gmail App Password (not your account password) | Generate at myaccount.google.com/apppasswords |
| `CLIENT_URL` | Frontend URL — used for CORS and OAuth post-login redirects | `http://localhost:5173` |

### `client/.env`

| Variable | Description | Value in development |
|---|---|---|
| `VITE_API_URL` | Backend API base URL including `/api/v1` | `http://localhost:5000/api/v1` |

> **Vite environment variables are substituted at build time**, not runtime. Changing `VITE_API_URL` in Vercel's dashboard after a build has no effect until you trigger a new deployment.

---

## API Reference

All routes are prefixed `/api/v1`. Protected routes require `Authorization: Bearer <token>`.

### Authentication — `/auth`

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Create account with name, email, password |
| `POST` | `/auth/login` | Public | Login, returns JWT and user object |
| `GET` | `/auth/me` | Required | Return current user profile |
| `GET` | `/auth/google` | Public | Redirect to Google consent screen |
| `GET` | `/auth/google/callback` | Public | OAuth redirect target — issues JWT, redirects to frontend |

### Organizations — `/orgs`

| Method | Path | Role required | Description |
|---|---|---|---|
| `POST` | `/orgs` | Any authenticated user | Create org — caller becomes Owner |
| `GET` | `/orgs/mine` | Any authenticated user | List all orgs the caller belongs to |
| `GET` | `/orgs/:orgId` | Any member | Org details, member list, caller's role |
| `DELETE` | `/orgs/:orgId` | Owner | Permanently delete org and its memberships |
| `POST` | `/orgs/:orgId/members` | Owner or Admin | Invite existing user by email as Member |
| `DELETE` | `/orgs/:orgId/members/:userId` | Owner or Admin | Remove member (cannot remove Owner) |
| `PATCH` | `/orgs/:orgId/members/:userId/role` | Owner | Change role to Admin or Member |

### Projects — `/projects`

| Method | Path | Role required | Description |
|---|---|---|---|
| `POST` | `/projects` | Owner or Admin | Create project — pass `orgId` in body |
| `GET` | `/projects?orgId=&status=&search=` | Any member | List projects with optional filters |
| `GET` | `/projects/:projectId` | Any member | Single project with task statistics |
| `PATCH` | `/projects/:projectId` | Owner or Admin | Update name, description, status, or color |
| `DELETE` | `/projects/:projectId` | Owner or Admin | Delete project and all its tasks |

### Tasks — `/tasks`

| Method | Path | Role required | Description |
|---|---|---|---|
| `POST` | `/tasks` | Any member | Create task — pass `orgId` and `projectId` in body |
| `GET` | `/tasks?orgId=&projectId=&status=&priority=&assigneeId=&search=` | Any member | List tasks with optional filters |
| `GET` | `/tasks/activity?orgId=&limit=` | Any member | Recent activity log, default 20 entries, max 50 |
| `GET` | `/tasks/:taskId` | Any member | Single task with full populated details |
| `PATCH` | `/tasks/:taskId` | Role-dependent | Update task fields — Members restricted to assigned tasks |
| `DELETE` | `/tasks/:taskId` | Owner or Admin | Permanently delete task |

---

## Real-Time Events (Socket.io)

Connect with: `io(SERVER_URL, { auth: { token: jwt, orgId: orgId } })`

### Server → Client

| Event | Payload | When emitted |
|---|---|---|
| `task:created` | `{ task }` | Any member creates a task in this org |
| `task:updated` | `{ task }` | Any task field changes in this org |
| `task:deleted` | `{ taskId, orgId }` | Any Admin/Owner deletes a task |
| `activity:new` | `{ activity }` | Any logged action occurs in this org |
| `member:added` | `{ membership }` | A new member joins the org |

### Client → Server

| Event | Payload | Effect |
|---|---|---|
| `join:org` | `{ orgId }` | Join an additional org room dynamically |
| `leave:org` | `{ orgId }` | Leave a room without disconnecting |

---

## Role Permission Matrix

| Action | Owner | Admin | Member |
|---|---|---|---|
| View org, projects, tasks, activity | ✅ | ✅ | ✅ |
| Create task | ✅ | ✅ | ✅ |
| Edit task assigned to themselves | ✅ | ✅ | ✅ |
| Edit any task | ✅ | ✅ | ❌ |
| Reassign a task | ✅ | ✅ | ❌ |
| Delete a task | ✅ | ✅ | ❌ |
| Create / edit / delete project | ✅ | ✅ | ❌ |
| Invite a member | ✅ | ✅ | ❌ |
| Remove a Member | ✅ | ✅ | ❌ |
| Remove an Admin | ✅ | ❌ | ❌ |
| Change member role | ✅ | ❌ | ❌ |
| Delete organization | ✅ | ❌ | ❌ |
| Be removed from org | ❌ never | ✅ | ✅ |

---

## Known Limitations

These are deliberate, acknowledged tradeoffs — not bugs:

- **Google OAuth test-user restriction.** The Google Cloud project is in Testing status and not publicly verified. Only email addresses explicitly added in the Google Cloud Console can use Google login. Email/password login has no such restriction.
- **Render cold starts.** The free tier spins down after ~15 minutes of inactivity. The first request after sleep may take 30–50 seconds.
- **No pagination.** Task and project list endpoints return full result sets. Acceptable at portfolio scale; a production system would add cursor-based pagination.
- **No cascading delete from Organization.** Deleting an org removes its Memberships but leaves Projects, Tasks, and ActivityLog entries as orphaned documents.
- **Single-instance Socket.io.** Room membership is stored in each process's memory. Scaling to multiple server instances would require the `@socket.io/redis-adapter` to broadcast across instances — documented but not implemented.
- **No task ordering within columns.** The Kanban board sorts by creation date only. Drag-to-reorder within a column would require a persisted `order` field on Task, which is not implemented.
- **No token revocation.** JWTs are valid for 7 days. Removing a user from an org revokes their *authorization* immediately (every request re-checks the database), but there is no mechanism to invalidate their login session before the token naturally expires.

---

## Author

**Prajjwal Joshi**
BTech CSE — NSUT Delhi, Batch 2023–2027

[GitHub](https://github.com/YOURUSERNAME) · [LinkedIn](https://linkedin.com/in/YOURPROFILE)
