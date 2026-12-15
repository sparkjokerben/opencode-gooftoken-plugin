Object.defineProperties(exports, {
	__esModule: { value: true },
	[Symbol.toStringTag]: { value: "Module" }
});
let _opencode_plugin_gui = require("@opencode/plugin/gui");
let _opencode_plugin_rpc = require("@opencode/plugin/rpc");
// src/rpc.ts
var emptyInput = {
	type: "object",
	properties: {},
	additionalProperties: false
};
var challengeProperties = {
	authorizationUrl: { type: "string" },
	userCode: { type: "string" },
	expiresAt: { type: "number" },
	intervalMs: { type: "number" }
};
var GoofTokenRpc = _opencode_plugin_rpc.Rpc.define({
	id: "gooftoken",
	methods: {
		status: {
			input: emptyInput,
			output: {
				type: "object",
				properties: {
					text: { type: "string" },
					loggedIn: { type: "boolean" },
					connected: { type: "boolean" },
					loginPending: { type: "boolean" },
					credentialSource: {
						type: "string",
						enum: [
							"auto",
							"manual",
							""
						]
					}
				},
				required: [
					"text",
					"loggedIn",
					"connected",
					"loginPending",
					"credentialSource"
				],
				additionalProperties: false
			}
		},
		usage: {
			input: {
				type: "object",
				properties: { force: { type: "boolean" } },
				additionalProperties: false
			},
			output: {
				type: "object",
				properties: { text: { type: "string" } },
				required: ["text"],
				additionalProperties: false
			}
		},
		models: {
			input: {
				type: "object",
				properties: { refresh: { type: "boolean" } },
				additionalProperties: false
			},
			output: {
				type: "object",
				properties: {
					text: { type: "string" },
					ids: {
						type: "array",
						items: { type: "string" }
					},
					defaultModel: { type: "string" },
					items: {
						type: "array",
						items: {
							type: "object",
							properties: {
								id: { type: "string" },
								label: { type: "string" }
							},
							required: ["id", "label"],
							additionalProperties: false
						}
					}
				},
				required: [
					"text",
					"ids",
					"defaultModel",
					"items"
				],
				additionalProperties: false
			}
		},
		selectModel: {
			input: {
				type: "object",
				properties: { model: { type: "string" } },
				required: ["model"],
				additionalProperties: false
			},
			output: {
				type: "object",
				properties: {
					text: { type: "string" },
					model: { type: "string" }
				},
				required: ["text", "model"],
				additionalProperties: false
			}
		},
		search: {
			input: {
				type: "object",
				properties: {
					query: { type: "string" },
					limit: { type: "number" }
				},
				required: ["query"],
				additionalProperties: false
			},
			output: {
				type: "object",
				properties: { text: { type: "string" } },
				required: ["text"],
				additionalProperties: false
			}
		},
		loginStart: {
			input: emptyInput,
			output: {
				type: "object",
				properties: {
					text: { type: "string" },
					...challengeProperties
				},
				required: [
					"text",
					"authorizationUrl",
					"userCode",
					"expiresAt",
					"intervalMs"
				],
				additionalProperties: false
			}
		},
		loginPoll: {
			input: emptyInput,
			output: {
				type: "object",
				properties: {
					status: {
						type: "string",
						enum: [
							"pending",
							"authorized",
							"expired",
							"denied",
							"cancelled",
							"error"
						]
					},
					message: { type: "string" },
					loggedIn: { type: "boolean" },
					retryable: { type: "boolean" },
					...challengeProperties
				},
				required: [
					"status",
					"message",
					"loggedIn",
					"retryable",
					"authorizationUrl",
					"userCode",
					"expiresAt",
					"intervalMs"
				],
				additionalProperties: false
			}
		},
		loginCancel: {
			input: emptyInput,
			output: {
				type: "object",
				properties: { text: { type: "string" } },
				required: ["text"],
				additionalProperties: false
			}
		}
	},
	events: {}
});
// src/gui.ts
var en = {
	title: "GoofToken",
	refresh: "Refresh",
	"status.title": "Account",
	"login.title": "Sign in",
	"login.start": "Sign in to GoofToken",
	"login.continue": "Continue sign in",
	"login.cancel": "Cancel sign in",
	"login.authorizationUrl": "Authorization URL",
	"login.userCode": "Verification code",
	"login.copyUrl": "Copy link",
	"login.copyCode": "Copy code",
	"login.copied": "Copied.",
	"login.pending": "Waiting for browser confirmation.",
	"login.success": "Signed in to GoofToken.",
	"login.cancelled": "Sign in cancelled.",
	"login.error": "Sign in failed.",
	"connected.hint": "Connected through the OpenCode GoofToken integration. To sign out, disconnect GoofToken in OpenCode integrations.",
	"connected.manualHint": "Connected with a manual API key. To sign out, disconnect GoofToken in OpenCode integrations.",
	"usage.title": "Usage",
	"usage.refresh": "Refresh usage",
	"models.title": "Models",
	"models.refresh": "Refresh models",
	"models.empty": "No models available",
	"models.placeholder": "Select a model",
	"search.title": "Web search",
	"search.placeholder": "Search query",
	"search.run": "Search",
	"search.empty": "Enter a search query.",
	"command.title": "Open GoofToken panel",
	"command.description": "Sign in, quota, models and web search",
	"command.noSession": "Open a session first to use the GoofToken panel.",
	"menu.title": "GoofToken",
	"error.format": "Error: {{message}}"
};
var zh = {
	title: "GoofToken",
	refresh: "刷新",
	"status.title": "账号状态",
	"login.title": "登录",
	"login.start": "登录 GoofToken",
	"login.continue": "继续登录",
	"login.cancel": "取消登录",
	"login.authorizationUrl": "授权链接",
	"login.userCode": "验证码",
	"login.copyUrl": "复制链接",
	"login.copyCode": "复制代码",
	"login.copied": "已复制。",
	"login.pending": "等待浏览器确认授权。",
	"login.success": "GoofToken 登录成功。",
	"login.cancelled": "已取消 GoofToken 登录。",
	"login.error": "GoofToken 登录失败。",
	"connected.hint": "已通过 OpenCode 集成连接 GoofToken。退出登录请在 OpenCode 集成中断开 GoofToken。",
	"connected.manualHint": "已通过手动 API Key 连接 GoofToken。退出登录请在 OpenCode 集成中断开 GoofToken。",
	"usage.title": "额度",
	"usage.refresh": "刷新额度",
	"models.title": "模型",
	"models.refresh": "刷新模型",
	"models.empty": "暂无可用模型",
	"models.placeholder": "选择模型",
	"search.title": "搜索",
	"search.placeholder": "搜索关键词",
	"search.run": "搜索",
	"search.empty": "请输入搜索关键词。",
	"command.title": "打开 GoofToken 面板",
	"command.description": "登录、额度、模型与网页搜索",
	"command.noSession": "请先打开一个会话再使用 GoofToken 面板。",
	"menu.title": "GoofToken",
	"error.format": "操作失败：{{message}}"
};
var i18n = {
	en,
	zh,
	"zh-CN": zh
};
var css = `
.gooftoken-panel { display: flex; flex-direction: column; gap: 12px; padding: 12px; height: 100%; box-sizing: border-box; overflow: auto; color: inherit; font: inherit; }
.gooftoken-panel [hidden] { display: none !important; }
.gooftoken-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.gooftoken-title { margin: 0; font-size: 15px; font-weight: 600; }
.gooftoken-section { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid rgba(128, 128, 128, 0.25); border-radius: 8px; background: rgba(128, 128, 128, 0.06); }
.gooftoken-section h3 { margin: 0; font-size: 13px; font-weight: 600; }
.gooftoken-panel button { font: inherit; color: inherit; background: rgba(128, 128, 128, 0.12); border: 1px solid rgba(128, 128, 128, 0.35); border-radius: 6px; padding: 5px 10px; cursor: pointer; }
.gooftoken-panel button:hover:not(:disabled) { background: color-mix(in srgb, currentColor 15%, transparent); }
.gooftoken-panel button:disabled { opacity: 0.55; cursor: default; }
.gooftoken-panel select, .gooftoken-panel input { font: inherit; color: inherit; background: rgba(128, 128, 128, 0.08); border: 1px solid rgba(128, 128, 128, 0.35); border-radius: 6px; padding: 5px 8px; min-width: 0; }
.gooftoken-panel pre { margin: 0; padding: 8px; border-radius: 6px; background: rgba(128, 128, 128, 0.08); white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 12px; }
.gooftoken-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.gooftoken-row > select, .gooftoken-row > input { flex: 1 1 auto; }
.gooftoken-hint, .gooftoken-message, .gooftoken-notice { margin: 0; font-size: 12px; opacity: 0.85; }
.gooftoken-challenge { display: flex; flex-direction: column; gap: 8px; }
.gooftoken-challenge-block { display: flex; flex-direction: column; gap: 4px; }
.gooftoken-challenge-label { font-size: 12px; opacity: 0.8; }
.gooftoken-challenge pre { user-select: all; }
`;
function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== void 0) node.textContent = text;
	return node;
}
function messageOf(error) {
	return error instanceof Error ? error.message : String(error);
}
function errorText(ctx, error) {
	return ctx.t("error.format", { message: messageOf(error) });
}
function clampInterval(value) {
	return Number.isFinite(value) && value > 0 ? Math.max(value, 1e3) : 1e3;
}
function renderPanel(ctx, props) {
	const root = el("div", "gooftoken-panel");
	const header = el("div", "gooftoken-header");
	const title = el("h2", "gooftoken-title", ctx.t("title"));
	const refreshButton = el("button", "gooftoken-refresh", ctx.t("refresh"));
	refreshButton.type = "button";
	header.append(title, refreshButton);
	const statusSection = el("section", "gooftoken-section gooftoken-status-section");
	const statusHeading = el("h3", void 0, ctx.t("status.title"));
	const statusText = el("pre", "gooftoken-status-text", "");
	const loginButton = el("button", "gooftoken-login-button", ctx.t("login.start"));
	loginButton.type = "button";
	const connectedHint = el("p", "gooftoken-hint", "");
	connectedHint.hidden = true;
	statusSection.append(statusHeading, statusText, loginButton, connectedHint);
	const loginSection = el("section", "gooftoken-section gooftoken-login-section");
	loginSection.hidden = true;
	const loginHeading = el("h3", void 0, ctx.t("login.title"));
	const loginMessage = el("p", "gooftoken-message gooftoken-login-message", "");
	const challengeBox = el("div", "gooftoken-challenge");
	challengeBox.hidden = true;
	const urlBlock = el("div", "gooftoken-challenge-block");
	const urlLabel = el("span", "gooftoken-challenge-label", ctx.t("login.authorizationUrl"));
	const authUrlText = el("pre", "gooftoken-auth-url", "");
	const copyUrlButton = el("button", "gooftoken-copy-url", ctx.t("login.copyUrl"));
	copyUrlButton.type = "button";
	urlBlock.append(urlLabel, authUrlText, copyUrlButton);
	const codeBlock = el("div", "gooftoken-challenge-block");
	const codeLabel = el("span", "gooftoken-challenge-label", ctx.t("login.userCode"));
	const userCodeText = el("pre", "gooftoken-user-code", "");
	const copyCodeButton = el("button", "gooftoken-copy-code", ctx.t("login.copyCode"));
	copyCodeButton.type = "button";
	codeBlock.append(codeLabel, userCodeText, copyCodeButton);
	const cancelButton = el("button", "gooftoken-cancel-login", ctx.t("login.cancel"));
	cancelButton.type = "button";
	cancelButton.hidden = true;
	challengeBox.append(urlBlock, codeBlock, cancelButton);
	loginSection.append(loginHeading, loginMessage, challengeBox);
	const usageSection = el("section", "gooftoken-section gooftoken-usage-section");
	const usageHeading = el("h3", void 0, ctx.t("usage.title"));
	const usageText = el("pre", "gooftoken-usage-text", "");
	const usageButton = el("button", "gooftoken-force-usage", ctx.t("usage.refresh"));
	usageButton.type = "button";
	usageSection.append(usageHeading, usageText, usageButton);
	const modelsSection = el("section", "gooftoken-section gooftoken-models-section");
	const modelsHeading = el("h3", void 0, ctx.t("models.title"));
	const modelSelect = el("select", "gooftoken-model-select");
	modelSelect.disabled = true;
	const placeholderOption = el("option", void 0, ctx.t("models.placeholder"));
	placeholderOption.value = "";
	modelSelect.append(placeholderOption);
	const modelsRefreshButton = el("button", "gooftoken-refresh-models", ctx.t("models.refresh"));
	modelsRefreshButton.type = "button";
	const modelsRow = el("div", "gooftoken-row");
	modelsRow.append(modelSelect, modelsRefreshButton);
	const modelsNotice = el("p", "gooftoken-notice gooftoken-models-notice", "");
	modelsNotice.hidden = true;
	const modelsText = el("pre", "gooftoken-models-text", "");
	modelsSection.append(modelsHeading, modelsRow, modelsNotice, modelsText);
	const searchSection = el("section", "gooftoken-section gooftoken-search-section");
	const searchHeading = el("h3", void 0, ctx.t("search.title"));
	const searchInput = el("input", "gooftoken-search-input");
	searchInput.type = "search";
	searchInput.placeholder = ctx.t("search.placeholder");
	const searchButton = el("button", "gooftoken-search-button", ctx.t("search.run"));
	searchButton.type = "button";
	const searchRow = el("div", "gooftoken-row");
	searchRow.append(searchInput, searchButton);
	const searchText = el("pre", "gooftoken-search-text", "");
	searchSection.append(searchHeading, searchRow, searchText);
	root.append(header, statusSection, loginSection, usageSection, modelsSection, searchSection);
	let disposed = false;
	let connected = false;
	let loginPending = false;
	let loginPolling = false;
	let challenge;
	let pollGeneration = 0;
	let pollTimer;
	let lastIntervalMs = 1e3;
	let statusSeq = 0;
	let usageSeq = 0;
	let modelsSeq = 0;
	const currentRpc = () => {
		const client = props.session?.server?.client;
		if (client && typeof client.rpc === "function") return client.rpc(GoofTokenRpc);
		return ctx.client.rpc(GoofTokenRpc);
	};
	const rpcCallArgs = () => {
		const directory = props.session?.location?.directory;
		return directory ? [{ location: { directory } }] : [];
	};
	const updateLoginUi = () => {
		loginButton.hidden = connected;
		connectedHint.hidden = !connected;
		loginButton.disabled = loginPolling;
		loginButton.textContent = ctx.t(loginPending || loginPolling ? "login.continue" : "login.start");
		const hasChallenge = Boolean(challenge && (challenge.authorizationUrl || challenge.userCode));
		challengeBox.hidden = !hasChallenge;
		cancelButton.hidden = !(loginPolling || hasChallenge);
		loginSection.hidden = !(loginPolling || hasChallenge || Boolean(loginMessage.textContent));
	};
	const setLoginMessage = (text) => {
		loginMessage.textContent = text;
		updateLoginUi();
	};
	const setChallenge = (authorizationUrl, userCode) => {
		challenge = {
			authorizationUrl,
			userCode
		};
		authUrlText.textContent = authorizationUrl;
		userCodeText.textContent = userCode;
		updateLoginUi();
	};
	const clearChallenge = () => {
		challenge = void 0;
		authUrlText.textContent = "";
		userCodeText.textContent = "";
	};
	const refreshStatusOnly = async () => {
		const seq = ++statusSeq;
		try {
			const status = await currentRpc().status({}, ...rpcCallArgs());
			if (seq !== statusSeq || disposed) return void 0;
			statusText.textContent = status.text;
			connected = Boolean(status.connected || status.loggedIn);
			connectedHint.textContent = ctx.t(status.credentialSource === "manual" ? "connected.manualHint" : "connected.hint");
			if (!loginPolling) loginPending = Boolean(status.loginPending);
			updateLoginUi();
			return status;
		} catch (error) {
			if (seq === statusSeq && !disposed) statusText.textContent = errorText(ctx, error);
			return;
		}
	};
	const refreshUsage = async (force) => {
		const seq = ++usageSeq;
		try {
			const result = await currentRpc().usage({ force }, ...rpcCallArgs());
			if (seq !== usageSeq || disposed) return;
			usageText.textContent = result.text;
		} catch (error) {
			if (seq === usageSeq && !disposed) usageText.textContent = errorText(ctx, error);
		}
	};
	const populateModels = (result) => {
		modelsText.textContent = result.text;
		modelSelect.replaceChildren();
		if (result.items.length === 0) {
			const option = el("option", void 0, ctx.t("models.empty"));
			option.value = "";
			modelSelect.append(option);
			modelSelect.disabled = true;
			return;
		}
		for (const item of result.items) {
			const option = el("option", void 0, item.label || item.id);
			option.value = item.id;
			modelSelect.append(option);
		}
		const selected = result.items.some((item) => item.id === result.defaultModel) ? result.defaultModel : result.items[0]?.id ?? "";
		modelSelect.value = selected;
		modelSelect.disabled = false;
	};
	const refreshModels = async (refresh) => {
		const seq = ++modelsSeq;
		try {
			const result = await currentRpc().models({ refresh }, ...rpcCallArgs());
			if (seq !== modelsSeq || disposed) return;
			populateModels(result);
		} catch (error) {
			if (seq === modelsSeq && !disposed) modelsText.textContent = errorText(ctx, error);
		}
	};
	const clearAccountData = () => {
		usageText.textContent = "";
		modelsText.textContent = "";
		modelsNotice.hidden = true;
		modelsNotice.textContent = "";
		modelSelect.replaceChildren(placeholderOption);
		modelSelect.disabled = true;
	};
	const refreshAll = async () => {
		const status = await refreshStatusOnly();
		if (!status || disposed) return;
		if (status.connected || status.loggedIn) await Promise.all([refreshUsage(false), refreshModels(false)]);
		else clearAccountData();
	};
	const copyText = async (value) => {
		try {
			await ctx.system.copy(value);
			setLoginMessage(ctx.t("login.copied"));
		} catch (error) {
			setLoginMessage(errorText(ctx, error));
		}
	};
	const clearPollTimer = () => {
		if (pollTimer !== void 0) {
			clearTimeout(pollTimer);
			pollTimer = void 0;
		}
	};
	const stopPolling = () => {
		pollGeneration += 1;
		clearPollTimer();
		loginPolling = false;
	};
	const schedulePoll = (generation, delay) => {
		if (disposed || ctx.signal?.aborted || generation !== pollGeneration) return;
		if (!root.isConnected) {
			stopPolling();
			updateLoginUi();
			return;
		}
		clearPollTimer();
		pollTimer = setTimeout(() => {
			pollTimer = void 0;
			pollOnce(generation);
		}, clampInterval(delay));
	};
	const pollOnce = async (generation) => {
		if (disposed || ctx.signal?.aborted || generation !== pollGeneration) return;
		if (!root.isConnected) {
			stopPolling();
			updateLoginUi();
			return;
		}
		let poll;
		try {
			poll = await currentRpc().loginPoll({}, ...rpcCallArgs());
		} catch (error) {
			if (disposed || generation !== pollGeneration) return;
			stopPolling();
			loginPending = false;
			clearChallenge();
			setLoginMessage(errorText(ctx, error));
			return;
		}
		if (disposed || generation !== pollGeneration) return;
		if (poll.status === "pending") {
			loginPending = true;
			if (poll.authorizationUrl || poll.userCode) setChallenge(poll.authorizationUrl, poll.userCode);
			lastIntervalMs = clampInterval(poll.intervalMs || lastIntervalMs);
			setLoginMessage(poll.message || ctx.t("login.pending"));
			schedulePoll(generation, lastIntervalMs);
			return;
		}
		if (poll.status === "authorized") {
			stopPolling();
			loginPending = false;
			clearChallenge();
			setLoginMessage(poll.message || ctx.t("login.success"));
			await refreshAll();
			return;
		}
		if (poll.status === "error" && poll.retryable) {
			lastIntervalMs = clampInterval(poll.intervalMs || lastIntervalMs);
			if (poll.message) setLoginMessage(poll.message);
			schedulePoll(generation, lastIntervalMs);
			return;
		}
		stopPolling();
		loginPending = false;
		clearChallenge();
		setLoginMessage(poll.message || ctx.t("login.error"));
	};
	const startLogin = async () => {
		stopPolling();
		loginPending = true;
		updateLoginUi();
		let result;
		try {
			result = await currentRpc().loginStart({}, ...rpcCallArgs());
		} catch (error) {
			if (disposed) return;
			loginPending = false;
			clearChallenge();
			setLoginMessage(errorText(ctx, error));
			return;
		}
		if (disposed) return;
		if (!result.authorizationUrl || !result.expiresAt) {
			loginPending = false;
			clearChallenge();
			setLoginMessage(result.text || ctx.t("login.error"));
			return;
		}
		loginPending = true;
		loginPolling = true;
		lastIntervalMs = clampInterval(result.intervalMs);
		setChallenge(result.authorizationUrl, result.userCode);
		setLoginMessage(result.text || ctx.t("login.pending"));
		try {
			ctx.system.openExternal(result.authorizationUrl);
		} catch (error) {
			setLoginMessage(errorText(ctx, error));
		}
		const generation = ++pollGeneration;
		updateLoginUi();
		schedulePoll(generation, lastIntervalMs);
	};
	const cancelLogin = async () => {
		stopPolling();
		loginPending = false;
		clearChallenge();
		updateLoginUi();
		try {
			const result = await currentRpc().loginCancel({}, ...rpcCallArgs());
			if (!disposed) setLoginMessage(result.text || ctx.t("login.cancelled"));
		} catch (error) {
			if (!disposed) setLoginMessage(errorText(ctx, error));
		}
	};
	const selectModel = async (model) => {
		if (!model) return;
		modelSelect.disabled = true;
		try {
			const result = await currentRpc().selectModel({ model }, ...rpcCallArgs());
			if (disposed) return;
			if (result.model) modelSelect.value = result.model;
			modelsNotice.hidden = false;
			modelsNotice.textContent = result.text;
			await refreshStatusOnly();
		} catch (error) {
			if (disposed) return;
			modelsNotice.hidden = false;
			modelsNotice.textContent = errorText(ctx, error);
		} finally {
			if (!disposed) modelSelect.disabled = false;
		}
	};
	const runSearch = async () => {
		const query = searchInput.value.trim();
		if (!query) {
			searchText.textContent = ctx.t("search.empty");
			return;
		}
		searchButton.disabled = true;
		try {
			const result = await currentRpc().search({ query }, ...rpcCallArgs());
			if (!disposed) searchText.textContent = result.text;
		} catch (error) {
			if (!disposed) searchText.textContent = errorText(ctx, error);
		} finally {
			searchButton.disabled = false;
		}
	};
	refreshButton.addEventListener("click", () => {
		refreshAll();
	});
	loginButton.addEventListener("click", () => {
		startLogin();
	});
	copyUrlButton.addEventListener("click", () => {
		if (challenge?.authorizationUrl) copyText(challenge.authorizationUrl);
	});
	copyCodeButton.addEventListener("click", () => {
		if (challenge?.userCode) copyText(challenge.userCode);
	});
	cancelButton.addEventListener("click", () => {
		cancelLogin();
	});
	usageButton.addEventListener("click", () => {
		refreshUsage(true);
	});
	modelsRefreshButton.addEventListener("click", () => {
		refreshModels(true);
	});
	modelSelect.addEventListener("change", () => {
		selectModel(modelSelect.value);
	});
	searchButton.addEventListener("click", () => {
		runSearch();
	});
	searchInput.addEventListener("keydown", (event) => {
		if (event.key === "Enter") {
			event.preventDefault();
			runSearch();
		}
	});
	const onAbort = () => {
		disposed = true;
		stopPolling();
	};
	if (ctx.signal) {
		if (ctx.signal.aborted) disposed = true;
		else ctx.signal.addEventListener("abort", onAbort, { once: true });
	}
	if (!disposed) refreshAll();
	return root;
}
var gui_default = _opencode_plugin_gui.Plugin.define({
	i18n,
	setup(ctx) {
		const panelId = "overview";
		const panelKey = `${ctx.id}:${panelId}`;
		const tab = {
			id: panelId,
			get title() {
				return ctx.t("title");
			},
			pinned: true,
			closable: false
		};
		const openPanel = () => {
			const session = ctx.sessions.current();
			if (!session) {
				ctx.toast?.show({
					title: ctx.t("title"),
					description: ctx.t("command.noSession")
				});
				return;
			}
			ctx.layout.open(panelKey, session);
		};
		ctx.add(_opencode_plugin_gui.Style, css);
		ctx.add(_opencode_plugin_gui.Panel, {
			id: panelId,
			region: "side",
			width: 360,
			mobile: {
				title: ctx.t("title"),
				order: 100,
				kind: "menu",
				icon: "credit-card"
			},
			list: () => [tab],
			render: (props) => renderPanel(ctx, props)
		});
		ctx.add(_opencode_plugin_gui.Command, {
			id: "open-panel",
			get title() {
				return ctx.t("command.title");
			},
			get description() {
				return ctx.t("command.description");
			},
			group: "GoofToken",
			slash: { name: "gooftoken" },
			run: () => openPanel()
		});
		ctx.add(_opencode_plugin_gui.Command, {
			id: "open-panel-gt",
			hidden: true,
			get title() {
				return ctx.t("command.title");
			},
			group: "GoofToken",
			slash: { name: "gt" },
			run: () => openPanel()
		});
		ctx.add(_opencode_plugin_gui.MenuItem, {
			id: panelId,
			menu: "session.panel",
			get title() {
				return ctx.t("menu.title");
			},
			icon: "credit-card",
			order: 100,
			run: () => openPanel()
		});
	}
});
exports.default = gui_default;
