// Projection mapping: drag the four corner handles (Q W E R) to warp the sketch
// with a CSS matrix3d homography. Handles show only while the Projection tab is open.
window.Projection = (() => {
  const LABELS = ["Q", "W", "E", "R"]; // top-left, top-right, bottom-right, bottom-left
  let corners = null;
  let onChange = () => {};
  const layer = () => document.getElementById("projection-handles");
  const sketch = () => document.getElementById("sketch");

  function defaults() {
    const w = innerWidth, h = innerHeight, m = 60;
    return [[m, m], [w - m, m], [w - m, h - m], [m, h - m]];
  }

  // Solve for the 3x3 homography mapping src -> dst, then embed it in a 4x4 matrix.
  function homography(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const h = solve(A, b);
    const [a, b1, c, d, e, f, g, hh] = h;
    // column-major for CSS matrix3d
    return [a, d, 0, g, b1, e, 0, hh, 0, 0, 1, 0, c, f, 0, 1];
  }

  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  function apply() {
    const s = sketch();
    if (!corners) { s.style.transform = ""; s.style.width = "100%"; s.style.height = "100%"; return; }
    const w = innerWidth, h = innerHeight;
    s.style.width = w + "px"; s.style.height = h + "px";
    const m = homography([[0, 0], [w, 0], [w, h], [0, h]], corners);
    s.style.transform = `matrix3d(${m.map(v => v.toFixed(8)).join(",")})`;
  }

  function render() {
    const L = layer();
    L.innerHTML = "";
    const pts = corners || defaults();
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("id", "projection-outline");
    svg.setAttribute("width", "100%"); svg.setAttribute("height", "100%");
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    poly.setAttribute("points", pts.map(p => p.join(",")).join(" "));
    poly.setAttribute("fill", "none"); poly.setAttribute("stroke", "#bbb");
    poly.setAttribute("stroke-dasharray", "8 6"); poly.setAttribute("stroke-width", "2");
    svg.appendChild(poly); L.appendChild(svg);
    pts.forEach((p, i) => {
      const hd = document.createElement("div");
      hd.className = "proj-handle";
      hd.style.left = p[0] + "px"; hd.style.top = p[1] + "px";
      hd.innerHTML = `<span>${LABELS[i]}</span>`;
      hd.addEventListener("pointerdown", e => startDrag(e, i));
      L.appendChild(hd);
    });
  }

  function startDrag(e, i) {
    e.preventDefault();
    if (!corners) corners = defaults();
    // Cover the sketch iframe while dragging, otherwise it swallows the pointer events.
    layer().style.pointerEvents = "auto";
    const move = ev => { corners[i] = [ev.clientX, ev.clientY]; apply(); render(); };
    const up = () => {
      layer().style.pointerEvents = "";
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); onChange(corners);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  }

  return {
    show() { layer().hidden = false; render(); },
    hide() { layer().hidden = true; },
    set(c) { corners = c ? c.map(p => [...p]) : null; apply(); if (!layer().hidden) render(); },
    get() { return corners; },
    reset() { corners = null; apply(); if (!layer().hidden) render(); onChange(null); },
    onChange(fn) { onChange = fn; }
  };
})();
