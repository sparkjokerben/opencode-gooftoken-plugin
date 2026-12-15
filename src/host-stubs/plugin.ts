/** Runtime stand-ins used by Vitest; the real modules are supplied by OpenCode. */
export const Plugin = {
  define: <T>(input: T): T => input,
}

export const Integration = {
  ID: { make: (id: string) => id },
  MethodID: { make: (id: string) => id },
}

export const Model = {
  ID: { make: (id: string) => id },
  Info: { default: (providerID: unknown, id: unknown) => ({ id, providerID }) },
}

export const Provider = {
  ID: { make: (id: string) => id },
  Info: { empty: (id: unknown) => ({ id }) },
}
