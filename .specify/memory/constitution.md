<!--
Sync Impact Report
- Version change: 1.0.0 → 2.0.0 (MAJOR: broadened scheduling domain from appointment conflict check to weekly employee shift roster with comp-off & weekend rules, and adopted Node.js + ReactJS + SQLite web-app stack)
- Modified principles:
  - II. Conflict-Free Scheduling Integrity → II. Weekly Shift, Rest & Comp-Off Integrity (NON-NEGOTIABLE)
  - V. Simplicity & Minimal Dependencies → V. Pragmatic Minimal Stack (Node.js + ReactJS + Built-in SQLite)
- Added sections: None (retained structure from constitution-template)
- Removed sections: None
- Follow-up TODOs: None
-->

# Website Xếp Lịch Constitution

## Core Principles

### I. Domain-First Core

All scheduling rules (weekly shift totals, full-week comp-off accrual, comp-off redemption across
weeks, weekend-off restriction warnings, night-shift coverage checks, and auto-schedule
generation) MUST live in standalone, framework-agnostic domain modules inside the backend so they
can be verified deterministically without starting a browser or HTTP server.

*Rationale*: Isolating roster rules from Express/HTTP handlers and React UI prevents drift between
manual editing, auto-suggestion, and summary calculations.

### II. Weekly Shift, Rest & Comp-Off Integrity (NON-NEGOTIABLE)

The system MUST accurately enforce and surface weekly staffing rules:
- Standard employees take 1 regular day off per week (6 day-shifts) and weekend days off (Thứ 7,
  CN) MUST be restricted/warned and avoided by auto-scheduling unless explicitly overridden.
- Working all 7 day-shifts in a week MUST be clearly flagged (`7` in bold red) and MUST accrue
  `+1 NB` (Nghỉ bù) credit available for subsequent weeks; using `NB` cells MUST deduct from the
  employee's available comp-off balance and warn if overdrawn.
- Night shift (`17:00–06:30`) staffing counts (`SL trực`) MUST be tallied per day against the
  configured daily target (default `2`/day).

*Rationale*: Accurate shift totals, comp-off carry-over, and weekend coverage are the core
operational requirements of the weekly roster.

### III. Test-First Verification (NON-NEGOTIABLE)

Every functional requirement, comp-off carry-over rule, auto-schedule constraint, and API contract
MUST be verified by automated tests (`node:test`) alongside a clean React production build before
a feature is declared complete.

*Rationale*: Spec-Driven Development requires repeatable, executable proof that both domain logic
and web artifacts satisfy the specification.

### IV. Clear Contracts & Error Semantics

All REST API endpoints between the React frontend and Node.js backend MUST use explicit JSON
contracts, ISO week start dates (Monday `YYYY-MM-DD`), deterministic employee ordering, and
structured error payloads (`VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`).

*Rationale*: Clear contracts make UI interactions responsive, predictable, and straightforward to
extend.

### V. Pragmatic Minimal Stack (Node.js + ReactJS + Built-in SQLite)

The application MUST use **Node.js** (ESM backend with built-in `node:sqlite`) and **ReactJS**
(Vite frontend) with minimal, well-justified dependencies. Persistence MUST work locally out of
the box via SQLite without requiring external database servers.

*Rationale*: Delivers a modern, intuitive visual UI while keeping local setup effortless and
reliable on Windows.

## Quality & Technical Constraints

- Weekly rosters MUST key weeks by their Monday date (`YYYY-MM-DD`, ISO-8601 week start).
- Database migrations and initial seed data (matching the provided weekly roster template) MUST be
  idempotent on startup.
- Backend automated tests MUST run against isolated in-memory or temporary SQLite databases with
  zero interference to user data.

## Development Workflow & Quality Gates

- Every feature MUST follow Spec Kit artifacts: `spec.md` → `checklists/requirements.md` →
  `plan.md` (+ `research.md`, `data-model.md`, `contracts/`, `quickstart.md`) → `tasks.md` →
  implementation & verification.
- Completed tasks in `tasks.md` MUST be marked `[X]` only after automated verification passes.

## Governance

This constitution supersedes ad-hoc conventions in the repository. Amendments MUST be applied via
`/speckit-constitution` with semantic versioning (`MAJOR` for principle redefinitions/removals,
`MINOR` for additions, `PATCH` for clarifications).

**Version**: 2.0.0 | **Ratified**: 2026-12-11 | **Last Amended**: 2026-12-11
