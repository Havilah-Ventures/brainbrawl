# ADR-0019: An opt-in mailing list for adults, kept apart from play

- Status: Accepted. Scheduled in Phase A of the Daily-first roadmap ([ADR-0023](0023-daily-first-strategy.md))
- Date: 2026-12-20
- Changes: in [ADR-0015](0015-host-accounts.md), the line "No marketing email without a separate opt-in, which is not part of Phase 1": this ADR is that separate opt-in, brought into Phase 1. [ADR-0009](0009-children-and-privacy.md) is unchanged for play: joining and playing still collect no email.

## Context
The game is about to change its name, and we want to reach the people who tested it: to tell them the new name, invite them to the launch, and announce new features.

Today we can't reach anyone who has played, by design. Players are guests with a nickname and an anonymous id; no email, real name or contacts are collected ([ADR-0009](0009-children-and-privacy.md)), because children play and a child's email brings in parental-consent law (COPPA in the US, the GDPR's rules for children in the UK and EU). Host accounts ([ADR-0015](0015-host-accounts.md)) will collect a host's email for signing in only, and aren't built yet.

So a list can only hold people who sign up from now on, of their own choice.

## Decision

### The sign-up
- **A separate "Get news" page**, reached from a small link on the home page, the privacy page and the results screen. It's never part of creating, joining or playing a game, and nothing in the game asks for it.
- **Adults only.** The form asks for an "I'm 18 or over" tick, and says a parent can sign up for the family. Under-18s are asked not to sign up.
- **Fields:** email (required), country (optional, a list), and the consent tick. No name.
- **The consent wording** names what it's for and survives the rename: *"Send me news about this game, including its new name, its launch and new features. I can unsubscribe at any time."* The page shows today's name beside it.
- Spam protection: a hidden field that bots fill and people don't, the per-address rate limits we already use, and Zod validation on the server.

### What we keep, and where
- A new table, `mailing_list`, created by migration, in the same Supabase project. **It isn't linked to the player:** no user id, nickname, room or game is stored with the email, so play stays anonymous.
- Each row holds: the email (stored lowercased, unique), country, the version of the consent wording agreed to, where the sign-up came from (home, privacy, results), when they signed up, when they confirmed, and a random unsubscribe token.
- **Row-level security on, with no read access for anyone but the server.** Sign-ups go through a `security definer` function with an explicit `search_path`; the browser can't read the list, even its own row. Signing up again with the same email updates the row and doesn't reveal whether it was already there.
- The owner exports the list as CSV from the Supabase dashboard's SQL editor, as with the playtest ratings. The list belongs to us and can move to any email tool later.

### Sending, in two steps
1. **Collect now, send nothing.** The form and table go live first. No email provider is needed, and it costs nothing.
2. **After the new name and domain.** Sending email well needs a domain we own (so mail isn't marked as spam) and a provider. Then:
   - one confirmation email goes to everyone on the list ("tap to confirm you still want news"); addresses not confirmed within 30 days are deleted;
   - new sign-ups get the same confirmation email straight away (double opt-in);
   - every email carries a one-click unsubscribe link and our postal contact address, as US and UK rules on marketing email require.

   The provider (for example Resend, whose free plan sends 3,000 emails a month) is chosen and signed up for only after the owner approves it ([ADR-0011](0011-cost-policy.md)). The same provider can later send the host sign-in codes of [ADR-0015](0015-host-accounts.md).

### Leaving and deleting
- Unsubscribing removes the email from the list straight away; no separate "suppressed" copy is kept until a provider needs one.
- Anyone can ask us to delete their address through the contact on the privacy page; we do it within 30 days.
- The 30-day clean-up that deletes play data ([ADR-0009](0009-children-and-privacy.md)) does **not** delete the mailing list: people asked to be kept. Unconfirmed sign-ups are the exception above.

## Consequences
- The privacy page gets a new section, "News by email", before the form goes live: what we keep, why, how to leave, and that it's adults only.
- New copy keys in `apps/web/src/copy/en.ts`, a new route, one migration, pgTAP tests (no read access; a second sign-up doesn't leak; the bot field is refused), and an end-to-end test of the form.
- `docs/tech/06-security-model.md` and the data inventory list the new table.
- Before any commercial launch, the legal review [ADR-0009](0009-children-and-privacy.md) already requires covers this list too. This ADR isn't legal advice.
- A tick box can't prove age. The list is kept away from the game itself so that children have no reason to meet it; if we learn an address belongs to a child, we delete it.

## Alternatives considered
- **Ask every player for an email when they join**: rejected, for the reasons in [ADR-0015](0015-host-accounts.md): children play, and it breaks joining with just a code.
- **Link the email to the player's anonymous id**, to know who played what: rejected. It would make play data personal, and we don't need it to send news.
- **A third-party form or newsletter tool from day one** (Google Forms, Mailchimp, Substack): possible, but the list would sit in another company's account under another privacy policy, and the free plans add their branding. Keeping it in our database costs nothing and lets us move later.
- **Wait for host accounts**: rejected. Accounts reach hosts only, and they're not built yet; the rename is coming sooner.
