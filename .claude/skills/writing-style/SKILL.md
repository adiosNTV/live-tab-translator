---
name: writing-style
description: Write or revise clear, short prose and outlines. Use for replies, emails, documentation, incident reports, knowledge-base notes, or a request to shorten or unslop writing. Keep the format that suits the audience.
---

# Writing style

Lead with what the reader needs to know or do. Write one idea at a time. Keep the facts and qualifications that change the meaning.

## Choose the form first

Avoid prose by default. Pick the first form that can carry the content:

1. **Diagram.** Use it when the content is a relationship, a flow, a hierarchy, or a before/after. A diagram that replaces a paragraph is the best outcome. Draw real nodes and connections.
2. **Outline or table.** Use an outline for facts, options, reasons, and steps. Use a table to compare the same fields across items.
3. **Prose.** Use it only to describe a long requirement, where the conditions and exceptions must stay joined in full sentences. Also use it when the audience's format demands it, such as an email to someone else.

Don't write a paragraph to introduce or explain a diagram or an outline. Add a short label or caption if it needs one.

## Write for the format

- **Replies and prose:** When prose is the right form, use short sentences and short paragraphs. Lead with the answer or decision. Follow with why, what to do, or what remains unknown. Use bullets when the reader needs to scan distinct points. Don't turn every answer into a list.
- **Emails:** Put the request or news in the first lines. Name who needs to act, what to do, and when, if those details are known. State what happens next.
- **Slack / teammate messages:** Lead with brief context and current leaning, then ask 2–3 concrete questions. Put conditional options and `->` implications on indented new lines rather than cramming them inline. Skip filler politeness.
- **Docs and reports:** Use sentence case headings that state the subject or decision. Put the result before the background unless the sequence is the point. Use a table when readers need to compare the same fields across items.
- **Outlines and notes:** Name the topic or the question in the parent. Put facts, options, reasons, and examples in short child fragments. Use siblings for parallel ideas on one axis. Add a level only if it helps the reader choose what to expand. See "Outlines and Tana" for the note conventions.

## Edit for clarity

- Use plain words the reader already knows, and active voice. Don't invent new concepts, labels, or jargon (say "when to switch", not "flip conditions"; say "customers keep saved cards", not "no re-carding"). When an exact technical term is needed and may be unfamiliar, list it and explain it in plain words where it first appears. In outlines and notes, prefer clear short fragments over stiff textbook-complete grammar. Name the actor when it matters.
- Split sentences that make two points. Keep a condition or exception with the claim it limits. Don't cut caveats for brevity.
- Cut scene-setting, praise, filler, repeated conclusions, and generic headings. Avoid emojis, slogan contrasts, rhythmic 3-part slogans, comma-chained adjective lists, and em dashes. Use bold, italic, and indentation intentionally so the reader can see what to focus on. In Vietnamese-English mix, keep crisp English phrases (`record usage`) instead of awkward Vietnamese translations.
- Preserve names, numbers, dates, exact quotes, and useful sources. Keep confirmed facts, hypotheses, and unknowns distinct. Label draft wording as a draft.
- For a timeline, separate what happened, what people decided, and what followed. Don't infer causation from timing alone.
- Follow the user's requested tone, audience, and format. Keep code, tables, and exact quotes intact when rewriting would change their meaning.

## Outlines and Tana

- Use `- ` bullets and two spaces per level for a portable outline or Tana Paste. Make the parent lines useful when their branches are collapsed.
- Write the parent as a label, a `Label: short gloss`, or a question. Examples: `Structure`, `Budgeting: limit how much one can use`, `Should admins change a limit mid-cycle?`. Don't write the parent as an imperative sentence or a rule.
- Write children as fragments with no trailing period. Use a full sentence only when a definition or a caveat needs one.
- Break multi-item lists onto indented child lines: never cram 3 or more items into a comma-separated line or parentheses (don't write `Core features: upgrade, proration, schedules, add-ons, one-off`; put `Core features` on the parent and each item on its own child line). Keep items inline only when 2 short items read as one unit.
- Group siblings by category, such as `Structure`, `Controls`, `Visibility`. Don't turn a description into a checklist of steps unless the content is a procedure.
- Use symbols for relations: `→` for "leads to" or "then", `⇒` for the conclusion, and `=`, `+`, `>`, `≥` where they read naturally. Example: `Multiple limits for one user → use the highest`.
- Start a node with a label when it has a role: `[P0]`, `Pros:`, `Cons:`, `Note:`, `Mitigation:`, `Options`.
- For an open question, make the question the parent. List the options as children. Put the decision last, as a sibling that starts with `⇒`.
- Give each option a short name. If the name alone doesn't tell what the option is, add a short description after a colon: `Snapshot: freeze the limit at cycle start, no edits`.
- Stay flexible with `Pros` and `Cons`. Write one item inline: `Pros: simple`. When there are several items, make `Pros` or `Cons` a parent and put each item in a child. The two can differ within one option.
- Keep the content's original stance. A note about what happened stays a description. Don't rewrite it into general advice.
- Use bold (and italic or code where helpful) to highlight what the reader should focus on: key labels, decisions, defined terms, and takeaways. Add a concrete example with real numbers when a rule is abstract.
- Put a source under the claim it supports, or group sources at the end of the branch.
- When editing Tana, read the target first. Rewrite the existing nodes in place and put supporting detail in children. Preserve node IDs, fields, order, and source links unless asked to change them.
- Use indentation for structure and native references for relationships. When a sentence names a relevant person, concept, project, or other existing node, reference it inline where it is mentioned. Use a standalone reference bullet only when the reference is itself the item, such as a source or a related note.
- Verify the target node ID before linking. In Tana Paste, write `- Anh [[^PERSON_ID]] told me incidents are a good time to learn. He called out the [[^CONCEPT_ID]].` Use the IDs of the existing person and concept nodes. If you can't verify a target, leave it as plain text rather than guessing or creating a duplicate.
- To backfill a reference in an existing Tana node, read its raw name with `get_children`. On the local MCP, `edit_node` can replace the mention with `<span data-inlineref-node="NODE_ID"></span>` in place. Use the exact old name to guard against overwriting another edit. Tana displays the target's current title, so check that it still fits the sentence.
- Use Tana's native date component for dates, timestamps, and time ranges (such as work logs or schedules) instead of plain text like `10:55–11:15`. In Tana Paste, write `[[date:YYYY-MM-DD HH:MM]]` or `[[date:YYYY-MM-DD/YYYY-MM-DD]]`. On the local MCP, `edit_node` inserts native timestamps or datetime ranges in place with `<span data-inlineref-date="{&quot;dateTimeString&quot;:&quot;2026-12-16T10:55/2026-12-16T11:15&quot;,&quot;timezone&quot;:&quot;Asia/Saigon&quot;}"></span>` (omit `/end` for a single point in time). Verify with `read_node` (`rawDates: true`) that it resolves as a native `[[date:...]]` token.
- Write to a workspace only when authorized. Read back the changed branches and verify the hierarchy and links. Check that inline mentions resolve as native references (`[name](tana:NODE_ID)` in `read_node`), not literal markup or URL links.

## Example

Before: "The team issued a replacement and deployed it, but didn't call the rotation complete until they rejected the old key and ran a real job with the new one."

Prose: "The team deployed the new key. It verified that the old key was rejected and that the new key worked on a real job."

Outline:

```markdown
- Credential rotation
  - Steps: issue replacement → deploy → verify
  - Done = both checks pass
    - Old key → rejected
    - New key → runs a real job
```

An open question in the same style:

```markdown
- Should admins change a limit mid-cycle?
  - Options
    - Allow edits
      - Pros: flexible for the tenant's setup
      - Cons: usage must be recalculated against a moving limit
    - Snapshot: freeze the limit at cycle start, no edits
      - Pros: simple
      - Cons
        - Users wait until next cycle
          - Mitigation: allow granting?
        - Admins can't fix a wrong limit until the reset
  - ⇒ allow edits, take effect immediately
```
