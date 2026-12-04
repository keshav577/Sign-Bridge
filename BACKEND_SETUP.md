# SignBridge backend setup guide

This upgrade adds login, signup, password reset by email, MongoDB history and a Contact Us form.
The existing screens, speech-to-text, sign recognition, avatar and classroom (Live Communication) code were not changed.

## 1. What changed (file by file)

**New backend**
- `src/lib/mongodb.js` – MongoDB connection, reused between requests
- `src/lib/auth.js` – login cookie (JWT in an HTTP-only cookie), helpers, same-site check
- `src/lib/validation.js` – input checks and cleaning (also used by the forms)
- `src/lib/rateLimit.js` – rate limiting
- `src/lib/email.js` – Nodemailer (reset email + contact notification)
- `src/lib/historyClient.js` – browser helper for cloud history and the LocalStorage migration
- `src/models/User.js`, `History.js`, `Contact.js` – Mongoose models
- `src/middleware.js` – sends visitors without a login to `/login` for the private pages
- `src/app/api/auth/{signup,login,logout,me,forgot-password,reset-password}/route.js`
- `src/app/api/history/route.js` and `src/app/api/history/[id]/route.js`
- `src/app/api/contact/route.js`

**New pages and components**
- Pages: `/login`, `/signup`, `/forgot-password`, `/reset-password`
- Components: `AuthCard`, `PasswordInput`, `LoginForm`, `SignupForm`, `ForgotPasswordForm`, `ResetPasswordForm`, `ContactUs`

**Existing files with small edits**
- `Navbar.jsx` – Log in / Sign up buttons, or Log out when logged in
- `CaptionBox.jsx` – Save now saves to MongoDB; autosave a few seconds after the conversation stops changing, when you press Clear, and when you leave the page. If the server cannot be reached the transcript is kept in LocalStorage and uploaded later.
- `app/history/page.js` – reads from MongoDB; added a search box, loading / error / empty states. Cards look the same as before.
- `app/dashboard/page.js` – recent transcripts come from MongoDB
- `app/page.js` – Contact Us section added above the footer; 3 short sentences/labels that said "stored in your browser / LocalStorage" now say account / MongoDB (they would otherwise be wrong)
- `package.json` (4 packages, `test:backend` script), `next.config.mjs` (`serverExternalPackages`), `.gitignore`, `.env.example`, `tests/backend.mjs`

Not touched: sign recognition files, trainer, MediaPipe code, speech-to-text hook, speech-to-sign, avatar, queue, CSS, Tailwind config, layout.

## 2. Packages

```bash
npm install
```
adds: `mongoose`, `bcryptjs`, `jose`, `nodemailer` (already listed in `package.json`).
**Run `npm install` once on your computer and commit the updated `package-lock.json`** (the lock file in this zip was made before these packages were added).

## 3. MongoDB Atlas, step by step

1. Go to https://www.mongodb.com/cloud/atlas and sign up (free).
2. Create a project, then **Create a cluster** → choose the free **M0** tier and a region near you (for example Mumbai).
3. **Database Access** → Add New Database User → username + password (use letters and numbers only, or URL-encode symbols) → role *Read and write to any database*.
4. **Network Access** → Add IP Address → **Allow access from anywhere (0.0.0.0/0)**. Render's free service has no fixed IP, so this is needed. The database user/password is what protects it.
5. **Database** → your cluster → **Connect** → **Drivers** → copy the string. It looks like
   `mongodb+srv://USER:PASSWORD@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority`
6. Replace `USER`, `PASSWORD` and add the database name before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.abcde.mongodb.net/signbridge?retryWrites=true&w=majority`
7. Put it in `.env.local` as `MONGODB_URI=` (see section 5) and in Render (section 6).
8. Collections `users`, `histories` and `contacts` are created automatically the first time data is saved.
   See them in Atlas → **Browse Collections** → database `signbridge`.

How to check:
- Sign up on the site → a new document appears in `users` (the password is a long `$2a$12$...` hash).
- Press Save on a conversation (or wait ~5 s after it stops changing) → a document appears in `histories`.
- Send the Contact Us form → a document appears in `contacts`.

## 4. Email (Gmail SMTP)

1. Google Account → Security → turn on **2-Step Verification**.
2. Google Account → Security → **App passwords** → create one named "SignBridge" → copy the 16-letter password.
3. Use:
   ```
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=yourname@gmail.com
   EMAIL_PASSWORD=<the 16-letter app password, no spaces>
   EMAIL_FROM=SignBridge <yourname@gmail.com>
   ADMIN_EMAIL=where.you.want.contact.messages@example.com
   ```
Any other SMTP service (Brevo, Resend SMTP, Mailgun…) works the same way with its host/port/user/password.

## 5. Environment variables

| Name | What it is |
|---|---|
| `MONGODB_URI` | Atlas connection string (section 3) |
| `JWT_SECRET` | Random text, at least 32 characters, signs the login cookie. Create: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `APP_URL` | Public address of the site, no trailing slash. Used only for the reset link in the email. Local: `http://localhost:3000`. Render: your current `https://….onrender.com` URL |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD` | SMTP login (section 4). Port 587 = STARTTLS, 465 = SSL |
| `EMAIL_FROM` | Optional sender shown in emails (defaults to `EMAIL_USER`) |
| `ADMIN_EMAIL` | Receives every Contact Us message |

I did not add `NEXTAUTH_*` variables, because this project uses its own cookie login, not NextAuth.

## 6. Run locally

```bash
cp .env.example .env.local     # then fill in the values
npm install
npm run dev                    # http://localhost:3000
npm run test:backend           # rule checks, needs no database
npm run build                  # production build
```

## 7. Deploy to your existing Render service (same URL)

Nothing about the Render service itself changes – same service, same URL, same build/start commands.

1. Render dashboard → your existing **signbridge** web service → **Environment** → add all variables from section 5. Set `APP_URL` to the service's current URL. Save.
2. Push the code to the same GitHub repo and branch Render already watches:
   ```bash
   # unzip this project over your existing project folder (same folder that has .git), then:
   npm install                 # refreshes package-lock.json
   git add .
   git commit -m "Add authentication, MongoDB history and Contact Us"
   git push origin main        # use your branch name if it is not main
   ```
3. Render sees the push and redeploys automatically (watch **Events / Logs**). If auto-deploy is off: **Manual Deploy → Deploy latest commit**.
4. Open your existing Render URL: Home should load without a login, `/dashboard` should send you to `/login`.
5. If Render's logs show `MONGODB_URI is not set` or `JWT_SECRET is missing`, add the variable and redeploy.

Notes
- Never commit `.env.local` (it is in `.gitignore`).
- Rate limits live in server memory (fine for one Render instance; they reset on restart).
- Free Render services sleep when idle; the first request after a sleep is slow.

## 8. Behaviour notes

- Private pages: Dashboard, Speech to Sign, Sign Recognition, Live Communication ("classroom"), History. Public: Home (with Contact Us), Login, Signup, Forgot/Reset password.
- Login lasts 30 days with **Remember me**, otherwise 1 day. Resetting a password signs the account out everywhere.
- Reset links work once and expire after 20 minutes. Only a SHA-256 hash is stored. The "forgot password" answer is identical whether or not the email exists.
- History records are unique per user and transcript (`userId` + `clientId`), so autosave, Save and migration never duplicate. History type is `speech-to-text`, `sign-recognition` or `mixed` (Live Communication has both).
- Old LocalStorage history: uploaded the first time you open History or Dashboard after logging in. Local copies are **not deleted**; an item is marked migrated only after the server confirms it. Note: the browser's old history goes to whichever account opens History first on that browser.
- Contact Us: validation, hidden spam field, minimum fill-in time, link limit, 5 messages/hour per IP and 3/hour per email. A message is saved even if the email fails (`emailSent` shows whether the email went out).
