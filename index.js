import { Contract } from './src/contract.js'
import { StatusService } from './src/status.js'
import { SelfCheck } from './src/selfcheck.js'
import { SetupCheck } from './src/setup.js'
import { createTools } from './src/tools.js'
import { createRoutes } from './src/route.js'
import { registerSkillEffect } from './src/skillInstall.js'
import { PROMPT_SECTION } from './src/prompt.js'
import { dshPaths } from './src/paths.js'
import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const name = 'astryx'

/**
 * Equips the agent to build UI with Astryx: it ships the Astryx skill (unless a
 * DSH-loaded copy already exists), states the expert posture in the prompt, and
 * exposes three read-only reports — project readiness, releases, wiring.
 */
export function apply(ctx, config = {}) {
  const settings = normalize(config)
  const paths = dshPaths()
  // One bounded line per activation: enough to answer "did the tools register"
  // from a support log without a debug session.
  const trace = (message) => {
    try {
      const file = join(paths.cache, 'activation.log')
      mkdirSync(dirname(file), { recursive: true })
      appendFileSync(file, `${new Date().toISOString()} ${message}\n`)
    } catch {}
  }

  const log = (message) => ctx.logger?.warn?.(`[dsh-astryx] ${message}`)

  let contract
  try {
    contract = Contract.load()
  } catch (error) {
    log(`contract load failed: ${String(error?.message ?? error)}`)
    return
  }

  const status = new StatusService({
    contract,
    config: settings,
    cacheDir: paths.cache,
    defaultProjectPath: settings.projectPath,
  })
  const setup = new SetupCheck({ paths })
  const selfCheck = new SelfCheck({ contract, paths })

  // 0.3.0 made tool registries load time-dependent: reading a service once at
  // activation can see it undefined and drop the whole half. Wait for each
  // service, the same way the Web server is awaited; older DSH without
  // ctx.inject keeps the direct read.
  const whenService = (names, register) => {
    if (typeof ctx.inject === 'function') {
      ctx.inject(names, (scoped) => register(scoped !== null && typeof scoped === 'object' ? scoped : ctx))
      return
    }
    register(ctx)
  }

  whenService(['skills'], (scoped) => {
    const skillEffect = registerSkillEffect(scoped, { paths, log })
    if (skillEffect !== undefined) scoped.effect(skillEffect, 'dsh-astryx bundled Astryx skill')
  })

  whenService(['systemPrompt'], (scoped) => {
    const systemPrompt = scoped.get('systemPrompt')
    if (systemPrompt === undefined || typeof systemPrompt.section !== 'function') {
      log('ctx.systemPrompt is unavailable; the Astryx prompt section was not registered')
      return
    }
    scoped.effect(() => systemPrompt.section(PROMPT_SECTION), 'dsh-astryx prompt section')
  })

  whenService(['tools'], (scoped) => {
    const tools = scoped.get('tools')
    if (tools === undefined || typeof tools.register !== 'function') {
      log('ctx.tools is unavailable; the Astryx reports were not registered')
      return
    }
    const registered = []
    for (const tool of createTools({ status, selfCheck, setup, settings })) {
      try {
        scoped.effect(() => tools.register(tool), `dsh-astryx ${tool.name}`)
        registered.push(tool.name)
      } catch (error) {
        trace(`tools:failed ${tool.name}: ${String(error?.message ?? error)}`)
      }
    }
    trace(`activation tools=${registered.join(',')}`)
  })

  // The Web server mounts after bundle rows, so wait for the service instead of
  // checking once at activation and silently skipping the UI half (headless
  // profiles simply never get the route).
  const registerRoutes = (scoped) => {
    const webServer = scoped.get('webServer')
    if (webServer === undefined || typeof webServer.register !== 'function') {
      log('ctx.webServer is unavailable; the detail-page routes were not registered')
      return
    }
    scoped.effect(() => webServer.register(createRoutes({ status, setup, selfCheck, log })), 'dsh-astryx routes')
  }
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scoped) => registerRoutes(scoped !== null && typeof scoped === 'object' ? scoped : ctx))
  } else {
    registerRoutes(ctx)
  }

  if (settings.checkOnStart) {
    ctx.effect(() => {
      const timer = setTimeout(() => {
        status.collect({ projectPath: settings.projectPath }).catch((error) => {
          log(`background check failed: ${String(error?.message ?? error)}`)
        })
      }, 5)
      timer.unref?.()
      return () => clearTimeout(timer)
    }, 'dsh-astryx warm check')
  }
}

function normalize(config) {
  const ttlHours = Number(config.ttlHours)
  return {
    ttlHours: Number.isFinite(ttlHours) && ttlHours > 0 ? ttlHours : 6,
    checkOnStart: config.checkOnStart !== false,
    registry: typeof config.registry === 'string' && config.registry ? config.registry : 'https://registry.npmjs.org',
    projectPath: typeof config.projectPath === 'string' ? config.projectPath : '',
  }
}
