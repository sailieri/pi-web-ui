import { describe, expect, it } from "vitest";
import type { SessionSummary } from "../../types";
import { buildProjectBlocks } from "./project-tree";

function session(path: string, loaded?: boolean): SessionSummary {
	return {
		path,
		name: path,
		displayName: path,
		firstMessage: path,
		messageCount: 1,
		modified: Number(path.replace(/\D/g, "")) || 0,
		...(loaded ? { loaded: true } : {}),
	} as SessionSummary;
}

describe("buildProjectBlocks loaded 上浮", () => {
	it("已载入内存的历史行排在未载入历史行之上（即使编辑时间更早）", () => {
		const blocks = buildProjectBlocks(
			[],
			[session("1000"), session("500", true), session("2000"), session("300", true)],
			"all:/proj",
		);
		const order = blocks.map((b) => String((b.target as SessionSummary).path));
		expect(order).toEqual(["500", "300", "2000", "1000"]);
	});
});
