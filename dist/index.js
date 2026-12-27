import { a as OPENAI_COMPATIBLE_PACKAGE, c as SERVER_PLUGIN_ID, i as OAUTH_METHOD_ID, n as HARNESS_ID, o as PROVIDER_ID, r as INTEGRATION_ID, s as SEARCH_PROVIDER_ID, t as API_KEY_ENV } from "./chunks/constants-DVVhlHJc.js";
import { GoofTokenRpc } from "./rpc.js";
import { Integration, Model, Plugin, Provider } from "@opencode/plugin";
import { chmod, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import "node:child_process";
import "node:readline";
// ../gooftoken-harness-core/src/constants.ts
/** Official deployment defaults shared by every GoofToken harness plugin. */
var GOOFTOKEN_ISSUER = "https://www.gooftoken.cloud";
var GOOFTOKEN_GATEWAY = "https://code.gooftoken.cloud";
var GOOFTOKEN_SEARCH_MODEL = "gt-search";
/** Official OIDC public native client ids keyed by harness id. */
var HARNESS_CLIENT_IDS = {
	dsh: "dsh-gooftoken-plugin",
	opencode: "opencode-gooftoken-plugin",
	hermes: "hermes-gooftoken-plugin",
	openclaw: "openclaw-gooftoken-plugin",
	"openclaw-gooftoken-plugin": "openclaw-gooftoken-plugin",
	"vscode-copilot": "vscode-copilot-gooftoken-plugin",
	cursor: "cursor-gooftoken-plugin"
};
/** Resolve a harness default client id; unknown harnesses use `<harness>-gooftoken-plugin`. */
function clientIdForHarness(harness) {
	const key = harness.trim();
	if (!key) return HARNESS_CLIENT_IDS.dsh;
	if (Object.prototype.hasOwnProperty.call(HARNESS_CLIENT_IDS, key)) return HARNESS_CLIENT_IDS[key];
	return `${key}-gooftoken-plugin`;
}
var DEVICE_AUTHORIZATION_PATH = "/oidc/oauth2/device_authorization";
var TOKEN_PATH = "/oidc/oauth2/token";
var REVOKE_PATH = "/oidc/oauth2/revoke";
var USERINFO_PATH = "/oidc/oauth2/userinfo";
var PROVISION_PATH = "/api/v1/dsh/account/provision";
var DEFAULT_SCOPES = [
	"openid",
	"profile",
	"email",
	"offline_access"
];
// ../gooftoken-harness-core/src/errors.ts
var GoofTokenError = class extends Error {
	code;
	status;
	/** OAuth/OIDC protocol error code such as `authorization_pending` or `invalid_grant`. */
	oauthError;
	constructor(code, message, options = {}) {
		super(message, options.cause === void 0 ? void 0 : { cause: options.cause });
		this.name = "GoofTokenError";
		this.code = code;
		this.status = options.status;
		this.oauthError = options.oauthError;
	}
};
function messageOf(value) {
	return value instanceof Error ? value.message : String(value);
}
// ../gooftoken-harness-core/src/types.ts
var silentLogger = {
	debug: () => void 0,
	info: () => void 0,
	warn: () => void 0,
	error: () => void 0
};
// ../gooftoken-harness-core/src/config.ts
/** Deployment configuration with official defaults and loopback-only overrides. */
function nonEmpty(value) {
	const text = value?.trim();
	return text ? text : void 0;
}
function isLoopbackHostname(host) {
	const value = host.toLowerCase().replace(/^\[|\]$/g, "");
	return value === "localhost" || value === "::1" || value === "0:0:0:0:0:0:0:1" || /^127(?:\.\d{1,3}){3}$/.test(value);
}
function readUrl(raw, code) {
	const text = nonEmpty(raw);
	if (!text) return code === "issuerUrl" ? GOOFTOKEN_ISSUER : GOOFTOKEN_GATEWAY;
	let url;
	try {
		url = new URL(text);
	} catch {
		throw new GoofTokenError("CONFIG_INVALID", `${code} 必须是绝对 URL`);
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") throw new GoofTokenError("CONFIG_INVALID", `${code} 必须使用 http 或 https`);
	if (url.protocol === "http:" && !isLoopbackHostname(url.hostname)) throw new GoofTokenError("CONFIG_INVALID", `${code} 只有 loopback 可以使用 http`);
	return text.replace(/\/+$/, "");
}
/** Resolve config from explicit overrides, env vars and official defaults. */
function resolveConfig(overrides = {}) {
	const issuerUrl = readUrl(overrides.issuerUrl ?? process.env.GOOFTOKEN_ISSUER, "issuerUrl");
	const gatewayUrl = readUrl(overrides.gatewayUrl ?? process.env.GOOFTOKEN_GATEWAY, "gatewayUrl");
	const clientId = nonEmpty(overrides.clientId) ?? nonEmpty(process.env.GOOFTOKEN_CLIENT_ID) ?? clientIdForHarness(nonEmpty(overrides.harness) ?? "dsh");
	const scopes = (overrides.scopes ?? DEFAULT_SCOPES).map((scope) => scope.trim()).filter(Boolean);
	if (scopes.length === 0) throw new GoofTokenError("CONFIG_INVALID", "scopes 不能为空");
	const requestTimeoutMs = overrides.requestTimeoutMs ?? 15e3;
	if (!Number.isFinite(requestTimeoutMs) || requestTimeoutMs <= 0) throw new GoofTokenError("CONFIG_INVALID", "requestTimeoutMs 必须为正数");
	return {
		issuerUrl,
		gatewayUrl,
		clientId,
		scopes: [...scopes],
		requestTimeoutMs
	};
}
function stateRoot() {
	const base = process.env.GOOFTOKEN_HOME?.trim();
	if (base) return base;
	const home = process.env.HOME?.trim() || process.env.USERPROFILE?.trim();
	return home ? `${home.replace(/[\\/]+$/, "")}/.gooftoken` : ".gooftoken";
}
/** Default per-harness state path, overridable through GOOFTOKEN_STATE. */
function defaultStatePath(harness) {
	const explicit = process.env.GOOFTOKEN_STATE?.trim();
	if (explicit) return explicit;
	return `${stateRoot()}/${harness}/state.json`;
}
// ../gooftoken-harness-core/src/state.ts
/** Durable per-harness state: grant, pending login, account and API key. */
function isDict$6(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$7(value, field) {
	if (typeof value !== "string") throw new GoofTokenError("STATE_CORRUPT", `状态字段 ${field} 必须是字符串`);
	return value;
}
function optionalString(value, field) {
	if (value === void 0 || value === null) return void 0;
	return readString$7(value, field);
}
function optionalNumber(value, field) {
	if (value === void 0 || value === null) return void 0;
	if (typeof value !== "number" || !Number.isFinite(value)) throw new GoofTokenError("STATE_CORRUPT", `状态字段 ${field} 必须是有限数字`);
	return value;
}
function parseGrant(value) {
	if (value === void 0 || value === null) return void 0;
	if (!isDict$6(value)) throw new GoofTokenError("STATE_CORRUPT", "grant 必须是对象");
	return {
		issuer: readString$7(value.issuer, "grant.issuer"),
		clientId: readString$7(value.clientId, "grant.clientId"),
		accessToken: readString$7(value.accessToken, "grant.accessToken"),
		refreshToken: readString$7(value.refreshToken, "grant.refreshToken"),
		expiresAt: optionalNumber(value.expiresAt, "grant.expiresAt") ?? 0
	};
}
function parsePending(value) {
	if (value === void 0 || value === null) return void 0;
	if (!isDict$6(value)) throw new GoofTokenError("STATE_CORRUPT", "pendingLogin 必须是对象");
	return {
		deviceCode: readString$7(value.deviceCode, "pendingLogin.deviceCode"),
		userCode: readString$7(value.userCode, "pendingLogin.userCode"),
		authorizationUrl: readString$7(value.authorizationUrl, "pendingLogin.authorizationUrl"),
		expiresAt: optionalNumber(value.expiresAt, "pendingLogin.expiresAt") ?? 0,
		intervalMs: optionalNumber(value.intervalMs, "pendingLogin.intervalMs") ?? 5e3,
		startedAt: optionalNumber(value.startedAt, "pendingLogin.startedAt") ?? Date.now()
	};
}
function parseAccount(value) {
	if (value === void 0 || value === null) return void 0;
	if (!isDict$6(value)) throw new GoofTokenError("STATE_CORRUPT", "account 必须是对象");
	const source = optionalString(value.keySource, "account.keySource");
	if (source !== void 0 && source !== "auto" && source !== "manual") throw new GoofTokenError("STATE_CORRUPT", "account.keySource 必须是 auto 或 manual");
	return {
		userId: optionalNumber(value.userId, "account.userId"),
		sub: optionalString(value.sub, "account.sub"),
		picture: optionalString(value.picture, "account.picture"),
		email: optionalString(value.email, "account.email"),
		name: optionalString(value.name, "account.name"),
		tierCode: optionalString(value.tierCode, "account.tierCode"),
		tierName: optionalString(value.tierName, "account.tierName"),
		keyId: optionalNumber(value.keyId, "account.keyId"),
		keyName: optionalString(value.keyName, "account.keyName"),
		keySource: source,
		gatewayBaseUrl: optionalString(value.gatewayBaseUrl, "account.gatewayBaseUrl"),
		configuredAt: optionalNumber(value.configuredAt, "account.configuredAt")
	};
}
function parseCredential(value) {
	if (value === void 0 || value === null) return void 0;
	if (!isDict$6(value)) throw new GoofTokenError("STATE_CORRUPT", "credential 必须是对象");
	const source = optionalString(value.source, "credential.source");
	if (source !== "auto" && source !== "manual") throw new GoofTokenError("STATE_CORRUPT", "credential.source 必须是 auto 或 manual");
	return {
		source,
		value: readString$7(value.value, "credential.value"),
		keyId: optionalNumber(value.keyId, "credential.keyId"),
		keyName: optionalString(value.keyName, "credential.keyName"),
		gatewayBaseUrl: readString$7(value.gatewayBaseUrl, "credential.gatewayBaseUrl"),
		configuredAt: optionalNumber(value.configuredAt, "credential.configuredAt") ?? Date.now()
	};
}
function parseSelection(value) {
	if (value === void 0 || value === null) return void 0;
	if (!isDict$6(value)) throw new GoofTokenError("STATE_CORRUPT", "selection 必须是对象");
	const ids = Array.isArray(value.ids) ? value.ids.filter((id) => typeof id === "string" && id.trim().length > 0).map((id) => id.trim()) : [];
	if (ids.length === 0) return void 0;
	return {
		ids: [...new Set(ids)],
		defaultModel: optionalString(value.defaultModel, "selection.defaultModel") ?? ids[0],
		fallback: value.fallback === true
	};
}
function parseState(value) {
	if (value === void 0 || value === null) return { version: 1 };
	if (!isDict$6(value)) throw new GoofTokenError("STATE_CORRUPT", "状态文件必须是 JSON 对象");
	return {
		version: 1,
		grant: parseGrant(value.grant),
		pendingLogin: parsePending(value.pendingLogin),
		account: parseAccount(value.account),
		credential: parseCredential(value.credential),
		selection: parseSelection(value.selection)
	};
}
/** Remove undefined values so hand-edited files stay stable. */
function jsonValue(value) {
	if (Array.isArray(value)) return value.map(jsonValue);
	if (value !== null && typeof value === "object") {
		const out = {};
		for (const [key, nested] of Object.entries(value)) if (nested !== void 0) out[key] = jsonValue(nested);
		return out;
	}
	return value;
}
/** JSON file store with 0600 permissions and atomic replacement. */
function createFileStore(path) {
	let writeChain = Promise.resolve();
	const readState = async () => {
		let text;
		try {
			text = await readFile(path, "utf8");
		} catch (error) {
			if (error.code === "ENOENT") return { version: 1 };
			throw new GoofTokenError("STATE_IO", `读取状态文件失败：${path}`, { cause: error });
		}
		try {
			return parseState(text.trim() ? JSON.parse(text) : void 0);
		} catch (error) {
			if (error instanceof GoofTokenError) throw error;
			throw new GoofTokenError("STATE_CORRUPT", `状态文件不是合法 JSON：${path}`, { cause: error });
		}
	};
	const writeState = async (state) => {
		const dir = dirname(path);
		const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
		try {
			const existed = await stat(dir).then(() => true).catch(() => false);
			await mkdir(dir, {
				recursive: true,
				mode: 448
			});
			if (!existed) await chmod(dir, 448).catch(() => void 0);
			await writeFile(temp, `${JSON.stringify(jsonValue(state), null, 2)}\n`, { mode: 384 });
			await rename(temp, path);
			await chmod(path, 384).catch(() => void 0);
		} catch (error) {
			await rm(temp, { force: true }).catch(() => void 0);
			throw new GoofTokenError("STATE_IO", `写入状态文件失败：${path}`, { cause: error });
		}
	};
	return {
		path,
		read: readState,
		write(state) {
			const task = writeChain.then(() => writeState(state));
			writeChain = task.catch(() => void 0);
			return task;
		},
		async clear() {
			await rm(path, { force: true });
		}
	};
}
// ../gooftoken-harness-core/src/oidc.ts
/** OIDC native client for RFC 8628 device authorization. */
function formPost(endpoint, form, fetchImpl, timeoutMs) {
	return (async () => {
		let response;
		try {
			response = await fetchImpl(endpoint, {
				method: "POST",
				headers: {
					accept: "application/json",
					"content-type": "application/x-www-form-urlencoded"
				},
				body: new URLSearchParams(form).toString(),
				signal: AbortSignal.timeout(timeoutMs)
			});
		} catch (error) {
			throw new GoofTokenError(error?.name === "TimeoutError" || error?.name === "AbortError" ? "OIDC_TIMEOUT" : "OIDC_NETWORK", `OIDC 请求失败：${messageOf(error)}`, { cause: error });
		}
		let text;
		try {
			text = await response.text();
		} catch (error) {
			throw new GoofTokenError(error?.name === "TimeoutError" || error?.name === "AbortError" ? "OIDC_TIMEOUT" : "OIDC_NETWORK", `OIDC 响应读取失败：${messageOf(error)}`, { cause: error });
		}
		let payload;
		try {
			payload = text ? JSON.parse(text) : void 0;
		} catch {
			payload = void 0;
		}
		return {
			response,
			payload
		};
	})();
}
function isDict$5(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$6(value) {
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
function readPositiveInt$1(value, fallback) {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}
function oauthError(payload) {
	if (!isDict$5(payload)) return {};
	return {
		error: readString$6(payload.error),
		description: readString$6(payload.error_description)
	};
}
function isTransientOidcFailure(error) {
	if (!(error instanceof GoofTokenError)) return false;
	if (error.code === "OIDC_NETWORK" || error.code === "OIDC_TIMEOUT") return true;
	if (error.code !== "OIDC_FAILED") return false;
	if (error.oauthError === "temporarily_unavailable") return true;
	return error.status === void 0 || error.status >= 500 || error.status === 429;
}
async function requestToken(options) {
	const { response, payload } = await formPost(options.endpoint, options.form, options.fetchImpl, options.timeoutMs);
	if (!response.ok) {
		const { error, description } = oauthError(payload);
		const detail = [error, description].filter(Boolean).join(": ");
		throw new GoofTokenError("OIDC_FAILED", `OIDC token 端点拒绝请求（HTTP ${response.status}${detail ? `，${detail}` : ""}）`, {
			status: response.status,
			oauthError: error
		});
	}
	if (!isDict$5(payload)) throw new GoofTokenError("OIDC_FAILED", "OIDC token 端点返回了非对象");
	const accessToken = readString$6(payload.access_token);
	if (!accessToken) throw new GoofTokenError("OIDC_FAILED", "OIDC token 响应缺少 access_token");
	const tokenType = readString$6(payload.token_type) ?? "Bearer";
	if (tokenType.toLowerCase() !== "bearer") throw new GoofTokenError("OIDC_FAILED", `不支持的 OIDC token_type：${tokenType}`);
	return {
		accessToken,
		refreshToken: readString$6(payload.refresh_token),
		expiresIn: readPositiveInt$1(payload.expires_in, 3600),
		tokenType
	};
}
function createOidcClient(deps) {
	const fetchImpl = deps.fetch ?? globalThis.fetch;
	const now = deps.now ?? Date.now;
	const base = deps.config.issuerUrl.replace(/\/+$/, "");
	const deviceEndpoint = `${base}${DEVICE_AUTHORIZATION_PATH}`;
	const tokenEndpoint = `${base}${TOKEN_PATH}`;
	const revokeEndpoint = `${base}${REVOKE_PATH}`;
	const timeoutMs = deps.config.requestTimeoutMs;
	const makeGrant = (tokens, previous) => ({
		issuer: deps.config.issuerUrl,
		clientId: deps.config.clientId,
		accessToken: tokens.accessToken,
		refreshToken: tokens.refreshToken ?? previous?.refreshToken ?? "",
		expiresAt: now() + tokens.expiresIn * 1e3
	});
	return {
		async start() {
			const { response, payload } = await formPost(deviceEndpoint, {
				client_id: deps.config.clientId,
				scope: deps.config.scopes.join(" ")
			}, fetchImpl, timeoutMs);
			if (!response.ok) {
				const { error, description } = oauthError(payload);
				const detail = [error, description].filter(Boolean).join(": ");
				throw new GoofTokenError("OIDC_FAILED", `OIDC 设备授权失败（HTTP ${response.status}${detail ? `，${detail}` : ""}）`, {
					status: response.status,
					oauthError: error
				});
			}
			if (!isDict$5(payload)) throw new GoofTokenError("OIDC_FAILED", "OIDC 设备授权返回了非对象", { status: response.status });
			const deviceCode = readString$6(payload.device_code);
			const userCode = readString$6(payload.user_code);
			const verificationUri = readString$6(payload.verification_uri);
			if (!deviceCode || !userCode || !verificationUri) throw new GoofTokenError("OIDC_FAILED", "OIDC 设备授权缺少 device_code、user_code 或 verification_uri", { status: response.status });
			return {
				deviceCode,
				userCode,
				verificationUri,
				verificationUriComplete: readString$6(payload.verification_uri_complete) ?? verificationUri,
				expiresIn: readPositiveInt$1(payload.expires_in, 600),
				interval: readPositiveInt$1(payload.interval, 5)
			};
		},
		async poll(device, intervalMs) {
			return requestToken({
				endpoint: tokenEndpoint,
				fetchImpl,
				timeoutMs,
				form: {
					grant_type: "urn:ietf:params:oauth:grant-type:device_code",
					device_code: device.deviceCode,
					client_id: deps.config.clientId
				}
			});
		},
		async refresh(grant) {
			if (!grant.refreshToken) return null;
			let tokens;
			try {
				tokens = await requestToken({
					endpoint: tokenEndpoint,
					fetchImpl,
					timeoutMs,
					form: {
						grant_type: "refresh_token",
						refresh_token: grant.refreshToken,
						client_id: deps.config.clientId
					}
				});
			} catch (error) {
				if (error instanceof GoofTokenError && error.code === "OIDC_FAILED") {
					if (isTransientOidcFailure(error)) throw error;
					if (error.oauthError === "invalid_grant" || error.oauthError === "invalid_client" || error.status === 400) return null;
					throw error;
				}
				throw error;
			}
			return makeGrant(tokens, grant);
		},
		async revoke(grant) {
			const token = grant.refreshToken || grant.accessToken;
			if (!token) return;
			try {
				await fetchImpl(revokeEndpoint, {
					method: "POST",
					headers: {
						accept: "application/json",
						"content-type": "application/x-www-form-urlencoded"
					},
					body: new URLSearchParams({
						token,
						token_type_hint: grant.refreshToken ? "refresh_token" : "access_token"
					}).toString(),
					signal: AbortSignal.timeout(timeoutMs)
				});
			} catch {}
		}
	};
}
// ../gooftoken-harness-core/src/account.ts
/** GoofToken account identity helpers. */
function isDict$4(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$5(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
/** Read OIDC userinfo claims for a grant. */
async function fetchUserInfo(grant, options = {}) {
	const response = await (options.fetch ?? globalThis.fetch)(`${grant.issuer.replace(/\/+$/, "")}${USERINFO_PATH}`, {
		headers: {
			authorization: `Bearer ${grant.accessToken}`,
			accept: "application/json"
		},
		signal: AbortSignal.timeout(options.timeoutMs ?? 1e4)
	});
	if (!response.ok) throw new Error(`GoofToken userinfo 返回 HTTP ${response.status}`);
	const payload = await response.json();
	if (!isDict$4(payload)) throw new Error("GoofToken userinfo 返回了无法识别的结果");
	return {
		sub: readString$5(payload.sub),
		email: readString$5(payload.email),
		name: readString$5(payload.name),
		preferredUsername: readString$5(payload.preferred_username),
		picture: readString$5(payload.picture)
	};
}
// ../gooftoken-harness-core/src/provision.ts
/** Server-issued GoofToken AI API key provisioning. */
function isDict$3(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$4(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function readNumber$2(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readBoolean$1(value) {
	return typeof value === "boolean" ? value : void 0;
}
function messageOfPayload(payload, fallback) {
	if (!isDict$3(payload)) return fallback;
	return readString$4(payload.message) ?? readString$4(payload.error) ?? fallback;
}
function sleep(ms) {
	return new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
}
/** Exchange a valid OIDC grant for the account's dedicated AI API key. */
async function provisionAccount(grant, deps = {}) {
	const fetchImpl = deps.fetch ?? globalThis.fetch;
	const timeoutMs = deps.timeoutMs ?? 15e3;
	const wait = deps.sleep ?? sleep;
	const endpoint = `${grant.issuer.replace(/\/+$/, "")}${PROVISION_PATH}`;
	let response;
	let text = "";
	let lastError;
	for (let attempt = 0; attempt < 3; attempt += 1) try {
		response = await fetchImpl(endpoint, {
			method: "POST",
			headers: {
				authorization: `Bearer ${grant.accessToken}`,
				accept: "application/json",
				"content-type": "application/json"
			},
			body: "{}",
			signal: AbortSignal.timeout(timeoutMs)
		});
		text = await response.text();
		break;
	} catch (error) {
		lastError = error;
		if (attempt >= 2) break;
		await wait(attempt === 0 ? 300 : 1e3);
	}
	if (!response) throw new GoofTokenError("PROVISION_FAILED", `无法连接 GoofToken 账号服务：${messageOf(lastError)}`, { cause: lastError });
	let payload;
	try {
		payload = text ? JSON.parse(text) : void 0;
	} catch {
		payload = void 0;
	}
	if (response.status === 404) throw new GoofTokenError("PROVISION_UNAVAILABLE", "当前 GoofToken 服务端未启用一键配置接口，请改用「手动 Key」。", { status: 404 });
	if (response.status === 401) throw new GoofTokenError("PROVISION_UNAUTHORIZED", "登录已失效，请重新登录 GoofToken。", { status: 401 });
	if (response.status === 429) throw new GoofTokenError("PROVISION_FAILED", "一键配置请求过于频繁，请稍后再试。", { status: 429 });
	if (!response.ok) throw new GoofTokenError("PROVISION_FAILED", messageOfPayload(payload, `GoofToken 账号服务返回 HTTP ${response.status}`), { status: response.status });
	if (!isDict$3(payload) || readNumber$2(payload.code) !== 0 || !isDict$3(payload.data)) throw new GoofTokenError("PROVISION_MALFORMED", messageOfPayload(payload, "GoofToken 账号服务返回了无法识别的结果。"));
	const data = payload.data;
	const account = isDict$3(data.account) ? data.account : {};
	const gateway = isDict$3(data.gateway) ? data.gateway : {};
	const search = isDict$3(data.search) ? data.search : {};
	const apiKey = isDict$3(data.api_key) ? data.api_key : {};
	const value = readString$4(apiKey.value);
	const gatewayBaseUrl = readString$4(gateway.base_url);
	if (!value || !gatewayBaseUrl) throw new GoofTokenError("PROVISION_MALFORMED", "GoofToken 账号服务没有返回 AI API Key 或网关地址。");
	return {
		account: {
			userId: readNumber$2(account.user_id) ?? 0,
			email: readString$4(account.email) ?? "",
			name: readString$4(account.name) ?? "",
			tierCode: readString$4(account.tier_code) ?? "",
			tierName: readString$4(account.tier_name) ?? ""
		},
		gatewayBaseUrl: gatewayBaseUrl.replace(/\/+$/, ""),
		searchBaseUrl: (readString$4(search.base_url) ?? `${gatewayBaseUrl.replace(/\/+$/, "")}/v1`).replace(/\/+$/, ""),
		apiKey: {
			id: readNumber$2(apiKey.id) ?? 0,
			name: readString$4(apiKey.name) ?? (grant.clientId || "dsh-gooftoken-plugin"),
			value,
			reused: readBoolean$1(apiKey.reused) ?? false
		}
	};
}
// ../gooftoken-harness-core/src/models.ts
var MODEL_TYPES = [
	"text",
	"image",
	"video",
	"decision",
	"embedding"
];
function isDict$2(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$3(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function readNumber$1(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readPositiveInt(value) {
	const number = readNumber$1(value);
	return number !== void 0 && Number.isInteger(number) && number > 0 ? number : void 0;
}
async function fetchGatewayModels(gatewayBaseUrl, apiKey, options = {}) {
	const response = await (options.fetch ?? globalThis.fetch)(`${gatewayBaseUrl.replace(/\/+$/, "")}/v1/models`, {
		headers: {
			authorization: `Bearer ${apiKey}`,
			accept: "application/json"
		},
		signal: AbortSignal.timeout(options.timeoutMs ?? 15e3)
	});
	if (response.status === 401 || response.status === 403) throw new Error("AI API Key 无法读取模型目录，请检查 Key 是否有效、账号是否有可用订阅。");
	if (!response.ok) throw new Error(`读取 GoofToken 模型目录失败（HTTP ${response.status}）。`);
	const payload = await response.json();
	const rows = isDict$2(payload) && Array.isArray(payload.data) ? payload.data : isDict$2(payload) && Array.isArray(payload.models) ? payload.models : [];
	const out = [];
	const seen = /* @__PURE__ */ new Set();
	for (const row of rows) {
		if (!isDict$2(row)) continue;
		const id = readString$3(row.id) ?? readString$3(row.slug);
		if (!id || seen.has(id)) continue;
		seen.add(id);
		const capabilities = isDict$2(row.capabilities) ? row.capabilities : void 0;
		const modalities = isDict$2(row.modalities) ? row.modalities : void 0;
		const rawModelType = readString$3(row.model_type);
		out.push({
			id,
			modelType: MODEL_TYPES.find((modelType) => modelType === rawModelType),
			baseModel: readString$3(row.base_model) ?? readString$3(row.baseModel) ?? id,
			grade: readNumber$1(row.grade) ?? 0,
			gradeSuffix: readString$3(row.grade_suffix) ?? readString$3(row.gradeSuffix) ?? "",
			displayName: readString$3(row.display_name) ?? readString$3(row.displayName) ?? id,
			vendor: readString$3(row.owned_by) ?? readString$3(row.vendor) ?? "",
			capabilities,
			modalities,
			contextWindow: readPositiveInt(row.context_window) ?? readPositiveInt(row.context_length) ?? readPositiveInt(row.max_input_tokens) ?? (capabilities ? readPositiveInt(capabilities.context_window) ?? readPositiveInt(capabilities.max_input_tokens) : void 0),
			maxOutputTokens: readPositiveInt(row.max_output_tokens) ?? (capabilities ? readPositiveInt(capabilities.max_output_tokens) : void 0)
		});
	}
	return out;
}
/** Group callable ids by base model and quality grade, preserving server order. */
function groupModels(models) {
	const groups = /* @__PURE__ */ new Map();
	for (const model of models) {
		let group = groups.get(model.baseModel);
		if (!group) {
			group = {
				baseModel: model.baseModel,
				displayName: model.displayName,
				vendor: model.vendor,
				grades: [],
				ids: /* @__PURE__ */ new Map(),
				suffixes: /* @__PURE__ */ new Map()
			};
			groups.set(model.baseModel, group);
		}
		if (!group.grades.includes(model.grade)) group.grades.push(model.grade);
		group.ids.set(model.grade, model.id);
		group.suffixes.set(model.grade, model.gradeSuffix);
	}
	for (const group of groups.values()) group.grades.sort((a, b) => a - b);
	return [...groups.values()];
}
function modelOptionLabel(group) {
	const name = group.displayName.trim();
	return name && name !== group.baseModel ? `${name} · ${group.baseModel}` : group.baseModel;
}
function modelScore(model) {
	const id = model.id.toLowerCase();
	let score = 0;
	if (id.includes("deepseek")) score += 40;
	if (model.grade === 2) score += 30;
	else if (model.grade === 3) score += 20;
	if (id.includes("flash")) score += 10;
	return score;
}
function pickDefaultModel(models, selectedIds, preferred = "") {
	const selected = new Set(selectedIds);
	if (preferred && selected.has(preferred)) return preferred;
	return [...models.filter((model) => selected.has(model.id))].sort((a, b) => modelScore(b) - modelScore(a) || a.id.localeCompare(b.id))[0]?.id;
}
function preferredGrade(group) {
	return group.grades.includes(2) ? 2 : group.grades.find((grade) => grade > 0) ?? 0;
}
/** Recommended selection used when the user does not choose explicitly. */
function defaultModelSelection(models, preferred = "") {
	const ids = groupModels(models).flatMap((group) => {
		const grade = preferredGrade(group);
		if (grade === 0) return group.ids.size > 0 ? [[...group.ids.values()][0]] : [];
		const id = group.ids.get(grade);
		return id ? [id] : [];
	});
	return {
		ids,
		defaultModel: pickDefaultModel(models, ids, preferred) ?? ids[0] ?? ""
	};
}
function selectionFromIds(models, ids, preferred = "") {
	const wanted = new Set(ids.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()));
	if (wanted.size === 0) return null;
	const available = new Set(models.map((model) => model.id));
	if ([...wanted].some((id) => !available.has(id))) return null;
	const chosen = models.filter((model) => wanted.has(model.id)).map((model) => model.id);
	return {
		ids: chosen,
		defaultModel: pickDefaultModel(models, chosen, preferred) ?? chosen[0]
	};
}
function modelName(model) {
	const suffix = model.gradeSuffix;
	if (!suffix || model.displayName.toLowerCase().endsWith(suffix.toLowerCase())) return model.displayName;
	return `${model.displayName} ${suffix}`;
}
function stringList(value) {
	if (!Array.isArray(value)) return [];
	return value.filter((item) => typeof item === "string").map((item) => item.trim().toLowerCase()).filter(Boolean);
}
/** Catalog capability metadata → input modalities. */
function modelInput(model) {
	if (isDict$2(model.modalities)) {
		const declared = stringList(model.modalities.input);
		if (declared.length > 0) {
			const input = declared.filter((value) => value === "text" || value === "image");
			if (input.length > 0) return input;
		}
	}
	const capabilities = model.capabilities ?? {};
	const supported = [...stringList(capabilities.supported_modalities), ...stringList(capabilities.input_modalities)];
	if (supported.length > 0) return supported.includes("image") ? ["text", "image"] : ["text"];
	if (capabilities.supports_vision === true || capabilities.attachment === true) return ["text", "image"];
	if (capabilities.supports_vision === false || capabilities.attachment === false) return ["text"];
}
function modelContextWindow(model) {
	return model.contextWindow ?? 2e5;
}
function modelMaxOutputTokens(model) {
	return model.maxOutputTokens ?? 64e3;
}
// ../gooftoken-harness-core/src/usage.ts
function isDict$1(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$2(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function readNumber(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readBoolean(value) {
	return value === true;
}
function readCny(value) {
	return readNumber(value) ?? 0;
}
function parseTier(value) {
	if (!isDict$1(value)) return void 0;
	return {
		tierCode: readString$2(value.tier_code) ?? "",
		tierName: readString$2(value.tier_name) ?? "",
		tierRank: readNumber(value.tier_rank) ?? 0,
		fiveHourEnabled: readBoolean(value.five_hour_enabled),
		weeklyEnabled: readBoolean(value.weekly_enabled),
		monthlyEnabled: readBoolean(value.monthly_enabled),
		quota5hCny: readCny(value.quota_5h_cny),
		quotaWeeklyCny: readCny(value.quota_weekly_cny),
		weeklyUsedCny: readCny(value.weekly_used_cny),
		quotaMonthlyCny: readCny(value.quota_monthly_cny),
		monthlyUsedCny: readCny(value.monthly_used_cny),
		quotaRemainingCny: readCny(value.quota_remaining_cny),
		quotaWindowStart: readString$2(value.quota_window_start) ?? "",
		quotaWindowEnd: readString$2(value.quota_window_end) ?? "",
		weeklyWindowStart: readString$2(value.weekly_window_start) ?? "",
		weeklyWindowEnd: readString$2(value.weekly_window_end) ?? "",
		expiresAt: readString$2(value.expires_at) ?? ""
	};
}
function parseKeyQuota(value) {
	if (!isDict$1(value)) return void 0;
	return {
		limit: readCny(value.limit),
		used: readCny(value.used),
		remaining: readCny(value.remaining),
		unit: readString$2(value.unit) ?? "CNY"
	};
}
function costOf(value) {
	if (!isDict$1(value)) return void 0;
	return readNumber(value.actual_cost_cny) ?? readNumber(value.cost);
}
var GatewayUsageError = class extends Error {
	status;
	constructor(message, status) {
		super(message);
		this.name = "GatewayUsageError";
		this.status = status;
	}
};
/** Fetch the account's billing state with an AI API key. */
async function fetchGatewayUsage(gatewayBaseUrl, apiKey, options = {}) {
	const fetchImpl = options.fetch ?? globalThis.fetch;
	const url = `${gatewayBaseUrl.replace(/\/+$/, "")}/v1/usage`;
	let response;
	try {
		response = await fetchImpl(url, {
			headers: {
				authorization: `Bearer ${apiKey}`,
				accept: "application/json"
			},
			signal: AbortSignal.timeout(options.timeoutMs ?? 1e4)
		});
	} catch (error) {
		throw new GatewayUsageError(`读取 GoofToken 额度失败：${error instanceof Error ? error.message : String(error)}`);
	}
	if (response.status === 401 || response.status === 403) throw new GatewayUsageError("AI API Key 无法读取额度，请重新登录或重新签发 Key。", response.status);
	if (!response.ok) throw new GatewayUsageError(`读取 GoofToken 额度失败（HTTP ${response.status}）。`, response.status);
	let payload;
	try {
		payload = await response.json();
	} catch {
		throw new GatewayUsageError("GoofToken 额度接口返回了无法识别的结果。", response.status);
	}
	if (!isDict$1(payload)) throw new GatewayUsageError("GoofToken 额度接口返回了无法识别的结果。", response.status);
	const usage = isDict$1(payload.usage) ? payload.usage : void 0;
	const today = usage ? costOf(usage.today) : void 0;
	const total = usage ? costOf(usage.total) : void 0;
	const balance = readNumber(payload.balance);
	const available = readNumber(payload.available_balance) ?? (balance !== void 0 || readNumber(payload.reward_balance) !== void 0 ? (balance ?? 0) + (readNumber(payload.reward_balance) ?? 0) : void 0);
	return {
		mode: readString$2(payload.mode) ?? "unknown",
		valid: payload.isValid !== false,
		planName: readString$2(payload.planName) ?? "",
		unit: readString$2(payload.unit) ?? "CNY",
		remaining: readNumber(payload.remaining),
		balance,
		rewardBalance: readNumber(payload.reward_balance),
		availableBalance: available,
		tier: parseTier(payload.tier),
		keyQuota: parseKeyQuota(payload.quota),
		todayCostCny: today,
		totalCostCny: total,
		observedAt: Date.now()
	};
}
// ../gooftoken-harness-core/src/search.ts
/** GoofToken native web search through the `gt-search` gateway model. */
function isDict(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$1(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
/**
* Run one search through the gateway's DSH-native web_search adapter.
* The gateway requires the Anthropic native web_search tool and rejects streaming.
*/
async function searchWeb(gatewayBaseUrl, apiKey, query, options = {}) {
	const text = query.trim();
	if (!text) throw new GoofTokenError("SEARCH_FAILED", "搜索关键词不能为空。");
	const limit = Math.min(Math.max(Math.trunc(options.limit ?? 5), 1), 20);
	const fetchImpl = options.fetch ?? globalThis.fetch;
	const url = `${gatewayBaseUrl.replace(/\/+$/, "")}/v1/messages`;
	let response;
	try {
		response = await fetchImpl(url, {
			method: "POST",
			headers: {
				authorization: `Bearer ${apiKey}`,
				"content-type": "application/json",
				"anthropic-version": "2023-06-01",
				accept: "application/json"
			},
			body: JSON.stringify({
				model: GOOFTOKEN_SEARCH_MODEL,
				max_tokens: 4096,
				messages: [{
					role: "user",
					content: [{
						type: "text",
						text: `Perform a web search for the query: ${text}`
					}]
				}],
				tools: [{
					type: "web_search_20250305",
					name: "web_search",
					max_uses: limit
				}],
				thinking: { type: "disabled" }
			}),
			signal: AbortSignal.timeout(options.timeoutMs ?? 3e4)
		});
	} catch (error) {
		throw new GoofTokenError("SEARCH_FAILED", `GoofToken 网页搜索失败：${messageOf(error)}`, { cause: error });
	}
	let payload;
	try {
		payload = await response.json();
	} catch {
		payload = void 0;
	}
	if (!response.ok) throw new GoofTokenError("SEARCH_FAILED", (isDict(payload) && isDict(payload.error) ? readString$1(payload.error.message) : void 0) ?? `GoofToken 网页搜索失败（HTTP ${response.status}）。`, { status: response.status });
	if (!isDict(payload) || !Array.isArray(payload.content)) throw new GoofTokenError("SEARCH_FAILED", "GoofToken 网页搜索返回了无法识别的结果。");
	const results = [];
	for (const block of payload.content) {
		if (!isDict(block) || block.type !== "web_search_tool_result") continue;
		const content = block.content;
		if (!Array.isArray(content)) continue;
		for (const item of content) {
			if (!isDict(item) || item.type !== "web_search_result") continue;
			const url = readString$1(item.url);
			const title = readString$1(item.title);
			if (!url || !title) continue;
			results.push({
				title,
				url,
				snippet: readString$1(item.snippet) ?? "",
				pageAge: readString$1(item.page_age)
			});
		}
	}
	return {
		query: text,
		results,
		observedAt: Date.now()
	};
}
// ../gooftoken-harness-core/src/service.ts
/** High-level GoofToken operations shared by every harness adapter. */
var LOGIN_REFRESH_MARGIN_MS = 6e4;
var MAX_TRANSIENT_LOGIN_FAILURES = 8;
function sleepDefault(ms) {
	return new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
}
function challengeOf(state) {
	if (!state.pendingLogin) return void 0;
	return {
		authorizationUrl: state.pendingLogin.authorizationUrl,
		userCode: state.pendingLogin.userCode,
		expiresAt: state.pendingLogin.expiresAt,
		intervalMs: state.pendingLogin.intervalMs
	};
}
function loginChallenge(state) {
	const challenge = challengeOf(state);
	if (!challenge) throw new GoofTokenError("LOGIN_PENDING", "当前没有等待确认的登录。");
	return challenge;
}
function oauthCodeOf(error) {
	return error?.oauthError;
}
function isTransient(error) {
	return isTransientOidcFailure(error);
}
/** Coalesce a login attempt's account details without dropping existing claims. */
function mergeAccount(current, incoming) {
	const next = { ...current };
	for (const [key, value] of Object.entries(incoming)) if (value !== void 0 && value !== "") next[key] = value;
	return next;
}
var GoofTokenService = class {
	harness;
	config;
	store;
	log;
	fetchImpl;
	now;
	sleep;
	oidc;
	modelsCache = null;
	usageCache = null;
	constructor(options) {
		this.harness = options.harness;
		this.config = resolveConfig({
			...options.config,
			harness: options.harness
		});
		this.store = options.store ?? createFileStore(options.statePath ?? defaultStatePath(options.harness));
		this.log = options.logger ?? silentLogger;
		this.fetchImpl = options.fetch ?? globalThis.fetch;
		this.now = options.now ?? Date.now;
		this.sleep = options.sleep ?? sleepDefault;
		this.oidc = createOidcClient({
			config: this.config,
			fetch: this.fetchImpl,
			now: this.now
		});
	}
	get statePath() {
		return this.store.path;
	}
	async getState() {
		return this.store.read();
	}
	async status() {
		const state = await this.store.read();
		return {
			harness: this.harness,
			loggedIn: Boolean(state.grant),
			loginPending: Boolean(state.pendingLogin && state.pendingLogin.expiresAt > this.now()),
			loginExpiresAt: state.pendingLogin?.expiresAt ?? 0,
			account: state.account,
			credential: state.credential ? {
				source: state.credential.source,
				keyId: state.credential.keyId,
				keyName: state.credential.keyName,
				gatewayBaseUrl: state.credential.gatewayBaseUrl
			} : void 0,
			selection: state.selection,
			statePath: this.store.path
		};
	}
	async beginLogin() {
		const state = await this.store.read();
		if (state.pendingLogin && state.pendingLogin.expiresAt > this.now()) return challengeOf(state);
		const device = await this.startDeviceWithRetry();
		const pending = {
			deviceCode: device.deviceCode,
			userCode: device.userCode,
			authorizationUrl: device.verificationUriComplete,
			expiresAt: this.now() + device.expiresIn * 1e3,
			intervalMs: Math.max(device.interval, 1) * 1e3,
			startedAt: this.now()
		};
		await this.store.write({
			...state,
			pendingLogin: pending
		});
		this.log.info(`GoofToken 设备授权页：${pending.authorizationUrl}（验证码 ${pending.userCode}）`);
		return challengeOf({
			version: 1,
			pendingLogin: pending
		});
	}
	/** One polling attempt; safe to call repeatedly from an agent or status loop. */
	async pollLogin() {
		const state = await this.store.read();
		const pending = state.pendingLogin;
		if (!pending) return {
			status: "error",
			code: "LOGIN_PENDING",
			message: "当前没有等待确认的登录。"
		};
		if (pending.expiresAt <= this.now()) {
			const next = { ...state };
			delete next.pendingLogin;
			await this.store.write(next);
			return {
				status: "expired",
				code: "LOGIN_EXPIRED",
				message: "设备授权已过期，请重新登录。"
			};
		}
		let tokens;
		try {
			tokens = await this.oidc.poll({
				deviceCode: pending.deviceCode,
				userCode: pending.userCode,
				verificationUri: pending.authorizationUrl,
				verificationUriComplete: pending.authorizationUrl,
				expiresIn: Math.max(Math.ceil((pending.expiresAt - this.now()) / 1e3), 1),
				interval: Math.max(Math.ceil(pending.intervalMs / 1e3), 1)
			}, pending.intervalMs);
		} catch (error) {
			const oauth = oauthCodeOf(error);
			if (oauth === "authorization_pending") return {
				status: "pending",
				challenge: loginChallenge(state)
			};
			if (oauth === "slow_down") {
				const intervalMs = pending.intervalMs + 5e3;
				await this.store.write({
					...state,
					pendingLogin: {
						...pending,
						intervalMs
					}
				});
				return {
					status: "pending",
					challenge: loginChallenge({
						...state,
						pendingLogin: {
							...pending,
							intervalMs
						}
					})
				};
			}
			if (oauth === "access_denied") {
				const next = { ...state };
				delete next.pendingLogin;
				await this.store.write(next);
				return {
					status: "denied",
					code: "LOGIN_DENIED",
					message: "GoofToken 登录被拒绝。"
				};
			}
			if (oauth === "expired_token") {
				const next = { ...state };
				delete next.pendingLogin;
				await this.store.write(next);
				return {
					status: "expired",
					code: "LOGIN_EXPIRED",
					message: "设备授权已过期，请重新登录。"
				};
			}
			if (isTransient(error) && error instanceof GoofTokenError) return {
				status: "error",
				code: error.code,
				message: messageOf(error),
				retryable: true
			};
			const next = { ...state };
			delete next.pendingLogin;
			await this.store.write(next);
			return {
				status: "error",
				code: error instanceof GoofTokenError ? error.code : "OIDC_FAILED",
				message: messageOf(error),
				retryable: false
			};
		}
		const grant = {
			issuer: this.config.issuerUrl,
			clientId: this.config.clientId,
			accessToken: tokens.accessToken,
			refreshToken: tokens.refreshToken ?? "",
			expiresAt: this.now() + tokens.expiresIn * 1e3
		};
		const next = {
			...state,
			grant
		};
		delete next.pendingLogin;
		delete next.credential;
		delete next.selection;
		let account = state.account;
		try {
			const info = await fetchUserInfo(grant, {
				fetch: this.fetchImpl,
				timeoutMs: this.config.requestTimeoutMs
			});
			account = mergeAccount(account, {
				sub: info.sub,
				email: info.email,
				name: info.name ?? info.preferredUsername,
				picture: info.picture
			});
			next.account = account;
		} catch (error) {
			this.log.debug(`读取 GoofToken 账号信息失败：${messageOf(error)}`);
		}
		await this.store.write(next);
		this.log.info("GoofToken OIDC 登录成功");
		return {
			status: "authorized",
			grant,
			account
		};
	}
	/** Wait for device authorization; useful for CLI and interactive commands. */
	async waitForLogin(options = {}) {
		const state = await this.store.read();
		if (state.pendingLogin && state.pendingLogin.expiresAt > this.now()) await options.onChallenge?.(challengeOf(state));
		else if (!state.grant) {
			const challenge = await this.beginLogin();
			await options.onChallenge?.(challenge);
		} else return state.grant;
		const deadline = Math.min((await this.store.read()).pendingLogin?.expiresAt ?? Infinity, this.now() + (options.timeoutMs ?? 6e5));
		let failures = 0;
		while (this.now() < deadline) {
			const poll = await this.pollLogin();
			if (poll.status === "authorized") return poll.grant;
			if (poll.status === "pending") {
				failures = 0;
				const interval = Math.max(poll.challenge.intervalMs, 1e3);
				await this.sleep(Math.min(interval, Math.max(deadline - this.now(), 0)));
				continue;
			}
			if (poll.status === "error" && poll.retryable) {
				failures += 1;
				if (failures >= MAX_TRANSIENT_LOGIN_FAILURES) throw new GoofTokenError("OIDC_NETWORK", poll.message);
				await this.sleep(Math.min(1e3 * failures, 1e4));
				continue;
			}
			throw new GoofTokenError(poll.status === "expired" ? "LOGIN_EXPIRED" : poll.status === "denied" ? "LOGIN_DENIED" : "LOGIN_CANCELLED", poll.message);
		}
		throw new GoofTokenError("LOGIN_EXPIRED", "登录超时：短码已过期或网络中断，请重新登录。");
	}
	/** Device-code request can be retried safely: no code has been issued yet. */
	async startDeviceWithRetry() {
		let lastError;
		for (let attempt = 0; attempt < 3; attempt += 1) try {
			return await this.oidc.start();
		} catch (error) {
			lastError = error;
			if (!isTransient(error) || attempt >= 2) break;
			await this.sleep(attempt === 0 ? 300 : 1e3);
		}
		if (lastError instanceof GoofTokenError) throw lastError;
		throw new GoofTokenError("OIDC_FAILED", `申请设备授权失败：${messageOf(lastError)}`, { cause: lastError });
	}
	async cancelLogin() {
		const state = await this.store.read();
		if (!state.pendingLogin) return;
		const next = { ...state };
		delete next.pendingLogin;
		await this.store.write(next);
	}
	/** Resolve a usable grant, refreshing it shortly before expiry. */
	async ensureGrant() {
		const state = await this.store.read();
		const grant = state.grant;
		if (!grant) throw new GoofTokenError("LOGIN_REQUIRED", "需要先登录 GoofToken。");
		if (grant.expiresAt - this.now() > LOGIN_REFRESH_MARGIN_MS) return grant;
		if (!grant.refreshToken) throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken 登录已过期，请重新登录。");
		let refreshed;
		try {
			refreshed = await this.oidc.refresh(grant);
		} catch (error) {
			throw new GoofTokenError(isTransient(error) ? "OIDC_NETWORK" : "OIDC_FAILED", `刷新 GoofToken 登录失败：${messageOf(error)}`, { cause: error });
		}
		if (!refreshed) {
			const next = { ...state };
			delete next.grant;
			await this.store.write(next);
			throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken 登录已失效，请重新登录。");
		}
		const next = {
			issuer: refreshed.issuer,
			clientId: refreshed.clientId,
			accessToken: refreshed.accessToken,
			refreshToken: refreshed.refreshToken,
			expiresAt: refreshed.expiresAt
		};
		await this.store.write({
			...state,
			grant: next
		});
		this.log.debug("GoofToken access token 已刷新");
		return next;
	}
	/** Force a refresh even when the access token has not reached the expiry margin. */
	async refreshGrantNow() {
		const state = await this.store.read();
		const grant = state.grant;
		if (!grant?.refreshToken) throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken 登录已失效，请重新登录。");
		const refreshed = await this.oidc.refresh(grant);
		if (!refreshed) {
			const next = { ...state };
			delete next.grant;
			await this.store.write(next);
			throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken 登录已失效，请重新登录。");
		}
		const next = {
			issuer: refreshed.issuer,
			clientId: refreshed.clientId,
			accessToken: refreshed.accessToken,
			refreshToken: refreshed.refreshToken,
			expiresAt: refreshed.expiresAt
		};
		await this.store.write({
			...state,
			grant: next
		});
		return next;
	}
	/** Manual key path used when the server does not expose provisioning. */
	async setManualCredential(apiKey, gatewayBaseUrl) {
		const key = apiKey.trim();
		if (!key) throw new GoofTokenError("SETUP_INVALID", "API Key 不能为空。");
		if (!/^[\x21-\x7E]+$/.test(key)) throw new GoofTokenError("SETUP_INVALID", "API Key 只能包含可打印 ASCII 字符。");
		const gateway = (gatewayBaseUrl?.trim() || this.config.gatewayUrl).replace(/\/+$/, "");
		if ((await fetchGatewayModels(gateway, key, {
			fetch: this.fetchImpl,
			timeoutMs: this.config.requestTimeoutMs
		})).length === 0) throw new GoofTokenError("MODELS_FAILED", "GoofToken 模型目录为空，无法验证 Key。");
		const state = await this.store.read();
		const configuredAt = this.now();
		const credential = {
			source: "manual",
			value: key,
			gatewayBaseUrl: gateway,
			configuredAt
		};
		await this.store.write({
			...state,
			credential,
			account: mergeAccount(state.account, {
				keySource: "manual",
				gatewayBaseUrl: gateway,
				configuredAt
			})
		});
		this.invalidateCaches();
		return {
			key,
			gatewayBaseUrl: gateway,
			source: "manual",
			account: (await this.store.read()).account
		};
	}
	/**
	* Ensure a provisioned (or manual) key exists and return it.
	* Auto provisioning is idempotent on the server and reuses the user's key.
	*/
	async ensureCredentials() {
		const state = await this.store.read();
		if (state.credential?.value) return {
			key: state.credential.value,
			gatewayBaseUrl: state.credential.gatewayBaseUrl,
			source: state.credential.source,
			account: state.account
		};
		const grant = await this.ensureGrant();
		let provisioned;
		try {
			provisioned = await provisionAccount(grant, {
				fetch: this.fetchImpl,
				timeoutMs: this.config.requestTimeoutMs,
				sleep: this.sleep
			});
		} catch (error) {
			if (error instanceof GoofTokenError && error.code === "PROVISION_UNAUTHORIZED" && grant.refreshToken) provisioned = await provisionAccount(await this.refreshGrantNow(), {
				fetch: this.fetchImpl,
				timeoutMs: this.config.requestTimeoutMs,
				sleep: this.sleep
			});
			else throw error;
		}
		const configuredAt = this.now();
		const credential = {
			source: "auto",
			value: provisioned.apiKey.value,
			keyId: provisioned.apiKey.id,
			keyName: provisioned.apiKey.name,
			gatewayBaseUrl: provisioned.gatewayBaseUrl,
			configuredAt
		};
		const account = mergeAccount(state.account, {
			userId: provisioned.account.userId || void 0,
			email: provisioned.account.email || void 0,
			name: provisioned.account.name || void 0,
			tierCode: provisioned.account.tierCode || void 0,
			tierName: provisioned.account.tierName || void 0,
			keyId: provisioned.apiKey.id || void 0,
			keyName: provisioned.apiKey.name,
			keySource: "auto",
			gatewayBaseUrl: provisioned.gatewayBaseUrl,
			configuredAt
		});
		const current = await this.store.read();
		await this.store.write({
			...current,
			credential,
			account
		});
		this.invalidateCaches();
		this.log.info(`已获取 GoofToken AI API Key：${provisioned.apiKey.name}（${provisioned.apiKey.reused ? "复用" : "新建"}）`);
		return {
			key: credential.value,
			gatewayBaseUrl: credential.gatewayBaseUrl,
			source: "auto",
			account
		};
	}
	async refreshAccount() {
		const info = await fetchUserInfo(await this.ensureGrant(), {
			fetch: this.fetchImpl,
			timeoutMs: this.config.requestTimeoutMs
		});
		const state = await this.store.read();
		const account = mergeAccount(state.account, {
			sub: info.sub,
			email: info.email,
			name: info.name ?? info.preferredUsername,
			picture: info.picture
		});
		await this.store.write({
			...state,
			account
		});
		return account;
	}
	async models(options = {}) {
		if (!options.force && this.modelsCache && this.now() - this.modelsCache.at < 3e5) return this.modelsCache.models;
		const credentials = await this.ensureCredentials();
		let models;
		try {
			models = await fetchGatewayModels(credentials.gatewayBaseUrl, credentials.key, {
				fetch: this.fetchImpl,
				timeoutMs: this.config.requestTimeoutMs
			});
		} catch (error) {
			throw new GoofTokenError("MODELS_FAILED", messageOf(error), { cause: error });
		}
		if (models.length === 0) throw new GoofTokenError("MODELS_FAILED", "GoofToken 模型目录为空。");
		this.modelsCache = {
			models,
			at: this.now()
		};
		return models;
	}
	async usage(options = {}) {
		if (!options.force && this.usageCache && this.now() - this.usageCache.at < 3e4) return this.usageCache.usage;
		const credentials = await this.ensureCredentials();
		let usage;
		try {
			usage = await fetchGatewayUsage(credentials.gatewayBaseUrl, credentials.key, {
				fetch: this.fetchImpl,
				timeoutMs: this.config.requestTimeoutMs
			});
		} catch (error) {
			throw new GoofTokenError("USAGE_FAILED", messageOf(error), { cause: error });
		}
		this.usageCache = {
			usage,
			at: this.now()
		};
		return usage;
	}
	/** Catalog + a valid model selection, provisioning credentials when needed. */
	async setupSnapshot(ids, preferred = "") {
		const credentials = await this.ensureCredentials();
		const catalog = await this.models();
		let selection;
		if (ids && ids.length > 0) {
			const found = selectionFromIds(catalog, ids, preferred);
			if (!found) throw new GoofTokenError("SETUP_INVALID", "模型目录已变化，请重新选择。");
			selection = found;
		} else {
			const state = await this.store.read();
			if (state.selection && selectionFromIds(catalog, state.selection.ids, preferred)) selection = {
				ids: state.selection.ids,
				defaultModel: state.selection.defaultModel,
				fallback: state.selection.fallback
			};
			else selection = {
				...defaultModelSelection(catalog, preferred),
				fallback: true
			};
		}
		await this.saveSelection(selection.ids, selection.defaultModel, selection.fallback);
		return {
			credentials,
			catalog,
			selection
		};
	}
	async saveSelection(ids, defaultModel, fallback = false) {
		const catalog = await this.models();
		const available = new Set(catalog.map((model) => model.id));
		const cleaned = [...new Set(ids.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))];
		if (cleaned.length === 0) throw new GoofTokenError("SETUP_INVALID", "至少选择一个模型。");
		const unknown = cleaned.filter((id) => !available.has(id));
		if (unknown.length > 0) throw new GoofTokenError("SETUP_INVALID", `模型目录中没有这些调用 ID：${unknown.join("、")}`);
		const selected = catalog.filter((model) => cleaned.includes(model.id));
		const chosenDefault = defaultModel?.trim();
		const next = {
			ids: selected.map((model) => model.id),
			defaultModel: chosenDefault && cleaned.includes(chosenDefault) ? chosenDefault : selected[0].id,
			fallback
		};
		const state = await this.store.read();
		await this.store.write({
			...state,
			selection: next
		});
		return next;
	}
	async search(query, limit) {
		const credentials = await this.ensureCredentials();
		return searchWeb(credentials.gatewayBaseUrl, credentials.key, query, {
			limit,
			fetch: this.fetchImpl,
			timeoutMs: Math.max(this.config.requestTimeoutMs, 3e4)
		});
	}
	async logout() {
		const state = await this.store.read();
		if (state.grant) try {
			await this.oidc.revoke(state.grant);
		} catch (error) {
			this.log.debug(`吊销 GoofToken 登录失败：${messageOf(error)}`);
		}
		await this.store.clear();
		this.invalidateCaches();
	}
	/** Drop process-local caches after login, logout or credential changes. */
	invalidateCaches() {
		this.modelsCache = null;
		this.usageCache = null;
	}
};
// ../gooftoken-harness-core/src/format.ts
/** Human-readable text used by CLIs, status lines and simple panels. */
function cny(value) {
	if (value === void 0 || !Number.isFinite(value)) return "—";
	return `¥${value.toFixed(2)}`;
}
function usedPercent(used, limit) {
	if (!Number.isFinite(limit) || limit <= 0) return 0;
	return Math.min(100, Math.max(0, Math.round(used / limit * 100)));
}
function countdown(seconds) {
	const days = Math.floor(seconds / 86400);
	const hours = Math.floor(seconds % 86400 / 3600);
	const minutes = Math.floor(seconds % 3600 / 60);
	if (days > 0) return `${days} 天 ${hours} 小时`;
	if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
	if (minutes > 0) return `${minutes} 分钟`;
	return "不到 1 分钟";
}
function resetIn(end, now = Date.now()) {
	if (!end) return "";
	const endMs = Date.parse(end);
	if (!Number.isFinite(endMs)) return "";
	const seconds = Math.floor((endMs - now) / 1e3);
	return seconds > 0 ? `${countdown(seconds)}后重置` : "";
}
function expiryText(value) {
	if (!value) return "";
	const date = new Date(value);
	if (Number.isNaN(date.getTime()) || date.getUTCFullYear() <= 1) return "";
	return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function formatAccount(account) {
	if (!account) return [];
	const lines = [];
	const name = account.name || account.email || (account.userId ? `用户 ${account.userId}` : "");
	if (name) lines.push(`账号：${name}`);
	if (account.email) lines.push(`邮箱：${account.email}`);
	if (account.tierName || account.tierCode) lines.push(`档位：${account.tierName || account.tierCode}`);
	if (account.keyName) lines.push(`Key：${account.keyName}（${account.keySource === "manual" ? "手动" : "自动签发"}）`);
	return lines;
}
function formatUsage(usage, now = Date.now()) {
	const lines = [];
	const tier = usage.tier;
	const title = tier?.tierName || tier?.tierCode || usage.planName || usage.mode;
	lines.push(`GoofToken 额度${title ? ` · ${title}` : ""}`);
	if (!usage.valid) lines.push("状态：Key 当前不可用");
	if (tier) {
		if (tier.weeklyEnabled) {
			const percent = usedPercent(tier.weeklyUsedCny, tier.quotaWeeklyCny);
			lines.push(`每周窗口：已用 ${percent}%（${cny(tier.weeklyUsedCny)} / ${cny(tier.quotaWeeklyCny)}）${resetIn(tier.weeklyWindowEnd, now) ? ` · ${resetIn(tier.weeklyWindowEnd, now)}` : ""}`);
		}
		if (tier.monthlyEnabled) {
			const percent = usedPercent(tier.monthlyUsedCny, tier.quotaMonthlyCny);
			lines.push(`每月窗口：已用 ${percent}%（${cny(tier.monthlyUsedCny)} / ${cny(tier.quotaMonthlyCny)}）${resetIn(tier.quotaWindowEnd, now) ? ` · ${resetIn(tier.quotaWindowEnd, now)}` : ""}`);
		}
		if (tier.fiveHourEnabled) lines.push(`5 小时剩余：${cny(tier.quota5hCny)}（滑动窗口）`);
		if (tier.expiresAt) lines.push(`档位到期：${expiryText(tier.expiresAt)}`);
	}
	if (usage.availableBalance !== void 0 || usage.balance !== void 0 || usage.rewardBalance !== void 0) lines.push(`按量余额：${cny(usage.availableBalance ?? (usage.balance ?? 0) + (usage.rewardBalance ?? 0))}（钱包 ${cny(usage.balance)} · 返利 ${cny(usage.rewardBalance)}）`);
	if (usage.keyQuota) lines.push(`Key 额度：${cny(usage.keyQuota.used)} / ${cny(usage.keyQuota.limit)}`);
	if (usage.todayCostCny !== void 0 || usage.totalCostCny !== void 0) lines.push(`今日消费：${cny(usage.todayCostCny)} · 累计：${cny(usage.totalCostCny)}`);
	return lines;
}
function formatLoginChallenge(challenge) {
	return [
		"需要登录 GoofToken。",
		`打开授权页：${challenge.authorizationUrl}`,
		`确认代码：${challenge.userCode}`,
		"在浏览器中确认后，本次登录会自动完成。"
	];
}
function formatStatus(status) {
	const lines = [];
	lines.push(status.loggedIn ? "GoofToken：已登录" : "GoofToken：未登录");
	lines.push(...formatAccount(status.account));
	if (status.credential) {
		lines.push(`网关：${status.credential.gatewayBaseUrl}`);
		if (!status.account?.keyName) lines.push(`Key：${status.credential.keyName || "已保存"}（${status.credential.source === "manual" ? "手动" : "自动签发"}）`);
	}
	if (status.selection) lines.push(`已选模型：${status.selection.ids.length} 个，默认 ${status.selection.defaultModel}`);
	if (status.loginPending) lines.push(`登录待确认，过期时间：${new Date(status.loginExpiresAt).toLocaleString()}`);
	if (status.statePath) lines.push(`状态文件：${status.statePath}`);
	return lines;
}
function formatModelCatalog(models, selection) {
	const selected = new Set(selection?.ids ?? []);
	const lines = [];
	for (const group of groupModels(models)) {
		lines.push(modelOptionLabel(group));
		for (const grade of group.grades) {
			const id = group.ids.get(grade);
			if (!id) continue;
			const suffix = group.suffixes.get(grade) ?? "";
			const label = suffix ? `档位 ${grade}（${suffix}）` : grade === 0 ? "默认" : `档位 ${grade}`;
			lines.push(`  ${selected.has(id) ? "✓" : " "} ${label.padEnd(16)} ${id}`);
		}
	}
	return lines;
}
function formatSearchResults(response) {
	if (response.results.length === 0) return `未找到「${response.query}」的网页结果。`;
	const lines = [`GoofToken 搜索：${response.query}`];
	response.results.forEach((result, index) => {
		lines.push(`${index + 1}. ${result.title}`);
		lines.push(`   ${result.url}`);
		if (result.snippet) lines.push(`   ${result.snippet}`);
		if (result.pageAge) lines.push(`   ${result.pageAge}`);
	});
	lines.push(`（模型：${GOOFTOKEN_SEARCH_MODEL}）`);
	return lines.join("\n");
}
// src/adapter.ts
/** OpenCode 2 配置形状的纯映射；不依赖 OpenCode 运行时，便于单测。 */
function formatOpenCodeStatus(status) {
	const lines = formatStatus(status);
	if (status.credential && !status.loggedIn) lines[0] = "GoofToken：已通过 API Key 连接";
	return lines;
}
function trimGateway(gatewayBaseUrl) {
	return gatewayBaseUrl.trim().replace(/\/+$/, "");
}
function providerBaseUrl(gatewayBaseUrl) {
	return `${trimGateway(gatewayBaseUrl)}/v1`;
}
function buildProviderSeed(gatewayBaseUrl) {
	return {
		id: PROVIDER_ID,
		name: "GoofToken",
		activation: "auto",
		package: OPENAI_COMPATIBLE_PACKAGE,
		settings: { baseURL: providerBaseUrl(gatewayBaseUrl) },
		integrationID: INTEGRATION_ID,
		env: [API_KEY_ENV]
	};
}
function toModelOverlay(model) {
	const input = modelInput(model);
	return {
		id: model.id,
		modelID: model.id,
		providerID: PROVIDER_ID,
		name: modelName(model),
		capabilities: {
			tools: true,
			input: input?.includes("image") ? ["text", "image"] : ["text"],
			output: ["text"]
		},
		limit: {
			context: modelContextWindow(model),
			output: modelMaxOutputTokens(model)
		}
	};
}
/** 返回 OpenCode 默认模型 ID；没有可用的核心选择时为 undefined。 */
function resolveDefaultModel(catalog, selection) {
	if (!selection) return void 0;
	const available = new Set(catalog.map((model) => model.id));
	if (selection.defaultModel && available.has(selection.defaultModel)) return selection.defaultModel;
	return selection.ids.find((id) => available.has(id));
}
/** 首次登录后推荐档位；目录为空时返回 undefined。 */
function recommendedSelection(catalog) {
	const selection = defaultModelSelection(catalog);
	if (selection.ids.length === 0 || !selection.defaultModel) return void 0;
	return selection;
}
function mergeSelectedModel(current, modelID) {
	const ids = new Set(current?.ids ?? []);
	ids.add(modelID);
	return [...ids];
}
function selectionMatchesCatalog(catalog, selection) {
	if (!selection) return false;
	return selectionFromIds(catalog, selection.ids) !== null;
}
function buildSearchResults(response) {
	return response.results.map((result) => ({
		url: result.url,
		title: result.title,
		content: result.snippet,
		time: {}
	}));
}
function buildLoginInstructions(challenge) {
	return formatLoginChallenge(challenge).join("\n");
}
function buildDeviceAuthorization(challenge, callback) {
	return {
		url: challenge.authorizationUrl,
		instructions: buildLoginInstructions(challenge),
		expiresAt: challenge.expiresAt,
		mode: "auto",
		callback
	};
}
function toOAuthCredential(grant, credentials) {
	return {
		type: "oauth",
		methodID: OAUTH_METHOD_ID,
		refresh: grant.refreshToken || "gooftoken",
		access: credentials.key,
		expires: 0,
		metadata: {
			gatewayBaseUrl: credentials.gatewayBaseUrl,
			keySource: credentials.source,
			keyName: credentials.account?.keyName ?? "",
			email: credentials.account?.email ?? "",
			tierName: credentials.account?.tierName ?? ""
		}
	};
}
// src/auth.ts
async function beginDeviceAuthorization(service) {
	const challenge = await service.beginLogin();
	return buildDeviceAuthorization(challenge, () => completeDeviceAuthorization(service, challenge));
}
async function completeDeviceAuthorization(service, challenge) {
	const timeoutMs = Math.max(challenge.expiresAt - Date.now(), 0);
	const grant = await service.waitForLogin({ timeoutMs });
	const credentials = await service.ensureCredentials();
	await ensureRecommendedSelection(service);
	return toOAuthCredential(grant, credentials);
}
async function ensureRecommendedSelection(service) {
	const state = await service.getState();
	let catalog;
	try {
		catalog = await service.models({ force: true });
	} catch {
		return;
	}
	if (catalog.length === 0) return;
	if (selectionMatchesCatalog(catalog, state.selection)) return;
	const recommended = recommendedSelection(catalog);
	if (!recommended) return;
	await service.saveSelection(recommended.ids, recommended.defaultModel, true);
}
// src/service.ts
function readString(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function readPluginOptions(raw) {
	const input = typeof raw === "object" && raw !== null ? raw : {};
	return {
		statePath: readString(input.statePath),
		issuerUrl: readString(input.issuerUrl) ?? readString(input.issuer),
		gatewayUrl: readString(input.gatewayUrl) ?? readString(input.gateway),
		clientId: readString(input.clientId),
		search: input.search !== false,
		autoDefaultModel: input.autoDefaultModel !== false
	};
}
function createService(options, fetchImpl) {
	return new GoofTokenService({
		harness: HARNESS_ID,
		statePath: options.statePath,
		config: {
			issuerUrl: options.issuerUrl,
			gatewayUrl: options.gatewayUrl,
			clientId: options.clientId
		},
		fetch: fetchImpl
	});
}
// src/index.ts
/** OpenCode 2 服务端插件：GoofToken 集成登录、模型目录、额度、搜索与 RPC。 */
function loadCatalogForState(service, state) {
	if (!state.credential) return Promise.resolve([]);
	return service.models().catch(() => []);
}
function providerModels(source, providerID) {
	return source.catalog.map((model) => {
		const overlay = toModelOverlay(model);
		const base = Model.Info.default(providerID, Model.ID.make(model.id));
		return {
			...base,
			name: overlay.name,
			capabilities: {
				...base.capabilities,
				...overlay.capabilities
			},
			limit: {
				context: overlay.limit.context,
				output: overlay.limit.output
			}
		};
	});
}
async function connectIntegrationIfNeeded(ctx, key, label) {
	const active = await ctx.integration.connection.active(INTEGRATION_ID).catch(() => void 0);
	if (active) {
		const resolved = await ctx.integration.connection.resolve(active).catch(() => void 0);
		if ((resolved?.type === "key" ? resolved.key : resolved?.type === "oauth" ? resolved.access : void 0) === key) return;
	}
	await ctx.integration.connect.key({
		integrationID: Integration.ID.make(INTEGRATION_ID),
		key,
		label
	});
}
async function syncActiveCredential(ctx, service) {
	const active = await ctx.integration.connection.active(INTEGRATION_ID).catch(() => void 0);
	if (!active) return;
	const resolved = await ctx.integration.connection.resolve(active).catch(() => void 0);
	if (!resolved) return;
	const key = resolved.type === "key" ? resolved.key : resolved.type === "oauth" ? resolved.access : void 0;
	if (!key) return;
	const state = await service.getState();
	if (state.credential?.value === key) return;
	await service.setManualCredential(key, state.credential?.gatewayBaseUrl ?? service.config.gatewayUrl).catch(() => void 0);
}
function providerInfo(providerID, gatewayBaseUrl) {
	const seed = buildProviderSeed(gatewayBaseUrl);
	return {
		...Provider.Info.empty(providerID),
		name: seed.name,
		activation: seed.activation,
		package: seed.package,
		settings: seed.settings,
		integrationID: Integration.ID.make(seed.integrationID)
	};
}
function selectionText(selection) {
	return selection ? `${selection.ids.length} 个，默认 ${selection.defaultModel}` : "未选择";
}
function errorText(prefix, error) {
	return `${prefix}：${messageOf(error)}`;
}
var emptyChallenge = {
	authorizationUrl: "",
	userCode: "",
	expiresAt: 0,
	intervalMs: 0
};
async function registerRpc(ctx, service, source, reload) {
	await ctx.rpc.register(GoofTokenRpc, {
		status: async () => {
			const status = await service.status();
			const lines = formatOpenCodeStatus(status);
			if (!status.loggedIn && !status.credential) lines.push("在 OpenCode 中连接 gooftoken 集成即可登录；也可以运行 GoofToken CLI 后重启。");
			return {
				text: lines.join("\n"),
				loggedIn: status.loggedIn,
				connected: Boolean(status.credential),
				loginPending: status.loginPending,
				credentialSource: status.credential?.source ?? ""
			};
		},
		usage: async (raw) => {
			const input = raw ?? {};
			try {
				return { text: formatUsage(await service.usage({ force: input.force === true })).join("\n") };
			} catch (error) {
				return { text: errorText("读取 GoofToken 额度失败", error) };
			}
		},
		models: async (raw) => {
			if ((raw ?? {}).refresh === true) await reload(true);
			const state = await service.getState();
			const catalog = source.catalog;
			const defaultModel = resolveDefaultModel(catalog, state.selection) ?? state.selection?.defaultModel ?? "";
			return {
				text: catalog.length > 0 ? formatModelCatalog(catalog, state.selection).join("\n") : "GoofToken 模型目录为空：请先在 OpenCode 中登录 GoofToken。",
				ids: catalog.map((model) => model.id),
				defaultModel,
				items: catalog.map((model) => ({
					id: model.id,
					label: `${modelName(model)} (${model.id})`
				}))
			};
		},
		selectModel: async (raw) => {
			const modelID = String(raw?.model ?? "").trim();
			try {
				if (!modelID) throw new Error("模型 ID 不能为空。");
				const state = await service.getState();
				const selection = await service.saveSelection(mergeSelectedModel(state.selection, modelID), modelID);
				source.selection = selection;
				await reload(false);
				return {
					text: `已将 GoofToken 默认模型切换为 ${selection.defaultModel}。`,
					model: selection.defaultModel
				};
			} catch (error) {
				return {
					text: errorText("切换 GoofToken 模型失败", error),
					model: modelID
				};
			}
		},
		search: async (raw) => {
			const input = raw ?? {};
			const query = String(input.query ?? "").trim();
			try {
				if (!query) throw new Error("搜索关键词不能为空。");
				const limit = typeof input.limit === "number" && Number.isFinite(input.limit) ? input.limit : 5;
				return { text: formatSearchResults(await service.search(query, limit)) };
			} catch (error) {
				return { text: errorText("GoofToken 网页搜索失败", error) };
			}
		},
		loginStart: async () => {
			try {
				const challenge = await service.beginLogin();
				return {
					text: formatLoginChallenge(challenge).join("\n"),
					authorizationUrl: challenge.authorizationUrl,
					userCode: challenge.userCode,
					expiresAt: challenge.expiresAt,
					intervalMs: challenge.intervalMs
				};
			} catch (error) {
				return {
					text: errorText("开始 GoofToken 登录失败", error),
					...emptyChallenge
				};
			}
		},
		loginPoll: async () => {
			try {
				const poll = await service.pollLogin();
				if (poll.status === "pending") return {
					status: poll.status,
					message: "等待在浏览器中确认 GoofToken 登录。",
					loggedIn: false,
					retryable: false,
					authorizationUrl: poll.challenge.authorizationUrl,
					userCode: poll.challenge.userCode,
					expiresAt: poll.challenge.expiresAt,
					intervalMs: poll.challenge.intervalMs
				};
				if (poll.status === "authorized") {
					let warning = "";
					try {
						const credentials = await service.ensureCredentials();
						try {
							await connectIntegrationIfNeeded(ctx, credentials.key, credentials.account?.email ? `GoofToken（${credentials.account.email}）` : "GoofToken");
						} catch {
							warning = "已登录 GoofToken，但连接 OpenCode 集成失败，请在 OpenCode 集成中重新连接。";
						}
						try {
							await reload(true);
						} catch {
							warning = warning || "已登录 GoofToken，但刷新模型与额度失败，请稍后重试。";
						}
					} catch {
						warning = "已登录 GoofToken，但获取 AI Key 失败，请在 OpenCode 集成中重新连接或稍后重试。";
					}
					return {
						status: poll.status,
						message: warning || "GoofToken 登录成功。",
						loggedIn: true,
						retryable: false,
						...emptyChallenge
					};
				}
				return {
					status: poll.status,
					message: poll.message,
					loggedIn: false,
					retryable: Boolean(poll.retryable),
					...emptyChallenge
				};
			} catch (error) {
				return {
					status: "error",
					message: errorText("GoofToken 登录轮询失败", error),
					loggedIn: false,
					retryable: false,
					...emptyChallenge
				};
			}
		},
		loginCancel: async () => {
			try {
				await service.cancelLogin();
				return { text: "已取消 GoofToken 登录。" };
			} catch (error) {
				return { text: errorText("取消 GoofToken 登录失败", error) };
			}
		}
	});
}
async function registerTools(ctx, service, source, reload) {
	await ctx.tool.transform((editor) => {
		editor.namespace({
			name: "gooftoken",
			description: "GoofToken 账号、额度、模型目录与网页搜索工具"
		});
		editor.add({
			name: "status",
			description: "查看 GoofToken 登录状态、账号信息、网关和当前模型选择（不会显示 API Key）",
			input: {
				type: "object",
				properties: {},
				additionalProperties: false
			},
			options: { namespace: "gooftoken" },
			execute: async () => {
				try {
					const status = await service.status();
					const lines = formatOpenCodeStatus(status);
					if (!status.loggedIn && !status.credential) lines.push("需要登录：在 OpenCode 中连接 gooftoken 集成（设备授权或 API Key）。");
					return {
						content: lines.join("\n"),
						metadata: { loggedIn: status.loggedIn }
					};
				} catch (error) {
					return { content: errorText("读取 GoofToken 状态失败", error) };
				}
			}
		});
		editor.add({
			name: "usage",
			description: "查看 GoofToken 账号当前额度、周期用量与余额",
			input: {
				type: "object",
				properties: { force: {
					type: "boolean",
					description: "跳过 30 秒缓存，强制刷新"
				} },
				additionalProperties: false
			},
			options: { namespace: "gooftoken" },
			execute: async (raw) => {
				const input = raw ?? {};
				try {
					const usage = await service.usage({ force: input.force === true });
					return {
						content: formatUsage(usage).join("\n"),
						metadata: {
							mode: usage.mode,
							valid: usage.valid
						}
					};
				} catch (error) {
					return { content: errorText("读取 GoofToken 额度失败", error) };
				}
			}
		});
		editor.add({
			name: "models",
			description: "列出 GoofToken 模型目录与已选模型；可强制刷新目录",
			input: {
				type: "object",
				properties: { refresh: {
					type: "boolean",
					description: "强制从网关刷新模型目录"
				} },
				additionalProperties: false
			},
			options: { namespace: "gooftoken" },
			execute: async (raw) => {
				const input = raw ?? {};
				try {
					if (input.refresh === true) await reload(true);
					const state = await service.getState();
					return {
						content: source.catalog.length > 0 ? formatModelCatalog(source.catalog, state.selection).join("\n") : "GoofToken 模型目录为空：请先登录 GoofToken。",
						metadata: {
							models: source.catalog.map((model) => model.id),
							selection: selectionText(state.selection)
						}
					};
				} catch (error) {
					return { content: errorText("读取 GoofToken 模型目录失败", error) };
				}
			}
		});
		editor.add({
			name: "select_model",
			description: "切换 GoofToken 默认模型为指定调用 ID（例如 deepseek-v4.1-pro-standard）",
			input: {
				type: "object",
				properties: { model: {
					type: "string",
					description: "GoofToken 模型目录中的调用 ID"
				} },
				required: ["model"],
				additionalProperties: false
			},
			options: { namespace: "gooftoken" },
			execute: async (raw) => {
				const modelID = String(raw?.model ?? "").trim();
				try {
					if (!modelID) throw new Error("模型 ID 不能为空。");
					const state = await service.getState();
					const selection = await service.saveSelection(mergeSelectedModel(state.selection, modelID), modelID);
					source.selection = selection;
					await reload(false);
					return {
						content: `已将 GoofToken 默认模型切换为 ${selection.defaultModel}。`,
						metadata: { model: selection.defaultModel }
					};
				} catch (error) {
					return { content: errorText("切换 GoofToken 模型失败", error) };
				}
			}
		});
		editor.add({
			name: "search",
			description: "使用 GoofToken 的 gt-search 网关模型进行网页搜索",
			input: {
				type: "object",
				properties: {
					query: {
						type: "string",
						description: "搜索关键词"
					},
					limit: {
						type: "number",
						description: "结果数 1-20，默认 5"
					}
				},
				required: ["query"],
				additionalProperties: false
			},
			options: { namespace: "gooftoken" },
			execute: async (raw) => {
				const input = raw ?? {};
				const query = String(input.query ?? "").trim();
				try {
					if (!query) throw new Error("搜索关键词不能为空。");
					const limit = typeof input.limit === "number" && Number.isFinite(input.limit) ? input.limit : 5;
					const response = await service.search(query, limit);
					return {
						content: formatSearchResults(response),
						metadata: {
							query,
							results: response.results.length
						}
					};
				} catch (error) {
					return { content: errorText("GoofToken 网页搜索失败", error) };
				}
			}
		});
	});
}
async function registerIntegration(ctx, service, reload) {
	await ctx.integration.transform((editor) => {
		editor.update(INTEGRATION_ID, (integration) => {
			integration.name = "GoofToken";
		});
		editor.method.update({
			integrationID: Integration.ID.make(INTEGRATION_ID),
			method: {
				id: Integration.MethodID.make(OAUTH_METHOD_ID),
				type: "oauth",
				label: "使用 GoofToken 账号登录（设备授权）"
			},
			authorize: async () => {
				const authorization = await beginDeviceAuthorization(service);
				const callback = authorization.callback().then(async (credential) => {
					await reload(true).catch(() => void 0);
					return {
						...credential,
						methodID: Integration.MethodID.make(credential.methodID)
					};
				});
				return {
					url: authorization.url,
					instructions: authorization.instructions,
					expiresAt: authorization.expiresAt,
					mode: "auto",
					callback
				};
			},
			revoke: async () => {
				await service.logout().catch(() => void 0);
			},
			label: (credential) => {
				const email = credential.metadata?.email;
				return typeof email === "string" && email ? `GoofToken（${email}）` : "GoofToken";
			}
		});
		editor.method.update({
			integrationID: Integration.ID.make(INTEGRATION_ID),
			method: {
				type: "key",
				label: "粘贴 GoofToken API Key"
			}
		});
		editor.method.update({
			integrationID: Integration.ID.make(INTEGRATION_ID),
			method: {
				type: "env",
				names: [API_KEY_ENV]
			}
		});
	});
}
async function registerModels(ctx, source, autoDefaultModel) {
	const providerID = Provider.ID.make(PROVIDER_ID);
	await ctx.provider.transform((editor) => {
		editor.add({
			info: providerInfo(providerID, source.gatewayBaseUrl),
			models: providerModels(source, providerID)
		});
	});
	await ctx.model.transform((editor) => {
		if (!autoDefaultModel) return;
		const modelID = resolveDefaultModel(source.catalog, source.selection);
		if (!modelID) return;
		if (!editor.get("gooftoken", modelID)) return;
		editor.default.set(PROVIDER_ID, modelID);
	});
}
async function registerWebSearch(ctx, service, enabled) {
	if (!enabled) return;
	await ctx.websearch.transform((editor) => {
		editor.add({
			id: SEARCH_PROVIDER_ID,
			name: "GoofToken 搜索",
			execute: async ({ query }, { signal }) => {
				if (signal.aborted) throw new Error("搜索已取消。");
				const response = await service.search(query, 5);
				if (signal.aborted) throw new Error("搜索已取消。");
				return buildSearchResults(response);
			}
		});
		if (editor.default.get() === void 0) editor.default.set(SEARCH_PROVIDER_ID);
	});
}
var src_default = Plugin.define({
	id: SERVER_PLUGIN_ID,
	async setup(ctx) {
		const options = readPluginOptions(ctx.options);
		const service = createService(options);
		const state = await service.getState();
		const catalog = await loadCatalogForState(service, state);
		const source = {
			gatewayBaseUrl: state.credential?.gatewayBaseUrl ?? service.config.gatewayUrl,
			catalog,
			selection: state.selection
		};
		const reload = async (force) => {
			await syncActiveCredential(ctx, service);
			const nextState = await service.getState();
			const nextCatalog = nextState.credential ? await service.models({ force }).catch(() => source.catalog) : [];
			source.gatewayBaseUrl = nextState.credential?.gatewayBaseUrl ?? service.config.gatewayUrl;
			source.catalog = nextCatalog;
			source.selection = nextState.selection;
			if (options.autoDefaultModel && nextCatalog.length > 0 && !selectionMatchesCatalog(nextCatalog, nextState.selection)) {
				const recommended = recommendedSelection(nextCatalog);
				if (recommended) source.selection = await service.saveSelection(recommended.ids, recommended.defaultModel, true).catch(() => source.selection);
			}
			await ctx.provider.reload();
			await ctx.model.reload();
		};
		await registerIntegration(ctx, service, reload);
		await registerModels(ctx, source, options.autoDefaultModel);
		await registerTools(ctx, service, source, reload);
		await registerWebSearch(ctx, service, options.search);
		await registerRpc(ctx, service, source, reload);
		if (state.credential) await connectIntegrationIfNeeded(ctx, state.credential.value, "GoofToken（本机状态）").catch(() => void 0);
		await reload(false).catch(() => void 0);
		const controller = new AbortController();
		(async () => {
			try {
				const stream = ctx.event.subscribe({
					types: [
						"credential.updated",
						"credential.switched",
						"integration.updated"
					],
					signal: controller.signal
				});
				for await (const event of stream) {
					if (!event) continue;
					await reload(false).catch(() => void 0);
				}
			} catch {}
		})();
		return () => {
			controller.abort();
		};
	}
});
export { src_default as default };
