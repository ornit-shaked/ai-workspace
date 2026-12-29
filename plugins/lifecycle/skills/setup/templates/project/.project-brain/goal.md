# Goal — [project-name]

Why this exists and what "good" means here, which agents can't read from the code. Printed at every session start; trade-offs and ADRs follow it. One line per field, plain `Field: value`; replace each <…>.

Purpose:      <what it does, for whom, why it matters>
Success:      <measurable signs it works>
Lifetime:     <prototype to throw away | product maintained for years>
Runs on:      <platforms, environments, expected scale>
Priorities:   <in order, e.g. correctness, maintainability, deployability, performance, cost, delivery speed>
Constraints:  <must / must not: budget, licenses, compliance, vendors, accessibility>
Not doing:    <explicit non-goals>
Done means:   <the checks every change must pass, e.g. tests green, works offline, docs updated>

Owner decides: money or paid services; anything public; deleting user data; security or privacy of user data; superseding a decision marked Decided-by: O; changing a filled field of this file (agents draft empty ones; O sees them in the PR). Everything else agents decide (skill `run`, `adr`).
