import { describe, expect, it } from "vitest";
import { buildSessionsFrame } from "./frame.js";
import type { HistoryEntry } from "./list.js";

function entry(id: string): HistoryEntry {
	return { id, title: id, cwd: "E:/proj", updatedAt: 1, sessionFile: `E:/proj/${id}.jsonl`, messageCount: 1 };
}

describe("sessions 帧 loaded 标记", () => {
	it("只有 isLoaded 判为已加载的会话行带 loaded:true", () => {
		const msg = buildSessionsFrame({
			cwd: "E:/proj",
			entries: [entry("open"), entry("disk")],
			isLoaded: (_cwd, file) => file.endsWith("open.jsonl"),
		});
		expect(msg.type).toBe("sessions");
		if (msg.type !== "sessions") return;
		expect(msg.sessions.find((s) => s.name === "open")?.loaded).toBe(true);
		expect(msg.sessions.find((s) => s.name === "disk")?.loaded).toBeUndefined();
	});

	it("没给 isLoaded 时一律不带 loaded", () => {
		const msg = buildSessionsFrame({ cwd: "E:/proj", entries: [entry("open")] });
		if (msg.type !== "sessions") return;
		expect(msg.sessions[0]?.loaded).toBeUndefined();
	});
});
