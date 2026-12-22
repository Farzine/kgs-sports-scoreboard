# Claude Code setup

Checked on 22 December 2026 with Claude Code 2.1.355, Node 24.14 and npm 11.11.

## In this repository

| Path                    | Purpose                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CLAUDE.md`             | Rules that apply to every task                                                                                                                         |
| `.claude/rules/`        | Standards for sports logic, server code and interface, loaded when matching files are opened                                                           |
| `.claude/skills/`       | Six project skills: architecture, scoring, data integrity, design, testing, audit                                                                      |
| `.claude/agents/`       | Five reviewers: architecture, interface, sports logic, QA, security                                                                                    |
| `.claude/settings.json` | Allows the check commands, blocks edits to `old_version/` and reading of `.env` files, formats files after an edit, names the plugins the project uses |
| `.mcp.json`             | Playwright browser automation                                                                                                                          |

The hooks only block or format. They do not delete files or touch data.

## External skills considered

The project uses three plugins from the official marketplace: `superpowers`, `frontend-design` and `claude-security`. `.claude/settings.json` names them, so Claude Code offers them on a new computer. Nothing else is required, and every added skill takes context in each session.

| Need                                        | Decision                                                                                              |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Visual design                               | `frontend-design` (Anthropic, installed). Used together with the project skill                        |
| Testing and debugging method                | `superpowers` (installed)                                                                             |
| Security scan                               | `claude-security` and `/security-review` (installed)                                                  |
| Browser automation                          | Playwright MCP (installed)                                                                            |
| Next.js documentation                       | Ships inside `node_modules/next/dist/docs` for the exact version in use. Better than a lookup service |
| Library documentation                       | Context7 is installed but needs you to sign in. Run `/mcp` if you want it                             |
| MongoDB, chess, darts and progression rules | No external skill fits. Covered by project skills                                                     |
| Database MCP server                         | Not added. It would give an assistant direct write access to event data                               |
