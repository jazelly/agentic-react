---
name: agentic-react
description: Run React layout assertions at multiple widths and the project tests together with agentic-react-verify.
---

Use the project's actual renderer. For layout changes, export a default async function that receives width, renders and asserts the expected behavior. Run `agentic-react-verify --matrix check.mjs 40 80 120 -- npm test` with the widths and test command relevant to the project. Assertions must throw or return false on failure. Use `agentic-react-verify -- COMMAND ARGS...` for tests alone.

Give the outer tool and its shell a long foreground wait (e.g. yield_time_ms 120000 for both). Read the final exit status.
