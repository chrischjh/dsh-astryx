/**
 * Cross-platform spawn planning. Windows cannot spawn a `.cmd`/`.bat` without a
 * shell (Node ≥ 20, CVE-2024-27980), and shell mode does not quote arguments it
 * joins, so the command line is built here once for both callers.
 */
export function planSpawn({ file, args = [], platform = process.platform, options = {} }) {
  const base = { windowsHide: true, ...options }
  if (!needsShell(file, platform)) return { file, args, options: base }
  return {
    file: [file, ...args].map(quoteForShell).join(' '),
    args: [],
    options: { ...base, shell: true },
  }
}

export function needsShell(file, platform) {
  return platform === 'win32' && /\.(cmd|bat)$/i.test(String(file))
}

export function quoteForShell(value) {
  const text = String(value)
  return /[\s"&|<>^]/.test(text) ? `"${text.replace(/"/g, '\\"')}"` : text
}

/**
 * A CLI probe may run under the Electron binary (`process.execPath` inside the
 * DSH Host). That is only a Node runtime when the child is told so; a Host that
 * no longer carries ELECTRON_RUN_AS_NODE in its own environment used to launch
 * a second GUI instead and the probe silently returned nothing. A real `node`
 * ignores the variable, so setting it unconditionally is safe on every host.
 */
export function electronNodeEnv(env = process.env, electronVersion = process.versions?.electron) {
  if (electronVersion === undefined) return env
  return { ...env, ELECTRON_RUN_AS_NODE: '1' }
}
