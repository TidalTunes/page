# Kashicode Terminal Demo

This scripted browser reproduction uses the Kashicode context-block TUI and its Neon Grid palette. It follows an arcade request that uses a rules file, a styling reference, and an existing Tetris page. Read results become file context above the prompt, obsolete thinking fades out, and the retained files change order as the task moves from editing to verification. Reduced-motion playback applies the same changes immediately.

The demo uses local HTML, CSS, and JavaScript. It never invokes a model, writes a Desktop file, or executes a command. Paths, results, and token counts are sample data.

## Embedding

Serve this folder as static assets, or open `index.html` directly. The demo sizes itself to its frame.

```html
<iframe
  src="/assets/kashicode-tui-demo/index.html"
  title="Scripted Kashicode terminal demo"
  sandbox="allow-scripts"
  loading="lazy"
  style="display: block; width: 100%; aspect-ratio: 16 / 10; border: 0;"
></iframe>
```

## Controls

- The demo starts at a zsh prompt and types `kashicode` before opening the exchange. The title bar replay button and `/replay` start it again.
- Enter submits a prompt. Follow-ups about playing or controlling the game get scripted answers.
- Ctrl+R toggles block detail. Ctrl+T toggles thinking text in the detailed view.
- Ctrl+X switches response formatting between user and model views.
- Shift+Tab cycles the thinking level.
- Escape interrupts playback. `/new` clears the exchange.

Reduced-motion mode shows the exchange without playback delays. Run `node verify-demo.mjs` to check the static boundaries.
