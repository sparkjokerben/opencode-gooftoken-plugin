import { l as TUI_COMMAND_ID, u as TUI_PLUGIN_ID } from "./chunks/constants-DVVhlHJc.js";
import { GoofTokenRpc } from "./rpc.js";
import { Plugin } from "@opencode/plugin/tui";
// src/tui.ts
/** OpenCode 2 TUI 插件：/gooftoken 命令查看状态/额度、刷新目录、切换模型与搜索。 */
var HELP = "用法：/gooftoken [status|usage|models|refresh|search <关键词>]";
function failText(error) {
	return error instanceof Error ? error.message : String(error);
}
async function showAlert(context, title, message) {
	await context.ui.dialog.alert({
		title,
		message
	});
}
async function selectModel(context) {
	const rpc = context.client.rpc(GoofTokenRpc);
	const result = await rpc.models({});
	if (result.ids.length === 0) {
		await showAlert(context, "GoofToken 模型", result.text);
		return;
	}
	const picked = await context.ui.dialog.select({
		title: "选择 GoofToken 模型",
		placeholder: "搜索模型 ID",
		current: result.defaultModel || void 0,
		options: result.ids.map((id) => ({
			title: id,
			value: id,
			description: id === result.defaultModel ? "当前默认" : void 0
		})),
		search: (query, options) => {
			const needle = query.trim().toLowerCase();
			if (!needle) return options;
			return options.filter((option) => option.title.toLowerCase().includes(needle));
		}
	});
	if (!picked) return;
	const selected = await rpc.selectModel({ model: picked });
	context.ui.toast.show({
		message: selected.text,
		variant: "success"
	});
}
async function runCommand(context, rawInput) {
	const [first = "", ...rest] = rawInput.trim().split(/\s+/);
	const command = first.toLowerCase();
	const tail = rest.join(" ").trim();
	try {
		if (!command || command === "status") {
			const rpc = context.client.rpc(GoofTokenRpc);
			const status = await rpc.status({});
			const parts = [status.text];
			if (status.loggedIn) {
				const usage = await rpc.usage({});
				parts.push(usage.text);
			}
			await showAlert(context, "GoofToken", parts.join("\n\n"));
			return;
		}
		if (command === "usage" || command === "额度") {
			await showAlert(context, "GoofToken 额度", (await context.client.rpc(GoofTokenRpc).usage({ force: true })).text);
			return;
		}
		if (command === "models" || command === "模型") {
			await selectModel(context);
			return;
		}
		if (command === "refresh" || command === "刷新") {
			await showAlert(context, "GoofToken 模型目录", (await context.client.rpc(GoofTokenRpc).models({ refresh: true })).text);
			return;
		}
		if (command === "search" || command === "搜索") {
			if (!tail) {
				context.ui.toast.show({
					message: `${HELP}`,
					variant: "warning"
				});
				return;
			}
			await showAlert(context, "GoofToken 搜索", (await context.client.rpc(GoofTokenRpc).search({ query: tail })).text);
			return;
		}
		context.ui.toast.show({
			message: HELP,
			variant: "warning"
		});
	} catch (error) {
		context.ui.toast.show({
			message: `GoofToken：${failText(error)}`,
			variant: "error"
		});
	}
}
var tui_default = Plugin.define({
	id: TUI_PLUGIN_ID,
	setup(context) {
		context.keymap.layer(() => ({
			mode: "global",
			priority: 10,
			commands: [{
				id: TUI_COMMAND_ID,
				title: "GoofToken",
				description: "GoofToken 状态、额度、模型与搜索",
				group: "GoofToken",
				palette: true,
				slash: {
					name: "gooftoken",
					aliases: ["gt"],
					arguments: true
				},
				run: async (input) => {
					await runCommand(context, input ?? "");
				}
			}],
			bindings: [TUI_COMMAND_ID]
		}));
	}
});
export { tui_default as default };
