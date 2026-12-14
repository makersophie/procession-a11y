// Starter sketches for the Welcome gallery and Favorites menu.
// Titles follow the original gallery; the code is simple stand-in p5.js written for this prototype.
window.TEMPLATES = [
  {
    title: "Choreography Builder",
    code: `let path = [];
let playing = false, t = 0;

function setup() {
  createCanvas(windowWidth, windowHeight);
  textFont('sans-serif');
}

function draw() {
  background(0, 40);
  if (mouseIsPressed) { path.push([mouseX, mouseY]); playing = false; }
  if (!mouseIsPressed && path.length > 2) playing = true;
  noFill(); stroke(255, 120); strokeWeight(2);
  beginShape(); for (const p of path) vertex(p[0], p[1]); endShape();
  if (playing) {
    t = (t + 1) % path.length;
    noStroke(); fill(255, 119, 0);
    circle(path[t][0], path[t][1], 40);
  }
  fill(200); noStroke();
  text('Drag to draw a path. Release to play it back. Press C to clear.', 20, height - 20);
}

function keyPressed() { if (key === 'c' || key === 'C') { path = []; playing = false; } }
function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Body Primitives",
    code: `let video, bodyPose, poses = [], connections;

function preload() { bodyPose = ml5.bodyPose(); }

function setup() {
  createCanvas(windowWidth, windowHeight);
  video = createCapture(VIDEO); video.size(640, 480); video.hide();
  bodyPose.detectStart(video, r => poses = r);
  connections = bodyPose.getSkeleton();
}

function draw() {
  background(0);
  const sx = width / 640, sy = height / 480;
  for (const pose of poses) {
    stroke(255); strokeWeight(4);
    for (const [a, b] of connections) {
      const p = pose.keypoints[a], q = pose.keypoints[b];
      if (p.confidence > 0.2 && q.confidence > 0.2) line(p.x * sx, p.y * sy, q.x * sx, q.y * sy);
    }
    noStroke(); fill(255, 119, 0);
    for (const k of pose.keypoints) if (k.confidence > 0.2) circle(k.x * sx, k.y * sy, 16);
  }
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Effort Qualities, Move Sound Field",
    code: `let osc, started = false;

function setup() {
  createCanvas(windowWidth, windowHeight);
  osc = new p5.Oscillator('sine');
}

function draw() {
  background(0, 30);
  const f = map(mouseX, 0, width, 120, 880);
  const a = map(mouseY, height, 0, 0, 0.4);
  if (started) { osc.freq(f, 0.05); osc.amp(a, 0.05); }
  noFill(); stroke(255);
  for (let r = 20; r < 400; r += 30) circle(mouseX, mouseY, r + sin(frameCount * 0.05 + r) * 10);
  noStroke(); fill(200);
  text(started ? 'Move to change pitch (x) and volume (y).' : 'Click to start sound.', 20, height - 20);
}

function mousePressed() { if (!started) { userStartAudio(); osc.start(); started = true; } }
function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Effort Qualities, Body Stamping",
    code: `let stamps = [];

function setup() { createCanvas(windowWidth, windowHeight); background(0); }

function draw() {
  background(0, 8);
  for (const s of stamps) { noFill(); stroke(255, s.a); strokeWeight(3); rect(s.x, s.y, s.w, s.h); s.a -= 0.5; }
  stamps = stamps.filter(s => s.a > 0);
}

function mouseDragged() {
  stamps.push({ x: mouseX - 30, y: mouseY - 60, w: 60, h: 120, a: 255 });
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Getting Started",
    code: `function setup() {
  createCanvas(windowWidth, windowHeight);
}

function draw() {
  background(0, 25);
  noStroke();
  fill(255);
  circle(mouseX, mouseY, 60);
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Effort Qualities, Bound vs Free",
    code: `let pts = [];

function setup() {
  createCanvas(windowWidth, windowHeight);
  for (let i = 0; i < 300; i++) pts.push(createVector(random(width), random(height)));
}

function draw() {
  background(0, 40);
  const free = mouseX / width;
  stroke(255); strokeWeight(3);
  for (const p of pts) {
    const toMouse = createVector(mouseX - p.x, mouseY - p.y).mult(0.01 * (1 - free));
    p.add(toMouse).add(p5.Vector.random2D().mult(free * 4));
    point(p.x, p.y);
  }
  noStroke(); fill(200);
  text('Left: bound. Right: free.', 20, height - 20);
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Effort Qualities, Object Sound Field",
    code: `let objs = [];

function setup() {
  createCanvas(windowWidth, windowHeight);
  for (let i = 0; i < 6; i++) objs.push({ x: random(width), y: random(height), r: random(60, 140) });
}

function draw() {
  background(0);
  for (const o of objs) {
    const d = dist(mouseX, mouseY, o.x, o.y);
    const on = d < o.r;
    noFill(); stroke(on ? color(255, 119, 0) : 255); strokeWeight(on ? 4 : 1);
    circle(o.x, o.y, o.r * 2);
  }
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Germination",
    code: `let seeds = [];

function setup() { createCanvas(windowWidth, windowHeight); background(0); }

function draw() {
  for (const s of seeds) {
    if (s.len > 0) {
      const nx = s.x + cos(s.a) * 2, ny = s.y + sin(s.a) * 2;
      stroke(255); strokeWeight(s.len / 40);
      line(s.x, s.y, nx, ny);
      s.x = nx; s.y = ny; s.a += random(-0.15, 0.15); s.len -= 1;
      if (random() < 0.02 && seeds.length < 400) seeds.push({ x: s.x, y: s.y, a: s.a + random([-0.6, 0.6]), len: s.len * 0.7 });
    }
  }
}

function mousePressed() { seeds.push({ x: mouseX, y: mouseY, a: -HALF_PI, len: 160 }); }
function windowResized() { resizeCanvas(windowWidth, windowHeight); background(0); }`
  },
  {
    title: "Arm Raise Detector",
    code: `let video, bodyPose, poses = [];

function preload() { bodyPose = ml5.bodyPose(); }

function setup() {
  createCanvas(windowWidth, windowHeight);
  video = createCapture(VIDEO); video.size(640, 480); video.hide();
  bodyPose.detectStart(video, r => poses = r);
  textAlign(CENTER, CENTER);
}

function draw() {
  background(0);
  let raised = false;
  for (const p of poses) {
    const k = n => p.keypoints.find(q => q.name === n);
    const lw = k('left_wrist'), rw = k('right_wrist'), nose = k('nose');
    if (nose && ((lw && lw.confidence > 0.3 && lw.y < nose.y) || (rw && rw.confidence > 0.3 && rw.y < nose.y))) raised = true;
  }
  fill(raised ? color(255, 119, 0) : 80);
  textSize(min(width, height) / 6);
  text(raised ? 'ARM UP' : 'raise an arm', width / 2, height / 2);
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  },
  {
    title: "Falling Lava",
    code: `let drops = [];

function setup() { createCanvas(windowWidth, windowHeight); noStroke(); }

function draw() {
  background(0, 50);
  if (frameCount % 3 === 0) drops.push({ x: random(width), y: -20, v: random(2, 6), r: random(10, 40) });
  for (const d of drops) {
    d.y += d.v; d.v += 0.05;
    if (dist(d.x, d.y, mouseX, mouseY) < d.r + 30) d.x += (d.x < mouseX ? -6 : 6);
    fill(255, 80 + d.r * 3, 0);
    circle(d.x, d.y, d.r * 2);
  }
  drops = drops.filter(d => d.y < height + 50);
  fill(255); circle(mouseX, mouseY, 60);
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); }`
  }
];
