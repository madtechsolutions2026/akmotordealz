# Stock Admin – Setup

The site is still a static site on Vercel. The `/api` folder adds serverless
functions, MongoDB Atlas stores the products and categories, and Cloudinary
stores the photos.

- Public section: **Available Stock** on the home page (`#stock`)
- Admin panel: **https://akmotordealz.com/admin**

## 1. MongoDB Atlas (free M0)
1. Create a free M0 cluster at cloud.mongodb.com.
2. Database Access → add a user with a strong password.
3. Network Access → add `0.0.0.0/0` (Vercel has no fixed IPs).
4. Connect → Drivers → copy the `mongodb+srv://...` string → this is `MONGODB_URI`.

## 2. Cloudinary (free)
1. Sign up at cloudinary.com.
2. Dashboard → copy **Cloud name**, **API Key**, **API Secret**.

## 3. Vercel environment variables
Project → Settings → Environment Variables (see `.env.example`):

| Name | Value |
|---|---|
| `MONGODB_URI` | Atlas connection string |
| `MONGODB_DB` | `akmotordealz` |
| `ADMIN_PASSWORD` | Password the client will use |
| `AUTH_SECRET` | Random 32+ chars: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CLOUDINARY_CLOUD_NAME` | from Cloudinary |
| `CLOUDINARY_API_KEY` | from Cloudinary |
| `CLOUDINARY_API_SECRET` | from Cloudinary |

Then redeploy. Changing `AUTH_SECRET` logs the admin out everywhere;
changing `ADMIN_PASSWORD` changes the login.

## 4. First use
1. Open `/admin`, log in.
2. Categories tab → add categories (Engines, Body & Glass, …).
3. Products tab → **+ Add product** → photos, name, category, price, etc.
4. Tap the green/red pill on any product to mark **In stock / Sold out**.

Leaving price empty shows "Ask for price". Sold-out items stay visible with a
SOLD OUT badge (delete them to remove completely). The website updates within
~15 seconds of a change (CDN cache).

## Local testing
`npm i -g vercel`, create `.env.local` from `.env.example`, run `vercel dev`.
Opening `index.html` directly as a file just hides the Stock section.

## Files
- `api/auth.js` login / logout
- `api/categories.js`, `api/products.js` CRUD
- `api/upload.js` Cloudinary upload signing + cleanup
- `lib/` shared DB, auth, Cloudinary helpers
- `admin.html/.css/.js` admin panel
- `stock.css`, `stock.js` public Stock section
