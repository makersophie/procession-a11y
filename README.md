# Procession: baseline recreation

This is a working recreation of the current Procession interface. It's the starting point for the accessibility redesign in the Designing for Digital Accessibility course (SVA MFA Interaction Design, Fall 2026).

It's a student project and isn't affiliated with Spatial Pixel. The original Procession is at https://procession.spatialpixel.com.

## What works

- Writing a prompt calls a real LLM and runs the p5.js sketch it returns, full screen behind the UI. You can use OpenAI, the Hugging Face router, or any OpenAI-compatible local server.
- Prompt history is stored per project. Deleting the most recent prompt rolls back to the previous sketch.
- The Code Editor uses CodeMirror. You can edit, run, and save with a commit message.
- The other project tabs work too:
  - **System Prompt:** per project, plus a global one in Settings.
  - **Devices:** camera and microphone lists, and "Stop all video".
  - **Projection:** drag the Q/W/E/R corners to warp the sketch, then save or load the result to this browser.
  - **Options:** service, model, and project libraries.
- Header menus:
  - **Projects:** click "Projects" in the breadcrumb to open it.
  - **Favorites:** starter templates.
  - **PubSub:** messages are posted to the sketch, and Broadcast sends them to other tabs or a server.
  - **Assets:** uploaded files are available to the sketch as `assets["name"]`.
  - **About**
- Settings has all seven tabs. Keys are stored in localStorage. You can Test each connection, connect to a Procession server over WebSocket, change the prompting strategy, invert the UI, and export all data.
- Welcome dialog with the template gallery, Present (full screen), Refresh, Toggle UI, Export, and Listen (Web Speech API).

## Kept on purpose

The audited accessibility problems are deliberately left in place, so the redesign has an honest "before" to change:

- The prompt input is an unlabeled `contenteditable` with no border.
- History is shown newest-first with `column-reverse`, so screen readers read it bottom-up.
- Delete and close buttons are named "×", and the delete button only appears on hover.
- Clicking "Procession" toggles the panel.
- UI text sits directly on the sketch with transparent buttons.
- The project name is an unlabeled editable field inside the breadcrumb.
- Template cards are `div`s, and the "Click here" links are unchanged.
- Projection handles can't be used from the keyboard, and they sit under the tab bar.

## Run locally

There's no build step. Serve the folder and open it in Chrome:

```
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly also works for most features. Camera and microphone access need `localhost` or HTTPS.

## Files

- `index.html`: all markup (header, menus, tabs, dialogs)
- `css/style.css`: visual style (#000 background, #DDDDDD text, #FF7700 accent, Lexend)
- `js/app.js`: app state, projects, prompt flow, menus, dialogs, settings
- `js/llm.js`: LLM calls, base system prompt, code extraction
- `js/projection.js`: corner-pin projection (CSS `matrix3d` homography)
- `js/templates.js`: starter sketches for the Welcome gallery and Favorites
