/** 设备授权登录与 provision 适配；通过结构接口便于用真实核心服务 + mock fetch 测试。 */
import type {
  Credentials,
  GatewayModel,
  Grant,
  LoginChallenge,
  LoginPoll,
  ModelSelection,
  StoredState,
  WaitForLoginOptions,
} from '../../gooftoken-harness-core/src/index.js'
import {
  buildDeviceAuthorization,
  recommendedSelection,
  selectionMatchesCatalog,
  toOAuthCredential,
  type DeviceAuthorizationLike,
  type OAuthCredentialLike,
} from './adapter.js'

export interface LoginServiceLike {
  beginLogin(): Promise<LoginChallenge>
  waitForLogin(options?: WaitForLoginOptions): Promise<Grant>
  pollLogin?(): Promise<LoginPoll>
  ensureCredentials(): Promise<Credentials>
  getState(): Promise<StoredState>
  models(options?: { force?: boolean }): Promise<GatewayModel[]>
  saveSelection(ids: readonly string[], defaultModel?: string, fallback?: boolean): Promise<ModelSelection>
}

export async function beginDeviceAuthorization(service: LoginServiceLike): Promise<DeviceAuthorizationLike> {
  const challenge = await service.beginLogin()
  return buildDeviceAuthorization(challenge, () => completeDeviceAuthorization(service, challenge))
}

export async function completeDeviceAuthorization(
  service: LoginServiceLike,
  challenge: LoginChallenge,
): Promise<OAuthCredentialLike> {
  const timeoutMs = Math.max(challenge.expiresAt - Date.now(), 0)
  const grant = await service.waitForLogin({ timeoutMs })
  const credentials = await service.ensureCredentials()
  await ensureRecommendedSelection(service)
  return toOAuthCredential(grant, credentials)
}

async function ensureRecommendedSelection(service: LoginServiceLike): Promise<void> {
  const state = await service.getState()
  let catalog: GatewayModel[]
  try {
    catalog = await service.models({ force: true })
  } catch {
    return
  }
  if (catalog.length === 0) return
  if (selectionMatchesCatalog(catalog, state.selection)) return
  const recommended = recommendedSelection(catalog)
  if (!recommended) return
  await service.saveSelection(recommended.ids, recommended.defaultModel, true)
}
