# Maztro CRM

## Run locally

Install Node.js 22.13 or later, then run:

```powershell
npm install
npm run dev
```

The development command starts the Vite frontend and SQLite API together. Open
the URL printed by Vite. The SQLite database is created automatically at
`data/maztro.sqlite`; the `data` directory is intentionally excluded from
version control. A fresh CRM starts empty: set up the first admin and project,
then add team members and leads. The first lead in each project receives the
`001` sequence number. Changes are saved to SQLite and broadcast to other open
CRM sessions connected to this server. Simultaneous changes to different
records are merged so one session does not overwrite another session's updates.

For production, run `npm run build` and then `npm start`. The API server serves
the built frontend and stores CRM records in the same SQLite database.
This setup keeps data on the machine running the server; access from other
devices or teams requires deploying the server on a shared host and securing
that deployment.

## Team login and invitations

The first person visiting a new database creates the admin account. Admins can
invite team members from the Team section. With SMTP configured, an email is
sent; otherwise the CRM shows a one-time invitation link to copy and share
manually. Invitation links expire after 48 hours, and members set their own
passwords (at least 12 characters) when they accept.

Invite a teammate once, then select that existing account when creating another
project. They keep the same email, password, and sign-in; project access and
roles are assigned separately for each workspace.
From a project's Team roster, **Add Member** assigns existing CRM accounts to
that project, while **Add New Member** creates and invites a new account.
After signing in, **Home** shows an overview of leads, team membership,
follow-ups, and recent activity across projects available to that account,
alongside the project list. Admins and Team Leaders can filter by project,
team member, and date range; their sales activity chart and team-and-project
performance table follow those filters. The table reports new, overdue,
interested, not-interested, scheduled and completed site visits, lead-closed,
and total leads. Sales Executives can filter by project and date and see only
their own assigned lead and follow-up details. In a project, **My Leads** shows
only client name, source, date, and remark. Select a client name to view their
name, number, and remark, then choose **Update** to record a status and remark.
The My Leads page provides **All Statuses** and **All Sources** filters.
The statuses are Interested, Not Interested, Busy, Not Picked, Visit Schedule,
Visit Done, and Lead Closed. A next-call date and time plus a remark are required
for Interested, Busy, Not Picked, and Visit Schedule; the date and time are
optional for Not Interested, Visit Done, and Lead Closed. Select a project to
open its isolated dashboard. Project dashboard summary cards open the matching
project-scoped lead or pending-follow-up details, with a **Back to dashboard**
action. The Pending Follow-ups card is lightly highlighted red when its count
is greater than zero;
the CRM does not open a project automatically. Use **Back to Home** to return
to the combined overview and clear the active project selection. Admin accounts
are excluded from the Home team-member filters and performance listings. The
Team Members details provide Active/Inactive radio filters and per-member
status controls. Marking a member inactive disables sign-in, unassigns their
leads, and reassigns pending follow-ups while retaining project membership.
Reactivating them restores leads that were unassigned by that inactive status.

Project admins can select a project workspace, open the **Total Leads**
dashboard card, and bulk-assign leads from its detail table. From the
project's Team roster, admins can reset a member's password if they lose access
to their old device or credentials. The member can then sign in with their
existing email and the new password; resetting it signs out their other
sessions. In Home's **Team Members** details, an admin of every project the
member belongs to can remove them from all projects. This deactivates their
account, returns assigned leads to the unassigned pool, reassigns pending
follow-ups to the admin, and preserves lead and activity history.

Add a lead from **My Leads** to assign it to yourself in the active project, or
use **Upload lead list** from the dashboard. Uploads accept `.csv` and `.xlsx`
files and use the columns `Name`, `Number`, `Email`, and `Sales Person`.
`Source` and `Remark` are optional.
Project admins can select a target project (the active project is selected by
default); a salesperson must match a member name or email in that project.
Duplicate phone numbers or email addresses are skipped during import; project
admins can review flagged duplicates and remove the later records while
keeping the earliest lead.

## Hosting configuration

Configure these as environment variables in the hosting provider (do not put
SMTP credentials in source control):

| Variable | Purpose |
| --- | --- |
| `HOST` | Bind address; set to `0.0.0.0` when the host requires it. |
| `PORT` | HTTP port; defaults to `4174` (many hosts provide this automatically). |
| `NODE_ENV` | Set to `production` to enable the secure session-cookie flag. |
| `APP_URL` | Public HTTPS URL of the CRM, used to create invitation links. |
| `DATABASE_PATH` | Optional absolute path for SQLite. Use persistent disk storage; defaults to `data/maztro.sqlite` within the app directory. |
| `META_CREDENTIALS_ENCRYPTION_KEY` | Required in production before saving Meta settings: 64 hexadecimal characters used to encrypt credentials. Keep this key stable and back it up separately from the database. |
| `SMTP_HOST` | SMTP server hostname. |
| `SMTP_PORT` | SMTP port; defaults to `587`. |
| `SMTP_SECURE` | Set to `true` when the SMTP provider requires TLS from connection start. Port `465` enables it automatically. |
| `SMTP_USER` | Optional SMTP username. |
| `SMTP_PASS` | Optional SMTP password. |
| `SMTP_FROM` | Sender address/name, for example `Maztro CRM <crm@example.com>`. |

Use the hosting provider's secret/environment-variable manager for mail
credentials. The host must preserve the configured SQLite file across
restarts/deployments; ephemeral filesystems will lose accounts and CRM data.
Deploy behind HTTPS, and keep the server and database private to the app
process. Email delivery depends on the SMTP provider accepting the configured
sender and credentials.

## Meta Lead Ads settings

Project admins can enter Meta App ID/Secret, Page ID/access token, a webhook
verification token, and Meta Form ID-to-project mappings under **Settings →
Meta Ads**. Secret values are encrypted on the server and are never returned
to the browser after saving. Local development generates an encryption key in
the ignored `data/meta-credentials.key` file. In production, set
`META_CREDENTIALS_ENCRYPTION_KEY` through the host's secret manager instead.

Saving these settings does not by itself enable lead delivery. A public HTTPS
webhook receiver and the matching Meta Page webhook subscription are still
required before Instant Form submissions can be imported. Generate a production
key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`
and keep it in the host's secret manager; never commit the generated value.
