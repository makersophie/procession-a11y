// Procession recreation — main app logic.
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const store = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem("procession." + k)) ?? d; } catch { return d; } },
    set: (k, v) => localStorage.setItem("procession." + k, JSON.stringify(v))
  };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  // ---------- state ----------
  let settings = Object.assign({
    service: "openai", modelOpenai: LLM.MODELS.openai[0], modelHuggingface: LLM.MODELS.huggingface[0], modelLocal: "",
    localUrl: "http://localhost:1234/v1", globalSystemPrompt: "", showWelcome: true, strategy: "all", invert: false,
    serverUrl: "ws://localhost:4000", clientId: uid(), customYaml: ""
  }, store.get("settings", {}));
  const saveSettings = () => store.set("settings", settings);
  saveSettings();

  let projects = store.get("projects", []);
  let assets = store.get("assets", {});
  let project;

  function newProject(name = "New Project", code = "") {
    const p = { id: uid(), name, messages: [], code, systemPrompt: "", service: settings.service,
      model: modelFor(settings.service), otherModel: "", libraries: [], projection: null, zones: [], created: Date.now() };
    projects.push(p); saveProjects(); return p;
  }
  function modelFor(service) {
    return service === "openai" ? settings.modelOpenai : service === "huggingface" ? settings.modelHuggingface : settings.modelLocal;
  }
  function saveProjects() { store.set("projects", projects); store.set("current", project && project.id); }

  // ---------- toast ----------
  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 4000);
  }

  // ---------- sketch runner ----------
  function buildDoc(code) {
    const libs = (project.libraries || []).map(u => `<script src="${u.replace(/"/g, "&quot;")}"><\/script>`).join("");
    const usesMl5 = /ml5\./.test(code);
    const usesSound = /p5\.(Oscillator|AudioIn|FFT|Amplitude|SoundFile|Envelope|Env|Noise|PolySynth|MonoSynth|Reverb|Delay)|loadSound|userStartAudio|getAudioContext/.test(code);
    const safe = code.replace(/<\/script/gi, "<\\/script");
    const json = v => JSON.stringify(v).replace(/</g, "\\u003c");
    return `<!DOCTYPE html><html><head><meta charset="utf-8">
<script src="https://cdn.jsdelivr.net/npm/p5@1.11.3/lib/p5.min.js"><\/script>
${usesSound ? '<script src="https://cdn.jsdelivr.net/npm/p5@1.11.3/lib/addons/p5.sound.min.js"><\/script>' : ""}
${usesMl5 ? '<script src="https://unpkg.com/ml5@1/dist/ml5.min.js"><\/script>' : ""}
${libs}
<style>html,body{margin:0;padding:0;overflow:hidden;background:#000}canvas{display:block}</style></head><body>
<script>window.assets=${json(assets)};window.globals={settings:${json(settings.customYaml || "")}};
window.addEventListener('error',function(e){parent.postMessage({type:'sketch-error',message:String(e.message)},'*')});<\/script>
<script>${safe}<\/script></body></html>`;
  }
  function runSketch(code = project.code) {
    const f = $("#sketch");
    applyCustomDims();
    f.srcdoc = code ? buildDoc(code) : "<html><body style='margin:0;background:#000'></body></html>";
  }
  function applyCustomDims() {
    const f = $("#sketch");
    if (Projection.get()) return;
    const w = +settings.customW, h = +settings.customH;
    f.style.width = w ? w + "px" : "100%";
    f.style.height = h ? h + "px" : "100%";
    f.style.left = (+settings.customTx || 0) + "px";
    f.style.top = (+settings.customTy || 0) + "px";
  }
  addEventListener("message", e => {
    if (e.data && e.data.type === "sketch-error") toast("Sketch error: " + e.data.message);
  });

  // ---------- project load ----------
  function loadProject(p) {
    project = p;
    $("#project-name").textContent = p.name;
    renderMessages();
    editor.setValue(p.code || "");
    $("#project-system-prompt").value = p.systemPrompt || "";
    renderOptions();
    renderZones();
    Projection.set(p.projection);
    runSketch();
    saveProjects();
  }

  // ---------- prompt ----------
  function renderMessages() {
    const list = $("#messages-list");
    list.innerHTML = "";
    project.messages.forEach((m, i) => {
      if (m.role !== "user") return;
      const div = document.createElement("div");
      div.className = "message" + (m.pending ? " pending" : "") + (m.error ? " error" : "");
      div.textContent = m.content;
      const del = document.createElement("button");
      del.className = "msg-delete"; del.textContent = "×";
      del.onclick = () => deleteMessage(i);
      div.appendChild(del);
      list.appendChild(div);
    });
  }

  function deleteMessage(i) {
    const msgs = project.messages;
    const isLast = msgs.slice(i + 1).every(m => m.role !== "user");
    let n = 1; if (msgs[i + 1] && msgs[i + 1].role === "assistant") n = 2;
    msgs.splice(i, n);
    if (isLast) {
      const prev = [...msgs].reverse().find(m => m.code !== undefined);
      project.code = prev ? prev.code : (project.baseCode || "");
      editor.setValue(project.code); runSketch();
    }
    saveProjects(); renderMessages();
  }

  function llmMessages(prompt) {
    const sys = [LLM.BASE_SYSTEM_PROMPT, settings.globalSystemPrompt, project.systemPrompt].filter(Boolean).join("\n\n");
    const msgs = [{ role: "system", content: sys }];
    const history = project.messages.filter(m => !m.pending && !m.error);
    const codeNote = project.code ? `Here is the current sketch:\n\`\`\`javascript\n${project.code}\n\`\`\`` : "There is no sketch yet.";
    if (settings.strategy === "prompts") {
      history.filter(m => m.role === "user").forEach(m => msgs.push({ role: "user", content: m.content }));
      msgs.push({ role: "user", content: codeNote + "\n\n" + prompt });
    } else {
      const h = settings.strategy === "last" ? history.slice(-6) : history;
      h.forEach(m => msgs.push({ role: m.role, content: m.content }));
      if (settings.strategy === "last" || project.code) msgs.push({ role: "user", content: codeNote + "\n\n" + prompt });
      else msgs.push({ role: "user", content: prompt });
    }
    return msgs;
  }

  async function sendPrompt(text) {
    text = text.trim(); if (!text) return;
    const msgsForLLM = llmMessages(text);
    const m = { role: "user", content: text, pending: true, ts: Date.now() };
    project.messages.push(m); renderMessages();
    try {
      const model = project.model === "__other" ? project.otherModel : project.model;
      const reply = await LLM.chat({ service: project.service, model, messages: msgsForLLM });
      const code = LLM.extractCode(reply);
      delete m.pending;
      project.messages.push({ role: "assistant", content: reply, ts: Date.now() });
      if (code) { m.code = code; project.code = code; editor.setValue(code); runSketch(); }
      else toast(reply.slice(0, 200) || "The model returned no code.");
    } catch (err) {
      project.messages.splice(project.messages.indexOf(m), 1);
      project.messages.push({ role: "user", content: text + " — " + err.message, error: true });
      toast(err.message);
    }
    saveProjects(); renderMessages();
  }

  $("#prompt-input").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const t = e.target.innerText; e.target.innerText = "";
      sendPrompt(t);
    }
  });

  // ---------- code editor ----------
  const editor = CodeMirror.fromTextArea($("#code-editor"), { mode: "javascript", lineNumbers: true, lineWrapping: true });
  $("#btn-save-code").onclick = () => {
    const code = editor.getValue();
    const msg = $("#commit-message").value.trim() || "Edited the code by hand.";
    project.code = code;
    project.messages.push({ role: "user", content: msg, code, manual: true, ts: Date.now() });
    project.messages.push({ role: "assistant", content: "```javascript\n" + code + "\n```" });
    $("#commit-message").value = "";
    saveProjects(); renderMessages(); runSketch();
  };
  $("#btn-run-code").onclick = () => runSketch(editor.getValue());

  // ---------- tabs ----------
  $$(".tab").forEach(t => t.onclick = () => {
    $$(".tab").forEach(x => x.classList.toggle("active", x === t));
    $$(".tab-panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + t.dataset.tab));
    $("#panel").classList.remove("collapsed");
    if (t.dataset.tab === "code") setTimeout(() => editor.refresh(), 0);
    if (t.dataset.tab === "devices") refreshDevices();
    t.dataset.tab === "projection" ? Projection.show() : Projection.hide();
  });

  // ---------- breadcrumb ----------
  $("#crumb-root").onclick = () => $("#panel").classList.toggle("collapsed");
  $("#project-name").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
  $("#project-name").addEventListener("blur", e => { project.name = e.target.textContent.trim() || "New Project"; e.target.textContent = project.name; saveProjects(); });

  // ---------- header menus ----------
  function closeMenus(except) {
    $$(".menu").forEach(m => { if (m !== except) m.hidden = true; });
    $$(".hbtn[data-menu], #crumb-projects").forEach(b => b.classList.remove("open"));
  }
  function openMenu(menu, anchor) {
    const willOpen = menu.hidden;
    closeMenus();
    if (!willOpen) return;
    menu.hidden = false;
    anchor.classList.add("open");
    const r = anchor.getBoundingClientRect();
    const left = Math.min(r.left, innerWidth - menu.offsetWidth - 8);
    menu.style.left = Math.max(8, left) + "px";
    menu.style.top = r.bottom + 2 + "px";
  }
  $$(".hbtn[data-menu]").forEach(b => b.onclick = e => {
    e.stopPropagation();
    const menu = $("#menu-" + b.dataset.menu);
    if (b.dataset.menu === "favorites") renderFavorites();
    if (b.dataset.menu === "assets") renderAssets();
    openMenu(menu, b);
  });
  $("#crumb-projects").onclick = e => { e.stopPropagation(); renderProjectsMenu(); openMenu($("#menu-projects"), e.target); };
  document.addEventListener("click", e => { if (!e.target.closest(".menu")) closeMenus(); });

  function renderProjectsMenu() {
    const m = $("#menu-projects"); m.innerHTML = "<h4>Projects</h4>";
    const add = document.createElement("div"); add.className = "menu-item"; add.textContent = "+ New Project";
    add.onclick = () => { closeMenus(); loadProject(newProject()); };
    m.appendChild(add);
    [...projects].reverse().forEach(p => {
      const it = document.createElement("div"); it.className = "menu-item";
      it.textContent = p.name + (p.id === project.id ? "  (open)" : "");
      const del = document.createElement("span"); del.className = "del"; del.textContent = "×";
      del.onclick = ev => {
        ev.stopPropagation();
        projects = projects.filter(x => x !== p);
        if (p.id === project.id) loadProject(projects[projects.length - 1] || newProject());
        saveProjects(); renderProjectsMenu();
      };
      it.appendChild(del);
      it.onclick = () => { closeMenus(); loadProject(p); };
      m.appendChild(it);
    });
  }

  function loadTemplate(t) {
    const p = newProject(t.title, t.code); p.baseCode = t.code;
    saveProjects(); loadProject(p);
  }
  function renderFavorites() {
    const m = $("#menu-favorites"); m.innerHTML = "<h4>Favorites</h4>";
    TEMPLATES.forEach(t => {
      const it = document.createElement("div"); it.className = "menu-item"; it.textContent = t.title;
      it.onclick = () => { closeMenus(); loadTemplate(t); };
      m.appendChild(it);
    });
  }

  // ---------- pubsub ----------
  const channel = "BroadcastChannel" in window ? new BroadcastChannel("procession-pubsub") : null;
  function deliver(topic, data) {
    const w = $("#sketch").contentWindow;
    if (w) w.postMessage({ type: "pubsub", topic, data }, "*");
    $("#pubsub-log").textContent = `Sent “${topic}”: ${data}`;
  }
  $("#pubsub-publish").onclick = () => deliver($("#pubsub-topic").value, $("#pubsub-data").value);
  $("#pubsub-broadcast").onclick = () => {
    const topic = $("#pubsub-topic").value, data = $("#pubsub-data").value;
    deliver(topic, data);
    if (channel) channel.postMessage({ topic, data });
    if (socket && socket.readyState === 1) socket.send(JSON.stringify({ topic, data, clientId: settings.clientId }));
  };
  if (channel) channel.onmessage = e => deliver(e.data.topic, e.data.data);

  // ---------- assets ----------
  function renderAssets() {
    const ul = $("#asset-list"); ul.innerHTML = "";
    Object.keys(assets).forEach(name => {
      const li = document.createElement("li"); li.textContent = name + " ";
      const del = document.createElement("span"); del.className = "link-btn"; del.textContent = "×";
      del.onclick = () => { delete assets[name]; store.set("assets", assets); renderAssets(); };
      li.appendChild(del); ul.appendChild(li);
    });
  }
  $("#asset-input").onchange = e => {
    [...e.target.files].forEach(file => {
      const r = new FileReader();
      r.onload = () => {
        assets[file.name] = r.result;
        try { store.set("assets", assets); } catch { toast("That file is too large to keep in the browser."); delete assets[file.name]; }
        renderAssets();
      };
      r.readAsDataURL(file);
    });
    e.target.value = "";
  };

  // ---------- header actions ----------
  $("#btn-refresh").onclick = () => runSketch();
  $("#btn-toggle-ui").onclick = () => document.body.classList.toggle("ui-hidden");
  $("#btn-present").onclick = async () => {
    document.body.classList.add("presenting");
    try { await document.documentElement.requestFullscreen(); } catch {}
  };
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) document.body.classList.remove("presenting"); });
  addEventListener("keydown", e => { if (e.key === "Escape") document.body.classList.remove("presenting"); });

  $("#btn-export").onclick = () => download(project.name.replace(/[^\w\- ]/g, "") + ".procession.json", JSON.stringify(project, null, 2));
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Listen: Web Speech API dictation, each final phrase is sent as a prompt
  let recognizer = null;
  $("#btn-listen").onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast("Speech recognition isn't available in this browser. Try Chrome."); return; }
    if (recognizer) { recognizer.stop(); return; }
    recognizer = new SR(); recognizer.continuous = true; recognizer.interimResults = true;
    recognizer.onresult = e => {
      const r = e.results[e.results.length - 1];
      $("#prompt-input").innerText = r[0].transcript;
      if (r.isFinal) { $("#prompt-input").innerText = ""; sendPrompt(r[0].transcript); }
    };
    recognizer.onend = () => { recognizer = null; $("#btn-listen").classList.remove("on"); };
    recognizer.start(); $("#btn-listen").classList.add("on");
  };

  // ---------- system prompt ----------
  $("#btn-save-project-system").onclick = () => { project.systemPrompt = $("#project-system-prompt").value; saveProjects(); toast("Saved."); };

  // ---------- devices ----------
  async function refreshDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const devs = await navigator.mediaDevices.enumerateDevices();
    const fill = (sel, kind) => {
      sel.innerHTML = "";
      devs.filter(d => d.kind === kind).forEach((d, i) => sel.add(new Option(d.label || `${kind} ${i + 1}`, d.deviceId)));
    };
    fill($("#dev-video-select"), "videoinput");
    fill($("#dev-audio-select"), "audioinput");
    const list = (ul, kind) => { ul.innerHTML = ""; devs.filter(d => d.kind === kind).forEach((d, i) => { const li = document.createElement("li"); li.textContent = (d.label || `${kind} ${i + 1}`) + "  ⟲  ←  Default"; ul.appendChild(li); }); };
    list($("#set-video-list"), "videoinput");
    list($("#set-audio-list"), "audioinput");
  }
  $("#btn-stop-video").onclick = () => {
    try { $("#sketch").contentDocument.querySelectorAll("video").forEach(v => v.srcObject && v.srcObject.getTracks().forEach(t => t.stop())); } catch {}
  };

  // ---------- projection ----------
  Projection.onChange(c => { project.projection = c; saveProjects(); });
  function renderZones() {
    const box = $("#zones-list"); box.innerHTML = "";
    (project.zones || []).forEach((z, i) => {
      const row = document.createElement("div"); row.className = "row";
      const name = document.createElement("span"); name.contentEditable = "true"; name.textContent = z.name;
      name.onblur = () => { z.name = name.textContent; saveProjects(); };
      const ok = document.createElement("button"); ok.className = "small-btn"; ok.textContent = "✔︎";
      ok.onclick = () => { z.enabled = !z.enabled; ok.style.opacity = z.enabled ? 1 : .4; saveProjects(); };
      const del = document.createElement("button"); del.className = "small-btn"; del.textContent = "×";
      del.onclick = () => { project.zones.splice(i, 1); saveProjects(); renderZones(); };
      row.append(name, ok, del); box.appendChild(row);
    });
  }
  $("#btn-add-single").onclick = () => { project.zones.push({ name: "Zone " + (project.zones.length + 1), type: "single", enabled: true }); saveProjects(); renderZones(); };
  $("#btn-add-stage").onclick = () => { project.zones.push({ name: "Stage " + (project.zones.length + 1), type: "stage", enabled: true }); saveProjects(); renderZones(); };
  let previewVideo = null;
  $("#btn-toggle-video").onclick = async () => {
    if (previewVideo) { previewVideo.srcObject.getTracks().forEach(t => t.stop()); previewVideo.remove(); previewVideo = null; return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true });
      previewVideo = Object.assign(document.createElement("video"), { srcObject: s, autoplay: true, muted: true });
      Object.assign(previewVideo.style, { position: "fixed", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0, opacity: .5 });
      document.body.appendChild(previewVideo);
    } catch { toast("Camera permission was denied."); }
  };
  $("#btn-toggle-preview").onclick = () => { const f = $("#sketch"); f.style.visibility = f.style.visibility === "hidden" ? "" : "hidden"; };
  $("#btn-proj-save").onclick = () => { store.set("projection.client", project.projection); toast("Saved to client."); };
  $("#btn-proj-load").onclick = () => { const c = store.get("projection.client", null); project.projection = c; Projection.set(c); saveProjects(); };
  $("#btn-proj-reset").onclick = e => {
    const b = e.target;
    if (b.dataset.state === "idle") { b.dataset.state = "confirm"; setTimeout(() => (b.dataset.state = "idle"), 3000); return; }
    b.dataset.state = "idle"; Projection.reset();
  };
  $("#btn-proj-copy").onclick = () => {
    const others = projects.filter(p => p.id !== project.id && p.projection);
    if (!others.length) { toast("No other project has a projection matrix yet."); return; }
    const src = others[others.length - 1];
    project.projection = src.projection.map(p => [...p]); Projection.set(project.projection); saveProjects();
    toast(`Copied from “${src.name}”.`);
  };

  // ---------- options ----------
  function renderOptions() {
    $("#opt-service").value = project.service;
    const sel = $("#opt-model"); sel.innerHTML = "";
    const models = project.service === "local" ? (settings.localModels || []) : LLM.MODELS[project.service];
    models.forEach(m => sel.add(new Option(m, m)));
    sel.add(new Option("Other…", "__other"));
    if (![...sel.options].some(o => o.value === project.model)) project.model = sel.options[0].value;
    sel.value = project.model;
    $("#opt-other-model").value = project.otherModel || "";
    $("#opt-other-wrap").style.display = project.model === "__other" ? "" : "none";
    const ul = $("#lib-list"); ul.innerHTML = "";
    (project.libraries || []).forEach((u, i) => {
      const li = document.createElement("li"); li.textContent = u + " ";
      const del = document.createElement("span"); del.className = "link-btn"; del.textContent = "×";
      del.onclick = () => { project.libraries.splice(i, 1); saveProjects(); renderOptions(); runSketch(); };
      li.appendChild(del); ul.appendChild(li);
    });
  }
  $("#opt-service").onchange = e => { project.service = e.target.value; project.model = modelFor(project.service); saveProjects(); renderOptions(); };
  $("#opt-model").onchange = e => { project.model = e.target.value; saveProjects(); renderOptions(); };
  $("#opt-other-model").oninput = e => { project.otherModel = e.target.value; saveProjects(); };
  $("#btn-add-lib").onclick = () => { const u = $("#lib-url").value.trim(); if (!u) return; project.libraries.push(u); $("#lib-url").value = ""; saveProjects(); renderOptions(); runSketch(); };

  // ---------- dialogs ----------
  function openDialog(id) { $("#" + id).hidden = false; }
  $$("[data-close]").forEach(b => b.onclick = () => ($("#" + b.dataset.close).hidden = true));
  $("#btn-settings").onclick = () => { closeMenus(); openDialog("settings-dialog"); };
  $$(".subtab").forEach(t => t.onclick = () => {
    $$(".subtab").forEach(x => x.classList.toggle("active", x === t));
    $$(".subpanel").forEach(p => p.classList.toggle("active", p.id === "sub-" + t.dataset.sub));
    if (t.dataset.sub === "devices") refreshDevices();
  });

  // Welcome
  const gallery = $("#template-gallery");
  TEMPLATES.forEach(t => {
    const card = document.createElement("div"); card.className = "template-card";
    card.innerHTML = `<div class="thumb"></div><div class="title"></div>`;
    card.querySelector(".title").textContent = t.title;
    card.onclick = () => { $("#welcome-dialog").hidden = true; loadTemplate(t); };
    gallery.appendChild(card);
  });
  $("#welcome-show-at-start").checked = settings.showWelcome;
  $("#welcome-show-at-start").onchange = e => { settings.showWelcome = e.target.checked; $("#custom-show-welcome").checked = e.target.checked; saveSettings(); };
  $("#link-permissions").onclick = async e => {
    e.preventDefault();
    try { const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); s.getTracks().forEach(t => t.stop()); toast("Camera and microphone allowed."); }
    catch { toast("Permission was denied."); }
  };
  $("#link-apikey").onclick = e => { e.preventDefault(); $("#welcome-dialog").hidden = true; openDialog("settings-dialog"); };
  $("#link-more-templates").onclick = e => { e.preventDefault(); $("#welcome-dialog").hidden = true; renderFavorites(); openMenu($("#menu-favorites"), $('[data-menu="favorites"]')); e.stopPropagation(); };

  // Settings: LLM service
  function fillModelSelect(id, models, current) {
    const sel = $(id); sel.innerHTML = "";
    models.forEach(m => sel.add(new Option(m, m)));
    if (current && !models.includes(current)) sel.add(new Option(current, current));
    sel.value = current || "";
  }
  $("#set-service").value = settings.service;
  $("#set-service").onchange = e => { settings.service = e.target.value; saveSettings(); };
  $("#key-openai").value = settings.keyOpenai || "";
  $("#key-huggingface").value = settings.keyHuggingface || "";
  $("#key-ifttt").value = settings.keyIfttt || "";
  $("#url-local").value = settings.localUrl;
  fillModelSelect("#model-openai", LLM.MODELS.openai, settings.modelOpenai);
  fillModelSelect("#model-huggingface", LLM.MODELS.huggingface, settings.modelHuggingface);
  fillModelSelect("#model-local", settings.localModels || [], settings.modelLocal);
  $("#model-openai").onchange = e => { settings.modelOpenai = e.target.value; saveSettings(); };
  $("#model-huggingface").onchange = e => { settings.modelHuggingface = e.target.value; saveSettings(); };
  $("#model-local").onchange = e => { settings.modelLocal = e.target.value; saveSettings(); };
  $$("[data-eye]").forEach(el => el.onclick = () => { const i = $("#" + el.dataset.eye); i.type = i.type === "password" ? "text" : "password"; });
  $$("[data-update]").forEach(b => b.onclick = () => {
    const s = b.dataset.update;
    if (s === "openai") settings.keyOpenai = $("#key-openai").value.trim();
    if (s === "huggingface") settings.keyHuggingface = $("#key-huggingface").value.trim();
    if (s === "local") settings.localUrl = $("#url-local").value.trim();
    if (s === "ifttt") settings.keyIfttt = $("#key-ifttt").value.trim();
    saveSettings(); toast("Updated.");
  });
  $$("[data-test]").forEach(b => b.onclick = async () => {
    const s = b.dataset.test, out = $("#test-" + s);
    out.textContent = "…";
    try {
      const r = await LLM.test(s);
      out.textContent = r.ok ? "✔︎" : "✖︎";
      if (r.ok && s === "local" && r.models.length) {
        settings.localModels = r.models; if (!settings.modelLocal) settings.modelLocal = r.models[0];
        saveSettings(); fillModelSelect("#model-local", r.models, settings.modelLocal);
      }
    } catch { out.textContent = "✖︎"; }
  });

  // Settings: global system prompt
  $("#global-system-prompt").value = settings.globalSystemPrompt;
  $("#btn-save-global-system").onclick = () => { settings.globalSystemPrompt = $("#global-system-prompt").value; saveSettings(); toast("Saved."); };

  // Settings: server
  let socket = null, reconnectTimer = null;
  function connect() {
    settings.serverUrl = $("#server-url").value.trim(); saveSettings();
    try { socket = new WebSocket(settings.serverUrl); } catch (e) { $("#server-status").textContent = "Invalid URL"; return; }
    $("#server-status").textContent = "Connecting…";
    socket.onopen = () => ($("#server-status").textContent = "Connected");
    socket.onmessage = e => { try { const m = JSON.parse(e.data); if (m.topic) deliver(m.topic, m.data); } catch {} };
    socket.onclose = () => {
      $("#server-status").textContent = "Disconnected";
      if ($("#server-reconnect").checked && socket) reconnectTimer = setTimeout(connect, 5000);
    };
  }
  $("#server-url").value = settings.serverUrl;
  $("#btn-server-connect").onclick = connect;
  $("#btn-server-disconnect").onclick = () => { clearTimeout(reconnectTimer); const s = socket; socket = null; if (s) s.close(); };

  // Settings: devices
  $("#btn-devices-refresh").onclick = refreshDevices;
  $("#btn-devices-remove").onclick = refreshDevices;
  $("#btn-add-serial").onclick = async () => {
    if (!navigator.serial) { toast("Web Serial isn't available in this browser. Try Chrome."); return; }
    try {
      const port = await navigator.serial.requestPort();
      const info = port.getInfo();
      const li = document.createElement("li");
      li.textContent = `Serial device  ·  ${info.usbVendorId || "?"}:${info.usbProductId || "?"}  ·  connected`;
      $("#serial-list").appendChild(li);
    } catch {}
  };

  // Settings: custom
  $("#custom-show-welcome").checked = settings.showWelcome;
  $("#custom-show-welcome").onchange = e => { settings.showWelcome = e.target.checked; $("#welcome-show-at-start").checked = e.target.checked; saveSettings(); };
  $("#btn-show-welcome").onclick = () => { $("#settings-dialog").hidden = true; openDialog("welcome-dialog"); };
  [["#custom-w", "customW"], ["#custom-h", "customH"], ["#custom-tx", "customTx"], ["#custom-ty", "customTy"]].forEach(([id, k]) => {
    $(id).value = settings[k] ?? (k.startsWith("customT") ? 0 : "");
    $(id).onchange = e => { settings[k] = e.target.value; saveSettings(); applyCustomDims(); };
  });
  $("#client-id").value = settings.clientId;
  $("#btn-unlock-client").onclick = () => ($("#client-id").disabled = false);
  $("#btn-change-client").onclick = () => {
    const v = $("#client-id").value.trim();
    if (!/^[\w-]+$/.test(v)) { toast("Use letters, numbers, dashes and underscores only."); return; }
    settings.clientId = v; saveSettings(); location.reload();
  };
  $("#custom-yaml").value = settings.customYaml;
  $("#custom-yaml").onchange = e => { settings.customYaml = e.target.value; saveSettings(); };

  // Settings: experiments
  $$('input[name="strategy"]').forEach(r => { r.checked = r.value === settings.strategy; r.onchange = () => { settings.strategy = r.value; saveSettings(); }; });
  $("#invert-ui").checked = settings.invert;
  document.body.classList.toggle("inverted", settings.invert);
  $("#invert-ui").onchange = e => { settings.invert = e.target.checked; document.body.classList.toggle("inverted", settings.invert); saveSettings(); };
  $("#btn-export-all").onclick = () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("procession.")) data[k] = localStorage.getItem(k); }
    download("procession-data.json", JSON.stringify(data, null, 2));
  };

  // ---------- start ----------
  const currentId = store.get("current", null);
  loadProject(projects.find(p => p.id === currentId) || projects[projects.length - 1] || newProject());
  if (settings.showWelcome) openDialog("welcome-dialog");
  addEventListener("resize", () => { if (project.projection) Projection.set(project.projection); });
})();
