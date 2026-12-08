# Client portal — operator guide

How to onboard a client and run delivery through the shipped portal. Audience: the solo operator (admin). Product aspirations for leads, agreements, and change requests live in [`PRD.md`](../PRD.md) §10 — this runbook covers what works today.

## Entities

- **`client_profile`** — agency-facing org/person record (`name`, optional `notes`). Not a login.
- **`user`** — Better-Auth account (email + OTP). Created at `/signup`.
- **`project`** — belongs to one `client_profile`.
- **`project_access`** — links a `user` to a `client_profile` + `project`. This is the gate for everything on `/dashboard`.

A client profile can eventually have several linked users. Do not treat profile creation as account creation.

## Recommended operator order

1. **Create client** — [`/admin/clients`](/admin/clients). Name required; notes optional. No email field.
2. **Create project** — [`/admin/projects`](/admin/projects). Must pick an existing client profile.
3. **Set up the project** (optional but usual) — [`/admin/projects/[id]`](/admin/projects): milestones, requirements, apply an intake template (`brochure` / `web_app` / `seo`). Templates seed helper text on each item.
4. **Client registers** — send them `/signup` out-of-band. They verify with email OTP, then land on `/dashboard` (pending access until linked).
5. **Link access** — [`/admin/access`](/admin/access). Pick the registered user, client profile, and project → **Link access**.
6. **Delivery** — client uses [`/dashboard`](/dashboard) and the project page; you review intake and update milestones/requirements on the admin project page.

Steps 3 and 4 can run in parallel. Linking cannot happen before steps 1–2 and signup.

```mermaid
flowchart TD
  createClient[Create client profile]
  createProject[Create project under client]
  setupProject[Optional milestones requirements intake template]
  clientSignup[Client self-registers at signup]
  linkAccess[Admin links user to client plus project]
  clientWorks[Client uses dashboard and intake]
  createClient --> createProject --> setupProject
  createProject --> linkAccess
  clientSignup --> linkAccess --> clientWorks
  setupProject --> clientWorks
```

### Hard prerequisites

| Step | Must exist first |
| --- | --- |
| Create project | `client_profile` |
| Link access | `user` + `client_profile` + `project` (project must belong to that client) |
| Client sees project / intake | `project_access` row |
| Intake “onboarding complete” | every **required** intake item is `accepted` (`submitted` / `needs_help` alone is not enough) |

## Invites — what the app actually does

**There is no portal invite email.** The product does not send magic links or Better-Auth invitations. Access is:

1. Client creates an account at `/signup` (OTP email only).
2. Admin links that user on `/admin/access`.

Operator practice: share the signup URL (and later `/login`) yourself, then link them once they appear under **Users without project access**. Until linked, the dashboard shows pending access.

Emails that _do_ exist elsewhere: auth OTP, and intake status notifications to users **already** on `project_access` (submit / needs help / revision / accepted). Those are not onboarding invites. Each intake email links to `/dashboard/projects/[id]` (item-level anchors are a planned follow-up — see [Not shipped yet](#not-shipped-yet)).

## Should client create require an email?

**No.** Keep email off `client_profile`.

- Profile create only stores `name` and optional `notes`.
- Auth email lives on `user` at signup; one org may have multiple linked people later.
- You need an email when someone **registers or (in a future invite flow) is invited** — not when you open the client record. Adding email on create would not send mail and would invent a field the access model does not use.

## Intake loop (Phase 1 — shipped)

1. On the admin project page, apply a template (or leave empty — client sees “No intake items yet”). Each template item includes **helper text** (formats, handoff steps). You can edit helper text per item.
2. Client opens the project page. A **ball-in-court banner** answers whether action is needed from them or items are with Faber. Progress separates **client progress** (submitted / needs help) from **onboarding complete** (all required accepted).
3. Client submits each item (file / text / link / credential handoff). They can attach an optional **client note** (e.g. “draft copy” / “use the dark logo”). Credential items never store raw passwords.
4. For file items, clients may **add or delete individual files** (1-to-many assets). Uploads are rejected if MIME type is disallowed or size exceeds 25 MB (`MAX_INTAKE_ASSET_BYTES`).
5. If they lack an asset, they can flag **Need help / don’t have this** (`needs_help`) with a required note. That counts as awaiting admin review — it does **not** complete onboarding.
6. Admin **accepts** or sets **needs revision** with one comment. Revision comments appear in a high-contrast alert above the client’s resubmit controls. Setting `needs_revision` returns the ball to the client.
7. Onboarding is complete only when every **required** item is `accepted`. Optional items do not block. The project page shows a static next-step line: kickoff locks in after required items are accepted.

Statuses: `missing` → `submitted` or `needs_help` → (`needs_revision` ↔ resubmit) → `accepted`.

Progress counters (accepted / awaiting client / awaiting admin) are the same for admin and client.

## Common empty / blocked states

| Where | What you see | What to do |
| --- | --- | --- |
| `/admin/clients` | “No clients yet.” | Create a client before projects. |
| `/admin/access` | User missing from the list | They must finish `/signup` first. |
| `/dashboard` (client) | Account pending access | Link them on `/admin/access`. |
| Project intake | “No intake items yet.” | Apply a template (or add items) on the admin project page. |
| Onboarding incomplete | Required items still open | Client submit → admin accept (or clear revision). `needs_help` needs your reply or acceptance path. |

## Admin map

| Route                  | Role                                    |
| ---------------------- | --------------------------------------- |
| `/admin`               | Overview links                          |
| `/admin/clients`       | Create / list client profiles           |
| `/admin/projects`      | Create projects under a client          |
| `/admin/projects/[id]` | Milestones, requirements, intake review |
| `/admin/access`        | Link / unlink users to projects         |

Client map: `/dashboard`, `/dashboard/projects/[id]`, `/dashboard/settings`.

## Not shipped yet

Do not expect these in the UI today. Specs live in [`PRD.md`](../PRD.md) §10.

**Phase 1 follow-ups**

- Image thumbnail / filename–size–time file card after upload
- Intake notification emails that deep-link to a specific item (`#intake-item-…`)

**Phases 2–4**

- Phase 2 — scoped estimator + extended `contact_inquiries` qualification
- Phase 3 — UK service agreement acceptance + deposit record
- Phase 4 — pinned project links (staging / live / agreement), status line, change-request log, read-only activity feed, client one-click milestone & change-request sign-off, phase-aware next-step footer
