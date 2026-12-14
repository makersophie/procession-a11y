// LLM access: OpenAI, Hugging Face router, or any OpenAI-compatible local server.
// Keys live in localStorage only, as in the original (see the Security Note in Settings).
window.LLM = (() => {
  const MODELS = {
    openai: ["gpt-5.4-mini", "gpt-5.4", "gpt-5.2", "gpt-4.1-mini", "gpt-4o-mini"],
    huggingface: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "Qwen/Qwen3-Coder-480B-A35B-Instruct", "meta-llama/Llama-3.3-70B-Instruct"],
    local: []
  };

  const BASE_SYSTEM_PROMPT = `You are Procession, an assistant that writes p5.js sketches for spatial interaction design.
The sketch runs full-screen in a browser, often projected onto a wall and driven by camera and microphone input.

Rules for every reply:
- Reply with ONE complete p5.js sketch in global mode inside a single \`\`\`javascript code block. Always return the whole sketch, never a diff.
- Use createCanvas(windowWidth, windowHeight) and include windowResized() that calls resizeCanvas(windowWidth, windowHeight).
- The background is black unless the user asks otherwise.
- p5.js 1.x, p5.sound and ml5.js v1 are loaded. For bodies use ml5.bodyPose(), for hands ml5.handPose(), for faces ml5.faceMesh(); create models in preload() and start detection with detectStart(video, callback). Scale keypoints from the 640x480 video to the canvas.
- For the webcam use createCapture(VIDEO) with size(640, 480) and hide() it unless the user wants to see it.
- Files the user uploaded are available as the global object assets, keyed by filename, with data URLs as values (use loadImage / loadSound in preload).
- Messages published from the PubSub menu arrive as window "message" events with event.data = { type: "pubsub", topic, data }.
- Keep any explanation to one or two short sentences before the code block.`;

  function settings() {
    return JSON.parse(localStorage.getItem("procession.settings") || "{}");
  }

  function endpoint(service) {
    const s = settings();
    if (service === "openai") return "https://api.openai.com/v1";
    if (service === "huggingface") return "https://router.huggingface.co/v1";
    return (s.localUrl || "http://localhost:1234/v1").replace(/\/$/, "");
  }

  function key(service) {
    const s = settings();
    if (service === "openai") return s.keyOpenai || "";
    if (service === "huggingface") return s.keyHuggingface || "";
    return s.keyLocal || "";
  }

  async function chat({ service, model, messages }) {
    const k = key(service);
    if (service !== "local" && !k) throw new Error(`No ${service === "openai" ? "OpenAI" : "Hugging Face"} API key. Add one in Settings → LLM Service.`);
    const res = await fetch(endpoint(service) + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(k ? { Authorization: "Bearer " + k } : {}) },
      body: JSON.stringify({ model, messages })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((json.error && (json.error.message || json.error)) || `Request failed (${res.status})`);
    return json.choices?.[0]?.message?.content || "";
  }

  async function test(service) {
    const k = key(service);
    let url = endpoint(service) + "/models";
    if (service === "huggingface") url = "https://huggingface.co/api/whoami-v2";
    const res = await fetch(url, { headers: k ? { Authorization: "Bearer " + k } : {} });
    if (!res.ok) return { ok: false };
    const json = await res.json().catch(() => ({}));
    return { ok: true, models: Array.isArray(json.data) ? json.data.map(m => m.id) : [] };
  }

  function extractCode(text) {
    const blocks = [...text.matchAll(/```(?:javascript|js|p5)?\s*\n([\s\S]*?)```/gi)];
    if (blocks.length) return blocks[blocks.length - 1][1].trim();
    return /function\s+(setup|draw)\s*\(/.test(text) ? text.trim() : null;
  }

  return { MODELS, BASE_SYSTEM_PROMPT, chat, test, extractCode };
})();
