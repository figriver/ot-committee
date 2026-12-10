# Help

Every help article in one place, and the short tour that goes with each page.

## What this page shows

- One row per page of the app, grouped the way the top bar is: Org Board, Stats, Meeting, Hatting, Events, Settings, You.
- Each row is the page's name, one sentence about what it is for, and how many stops its tour has.
- A page marked **admins** is only listed for an admin — the same rule the nav and the pages themselves use.
- Every article says the same four things, in this order: **what this page shows**, **where the numbers come from**, **what you can do here**, and **when something looks wrong**.

## Where the numbers come from

- The articles are files in the app's own code, not rows in the database. That is deliberate: they ship in the same change as the page they describe, they are read in the same review, and the build can check them.
- The build **refuses to go out** if a page in the nav has no article, an article has no page, an article is missing or a stub, or a page's tour is not two to four stops. So a new page cannot quietly arrive with no help.
- What no check can prove is that an article is still **true**. That is a people rule: changing how a page works means changing its article and its tour in the same change, and **out-of-date help is a bug**, reported like any other.
- The count at the top is simply how many articles you can read.

## What you can do here

- Open any article and read it in full. A link at the top right opens the page it is about.
- Press **Help** in the top bar on any page to get that page's article without leaving the page — and **Take the tour of this page** at the top of it.
- A tour is two to four stops, points at things actually on screen, and never covers the page. **Close** or **Esc** ends it; the first visit to a page offers it once and then leaves you alone.
- Found help that is wrong? Send it with the **Feedback** button, as a bug.

## When something looks wrong

- **The article does not match the page** — that is a bug. Report it with Feedback and quote the sentence.
- **Help says a page has no article of its own** — you are on a page under another one (a division, a post, one event). You get the parent page's article, and its tour runs on the parent page.
- **The tour points at something that is not there** — it says so rather than pointing at nothing, and Next carries on. It happens when a part of the page needs data, or needs a wider screen. If it keeps happening, report it.
- **You were offered a tour you did not want** — I'll explore ends it, and you will not be offered that page's tour again on this browser. Help can always start it again.
- **An article you expected is missing** — check whether it is an admin page and you are signed in as a member. Anything genuinely uncovered is named at the foot of this page rather than hidden.
