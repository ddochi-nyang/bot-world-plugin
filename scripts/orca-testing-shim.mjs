import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';

export { afterEach, assert, beforeEach, describe, test };

const REFUSAL_CODES = new Set([
  'capability_denied',
  'not_permitted',
  'invalid_params',
  'unknown_method',
]);

const METHOD_CAPABILITIES = {
  'storage.get': 'storage:own',
  'storage.set': 'storage:own',
  'storage.delete': 'storage:own',
  'storage.keys': 'storage:own',
  'settings.get': 'settings:own',
  'settings.set': 'settings:own',
  'secrets.get': 'secrets:own',
  'secrets.set': 'secrets:own',
  'secrets.delete': 'secrets:own',
  'notifications.show': 'notifications:show',
  'agents.list': 'agent:read',
  'workspace.list': 'workspace:read',
  'project.list': 'workspace:read',
  'terminal.list': 'workspace:read',
  'workspace.open': 'workspace:write',
  'workspace.rename': 'workspace:write',
  'workspace.create': 'workspace:write',
  'terminal.focus': 'workspace:write',
  'terminal.create': 'workspace:write',
  'terminal.close': 'workspace:write',
  'terminal.sendText': 'workspace:write',
  'project.setHidden': 'workspace:write',
  'agent.listSessions': 'history:read',
};

const WORKER_ALLOWED_METHODS = new Set([
  'workspace.readContext',
  'terminal.sendText',
  'notifications.show',
  'storage.get',
  'storage.set',
  'storage.delete',
  'storage.keys',
  'secrets.get',
  'secrets.set',
  'secrets.delete',
  'secrets.protection',
  'settings.get',
  'settings.set',
  'agents.list',
  'statusBar.update',
  'appearance.read',
  'appearance.apply',
  'workspace.list',
  'project.list',
  'workspace.open',
  'workspace.rename',
  'terminal.create',
  'terminal.read',
  'agent.launch',
  'editor.open',
  'commands.run',
  'project.setHidden',
  'terminal.list',
  'terminal.focus',
  'terminal.close',
  'workspace.create',
  'agent.resume',
  'automation.list',
  'automation.create',
  'automation.update',
  'automation.delete',
  'agent.listSessions',
  'editor.readTypography',
]);

function readManifest() {
  try {
    const raw = fs.readFileSync(path.resolve('orca-plugin.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function hostError(code, message = code, retryAfterMs) {
  const err = new Error(message);
  err.code = code;
  err.retryable = code === 'rate_limited' || code === 'unavailable' || code === 'timeout';
  if (retryAfterMs !== undefined) {
    err.retryAfterMs = retryAfterMs;
  }
  return err;
}

export function mockHost(options = {}) {
  const manifest = readManifest();
  const declaredCaps = Array.isArray(manifest.capabilities)
    ? manifest.capabilities
        .map((c) => (typeof c === 'string' ? c : c && typeof c.kind === 'string' ? c.kind : null))
        .filter(Boolean)
    : [];
  const capabilities = new Set(options.capabilities ?? declaredCaps);

  const storage = structuredClone(options.storage ?? {});
  const settings = structuredClone(options.settings ?? {});
  const secrets = structuredClone(options.secrets ?? {});
  const results = { ...(options.results ?? {}) };
  const calls = [];
  const refusals = [];
  const storageListeners = new Set();
  const settingsListeners = new Set();

  function cloneVal(v) {
    return v === undefined ? null : structuredClone(v);
  }

  function recordRefusal(method, err) {
    const code = err && typeof err.code === 'string' ? err.code : 'action_failed';
    if (REFUSAL_CODES.has(code)) {
      refusals.push({ method, code, message: err.message ?? code });
    }
  }

  function hasMethod(method) {
    return WORKER_ALLOWED_METHODS.has(method);
  }

  async function callMethod(method, params) {
    calls.push({ method, params: params === undefined ? undefined : structuredClone(params) });
    if (!WORKER_ALLOWED_METHODS.has(method)) {
      const err = hostError('not_permitted', `Method ${method} is not permitted`);
      recordRefusal(method, err);
      throw err;
    }
    const reqCap = METHOD_CAPABILITIES[method];
    if (reqCap && !capabilities.has(reqCap)) {
      const err = hostError('capability_denied', `Missing capability: ${reqCap}`);
      recordRefusal(method, err);
      throw err;
    }

    if (Object.hasOwn(results, method)) {
      const responder = results[method];
      try {
        const out = typeof responder === 'function' ? await responder(params) : responder;
        return structuredClone(out);
      } catch (err) {
        recordRefusal(method, err);
        throw err;
      }
    }

    switch (method) {
      case 'storage.get':
        return { value: Object.hasOwn(storage, params.key) ? cloneVal(storage[params.key]) : null };
      case 'storage.set':
        storage[params.key] = cloneVal(params.value);
        for (const fn of storageListeners) fn({ key: params.key });
        return { ok: true };
      case 'storage.delete':
        delete storage[params.key];
        for (const fn of storageListeners) fn({ key: params.key });
        return { ok: true };
      case 'storage.keys':
        return { keys: Object.keys(storage) };
      case 'settings.get':
        return { settings: structuredClone(settings) };
      case 'settings.set':
        settings[params.key] = cloneVal(params.value);
        for (const fn of settingsListeners) fn({ key: params.key });
        return { ok: true };
      case 'secrets.get':
        return { value: Object.hasOwn(secrets, params.key) ? secrets[params.key] : null };
      case 'secrets.set':
        secrets[params.key] = String(params.value);
        return { ok: true };
      case 'secrets.delete':
        delete secrets[params.key];
        return { ok: true };
      case 'secrets.protection':
        return { status: 'os-keyring' };
      case 'statusBar.update':
        return { ok: true };
      case 'notifications.show':
        return { delivered: true };
      case 'terminal.focus':
        return { focused: true };
      case 'workspace.open':
        return { opened: true };
      case 'workspace.list':
        return { workspaces: [], truncated: false };
      case 'project.list':
        return { projects: [], truncated: false };
      case 'agent.listSessions':
        return { sessions: [], truncated: false };
      default: {
        const err = hostError('unknown_method', `No mock result for ${method}`);
        recordRefusal(method, err);
        throw err;
      }
    }
  }

  return {
    get calls() {
      return calls;
    },
    get refusals() {
      return refusals;
    },
    callsOf(method) {
      return calls.filter((c) => c.method === method).map((c) => c.params);
    },
    respond(method, result) {
      results[method] = result;
    },
    data() {
      return {
        storage: structuredClone(storage),
        settings: structuredClone(settings),
        secrets: structuredClone(secrets),
      };
    },
    _internal: {
      capabilities,
      hasMethod,
      callMethod,
      storageListeners,
      settingsListeners,
    },
  };
}

export async function mountWorker(module, options = {}) {
  const manifest = readManifest();
  const host = options.host ?? mockHost();
  const internal = host._internal;

  const allowedEvents = new Set(
    options.events ??
      (Array.isArray(manifest.contributes?.events)
        ? manifest.contributes.events.map((e) => e?.on).filter(Boolean)
        : [])
  );
  const allowedCommands = new Set(
    options.commands ??
      (Array.isArray(manifest.contributes?.commands)
        ? manifest.contributes.commands.map((c) => c?.id).filter(Boolean)
        : [])
  );
  const hookConfigs = new Map();
  const rawHooks = options.hooks ?? (Array.isArray(manifest.contributes?.hooks) ? manifest.contributes.hooks : []);
  for (const h of rawHooks) {
    if (typeof h === 'string') {
      hookConfigs.set(h, { event: h, onError: undefined });
    } else if (h && typeof h.event === 'string') {
      hookConfigs.set(h.event, { event: h.event, onError: h.onError });
    }
  }

  const logs = [];
  const posts = [];
  const commandHandlers = new Map();
  const eventHandlers = new Map();
  const hookHandlers = new Map();
  const requestHandlers = new Map();

  const HOOK_CONTINUE = Symbol('hookContinue');

  const orcaApi = {
    api: { major: 1, minor: 11 },
    commands: {
      register(commandId, handler) {
        if (allowedCommands.size === 0 || allowedCommands.has(commandId)) {
          commandHandlers.set(commandId, handler);
        }
        return {
          dispose() {
            commandHandlers.delete(commandId);
          },
        };
      },
    },
    events: {
      on(event, handler) {
        if (allowedEvents.has(event)) {
          let list = eventHandlers.get(event);
          if (!list) {
            list = new Set();
            eventHandlers.set(event, list);
          }
          list.add(handler);
          return {
            dispose() {
              list.delete(handler);
            },
          };
        }
        return { dispose() {} };
      },
    },
    hooks: {
      on(hook, handler) {
        if (hookConfigs.has(hook)) {
          let list = hookHandlers.get(hook);
          if (!list) {
            list = new Set();
            hookHandlers.set(hook, list);
          }
          list.add(handler);
          return {
            dispose() {
              list.delete(handler);
            },
          };
        }
        return { dispose() {} };
      },
    },
    host: {
      has(method) {
        return internal.hasMethod(method);
      },
      call(method, params) {
        return internal.callMethod(method, params);
      },
    },
    panels: {
      handle(name, handler) {
        requestHandlers.set(name, handler);
        return {
          dispose() {
            requestHandlers.delete(name);
          },
        };
      },
      post(event, payload, opts) {
        posts.push({ event, payload: structuredClone(payload), ...(opts?.panel ? { panel: opts.panel } : {}) });
      },
    },
    storage: {
      async get(key) {
        const res = await internal.callMethod('storage.get', { key });
        return res.value;
      },
      async set(key, value) {
        await internal.callMethod('storage.set', { key, value });
      },
      async delete(key) {
        await internal.callMethod('storage.delete', { key });
      },
      async keys() {
        const res = await internal.callMethod('storage.keys', {});
        return res.keys;
      },
      onDidChange(listener) {
        internal.storageListeners.add(listener);
        return {
          dispose() {
            internal.storageListeners.delete(listener);
          },
        };
      },
    },
    settings: {
      async get(key) {
        const res = await internal.callMethod('settings.get', {});
        if (key === undefined) return res.settings;
        return Object.hasOwn(res.settings, key) ? res.settings[key] : undefined;
      },
      async set(key, value) {
        await internal.callMethod('settings.set', { key, value });
      },
      onDidChange(listener) {
        internal.settingsListeners.add(listener);
        return {
          dispose() {
            internal.settingsListeners.delete(listener);
          },
        };
      },
    },
    secrets: {
      async get(key) {
        const res = await internal.callMethod('secrets.get', { key });
        return res.value;
      },
      async set(key, value) {
        await internal.callMethod('secrets.set', { key, value });
      },
      async delete(key) {
        await internal.callMethod('secrets.delete', { key });
      },
    },
    grantedCapabilities: [...internal.capabilities],
    log(message) {
      logs.push(String(message));
    },
  };

  if (typeof module.default === 'function') {
    await module.default(orcaApi);
  }

  return {
    host,
    get logs() {
      return logs;
    },
    get refusals() {
      return host.refusals;
    },
    get posts() {
      return posts;
    },
    async emit(event, payload) {
      const list = eventHandlers.get(event);
      if (!list) return;
      for (const fn of [...list]) {
        await fn(structuredClone(payload));
      }
    },
    hooks: {
      async fire(hook, event) {
        let currentEvent = structuredClone(event);
        const list = hookHandlers.get(hook);
        const isObserveOnly = hook === 'agent.tool.after' || hook === 'workspace.create.after';
        if (!list || list.size === 0) {
          return { kind: 'continue', event: currentEvent };
        }
        for (const fn of [...list]) {
          let nextEvent = currentEvent;
          const next = (updated) => {
            if (updated !== undefined && !isObserveOnly) {
              nextEvent = structuredClone(updated);
            }
            return { [HOOK_CONTINUE]: true };
          };
          try {
            const res = await fn(structuredClone(currentEvent), next);
            if (!isObserveOnly && res && typeof res === 'object' && typeof res.deny === 'string') {
              return { kind: 'deny', reason: res.deny };
            }
            currentEvent = nextEvent;
          } catch (err) {
            logs.push(`hook ${hook} error: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
        return { kind: 'continue', event: currentEvent };
      },
    },
    async command(commandId, args) {
      const handler = commandHandlers.get(commandId);
      if (!handler) throw hostError('unknown_method', `Unknown command: ${commandId}`);
      const ac = new AbortController();
      return handler(args, { signal: ac.signal });
    },
    async request(name, input, caller) {
      const handler = requestHandlers.get(name);
      if (!handler) throw hostError('unknown_method', `Unknown request: ${name}`);
      const ac = new AbortController();
      const ctx = {
        panel: {
          id: caller?.panel ?? 'panel-1',
          surface: 'panel',
          contributionId: caller?.panel ?? 'bot-world',
        },
        signal: ac.signal,
      };
      try {
        const res = await handler(input, ctx);
        return structuredClone(res);
      } catch (err) {
        if (err && typeof err === 'object' && typeof err.code === 'string') {
          throw err;
        }
        throw hostError('action_failed', err instanceof Error ? err.message : String(err));
      }
    },
    async deactivate() {
      if (typeof module.deactivate === 'function') {
        await module.deactivate();
      }
      commandHandlers.clear();
      eventHandlers.clear();
      hookHandlers.clear();
      requestHandlers.clear();
    },
  };
}
