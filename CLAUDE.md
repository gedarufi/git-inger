# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Git Inger is a VS Code extension that shows Git line history for the current cursor position. It uses the Git CLI (via `child_process.exec`) with no runtime dependencies — only VS Code and Node.js APIs.

## Commands

```bash
npm install              # Install dev dependencies
npm run compile          # Compile TypeScript to /out
npm run watch            # Compile in watch mode (used during development)
npm run lint             # ESLint on src/**/*.ts
```

To run the extension: press F5 in VS Code to launch the Extension Development Host. There is no automated test suite.

## Architecture

Source files under `src/`:

- **`extension.ts`** — Entry point. Registers the `gitInger.showLineHistory` command and manages lifecycle via `activate`/`deactivate`.
- **`services/gitService.ts`** — Wraps `git log -L` via `child_process.exec`. Parses raw CLI output into `CommitInfo` objects. All git operations go through the private `exec()` method.
- **`models/types.ts`** — Type definition for `CommitInfo`.

Data flow: User triggers command → `GitService.getLineHistory()` → `git log -L` → parse output → display in QuickPick.

## Key Details

- **Activation:** `onStartupFinished`.
- **Command namespace:** `gitInger`.
- **Output target:** CommonJS modules, ES2020 target, compiled to `/out` with source maps.
- **TypeScript strict mode** is enabled.
- **`examples/` directory** is excluded from compilation and contains reference implementations.
