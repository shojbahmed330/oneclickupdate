# Vercel deployment

The repository already contains `vercel.json` with:

- framework: Vite
- install: `npm ci`
- build: `npm run build`
- output: `dist`
- SPA rewrite: every path to `index.html`

## Steps

1. Push this branch/repo to GitHub.
2. In Vercel, **Add New → Project** and import `shojbahmed330/oneclickupdate`.
3. Keep the root directory as the repository root.
4. Add these Environment Variables (Production and Preview):

```env
VITE_SUPABASE_PROJECT_ID=iezlqsacshgxlgptqwhe
VITE_SUPABASE_URL=https://iezlqsacshgxlgptqwhe.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<the anon/publishable key from .env>
```

The publishable/anon key is public by design. Do **not** add a service-role
key or any non-`VITE_` secret to Vercel.

5. Deploy. The build uses the existing `package-lock.json`; the old
   `ai`/overrides conflict has been fixed.
6. In Supabase → Authentication → URL Configuration, add the Vercel domain:

- Site URL: `https://<your-project>.vercel.app`
- Redirect URLs:
  - `https://<your-project>.vercel.app`
  - `https://<your-project>.vercel.app/dashboard`
  - `https://<your-project>.vercel.app/auth`

7. Test email/password and GitHub sign-in. Google sign-in uses the
   `@lovable.dev/cloud-auth-js` broker; if it fails on the Vercel domain,
   switch it to standard Supabase Google OAuth (needs Google OAuth client
   credentials).
