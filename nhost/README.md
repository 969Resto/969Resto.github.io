# Nhost Attendance Setup

The attendance page uses Nhost for shift rows and weekly recap archives. Browser `localStorage` is retained only as a temporary cache for unfinished manual time inputs and legacy drafts.

- `attendance_shifts` stores each staff member's manually entered shift, with a staff ID/name/role snapshot because staff data remains in Supabase.
- `attendance_weekly_recaps` stores one JSON recap per Monday-starting week.
- Saving a recap again for the same week preserves the saved name, role, and note for each matching staff ID, so later roster updates do not rename historical entries.
- The attendance roster snapshot is shared through Supabase `staff_metadata`, so a roster refreshed by an admin is available on other devices without automatically replacing it from the live staff table.

## Shared Attendance Staff Roster

Run `supabase/migrations/20261017_attendance_staff_snapshot.sql` in the Supabase SQL editor. The migration adds the shared roster snapshot column and read/write policies. After the migration, an admin can press **Perbarui Staff** on the attendance page to publish the current active staff roster online. Other devices load that saved roster when opening the page. Until the migration is applied and an admin performs the first refresh, an existing local snapshot is used only as a device-local fallback.

## Database and Permissions

1. Create an Nhost project and choose its region.
2. Open the project's SQL editor and run `migrations/20260927_attendance.sql`.
3. In the Hasura Console, open **Data > attendance_shifts > Permissions**, add the `public` role if needed, and enable its **Delete** permission (row filter `{}`). The page also needs `public` select and insert permissions. Save the permissions and reload the attendance page. Public delete permission lets any visitor delete any staff member's shift; it does not verify shift ownership. Do not allow public update. Changing application code or running the SQL migration does not grant this Hasura permission.
4. Grant `attendance_admin` full permissions on both tables. Grant no permissions for `public`, `user`, `anonymous`, or `me` on `attendance_weekly_recaps`.
5. Assign `attendance_admin` as an allowed role for the three administrator accounts. Keep their default role as `user`.
6. Keep the Nhost admin secret on a trusted server or function. Never put it in `absensi.html`, a public environment file, or GitHub Pages.

## Discord Log Duty via Cloudflare Wrangler

The **Management > Log Duty Discord Mingguan** page reads only the Cloudflare D1 duty log table. It is independent from the manual Nhost attendance records and shows one selected Monday-Sunday ISO week at a time. The scheduled Cloudflare Worker reads embeds in the Discord duty channel every 15 minutes and groups shifts by the immutable `License`, not player names or Discord nicknames.

1. In Discord Developer Portal, create a bot, enable **Message Content Intent**, and invite it with **View Channels** and **Read Message History** for the duty-log channel.
2. Open a terminal in `workers/logduty` and run `npm ci`, then `npx wrangler login`.
3. The `969resto-logduty` D1 database is already configured in `workers/logduty/wrangler.toml`. Do not create it again. For a new Cloudflare account, create a D1 database and replace the database ID in that file.
4. Initialize D1 with `npx wrangler d1 execute 969resto-logduty --remote --file=schema.sql`.
5. Set secrets without adding them to source code: `npx wrangler secret put DISCORD_BOT_TOKEN` and `npx wrangler secret put DISCORD_DUTY_CHANNEL_ID`. Wrangler asks for each value privately in the terminal. `DUTY_TIMEZONE_OFFSET_MINUTES` is in `wrangler.toml` (`420` for WIB, `480` for WITA, `540` for WIT).
6. Deploy from that folder with `npx wrangler deploy`. The Worker URL is already connected to `admin/logduty.html`.
7. After deploying the website, sign in to the Management page and open **Log Duty**. The Worker runs every 15 minutes and also syncs when an administrator loads the weekly report. Older channel messages are backfilled in batches. Each Discord message ID is stored once, and the summary page verifies the current Nhost `attendance_admin` session before returning the weekly D1 totals.

The parser uses `Player Name`, `DiscordID`, `License`, `Shift Duration`, `Start date`, and `End date`; the separate `Total Mingguan` field in Discord embeds is ignored. Never paste the bot token into a chat, website file, GitHub repository, or browser console.

## Database Heartbeat

The GitHub Actions workflow at `.github/workflows/nhost-heartbeat.yml` reads one `attendance_shifts` row every two days using the `public` Hasura role. It needs no secret, but the migration and public select permission above must already be applied. GitHub Actions runs scheduled workflows from the repository's default branch; use the workflow's **Run workflow** action to test it after pushing. A successful run confirms the GraphQL/database query worked at that time, but cannot prevent Nhost maintenance, outages, or platform-initiated pauses.

The browser integration uses the public project endpoints and Nhost Auth sessions. Admin GraphQL requests explicitly select `attendance_admin`; public shift entry and shift deletion explicitly use `public`. Shift deletion is available to anyone who can open the attendance page, without checking staff identity. The old client-side PIN is not database authorization.

Existing browser-only shift drafts are kept visible as a local fallback, but are not automatically uploaded or deduplicated against Nhost. Existing browser-only weekly archive snapshots also remain local and do not appear in the Nhost history page until re-saved/imported. Do not clear browser storage until any legacy data you need has been migrated.

## Admin Login

The `/admin` dashboard and admin pages share the Nhost Auth session stored by the browser. Assign admin accounts the `attendance_admin` role; opening another admin page in the same browser shows a session-restoration screen while the saved session is checked, then opens the page without showing the login form when the session is valid. The attendance page also restores the same session for its admin controls.

The admin dashboard and protected admin pages use Discord as their only sign-in method through Nhost Auth. To enable Discord, configure the Discord OAuth provider in the Nhost project using an OAuth application created in the Discord Developer Portal. Set the Discord application's OAuth2 redirect URL to `https://xqjnbwhipztjcbcnmzam.auth.ap-southeast-1.nhost.run/v1/signin/provider/discord/callback`, and allow `https://969resto.my.id/admin/` as a redirect URL in Nhost. For local development, also allow the exact server origin and `/admin/` path used on your machine, for example `http://localhost:5500/admin/` or `http://127.0.0.1:5500/admin/`. Open the local website through an HTTP server; opening HTML with `file://` cannot restore Nhost browser modules or OAuth sessions. Sign-in started from another protected page returns to the admin dashboard and then resumes the requested page. After the first Discord sign-in, assign the resulting Nhost user the `attendance_admin` role before using protected admin pages. A Discord login by itself does not grant admin access. If a signed-in user lacks that role, the page explains that an administrator must grant the role; after the role is granted, the user must sign out and sign in again so the new role is included in their session. Protected pages show a session-restoring screen while Nhost restores the saved session and checks its role claims. Data requests remain subject to Nhost/Hasura permissions.

The `send-discord` Supabase Edge Function verifies Nhost sessions against Hasura using the `attendance_admin` role. After changing the function or its `verify_jwt` setting in `supabase/config.toml`, deploy the updated function with `supabase functions deploy send-discord` so financial summaries use the shared login in production.

## Restaurant Partnerships

Run `supabase/migrations/20261001_restaurant_partnerships.sql`, `supabase/migrations/20261002_restaurant_partnership_package_count.sql`, `supabase/migrations/20261002_restaurant_partnership_package_range.sql`, and `supabase/migrations/20261212120000_partnership_reminder_schedule.sql` in the Supabase SQL editor, then deploy the updated Edge Function with `supabase functions deploy send-discord`. The function uses `SUPABASE_SERVICE_ROLE_KEY` for partnership data and sends manual reminders to the `DISCORD_CHAT_RESTO_WEBHOOK_URL` secret. Batch reminders also require the Discord role IDs in the `DISCORD_WORKER_ROLE_ID` and `DISCORD_RECRUIT_ROLE_ID` Supabase function secrets so the message can mention the correct roles. Browser access still requires an Nhost `attendance_admin` session.

Automatic partnership reminders are sent daily at each partnership's selected WIB time while its status is active and its end date has not passed. The Cloudflare `logduty` Worker must be deployed with these secrets (use `npx wrangler secret put <NAME>` from `workers/logduty` and enter the value when prompted):

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DISCORD_CHAT_RESTO_WEBHOOK_URL`
- `DISCORD_WORKER_ROLE_ID`
- `DISCORD_RECRUIT_ROLE_ID`

Use the corresponding values already configured for the Supabase Edge Function. Keep secrets in the Cloudflare dashboard/secret store, not in source files. Then deploy the Worker from `workers/logduty` with `npm run deploy`; its once-per-minute Cron Trigger checks partnership schedules, while the existing duty-history sync continues every 15 minutes. The admin page's ON/OFF setting and delivery time are stored in Supabase.