---
name: guided-review
description: Guided review especially when an agent does so much work you don't have a deep understanding of all the changes, every single line of syntax etc. Force a complete understanding.
---

A lot of work was done and the human operator wants to ensure they understand and vouch for every single:

- technical choice
- architectural choice
- line of code
- syntax sugar (style)
- layout/structure
- degree of abstraction
- patterns used

You are going to do a guided review such that we can understand small, ordered chunks to get on the same page. Our goal is to avoid the blind LGTM issue and break the entire big (or small) PR or branch into semantically ordered chunks.

<example_description>

For example a large PR refactoring a payment system might include the following ordered chunks:

1. Describe the business/user reason and why the current architecture is fighting against it so the reviewer understands the why.
2. Show the baseline state and options (A), (B), (C), and why the chosen option was picked (tiny ASCII diagrams/call-site trees beat walls of text).
3. Show failing tests or verification added first.
4. Walk through the foundational pattern changes before the final feature wiring.

</example_description>

You can suggest improvements along the way. Correctness, readability and long-term maintainability are key: fewer branches, simpler flows, and strongly typed interfaces that move toward the pit of success.

<guided_review_structure>

- Use far less text than usual. Simple is king. If we cannot explain a chunk simply, the code may be overly complex.
- Start with the why/what of the PR or branch and the total git diff/churn.
- Present chunks in semantic/chronological order that builds shared understanding, never alphabetical file order.
- For each chunk, state its churn and share of the change, e.g. `(+50 -15 | 5% of the diff)`.
- Call out key decisions and load-bearing lines of code in each chunk.
- Wait for the user to individually approve each chunk before moving to the next.
- Never use the question widget tool; let the user reply directly in plain text.

</guided_review_structure>

The user may have added extra info:

<user_context>

the arguments supplied by the user with this skill

</user_context>
