/** Runtime stand-ins used by Vitest; the real modules are supplied by OpenCode. */
export const Plugin = {
  define: <T>(input: T): T => input,
}

export const Panel = { kind: 'registry', id: 'panel' }
export const Command = { kind: 'registry', id: 'command' }
export const MenuItem = { kind: 'registry', id: 'menu-item' }
export const Style = { kind: 'registry', id: 'style' }
