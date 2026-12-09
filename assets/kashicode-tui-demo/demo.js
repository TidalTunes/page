/* Kashicode portfolio demo. All prompts, file operations, and results are simulated in the browser. */
(() => {
	"use strict";

	const PROMPT = "hey can you finish tetris in the arcade folder on my desktop? make it look like snake.html and use the rules md for the controls. also can u check pause and restart work with no wifi";
	const ARCADE = "~/Desktop/arcade/";
	const OUTPUT_PATH = ARCADE + "tetris.html";
	const RESPONSE = "Finished `~/Desktop/arcade/tetris.html` and matched the look of Snake. It runs offline. I checked that P pauses and resumes play, and R resets the board and score.";
	const CONTEXT_WINDOW = 272_000;
	const MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");
	const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
	const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh"];
	const TOOLS = {
		read: "Read the contents of a file.",
		bash: "Execute a shell command.",
		edit: "Replace exact text in a file.",
		write: "Write content to a file.",
		grep: "Search file contents.",
		find: "Find files by glob pattern.",
		ls: "List directory contents.",
	};
	const CONTEXT = [
		["system", "SYSTEM", "Kashicode identity", "You are an expert coding assistant operating inside Kashicode."],
		["tools", "TOOL INSTRUCTIONS", "Available tool instructions", "Use the available tools to inspect, write, and verify files."],
		["system", "SYSTEM", "Kashicode guidelines", "Verify changes before reporting the result."],
		["other", "ENVIRONMENT", "Current runtime environment", "Current working directory: /Users/kashi"],
		...Object.entries(TOOLS).map(([name, description]) => [
			"tools", "TOOL DEFINITION", name, JSON.stringify({ name, description }, null, 2), 190,
		]),
	];
	const RULES = "Controls: arrows to move and rotate, Space to hard-drop, P to pause or resume, R to restart.\nPause freezes gravity. Restart clears the score and starts with an empty board. Everything must work offline.";
	const SNAKE_STYLE = "<style>\n:root { color-scheme: dark; --screen: #111719; --accent: #b7f08a; }\ncanvas { background: var(--screen); border: 1px solid var(--accent); }\n</style>";
	const TETRIS_STARTER = "<script>\nsetInterval(advancePiece, 500);\n// TODO: wire up pause and restart.\n</script>";
	const TETRIS_UPDATED = SNAKE_STYLE + "\n<script>\nsetInterval(() => {\n  if (!state.paused) advancePiece();\n}, 500);\nwindow.addEventListener('keydown', ({ key, repeat }) => {\n  if (repeat) return;\n  if (key.toLowerCase() === 'p') state.paused = !state.paused;\n  if (key.toLowerCase() === 'r') {\n    state.board = createBoard();\n    state.score = 0;\n    state.paused = false;\n    spawnPiece();\n    draw();\n  }\n});\n</script>";
	const byId = (id) => document.getElementById(id);
	const terminal = document.querySelector(".terminal");
	const shell = byId("shell-screen");
	const shellCommand = byId("shell-command");
	const shellCursor = byId("shell-cursor");
	const shellStarting = byId("shell-starting");
	const codingScreen = byId("coding-screen");
	const terminalTitle = byId("terminal-title");
	const transcript = byId("transcript");
	const conversation = transcript.parentElement;
	const input = byId("prompt-input");
	const send = document.querySelector(".send");
	const modelName = byId("model-name").textContent;
	const menu = byId("commands");
	const status = byId("status");
	const commands = {
		"/new": ["Start a new session", () => reset(false)],
		"/replay": ["Replay the session", () => reset(true)],
	};
	const allocation = { system: 0, tools: 0, skills: 0, memory: 0, files: 0, user: 0, thinking: 0, model: 0, other: 0 };
	let activeRun;
	let terminalSize = "";
	let thinkingLevel = 3;
	let modelView = false;
	let followed = true;
	let programmaticTop = 0;
	let wroteGame = false;
	let contextBoundary;
	let retainedFiles = [];

	function formatTokens(value) {
		if (value < 1000) return String(value);
		return `${value < 10000 ? (value / 1000).toFixed(1) : Math.round(value / 1000)}k`;
	}

	function element(tag, className, content = "") {
		const node = document.createElement(tag);
		node.className = className;
		node.textContent = content;
		return node;
	}

	function refreshAllocation() {
		const total = Object.values(allocation).reduce((sum, count) => sum + count, 0);
		const percent = (total / CONTEXT_WINDOW) * 100;
		byId("context-percent").textContent = `${percent.toFixed(1)}%`;
		byId("context-used").textContent = `${formatTokens(total)} / 272k tokens`;
		byId("context-meter").style.width = `${percent}%`;
		byId("allocation").replaceChildren(...Object.entries(allocation).map(([category, count]) => {
			const share = total ? (count / total) * 100 : 0;
			const row = element("div", `allocation-row category-${category}`);
			const bar = element("span", "meter");
			const fill = element("span", "");
			fill.style.width = `${share}%`;
			bar.setAttribute("aria-hidden", "true");
			bar.append(fill);
			row.append(element("span", "muted", category), element("span", "share", count && share < 1 ? "<1%" : `${Math.round(share)}%`), element("span", "muted count", formatTokens(count)), bar);
			return row;
		}));
	}

	function scrollTranscript(top) {
		conversation.scrollTop = top;
		programmaticTop = conversation.scrollTop;
	}

	function followTranscript() {
		if (followed) scrollTranscript(conversation.scrollHeight);
	}

	function renderBody(block, text) {
		if (!block.classList.contains("is-response") || modelView) {
			block.textContent = text;
			return;
		}
		const parts = text.split("`");
		block.replaceChildren(...parts.map((part, index) =>
			index % 2 === 0 ? document.createTextNode(part) : element("code", "", part),
		));
	}

	function setTokens(record, count) {
		record.counter.textContent = `~${formatTokens(count)} tok`;
		allocation[record.category] += count - record.count;
		record.count = count;
		refreshAllocation();
	}

	function appendBlock(category, title, label, text, tokens = Math.ceil(text.length / 4)) {
		const block = element("article", `block category-${category}`);
		block.dataset.category = category;
		const head = element("div", "block-header");
		const subtitle = element("span", "block-label", label);
		const counter = element("span", "block-count");
		const heading = element("strong", "block-title", title);
		head.append(heading, subtitle, counter);
		const body = element("div", "block-body");
		if (category === "user" || category === "model") block.classList.add("primary");
		if (title === "MODEL RESPONSE") body.classList.add("is-response");
		if (!text) body.hidden = true;
		body.dataset.text = text;
		renderBody(body, text);
		block.append(head, body);
		transcript.append(block);
		const record = { category, block, body, heading, subtitle, counter, count: 0 };
		setTokens(record, tokens);
		followTranscript();
		return record;
	}

	function stopRun(message = "") {
		if (!activeRun) return;
		activeRun.abort();
		activeRun = undefined;
		terminal.classList.remove("busy");
		for (const animation of transcript.getAnimations({ subtree: true })) animation.cancel();
		for (const label of transcript.querySelectorAll(".streaming")) {
			label.classList.remove("streaming");
			label.textContent = label.dataset.heading;
		}
		status.textContent = message;
	}

	function startRun() {
		activeRun = new AbortController();
		terminal.classList.add("busy");
		status.textContent = "";
		return activeRun.signal;
	}

	async function pause(ms, signal) {
		if (signal.aborted) return false;
		if (!MOTION.matches) {
			await new Promise((resolve) => {
				const finish = () => {
					window.clearTimeout(timer);
					signal.removeEventListener("abort", finish);
					resolve();
				};
				const timer = window.setTimeout(finish, ms);
				signal.addEventListener("abort", finish, { once: true });
			});
		}
		return !signal.aborted;
	}

	function updateTerminalTitle() {
		const name = shell.hidden ? "Kashicode" : "kashi — zsh";
		terminalTitle.textContent = terminalSize ? `${name} — ${terminalSize}` : name;
	}

	function showShell(visible) {
		shell.hidden = !visible;
		codingScreen.hidden = visible;
		updateTerminalTitle();
	}

	async function playShellBoot(signal) {
		const command = "kashicode";
		shellCommand.textContent = "";
		shellCursor.hidden = false;
		shellStarting.hidden = true;
		showShell(true);
		if (!(await pause(620, signal))) return false;
		for (let length = 1; length <= command.length; length += 1) {
			shellCommand.textContent = command.slice(0, length);
			if (length < command.length && !(await pause(42, signal))) return false;
		}
		if (!(await pause(330, signal))) return false;
		shellCursor.hidden = true;
		shellStarting.hidden = false;
		return pause(420, signal);
	}

	async function think(heading, text, signal) {
		const record = appendBlock("thinking", "THINKING", heading, text);
		if (MOTION.matches) return record;
		record.subtitle.classList.add("streaming");
		record.subtitle.dataset.heading = heading;
		for (const frame of SPINNER.slice(0, 5)) {
			record.subtitle.textContent = `${frame} ${heading}.`;
			if (!(await pause(120, signal))) return;
		}
		record.subtitle.classList.remove("streaming");
		record.subtitle.textContent = heading;
		return record;
	}

	async function callTool(name, args, resultText, signal) {
		if (signal.aborted) return;
		const fileOperation = name === "read" || name === "edit";
		const label = args.path ? `${name} · ${args.path.split("/").at(-1)}` : name;
		const call = appendBlock(name === "edit" ? "files" : "tools", "TOOL CALL", label, JSON.stringify({ name, arguments: args }, null, 2));
		if (!(await pause(260, signal))) return;
		const result = appendBlock(fileOperation ? "files" : "tools", "TOOL RESULT", label, resultText);
		if (!(await pause(360, signal))) return;
		return { call, result };
	}

	async function changeContext({ files, retire, promote, update }, signal) {
		const animate = !MOTION.matches;
		if (animate) {
			for (const { block } of retire) {
				block.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(-12px)" }], {
					duration: 200, easing: "ease-in", fill: "forwards",
				});
			}
			if (!(await pause(200, signal))) return;
		}

		// Animate the same blocks from their previous screen positions after changing their DOM order.
		const previous = animate
			? new Map(Array.from(transcript.children, (block) => [block, block.getBoundingClientRect()]))
			: undefined;
		for (const record of retire) {
			allocation[record.category] -= record.count;
			record.block.remove();
		}
		if (promote) {
			promote.result.heading.textContent = "FILE CONTEXT";
			promote.result.subtitle.textContent = "arcade/" + promote.path;
		}
		if (update) {
			update.body.dataset.text = TETRIS_UPDATED;
			renderBody(update.body, TETRIS_UPDATED);
			setTokens(update, Math.ceil(TETRIS_UPDATED.length / 4));
		}
		let anchor = contextBoundary.block;
		for (const { block } of files.toReversed()) {
			if (block.nextElementSibling !== anchor) transcript.insertBefore(block, anchor);
			anchor = block;
		}
		retainedFiles = files;
		refreshAllocation();

		if (animate && followed) {
			const top = files[0].block.getBoundingClientRect().top - conversation.getBoundingClientRect().top;
			if (top < 0) scrollTranscript(conversation.scrollTop + top - 5);
		}
		if (!previous) return;
		const viewport = conversation.getBoundingClientRect();
		for (const [block, before] of previous) {
			if (!block.isConnected) continue;
			const after = block.getBoundingClientRect();
			const delta = before.top - after.top;
			const outside = (box) => box.bottom < viewport.top || box.top > viewport.bottom;
			if (Math.abs(delta) < 1 || (outside(before) && outside(after))) continue;
			const retained = files.some((file) => file.block === block);
			const offset = Math.max(-viewport.height, Math.min(delta, viewport.height));
			block.animate([
				{ transform: `translateY(${offset}px)`, zIndex: retained ? 2 : 0 },
				{ transform: "translateY(0)", zIndex: retained ? 2 : 0 },
			], { duration: retained ? 560 : 380, easing: "cubic-bezier(.2,.75,.2,1)" });
			if (retained) {
				block.animate([{ boxShadow: "inset 0 0 0 1px #76a7d8" }, { boxShadow: "none" }], 760);
			}
		}
		await pause(800, signal);
	}

	async function repairArcade(signal) {
		const rulesThought = await think("Checking the arcade rules", "Find the shared controls and reset behavior before changing the game.", signal);
		const rules = await callTool("read", { path: ARCADE + "RULES.md" }, RULES, signal);
		if (!rules) return;
		await changeContext({
			files: [rules.result],
			retire: [...retainedFiles, rules.call, rulesThought],
			promote: { result: rules.result, path: "RULES.md" },
		}, signal);
		if (signal.aborted) return;

		const styleThought = await think("Matching the arcade style", "Borrow the existing palette and board framing from Snake.", signal);
		const style = await callTool("read", { path: ARCADE + "snake.html" }, SNAKE_STYLE, signal);
		if (!style) return;
		await changeContext({
			files: [rules.result, style.result], retire: [style.call],
			promote: { result: style.result, path: "snake.html" },
		}, signal);
		if (signal.aborted) return;

		const starterThought = await think("Checking the Tetris starter", "Find the main loop and state before wiring pause and restart.", signal);
		const starter = await callTool("read", { path: OUTPUT_PATH }, TETRIS_STARTER, signal);
		if (!starter) return;
		await changeContext({
			files: [starter.result, rules.result, style.result],
			retire: [starter.call, styleThought],
			promote: { result: starter.result, path: "tetris.html" },
		}, signal);
		if (signal.aborted) return;

		const editThought = await think("Wiring pause and restart", "Use the rules for the key bindings and apply Snake's palette to the board.", signal);
		const edit = await callTool("edit", {
			path: OUTPUT_PATH, oldText: TETRIS_STARTER, newText: TETRIS_UPDATED,
		}, "Updated ~/Desktop/arcade/tetris.html", signal);
		if (!edit) return;
		wroteGame = true;
		await changeContext({
			files: [rules.result, starter.result],
			retire: [style.result, starterThought, editThought],
			update: starter.result,
		}, signal);
		if (signal.aborted) return;

		await think("Checking pause and restart", "Verify that pause freezes gravity, resume advances it, and restart clears the board and score.", signal);
		await callTool("bash", { command: "node ~/Desktop/arcade/check-controls.mjs ~/Desktop/arcade/tetris.html" }, "PASS pause freezes gravity\nPASS resume advances gravity\nPASS restart clears board and score\nPASS no external assets", signal);
	}

	async function respond(text, signal) {
		const record = appendBlock("model", "MODEL RESPONSE", `openai/${modelName}`, "");
		record.body.hidden = false;
		const chunks = text.match(/\S+\s*/g) ?? [];
		let shown = "";
		for (let index = 0; index < chunks.length; index += 3) {
			if (!(await pause(32, signal))) return;
			shown += chunks.slice(index, index + 3).join("");
			record.body.dataset.text = shown;
			renderBody(record.body, shown);
			followTranscript();
		}
		setTokens(record, Math.ceil(text.length / 4));
	}

	async function runPrompt(prompt, signal) {
		const user = appendBlock("user", "USER PROMPT", "user", prompt);
		contextBoundary ??= user;
		const arcadeTask = /\btetris\b/i.test(prompt) && /\b(write|create|make|build|finish|fix)\b/i.test(prompt);
		if (arcadeTask) {
			await repairArcade(signal);
			if (signal.aborted) return;
		}
		const response = arcadeTask ? RESPONSE : followUp(prompt);
		await respond(response, signal);
		if (!signal.aborted) stopRun("Response complete");
	}

	function followUp(prompt) {
		if (!wroteGame) return "What would you like me to change in the arcade folder?";
		if (/\b(open|run|play|where|file|offline)\b/i.test(prompt)) return "Open `~/Desktop/arcade/tetris.html` in your browser. It runs offline and needs no installation.";
		if (/\b(keys|controls|rotate|move|pause|restart)\b/i.test(prompt)) return "Use the arrow keys to move and rotate, Space to hard-drop, P to pause or resume, and R to restart.";
		return "The game is in `~/Desktop/arcade/tetris.html`. What would you like to change?";
	}

	function resizeInput() {
		input.style.height = "auto";
		if (input.value) input.style.height = `${input.scrollHeight}px`;
	}

	function setInput(value, { scripted = false } = {}) {
		input.value = value;
		send.hidden = scripted || !value.trim();
		resizeInput();
		if (scripted) input.scrollTop = input.scrollHeight;
	}

	function updateMenu() {
		const value = input.value.toLowerCase().trim();
		const matches = value.startsWith("/") ? Object.entries(commands).filter(([name]) => name.startsWith(value)) : [];
		menu.replaceChildren(...matches.map(([name, [description, action]]) => {
			const button = element("button", "", `${name}  ${description}`);
			button.type = "button";
			button.addEventListener("click", () => {
				setInput("");
				updateMenu();
				action();
			});
			return button;
		}));
		menu.hidden = matches.length === 0;
	}

	function submit() {
		const value = input.value.trim();
		if (!value) return;
		const command = Object.hasOwn(commands, value) ? commands[value] : undefined;
		if (activeRun && !command) return;
		setInput("");
		updateMenu();
		if (command) {
			command[1]();
		} else if (value.startsWith("/")) {
			status.textContent = "Unknown command";
		} else {
			followed = true;
			void runPrompt(value, startRun());
		}
	}

	async function reset(replay) {
		stopRun();
		setInput("");
		updateMenu();
		transcript.replaceChildren();
		wroteGame = false;
		contextBoundary = undefined;
		retainedFiles = [];
		followed = false;
		for (const category of Object.keys(allocation)) allocation[category] = 0;
		for (const block of CONTEXT) appendBlock(...block);
		const signal = replay ? startRun() : null;
		if (signal && !MOTION.matches && !(await playShellBoot(signal))) return;
		showShell(false);
		scrollTranscript(0);
		if (!signal) return;

		if (!MOTION.matches) {
			if (!(await pause(300, signal))) return;
			for (let index = 0; index < PROMPT.length; index += 5) {
				if (index > 0 && !(await pause(54, signal))) return;
				setInput(PROMPT.slice(0, index + 5), { scripted: true });
			}
			if (!(await pause(210, signal))) return;
		}
		setInput("");
		followed = true;
		await runPrompt(PROMPT, signal);
	}

	function toggleModelView() {
		modelView = !modelView;
		byId("view").setAttribute("aria-pressed", String(modelView));
		const userLabel = byId("user-view");
		const modelLabel = byId("model-view");
		userLabel.classList.toggle("active", !modelView);
		modelLabel.classList.toggle("active", modelView);
		userLabel.textContent = modelView ? "user" : "USER";
		modelLabel.textContent = modelView ? "MODEL" : "model";
		for (const body of transcript.querySelectorAll(".is-response")) renderBody(body, body.dataset.text);
		followTranscript();
	}

	byId("tool-list").textContent = Object.keys(TOOLS).join("  ");
	byId("replay").addEventListener("click", () => void reset(true));
	byId("view").addEventListener("click", toggleModelView);
	conversation.addEventListener("scroll", () => {
		if (Math.abs(conversation.scrollTop - programmaticTop) < 1) return;
		followed = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 16;
	}, { passive: true });
	byId("prompt-form").addEventListener("submit", (event) => {
		event.preventDefault();
		submit();
	});
	input.addEventListener("input", () => {
		if (activeRun && !transcript.querySelector(".category-user")) stopRun();
		setInput(input.value);
		updateMenu();
	});
	document.addEventListener("keydown", (event) => {
		if (event.isComposing) return;
		const key = event.key.toLowerCase();
		if (!shell.hidden) {
			if (key === "escape") void reset(false);
			return;
		}
		if (key === "escape") {
			menu.hidden = true;
			stopRun("Interrupted");
		} else if (key === "enter" && event.target === input && !event.shiftKey) {
			event.preventDefault();
			submit();
		} else if (key === "tab" && event.target === input && event.shiftKey) {
			event.preventDefault();
			thinkingLevel = (thinkingLevel + 1) % THINKING_LEVELS.length;
			byId("thinking-level").textContent = THINKING_LEVELS[thinkingLevel];
		} else if (event.ctrlKey && ["c", "d", "r", "t", "x"].includes(key)) {
			if (key === "c" && window.getSelection()?.toString()) return;
			if (key === "x" && event.target === input && input.selectionStart !== input.selectionEnd) return;
			if (key === "d" && input.value) return;
			event.preventDefault();
			switch (key) {
				case "c":
					stopRun("Interrupted");
					setInput("");
					updateMenu();
					break;
				case "d": void reset(false); break;
				case "r":
					terminal.classList.toggle("show-detail");
					followTranscript();
					break;
				case "t": terminal.classList.toggle("hide-thinking"); break;
				case "x": toggleModelView(); break;
			}
		}
	});
	new ResizeObserver(([entry]) => {
		const { width, height } = entry.contentRect;
		const { fontSize, lineHeight } = getComputedStyle(terminal);
		const charWidth = Number.parseFloat(fontSize) * 0.602;
		terminalSize = `${Math.floor(width / charWidth)}×${Math.floor((height - 28) / Number.parseFloat(lineHeight))}`;
		updateTerminalTitle();
		resizeInput();
		followTranscript();
	}).observe(terminal);

	void reset(true);
})();
