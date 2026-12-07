import { describe, expect, it, vi } from "vitest";
import { SlashCommandsService } from "../../server/slash-commands.js";

function createHost(commandName = "extension-echo") {
	const prompt = vi.fn(async (_text: string) => {});
	const session = {
		extensionRunner: {
			getCommand: vi.fn((name: string) => (name === commandName ? { invocationName: commandName } : undefined)),
		},
		prompt,
	};
	const host = {
		emit: vi.fn(),
		cwd: () => "/workspace",
		getSession: () => session,
		newChat: async () => {},
		setModel: async () => {},
		setCwd: async () => {},
		setThinking: () => {},
		refreshSessions: async () => {},
	};
	return { host: host as any, session };
}

describe("extension slash commands", () => {
	it("dispatches a registered extension command through the active SDK session", async () => {
		const { host, session } = createHost();
		const service = new SlashCommandsService(host);

		await expect(service.exec("extension-echo", "hello world")).resolves.toBe(true);
		expect(session.extensionRunner.getCommand).toHaveBeenCalledWith("extension-echo");
		expect(session.prompt).toHaveBeenCalledWith("/extension-echo hello world");
	});

	it("preserves extension commands without arguments", async () => {
		const { host, session } = createHost();
		const service = new SlashCommandsService(host);

		await expect(service.exec("extension-echo", "")).resolves.toBe(true);
		expect(session.prompt).toHaveBeenCalledWith("/extension-echo");
	});

	it("falls through for unknown commands", async () => {
		const { host, session } = createHost();
		const service = new SlashCommandsService(host);

		await expect(service.exec("unknown", "hello")).resolves.toBe(false);
		expect(session.prompt).not.toHaveBeenCalled();
	});
});
