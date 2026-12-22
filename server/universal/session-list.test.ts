/**
 * 通用引擎左栏行归属（rowKind）：落盘的子代理会话有转录，应由历史行代表；
 * 只有一次性 / 还在跑 / 历史行未发的子代理才占打开行（修复「关闭子代理后又被 isSubagent 钉回打开行」）。
 */
import { describe, expect, it } from "vitest";
import type { ConversationSummary, ServerMessage } from "../../shared/protocol.js";
import { normalizePathKey } from "../client-state.js";
import { SentHistoryRows } from "./history-rows.js";
import { emitUniversalConversations, type SessionListHost } from "./session-list.js";
import type { UniversalConversation } from "./universal-types.js";

function conv(id: string, extra: Partial<UniversalConversation> = {}): UniversalConversation {
	return {
		id,
		title: `title-${id}`,
		createdAt: 1,
		updatedAt: 2,
		messages: [{ id: `m-${id}`, role: "user", content: [{ type: "text", text: "hello" }], timestamp: 1 }],
		...extra,
	};
}

function makeHost(
	list: UniversalConversation[],
	sentIds: string[] = [],
	streaming = new Set<string>(),
): {
	host: SessionListHost;
	frames: ConversationSummary[];
} {
	const sent = new SentHistoryRows();
	if (sentIds.length > 0)
		sent.note(
			normalizePathKey("E:/proj"),
			sentIds.map((id) => ({ path: id, sessionId: id }) as never),
		);
	const frames: ConversationSummary[] = [];
	const host: SessionListHost = {
		cwd: () => "E:/proj",
		conversations: () => new Map(list.map((c) => [c.id, c])),
		listConversations: () => list,
		sessionTitle: () => undefined,
		isStreaming: (c) => streaming.has(c.id),
		activeConversationId: () => "",
		engineActive: () => false,
		questions: () => [],
		lang: () => "zh",
		sessionCwdById: () => new Map(),
		sentHistory: () => sent,
		sessionListLimits: () => new Map(),
		notifyPluginConversationChanged: () => {},
		refreshUiBridge: () => {},
		notice: () => {},
		send: (msg: ServerMessage) => {
			if (msg.type === "conversations") frames.push(...msg.conversations);
		},
		elsewhere: () => [],
		isDefaultTitle: (t) => !t || t === "新对话" || t === "New chat",
	};
	return { host, frames };
}

describe("emitUniversalConversations rowKind", () => {
	it("落盘子代理有历史行 → rowKind=history（关闭后不再被强制拉回打开行）", () => {
		const parent = conv("uconv-parent");
		const child = conv("subconv-1", { isSubagent: true, subagentParentId: "uconv-parent" });
		const { host, frames } = makeHost([parent, child], ["uconv-parent", "subconv-1"]);
		emitUniversalConversations(host);
		expect(frames.find((f) => f.id === "subconv-1")?.rowKind).toBe("history");
		expect(frames.find((f) => f.id === "uconv-parent")?.rowKind).toBe("history");
	});

	it("历史行还没发到（未进 sent 集）→ 子代理与父对话仍占打开行", () => {
		const parent = conv("uconv-parent");
		const child = conv("subconv-1", { isSubagent: true, subagentParentId: "uconv-parent" });
		const { host, frames } = makeHost([parent, child], []);
		emitUniversalConversations(host);
		expect(frames.find((f) => f.id === "subconv-1")?.rowKind).toBe("open");
		expect(frames.find((f) => f.id === "uconv-parent")?.rowKind).toBe("open");
	});

	it("一次性（ephemeral）子代理永远占打开行", () => {
		const child = conv("sub-eph", { isSubagent: true, isEphemeral: true, subagentParentId: "uconv-parent" });
		const { host, frames } = makeHost([child], ["sub-eph"]);
		emitUniversalConversations(host);
		expect(frames.find((f) => f.id === "sub-eph")?.rowKind).toBe("open");
	});

	it("落盘子代理还在跑、历史行未发 → 打开行；已发后交回历史行（运行态叠加在历史行上）", () => {
		const child = conv("subconv-run", { isSubagent: true, subagentParentId: "uconv-parent" });
		const a = makeHost([child], [], new Set(["subconv-run"]));
		emitUniversalConversations(a.host);
		expect(a.frames.find((f) => f.id === "subconv-run")?.rowKind).toBe("open");
		const b = makeHost([child], ["subconv-run"], new Set(["subconv-run"]));
		emitUniversalConversations(b.host);
		expect(b.frames.find((f) => f.id === "subconv-run")?.rowKind).toBe("history");
	});
});
