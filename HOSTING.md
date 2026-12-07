# Putting Emberhold online for free

Emberhold runs on a free [Render](https://render.com/docs/free) web service, and its tables live in a free [Neon](https://neon.com/docs/introduction/free-tier) Postgres database. Players need no account.

1. **Database.** Sign up at neon.com, create a project called `emberhold`, press **Connect** and copy the connection string (`postgresql://…`).
2. **Website.** Sign up at render.com with GitHub. Choose **New → Blueprint**, pick this repository and the `main` branch. Render reads `render.yaml`. When it asks for `DATABASE_URL`, paste the Neon connection string, then deploy.
3. **Play.** Open the `onrender.com` address Render shows, start a table and send the invite link.

A free Render site sleeps after 15 minutes with nobody on it and takes about a minute to wake. Without `DATABASE_URL` the free disk is wiped on every restart, so always set it.

Optional: add `ANTHROPIC_API_KEY` under the service's **Environment** to turn on the Claude features (monster brains, Rules Sage, NPC chat, story recaps). Everything else works without it.

GMs can download a full backup of a table (GM tab → table tools → **Download backup**) and bring it back with **Restore a table from a backup** on the start page, on any Emberhold server.
