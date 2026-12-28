# Changelog

## 0.4.3

Verified against Astryx **0.7.36** and **DSH 0.4.0-rc.1**.

- Astryx 0.7.36 re-check: `manifest --json` keeps the `type: manifest` / `apiVersion: 1` envelope; all 9 required commands are present (18 total), and `init` still declares `--to`. `component Button --json` returns 24 props under `data.props`. The computer-level skill 0.7.36 writes is **byte-identical** to the vendored copy (`sha256 5376cf9d…`) — no skill sync needed. `compat.json` testedAgainst raised 0.7.32 → 0.7.36, so `astryx_status` reports `compatible` instead of `compatible-untested`.
- DSH 0.4.0-rc.1: `engines.dsh` widened to `>=0.2.2-rc.5 <0.5.0`. The 0.4 upgrade guides reach no surface this bundle uses (tools/skills/system-prompt registration, `presentCall`, webserver routes and the detail-page slot are unchanged); `astryx_selfcheck` reports healthy on the running 0.4.0-rc.1.

## 0.4.2

Verified against Astryx **0.7.32** (the release channel's latest; canary sits at 0.7.33-canary.g8e858f2):

- `manifest --json` keeps the `type: manifest` / `apiVersion: 1` envelope; all 9 required commands are present (18 total), `init --to` still declared.
- `component Button --json` returns `component.detail` with 24 props.
- The computer-level skill that 0.7.32 writes is **byte-identical** to the vendored copy (`sha256 5376cf9d…`) — no skill sync needed.
- `compat.json` testedAgainst raised 0.7.17 → 0.7.32, so `astryx_status` now reports `compatible` instead of `compatible-untested`.

## 0.4.1

- **Fixed: `contract-drift` under DSH 0.3.0-rc.2.** The CLI probes spawn `process.execPath`, which inside the DSH Host is the Electron binary; they only worked while the Host happened to carry `ELECTRON_RUN_AS_NODE` in its own environment, and rc.2 stopped doing that — the probe then launched a second GUI and the self-check reported every CLI command missing. Probes now set `ELECTRON_RUN_AS_NODE=1` on the child themselves (a real `node` ignores it), so the runtime choice no longer depends on the Host's environment.

## 0.4.0

Verified against DSH **0.3.0-rc.1**, the current `next` release.

- **`engines.dsh` widened to `>=0.2.2-rc.5 <0.4.0`.** The old upper bound `<0.3.0` accepted `0.3.0-rc.1` only because a prerelease sorts before the release it precedes, and would have refused the `0.3.0` final the day it shipped.
- **Services are awaited with `ctx.inject` instead of read once at activation.** In 0.3.0 the tool registries and other services mount as their own rows, so `ctx.get('tools')` could be undefined when this bundle activated — `astryx_status`, `astryx_setup` and `astryx_selfcheck` were silently missing from the Agent's tool list while the row still showed as active. `skills`, `systemPrompt` and `tools` now register through `ctx.inject([...])`, with the direct read kept for older DSH that has no `inject`.
- Checked against the 0.3.0 contract: `ctx.tools.register(tool)` still takes a `ToolDefinition` with `name`/`description`/`parameters`/`output`/`execute`/`timeoutMs`/`presentCall`; the `plugins.detail.section` slot still exists for the detail-page cards.

## 0.3.1

- **Fixed: the detail-page cards failed with `cross-origin: same-origin requests only`.** Requiring `Origin === Host` was too strict for the desktop shell: the renderer can send no `Origin` at all, `Origin: null` (a `file://` document), or `localhost` against a server that sees `127.0.0.1`. The guard now refuses only what actually matters — non-loopback clients, `Origin` naming another host, or `sec-fetch-site: cross-site` — and reports the observed values (`origin=… host=…`) in the failure message instead of a bare code.

## 0.3.0

The plugin now equips the agent instead of only reporting.

- **Ships the Astryx skill.** `skills/astryx/SKILL.md` is vendored byte-identical from the CLI's computer-level skill and pinned by `skills.lock.json`; at activation it is registered on `ctx.skills` unless DSH already loads an Astryx skill (then the CLI copy wins and nothing is duplicated). `scripts/sync-skill.mjs` refreshes it, `--verify` fails on drift. The body carries the `astryx build → template → component` workflow and the naming rules (`label`, `is`/`has`, `value`/`onChange`).
- **Expert posture in the prompt**: load the skill, look props up in the CLI, never invent a component API, never hand-roll a component Astryx ships.
- **New tool `astryx_setup`**: project readiness — React 19, `@astryxdesign/core`, a theme package, the CLI, the `ASTRYX` agent-docs block, and the loaded skill, each with the fixing command.
- **Client half**: one detail-page section with three cards (开发就绪 / 版本与兼容 / 接线自检) and a "立即检查" button each, backed by same-origin read-only routes (`POST /dsh-astryx/{setup,status,selfcheck}`, Origin checked, 64 KiB body cap, 60 s deadline).
- **Renamed** to 「Astryx 前端助手」/ "Astryx Frontend Assistant" — the old title named an activity nobody could place.
- Routes wait for the `webServer` service via `ctx.inject` (it mounts after bundle rows), so headless profiles degrade to tools only.

## 0.2.0

Cross-platform rewrite, after running against a real global Astryx install.

- **Global CLI resolution no longer depends on `PATH` or `process.execPath`.** The Host runs inside Electron, where `execPath` is the app binary and a windowed launch inherits a short `PATH`; a Homebrew/global install was therefore invisible. Prefixes now come from `npm_config_prefix`, `PNPM_HOME`, `~/.npmrc`, `%APPDATA%\npm`, `%LOCALAPPDATA%\npm`, `/usr/local`, `/opt/homebrew/lib/nodejs`, `~/.nvm`, `~/.asdf`, `~/.volta`, `~/Library/pnpm`, and versioned Node installs one level down (`src/npmPrefixes.js`).
- **Manifest parsing fixed for the real CLI.** `astryx manifest --json` answers with an envelope (`{ apiVersion, type, data: { version, commands } }`); the probe previously read the top level and saw zero commands.
- **Windows-safe spawning** (`src/spawn.js`): CLIs run as `node <entry.mjs>` everywhere; a `.cmd`/`.bat` shim is spawned through a shell with pre-quoted arguments, because Node ≥ 20 refuses to spawn one directly. `MCP` probes use the same planner.
- **Skill visibility corrected.** DSH loads skills from `$DSH_HOME/skills` *and* `~/.agents/skills`, so the Astryx skill installed by the CLI's postinstall is effective; verdicts are now `effective` / `project-only` / `invalid` / `missing`, and the report lists the roots it checked.
- **CRLF safety** for patch layers and skill frontmatter (Windows-written files).
- **Cross-platform CI**: `ubuntu`, `macos`, `windows` × Node 22/24 run the suite and `npm pack --dry-run`.

Verified live in the DSH Host: `cli: global-cli 0.7.17`, `skill: effective`, and a local `astryx mcp` handshake returning 56 tools.

## 0.1.0

- `astryx_status`: installed vs latest `@astryxdesign/core`/`cli`, canary channel, update availability, and a verdict judged against the newest release.
- `astryx_selfcheck`: plugin row in the applied patch layers, CLI surface against `compat.json`, Astryx MCP row configuration plus a stdio handshake, and where the Astryx skill lives.
- `compat.json` contract; version facts and surface facts judged separately.
- Warm check after activation (non-blocking, cached).
- 57 tests over semver, verdicts, registry failures, project lookup, patch layers, skill visibility, MCP handshake and activation.
