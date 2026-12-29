# A-1 diagnostic-only candidate (PR #246; DO NOT DEPLOY)
Baseline main: 48b68ccd803ab4c207ee302563bdae13d35de80b
Parent: fd9412ce3e39a8156c1e8d531d823791c1aea1ea.
Rules: AGENTS.md; docs/TASUN_SITE_CHANGE_RULES.md III, IV, VI, IX.
No change to application HTML, auth, Worker, D1, Dropbox, production or PR #246 branch.
No deployment workflow is added or changed. The dedicated workflow only runs isolated tests.
Generator writes a diagnostic-only HTML to stdout. It is not an approved release artifact.
Proposed exact diagnostic origin is not verified/provisioned. Do not use the existing stable alias or an active QA browser profile.
Original comparator unchanged; the probe only captures allowlisted paths/counts for strict mismatch rows and plan/input flags. First successful document read response is delivered after controller input capture (bounded 1600 ms); timeout fails closed. The diagnostic blocks both document and options merges before transport, and denies non-allowlisted fetches and alternate transports. Browser controls are defense in depth, not a server-side guarantee.
Before any deployment: separate approval; verify dedicated Access-protected origin and existing signed test session, Staging Worker/D1 isolation and known read-route side effects, independent network-layer write denial, exact artifact and rollback, version/load routing and no escape to uninstrumented pages. No original pending mutations or existing storage may be reused or cleared. No production or staging credentials in CI.
CI checks synthetic fixtures only. #906 original sparse safety failure remains open. A successful A1 test is not a fix of the original candidate-mismatch.
Rollback: discard diagnostic artifact/branch or revert this commit. Production and #90 remain HOLD.
