import { chmod, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import "node:child_process";
import "node:readline";
// \0rolldown/runtime.js
var __esmMin = (fn, res, err) => () => {
	if (err) throw err[0];
	try {
		return fn && (res = fn(fn = 0)), res;
	} catch (e) {
		throw err = [e], e;
	}
};
// ../gooftoken-harness-core/src/constants.ts
/** Resolve a harness default client id; unknown harnesses use `<harness>-gooftoken-plugin`. */
function clientIdForHarness(harness) {
	const key = harness.trim();
	if (!key) return HARNESS_CLIENT_IDS.dsh;
	if (Object.prototype.hasOwnProperty.call(HARNESS_CLIENT_IDS, key)) return HARNESS_CLIENT_IDS[key];
	return `${key}-gooftoken-plugin`;
}
var GOOFTOKEN_ISSUER, GOOFTOKEN_GATEWAY, GOOFTOKEN_SEARCH_MODEL, HARNESS_CLIENT_IDS, DEVICE_AUTHORIZATION_PATH, TOKEN_PATH, REVOKE_PATH, USERINFO_PATH, PROVISION_PATH, DEFAULT_SCOPES;
var init_constants = __esmMin((() => {
	GOOFTOKEN_ISSUER = "https://www.gooftoken.cloud";
	GOOFTOKEN_GATEWAY = "https://code.gooftoken.cloud";
	GOOFTOKEN_SEARCH_MODEL = "gt-search";
	HARNESS_CLIENT_IDS = {
		dsh: "dsh-gooftoken-plugin",
		opencode: "opencode-gooftoken-plugin",
		hermes: "hermes-gooftoken-plugin",
		openclaw: "openclaw-gooftoken-plugin",
		"openclaw-gooftoken-plugin": "openclaw-gooftoken-plugin",
		"vscode-copilot": "vscode-copilot-gooftoken-plugin",
		cursor: "cursor-gooftoken-plugin"
	};
	DEVICE_AUTHORIZATION_PATH = "/oidc/oauth2/device_authorization";
	TOKEN_PATH = "/oidc/oauth2/token";
	REVOKE_PATH = "/oidc/oauth2/revoke";
	USERINFO_PATH = "/oidc/oauth2/userinfo";
	PROVISION_PATH = "/api/v1/dsh/account/provision";
	DEFAULT_SCOPES = [
		"openid",
		"profile",
		"email",
		"offline_access"
	];
}));
// ../gooftoken-harness-core/src/errors.ts
function messageOf(value) {
	return value instanceof Error ? value.message : String(value);
}
var GoofTokenError;
var init_errors = __esmMin((() => {
	GoofTokenError = class extends Error {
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
}));
// ../gooftoken-harness-core/src/types.ts
init_constants();
init_errors();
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
init_errors();
function isDict$6(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$6(value, field) {
	if (typeof value !== "string") throw new GoofTokenError("STATE_CORRUPT", `状态字段 ${field} 必须是字符串`);
	return value;
}
function optionalString(value, field) {
	if (value === void 0 || value === null) return void 0;
	return readString$6(value, field);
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
		issuer: readString$6(value.issuer, "grant.issuer"),
		clientId: readString$6(value.clientId, "grant.clientId"),
		accessToken: readString$6(value.accessToken, "grant.accessToken"),
		refreshToken: readString$6(value.refreshToken, "grant.refreshToken"),
		expiresAt: optionalNumber(value.expiresAt, "grant.expiresAt") ?? 0
	};
}
function parsePending(value) {
	if (value === void 0 || value === null) return void 0;
	if (!isDict$6(value)) throw new GoofTokenError("STATE_CORRUPT", "pendingLogin 必须是对象");
	return {
		deviceCode: readString$6(value.deviceCode, "pendingLogin.deviceCode"),
		userCode: readString$6(value.userCode, "pendingLogin.userCode"),
		authorizationUrl: readString$6(value.authorizationUrl, "pendingLogin.authorizationUrl"),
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
		value: readString$6(value.value, "credential.value"),
		keyId: optionalNumber(value.keyId, "credential.keyId"),
		keyName: optionalString(value.keyName, "credential.keyName"),
		gatewayBaseUrl: readString$6(value.gatewayBaseUrl, "credential.gatewayBaseUrl"),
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
init_constants();
init_errors();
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
			const code = error?.name === "TimeoutError" || error?.name === "AbortError" ? "OIDC_TIMEOUT" : "OIDC_NETWORK";
			throw new GoofTokenError(code, `OIDC 请求失败：${messageOf(error)}`, { cause: error });
		}
		let text;
		try {
			text = await response.text();
		} catch (error) {
			const code = error?.name === "TimeoutError" || error?.name === "AbortError" ? "OIDC_TIMEOUT" : "OIDC_NETWORK";
			throw new GoofTokenError(code, `OIDC 响应读取失败：${messageOf(error)}`, { cause: error });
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
function readString$5(value) {
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
function readPositiveInt$1(value, fallback) {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}
function oauthError(payload) {
	if (!isDict$5(payload)) return {};
	return {
		error: readString$5(payload.error),
		description: readString$5(payload.error_description)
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
	const accessToken = readString$5(payload.access_token);
	if (!accessToken) throw new GoofTokenError("OIDC_FAILED", "OIDC token 响应缺少 access_token");
	const tokenType = readString$5(payload.token_type) ?? "Bearer";
	if (tokenType.toLowerCase() !== "bearer") throw new GoofTokenError("OIDC_FAILED", `不支持的 OIDC token_type：${tokenType}`);
	return {
		accessToken,
		refreshToken: readString$5(payload.refresh_token),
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
			const deviceCode = readString$5(payload.device_code);
			const userCode = readString$5(payload.user_code);
			const verificationUri = readString$5(payload.verification_uri);
			if (!deviceCode || !userCode || !verificationUri) throw new GoofTokenError("OIDC_FAILED", "OIDC 设备授权缺少 device_code、user_code 或 verification_uri", { status: response.status });
			return {
				deviceCode,
				userCode,
				verificationUri,
				verificationUriComplete: readString$5(payload.verification_uri_complete) ?? verificationUri,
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
init_constants();
function isDict$4(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$4(value) {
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
		sub: readString$4(payload.sub),
		email: readString$4(payload.email),
		name: readString$4(payload.name),
		preferredUsername: readString$4(payload.preferred_username),
		picture: readString$4(payload.picture)
	};
}
// ../gooftoken-harness-core/src/provision.ts
init_constants();
init_errors();
function isDict$3(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$3(value) {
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
	return readString$3(payload.message) ?? readString$3(payload.error) ?? fallback;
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
	const value = readString$3(apiKey.value);
	const gatewayBaseUrl = readString$3(gateway.base_url);
	if (!value || !gatewayBaseUrl) throw new GoofTokenError("PROVISION_MALFORMED", "GoofToken 账号服务没有返回 AI API Key 或网关地址。");
	return {
		account: {
			userId: readNumber$2(account.user_id) ?? 0,
			email: readString$3(account.email) ?? "",
			name: readString$3(account.name) ?? "",
			tierCode: readString$3(account.tier_code) ?? "",
			tierName: readString$3(account.tier_name) ?? ""
		},
		gatewayBaseUrl: gatewayBaseUrl.replace(/\/+$/, ""),
		searchBaseUrl: (readString$3(search.base_url) ?? `${gatewayBaseUrl.replace(/\/+$/, "")}/v1`).replace(/\/+$/, ""),
		apiKey: {
			id: readNumber$2(apiKey.id) ?? 0,
			name: readString$3(apiKey.name) ?? (grant.clientId || "dsh-gooftoken-plugin"),
			value,
			reused: readBoolean$1(apiKey.reused) ?? false
		}
	};
}
// ../gooftoken-harness-core/src/models.ts
function isDict$2(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$2(value) {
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
		const id = readString$2(row.id) ?? readString$2(row.slug);
		if (!id || seen.has(id)) continue;
		seen.add(id);
		const capabilities = isDict$2(row.capabilities) ? row.capabilities : void 0;
		const modalities = isDict$2(row.modalities) ? row.modalities : void 0;
		const rawModelType = readString$2(row.model_type);
		out.push({
			id,
			modelType: MODEL_TYPES.find((modelType) => modelType === rawModelType),
			baseModel: readString$2(row.base_model) ?? readString$2(row.baseModel) ?? id,
			grade: readNumber$1(row.grade) ?? 0,
			gradeSuffix: readString$2(row.grade_suffix) ?? readString$2(row.gradeSuffix) ?? "",
			displayName: readString$2(row.display_name) ?? readString$2(row.displayName) ?? id,
			vendor: readString$2(row.owned_by) ?? readString$2(row.vendor) ?? "",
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
var MODEL_TYPES;
var init_models = __esmMin((() => {
	MODEL_TYPES = [
		"text",
		"image",
		"video",
		"decision",
		"embedding"
	];
}));
// ../gooftoken-harness-core/src/usage.ts
init_models();
function isDict$1(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString$1(value) {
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
		tierCode: readString$1(value.tier_code) ?? "",
		tierName: readString$1(value.tier_name) ?? "",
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
		quotaWindowStart: readString$1(value.quota_window_start) ?? "",
		quotaWindowEnd: readString$1(value.quota_window_end) ?? "",
		weeklyWindowStart: readString$1(value.weekly_window_start) ?? "",
		weeklyWindowEnd: readString$1(value.weekly_window_end) ?? "",
		expiresAt: readString$1(value.expires_at) ?? ""
	};
}
function parseKeyQuota(value) {
	if (!isDict$1(value)) return void 0;
	return {
		limit: readCny(value.limit),
		used: readCny(value.used),
		remaining: readCny(value.remaining),
		unit: readString$1(value.unit) ?? "CNY"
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
		mode: readString$1(payload.mode) ?? "unknown",
		valid: payload.isValid !== false,
		planName: readString$1(payload.planName) ?? "",
		unit: readString$1(payload.unit) ?? "CNY",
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
init_constants();
init_errors();
function isDict(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString(value) {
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
	if (!response.ok) {
		const message = isDict(payload) && isDict(payload.error) ? readString(payload.error.message) : void 0;
		throw new GoofTokenError("SEARCH_FAILED", message ?? `GoofToken 网页搜索失败（HTTP ${response.status}）。`, { status: response.status });
	}
	if (!isDict(payload) || !Array.isArray(payload.content)) throw new GoofTokenError("SEARCH_FAILED", "GoofToken 网页搜索返回了无法识别的结果。");
	const results = [];
	for (const block of payload.content) {
		if (!isDict(block) || block.type !== "web_search_tool_result") continue;
		const content = block.content;
		if (!Array.isArray(content)) continue;
		for (const item of content) {
			if (!isDict(item) || item.type !== "web_search_result") continue;
			const url = readString(item.url);
			const title = readString(item.title);
			if (!url || !title) continue;
			results.push({
				title,
				url,
				snippet: readString(item.snippet) ?? "",
				pageAge: readString(item.page_age)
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
init_errors();
init_constants();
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
function formatLoginChallenge(challenge) {
	return [
		"需要登录 GoofToken。",
		`打开授权页：${challenge.authorizationUrl}`,
		`确认代码：${challenge.userCode}`,
		"在浏览器中确认后，本次登录会自动完成。"
	];
}
var init_format = __esmMin((() => {}));
// ../gooftoken-harness-core/src/mcp.ts
var init_mcp = __esmMin((() => {}));
// ../gooftoken-harness-core/src/index.ts
init_constants();
init_errors();
init_models();
init_format();
init_mcp();
// src/constants.ts
var HARNESS_ID = "opencode";
var PROVIDER_ID = "gooftoken";
var API_KEY_ENV = "GOOFTOKEN_API_KEY";
// src/adapter.ts
/** OpenCode 2 配置形状的纯映射；不依赖 OpenCode 运行时，便于单测。 */
function trimGateway(gatewayBaseUrl) {
	return gatewayBaseUrl.trim().replace(/\/+$/, "");
}
function providerBaseUrl(gatewayBaseUrl) {
	return `${trimGateway(gatewayBaseUrl)}/v1`;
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
function selectionMatchesCatalog(catalog, selection) {
	if (!selection) return false;
	return selectionFromIds(catalog, selection.ids) !== null;
}
function buildLoginInstructions(challenge) {
	return formatLoginChallenge(challenge).join("\n");
}
function buildV1Models(catalog) {
	const models = {};
	for (const model of catalog) {
		const overlay = toModelOverlay(model);
		models[overlay.id] = {
			id: overlay.id,
			name: overlay.name,
			attachment: overlay.capabilities.input.includes("image"),
			tool_call: true,
			limit: {
				context: overlay.limit.context,
				output: overlay.limit.output
			},
			options: {}
		};
	}
	return models;
}
function buildV1ProviderConfig(gatewayBaseUrl, catalog) {
	return {
		name: "GoofToken",
		npm: "@ai-sdk/openai-compatible",
		options: { baseURL: providerBaseUrl(gatewayBaseUrl) },
		env: [API_KEY_ENV],
		models: buildV1Models(catalog)
	};
}
// src/service.ts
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
// src/v1.ts
function createV1Hooks(service) {
	return {
		auth: {
			provider: PROVIDER_ID,
			methods: [{
				type: "oauth",
				label: "GoofToken 设备登录",
				authorize: async () => {
					const challenge = await service.beginLogin();
					return {
						url: challenge.authorizationUrl,
						instructions: buildLoginInstructions(challenge),
						method: "auto",
						callback: async () => {
							try {
								const timeoutMs = Math.max(challenge.expiresAt - Date.now(), 0);
								await service.waitForLogin({ timeoutMs });
								const credentials = await service.ensureCredentials();
								const state = await service.getState();
								let catalog = [];
								try {
									catalog = await service.models({ force: true });
								} catch {
									catalog = [];
								}
								if (catalog.length > 0 && !selectionMatchesCatalog(catalog, state.selection)) {
									const recommended = recommendedSelection(catalog);
									if (recommended) await service.saveSelection(recommended.ids, recommended.defaultModel, true).catch(() => void 0);
								}
								return {
									type: "success",
									provider: PROVIDER_ID,
									key: credentials.key,
									metadata: {
										gatewayBaseUrl: credentials.gatewayBaseUrl,
										email: credentials.account?.email ?? ""
									}
								};
							} catch {
								return { type: "failed" };
							}
						}
					};
				}
			}, {
				type: "api",
				label: "GoofToken API Key",
				prompts: [{
					type: "text",
					key: "key",
					message: "粘贴 GoofToken API Key",
					placeholder: "gt-..."
				}],
				authorize: async (inputs) => {
					const key = inputs?.key?.trim() ?? "";
					if (!key) return { type: "failed" };
					try {
						const credentials = await service.setManualCredential(key);
						return {
							type: "success",
							provider: PROVIDER_ID,
							key: credentials.key,
							metadata: { gatewayBaseUrl: credentials.gatewayBaseUrl }
						};
					} catch {
						return { type: "failed" };
					}
				}
			}],
			loader: async (auth) => {
				const value = await auth();
				const apiKey = value.type === "oauth" ? value.access : value.key;
				return apiKey ? { apiKey } : {};
			}
		},
		async config(config) {
			const state = await service.getState();
			let catalog = [];
			if (state.credential) try {
				catalog = await service.models();
			} catch {
				catalog = [];
			}
			const gateway = state.credential?.gatewayBaseUrl ?? service.config.gatewayUrl;
			config.provider = config.provider ?? {};
			if (!config.provider["gooftoken"]) config.provider[PROVIDER_ID] = {
				...buildV1ProviderConfig(gateway, catalog),
				env: [API_KEY_ENV]
			};
			if (!config.model && catalog.length > 0) {
				const defaultModel = resolveDefaultModel(catalog, state.selection) ?? recommendedSelection(catalog)?.defaultModel;
				if (defaultModel) config.model = `${PROVIDER_ID}/${defaultModel}`;
			}
		}
	};
}
var v1Plugin = {
	id: PROVIDER_ID,
	async server() {
		return createV1Hooks(createService({
			search: true,
			autoDefaultModel: true
		}));
	}
};
export { createV1Hooks, v1Plugin as default, v1Plugin };
