# Members

Admins only. Who can sign in, what they are called, and who is an admin.

## What this page shows

- The **invite box** at the top. Paste one address or a whole committee — commas, semicolons and new lines all work as separators.
- A table of **everyone on the allowlist**, admins first and then by email:
  - **Name** — the display name, editable in place. The grey text in the box is what that person currently shows as if you leave it blank.
  - **Email** — their login address. Your own row is marked **you**.
  - **Role** — `member` or `admin`.
  - **Status** — `invited` until they have completed a sign-in, then `active`.
  - **Change role** — one button: **Make admin** or **Make member**.

## Where the numbers come from

- This table *is* the allowlist. **Only an email with a row here can ask for a login link** — that is the whole of who can get in.
- Inviting an address adds it as a `member` with status `invited`, creates its login account, and emails it a magic link. An address that is **already** on the list is left exactly as it is (an admin is never quietly demoted) and is simply sent the link again.
- Every address is reported back on individually, so one bad or unsendable address never throws the rest away.
- A **display name** falls back, in order, to: the name set here, then the holder name on the org board, then the raw email. That is what shows on bylines, win attributions and the chase list.
- **Status** is about sign-in, not about reporting. Somebody can be `active` and still owe a report — Collection is where that is answered.

## What you can do here

- **Invite** one address or many. There is a per-paste limit, and the page tells you if you go over it.
- Set or change a **name**, and press Save on that row. Clearing it falls back to the board name or the email.
- **Make admin** / **Make member**. An admin gets Settings and the bulk grid.
- Nothing on this page deletes a member. Removing somebody's access is not a button here yet — ask Fig.

## When something looks wrong

- **"Can't demote the last admin"** — that is deliberate. Promote somebody else first, so the committee can never lock itself out of Settings.
- **An invited person says they never got the email** — the shared mailer rate-limits easily. Their row and their account still stand, so invite the same address again to resend, or ask them to request a link from the login page.
- **Somebody is stuck on `invited`** — they have never finished a sign-in. Status moves to `active` by itself when they do.
- **A role change seems not to have worked** — it lands on their **next page load**. Ask them to reload.
- **An address will not invite** — read the line under the box: it names the ones it could not use, usually an address with no dot in its domain or a typo.
- Anything else, press **Feedback**. Do not paste member emails into a public note.
