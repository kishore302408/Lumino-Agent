# Lumino Agent

Lumino Agent is a Next.js chat workspace with voice conversations, image and video tools, and an optional Windows desktop bridge. You can use it in a browser or run the Windows app with Electron.

## Run locally

Use Node.js 24 and npm. From the project root, run `npm ci` to install the locked dependencies, then `npm run dev` and open [the local chat](http://localhost:3000).

For optional desktop features on Windows, run `npm run agent` in a second terminal. Keep the bridge local and grant only the permissions you need. The Electron app starts its own bridge.

## Build and check

- Run `node scripts/check.cjs` for the offline checks.
- Run `npm run build` for a production web build.
- For the Windows desktop app, run `npm run build:desktop` followed by `npm run electron`. Close any other running instance first.
- Run `npm run dist` on Windows to create a local installer in `release/`.

History is stored in IndexedDB per local origin. Electron normally uses port 3211. If the port is busy, a different port can show a different history.

## Chat

* Auto checks current questions and short factual questions when no AI model is available. Web sends a short question to search services. Chat skips search. Use Shift+Enter for a new line.
* Weather uses Open-Meteo. News uses Google News RSS with India as the default edition. Other searches use DuckDuckGo HTML, Wikipedia and Google News. These services may rate-limit or change their output. Results include retrieval times. Verify important information at the source.
* Search and weather work without an AI key. Search shows excerpts when a model is unavailable. For generated replies, add a Pollinations key in Settings for the current session. The provider can charge credits. Never share keys or put them into a message.
* Connected models receive recent messages, memory and any retrieved snippets. Web search sends the search question to public services. Avoid private details.
* Optional local setup uses LUMINO_OLLAMA_MODEL for an already installed Ollama model at 127.0.0.1 on port 11434. A session key or POLLINATIONS_API_KEY takes precedence. LUMINO_MODEL overrides the hosted model ID.
* Desktop access is optional. The bridge starts with permissions off. Desktop linked means the bridge is reachable. It does not indicate internet access.
* Image and Video depend on image.pollinations.ai. Voice recognition depends on the installed browser engine and microphone support.

## Windows release

Extract the entire Windows x64 ZIP into a writable folder and run Lumino Agent.exe. The portable app is unsigned. Close other copies first. The same Windows account and port can share the installed app's history. Back up the Lumino Agent folder under roaming AppData before switching builds.

## Local chat without an API key

If Ollama is already running with a local text model, open Settings, choose Find local models and select a model for this session. This overrides hosted chat credentials. Missing models fail without switching to a cloud provider. Choose Chat to skip web search. The list excludes identified cloud entries but trusts your local Ollama service. Other features such as web, images and speech may use external services. No model or model license is included.

Use Lumino on a trusted personal computer. The local bridge trusts local processes. Do not expose the chat server or desktop bridge to other devices. The desktop build removes unused framework preview and action keys and is intended for loopback use only.
