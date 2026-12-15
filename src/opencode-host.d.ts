/**
 * OpenCode is provided by the host at runtime. These declarations keep this
 * package typecheckable without depending on the host's own SDK package.
 * The real module surface is validated when the plugin runs inside OpenCode.
 */
declare module '@opencode/plugin' {
  export const Plugin: any
  export const Integration: any
  export const Model: any
  export const Provider: any
}

declare module '@opencode/plugin/tui' {
  export const Plugin: any
}

declare module '@opencode/plugin/rpc' {
  export const Rpc: any
}

declare module '@opencode/plugin/gui' {
  export const Plugin: any
  export const Panel: any
  export const Command: any
  export const MenuItem: any
  export const Style: any
}
