/**
 * 通用引擎会话懒加载：项目启动 / 切换时不预载盘上任何旧会话，先开一条空白对话，
 * 旧会话等点开才从盘上读回（与 pi 引擎点开才读转录同口径）。
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { bootstrapUniversalSession, type UniversalSessionCompositionHost } from "./composition.js";
import { UniversalSessionStore } from "./session-store.js";
import type { UniversalConversation } from "./universal-types.js";
import { setUniversalCwd, type WorkspaceOpsHost } from "./workspace-ops.js";
import type { BaseAgentDriver } from "./driver-base.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
	const dir = mkdtempSync(join(tmpdir(), "keel-universal-lazy-"));
	tempDirs.push(dir);
	return dir;
}
afterEach(() => {
	while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function conv(id: string, extra: Partial<UniversalConversation> = {}): UniversalConversation {
	return {
		engine: "dsh",
		cwd: "/repo/app",
		id,
		title: `title-${id}`,
		messages: [{ id: `m-${id}`, role: "user", content: [{ type: "text", text: "hi" }], timestamp: 1 }],
		createdAt: 1000,
		updatedAt: 2000,
		...extra,
	};
}

describe("universal 会话懒加载", () => {
	it("bootstrap 不预载任何旧会话，只开空白对话", async () => {
		const dataDir = makeTempDir();
		const store = new UniversalSessionStore(dataDir, "dsh");
		for (const c of [
			conv("uconv-old", { updatedAt: 1000 }),
			conv("uconv-new", { updatedAt: 5000 }),
			conv("subconv-1", { isSubagent: true, subagentParentId: "uconv-old", updatedAt: 6000 }),
		]) {
			await store.saveConversation("/repo/app", c);
		}
		const conversations = new Map<string, UniversalConversation>();
		const drivers = new Map<string, BaseAgentDriver>();
		let activated = "";
		const host = {
			clientId: "c1",
			cwd: "/repo/app",
			dataDir,
			agentDir: dataDir,
			engine: "dsh",
			store,
			driver: {} as BaseAgentDriver,
			conversations,
			conversationDrivers: drivers,
			disposed: false,
			activateConversation: (c: UniversalConversation) => {
				conversations.set(c.id, c);
				activated = c.id;
			},
			createEmptyConversation: (title: string) => conv("empty", { title, cwd: "/repo/app" }),
			emitNotice: () => {},
			stateStore: undefined,
		} as unknown as UniversalSessionCompositionHost;
		bootstrapUniversalSession({ engine: "dsh", cwd: "/repo/app" } as never, host as never);
		expect(activated).toBe("empty");
		expect([...conversations.keys()]).toEqual(["empty"]);
		expect(drivers.size).toBe(1);
	});

	it("切项目不预载旧会话，盘上有会话也只开空白对话", async () => {
		const dataDir = makeTempDir();
		const store = new UniversalSessionStore(dataDir, "dsh");
		await store.saveConversation("/repo/other", conv("uconv-a", { cwd: "/repo/other", updatedAt: 4000 }));
		await store.saveConversation("/repo/other", conv("uconv-b", { cwd: "/repo/other", updatedAt: 1000 }));
		const conversations = new Map<string, UniversalConversation>();
		const payload: Record<string, unknown> = {};
		let cwd = "/repo/app";
		let active = "";
		const driver = { id: "mock", name: "mock", setCwd: () => {} } as unknown as BaseAgentDriver;
		const host = {
			clientId: "c1",
			engine: "dsh",
			sandboxes: { assertAvailable: () => {}, getExecutionIdentity: () => undefined } as never,
			store,
			conversations,
			conversationDrivers: new Map(),
			getCwd: () => cwd,
			setCwdValue: (p: string) => {
				cwd = p;
			},
			getSwitchingProject: () => false,
			setSwitchingProject: () => {},
			bumpProjectGeneration: () => {},
			getDriver: () => driver,
			setDriver: () => {},
			freshDriver: () => null,
			configureDriver: () => {},
			stopAllSubagents: async () => {},
			getWorktreeInfo: () => payload,
			setWorktreeInfo: () => {},
			activateConversation: (c: UniversalConversation) => {
				conversations.set(c.id, c);
				active = c.id;
			},
			createEmptyConversation: (title: string) => conv("empty", { title, cwd }),
			refreshSessions: async () => {},
			refreshWorktreeInfo: async () => {},
			pushProjects: async () => {},
			getModelsListed: () => false,
			getCurrentModel: () => "",
			isModelCompatible: () => true,
			pickCompatibleFallbackModel: () => undefined,
			setModel: async () => {},
			flushSnapshot: () => {},
			getLang: () => "zh",
			emitNotice: () => {},
			pushSessionsForCwd: async () => {},
			emitConversations: () => {},
		} as unknown as WorkspaceOpsHost;
		await setUniversalCwd(host, "/repo/other");
		expect(active).toBe("empty");
		expect([...conversations.keys()].filter((k) => k === "uconv-a" || k === "uconv-b")).toEqual([]);
	});
});
describe("UniversalSession 懒加载集成", () => {
	it("启动不预载旧会话；点开历史会话才从盘上读回", async () => {
		const { UniversalSession } = await import("./universal-session.js");
		const { MockAgentDriver } = await import("./drivers/mock-driver.js");
		const dataDir = makeTempDir();
		const store = new UniversalSessionStore(dataDir, "dsh");
		await store.saveConversation("/repo/app", conv("uconv-old", { updatedAt: 1000 }));
		await store.saveConversation("/repo/app", conv("uconv-new", { updatedAt: 5000 }));
		const session = new UniversalSession({
			clientId: "c-lazy",
			cwd: "/repo/app",
			dataDir,
			agentDir: dataDir,
			send: () => {},
			store,
			driver: new MockAgentDriver("/repo/app"),
			driverFactory: (cwd: string) => new MockAgentDriver(cwd),
			engine: "dsh",
		});
		const held = session as unknown as {
			heldConversations(): Array<{ id: string }>;
			activeConversationId(): string;
			switchConversation(id: string): Promise<void>;
		};
		const initialIds = held.heldConversations().map((c) => c.id);
		expect(initialIds.filter((id) => id === "uconv-new" || id === "uconv-old")).toEqual([]);
		expect(initialIds).toHaveLength(1);
		await held.switchConversation("uconv-old");
		expect(held.activeConversationId()).toBe("uconv-old");
		const afterIds = held.heldConversations().map((c) => c.id);
		expect(afterIds).toContain("uconv-old");
		expect(afterIds).not.toContain("uconv-new");
		session.dispose();
	});
});
