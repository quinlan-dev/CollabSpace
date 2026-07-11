# Launching CollabSpace publicly, entirely for free

This guide takes CollabSpace from this repo to a live public product with a real URL, persistent storage, and a link on your portfolio. Every service here has a genuinely free tier, and only Render requires nothing more than a GitHub login.

The plan:

1. Push the code to GitHub
2. Create a free MongoDB database on Atlas
3. Optionally create a free Redis on Upstash
4. Deploy the app as one web service on Render (free tier supports WebSockets)
5. Add the project to your portfolio with a live demo link

Total cost: $0. Total time: about 30 minutes.

A note on hosting choice: CollabSpace needs a host that supports long-lived WebSocket connections. That rules out serverless platforms like Vercel and Netlify functions. Render's free web services speak WebSockets natively, which is why they are the pick here.

---

## Step 1: Push to GitHub

The repo already has the right remote. From this folder:

```powershell
git push -u origin main
```

Git will pop up a browser login the first time if you are not already authenticated.

## Step 2: Free MongoDB on Atlas

1. Create a free account at https://www.mongodb.com/cloud/atlas/register
2. Create a cluster, choosing the **M0 Free** tier (512MB storage, no card required)
3. Under Database Access, create a database user with a password
4. Under Network Access, add `0.0.0.0/0` (allow from anywhere) so Render can reach it
5. Click Connect, choose "Drivers", and copy the connection string. It looks like:

```
mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
```

Keep it handy for Step 4.

## Step 3 (optional): Free Redis on Upstash

The app runs fine without Redis on a single instance, which is exactly what the free tier gives you. Add it anyway if you want `/api/health` to report the full production stack:

1. Create a free account at https://upstash.com (10,000 commands per day, no card)
2. Create a Redis database and copy the `rediss://...` connection URL

## Step 4: Deploy to Render

1. Create a free account at https://render.com by signing in with GitHub
2. Click New, then Web Service, and select your `CollabSpace` repo
3. Configure it:
   - Runtime: **Node**
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Instance type: **Free**
4. Add environment variables:
   - `JWT_SECRET`: a long random string. Generate one in PowerShell with:
     `-join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })`
   - `MONGO_URL`: the Atlas connection string from Step 2
   - `REDIS_URL`: the Upstash URL from Step 3, if you did it
5. Click deploy and wait a few minutes.

Your product is now live at:

```
https://collabspace-XXXX.onrender.com
```

Open it in two browsers, sign up twice, share a doc between the accounts, and type in both. That is your demo.

Free tier notes:

- Free Render services sleep after 15 minutes without traffic and take 30 to 60 seconds to wake on the next visit. The editor shows "Connecting..." during the wake-up and reconnects on its own.
- You get 750 free instance hours per month, enough to keep one service effectively always available.
- If you want to avoid the cold start for interviews or demo days, a free UptimeRobot monitor (https://uptimerobot.com) pinging `https://your-app.onrender.com/api/health` every 10 minutes keeps it awake.

## Step 5: Connect it to your portfolio

Your portfolio renders projects from `projects.js`. Update the CollabSpace entry so it points at the live product:

```js
{
  name: "CollabSpace",
  status: "Live",
  featured: true,
  tagline: "A real-time collaborative workspace where whole teams type in the same document at once.",
  description:
    "Concurrent edits reconciled with operational transformation over WebSockets, with live cursors, " +
    "presence, JWT auth, and per-document roles. MongoDB persistence and Redis pub/sub for horizontal scaling.",
  highlights: [
    "Server-authoritative OT keeps every client converging, verified by a 2000-case fuzz suite",
    "Named live cursors and presence over a single WebSocket per document",
    "Owner, editor, and viewer roles with JWT-backed access control",
  ],
  tags: ["Node.js", "React", "WebSockets", "MongoDB", "Redis", "JWT"],
  links: {
    github: "https://github.com/quinlan-dev/CollabSpace",
    demo: "https://YOUR-APP.onrender.com",
  },
},
```

Also worth doing:

- Add the live URL to the GitHub repo's About section (gear icon on the repo page)
- Pin the repo on your GitHub profile
- Put the demo link on your resume next to the project

## Step 6: Show it off well

The single most convincing demo for this project is two cursors in one document. For LinkedIn or a portfolio GIF, record a 20-second clip with two browser windows side by side, typing in both at once so the live cursors and instant sync are visible. Free tools: Windows Game Bar (Win+Alt+R) to record, ezgif.com to convert to GIF.

## Updating after launch

```powershell
git add -A
git commit -m "Describe the change"
git push
```

Render redeploys automatically on every push to main.

## Troubleshooting

- **"Connecting..." forever right after opening**: the free instance is waking up, give it up to a minute.
- **MongoServerSelectionError in Render logs**: the Atlas network access list is missing `0.0.0.0/0`, or the password in `MONGO_URL` has special characters that need URL encoding.
- **Logged out unexpectedly**: changing `JWT_SECRET` invalidates all existing sessions, which is expected.
- **Two people see different text**: should not happen, that is what the OT fuzz suite guards. If you ever reproduce it, open an issue with the exact keystrokes, it would be a genuinely interesting bug.
