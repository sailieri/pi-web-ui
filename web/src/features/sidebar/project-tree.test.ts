import { describe, expect, it } from "vitest";
import type { ConvRowItem } from "../../conv-groups";
import type { ConversationSummary, SessionSummary } from "../../types";
import { attachHistorySubagentCounts, type SidebarSessionSummary } from "./project-tree";

const PARENT_UUID = "11111111-2222-3333-4444-555555555555";
const CHILD_A_UUID = "aaaaaaaa-1111-2222-3333-444444444444";
const CHILD_LOST_UUID = "bbbbbbbb-1111-2222-3333-444444444444";

function session(extra: Partial<SessionSummary>): SidebarSessionSummary {
	return {
		path: "/proj/20261220_000000_0000.jsonl",
		firstMessage: "hi",
		messageCount: 1,
		modified: 1,
		...extra,
	};
}

function conv(extra: Partial<ConversationSummary>): ConversationSummary {
	return {
		id: "uconv-x",
		title: "t",
		cwd: "/proj",
		messageCount: 1,
		isStreaming: false,
		isSubagent: false,
		...extra,
	};
}

function row(c: ConversationSummary, depth = 0): ConvRowItem {
	return {
		c,
		depth,
		hasKids: false,
		isCollapsed: false,
		descendantCount: 0,
		hasStreaming: false,
		hasError: false,
		hasQuestion: false,
	};
}

describe("attachHistorySubagentCounts", () => {
	it("并集计数：家谱行 ∪ 登记表 id ∪ 运行行子对话（丢文件的登记也算）", () => {
		const parent = session({
			path: `/proj/20261220_000000_${PARENT_UUID}.jsonl`,
			subagentChildCount: 2,
			subagentChildIds: [CHILD_A_UUID, CHILD_LOST_UUID],
		});
		const childA = session({
			path: `/proj/20261220_000001_${CHILD_A_UUID}.jsonl`,
			subagentParentSessionId: PARENT_UUID,
			subagentDepth: 1,
		});
		// 跨引擎子对话（历史行，id 是 subconv-… 而不是 uuid）
		const cross = session({
			path: "subconv-1797725629120-01d24bf5",
			sessionId: "subconv-1797725629120-01d24bf5",
			subagentParentSessionId: PARENT_UUID,
			subagentDepth: 1,
		});
		const rows = [row(conv({ id: "subconv-open", parentId: PARENT_UUID }))];
		attachHistorySubagentCounts(rows, [parent, childA, cross], new Set());
		// 家谱：childA + cross；登记表多出丢文件的 LOST；运行行多出 subconv-open → 并集 4
		expect(parent.subagentTotalCount).toBe(4);
	});

	it("同一子会话在登记表和家谱里都用 uuid 叫 → 只算一次", () => {
		const parent = session({
			path: `/proj/20261220_000000_${PARENT_UUID}.jsonl`,
			subagentChildCount: 1,
			subagentChildIds: [CHILD_A_UUID],
		});
		const childA = session({
			path: `/proj/20261220_000001_${CHILD_A_UUID}.jsonl`,
			subagentParentSessionId: PARENT_UUID,
			subagentDepth: 1,
		});
		attachHistorySubagentCounts([], [parent, childA], new Set());
		expect(parent.subagentTotalCount).toBe(1);
	});
});
