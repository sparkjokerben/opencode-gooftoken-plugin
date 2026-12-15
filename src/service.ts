import { GoofTokenService } from '../../gooftoken-harness-core/src/index.js'
import { HARNESS_ID } from './constants.js'

export interface GoofTokenOpenCodeOptions {
  statePath?: string
  issuerUrl?: string
  gatewayUrl?: string
  clientId?: string
  search: boolean
  autoDefaultModel: boolean
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function readPluginOptions(raw: unknown): GoofTokenOpenCodeOptions {
  const input = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {}
  return {
    statePath: readString(input.statePath),
    issuerUrl: readString(input.issuerUrl) ?? readString(input.issuer),
    gatewayUrl: readString(input.gatewayUrl) ?? readString(input.gateway),
    clientId: readString(input.clientId),
    search: input.search !== false,
    autoDefaultModel: input.autoDefaultModel !== false,
  }
}

export function createService(options: GoofTokenOpenCodeOptions, fetchImpl?: typeof fetch): GoofTokenService {
  return new GoofTokenService({
    harness: HARNESS_ID,
    statePath: options.statePath,
    config: {
      issuerUrl: options.issuerUrl,
      gatewayUrl: options.gatewayUrl,
      clientId: options.clientId,
    },
    fetch: fetchImpl,
  })
}
