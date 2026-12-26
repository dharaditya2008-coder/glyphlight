(() => {
'use strict';
const RAMP = ' .,:;-~=+*!?#%@08&$';
const $ = id => document.getElementById(id);
const canvas = $('screen'), msg = $('msg');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
if (!gl) { msg.textContent = 'This browser cannot run WebGL.'; return; }

const video = document.createElement('video');
Object.assign(video, { muted: true, loop: true, playsInline: true });

// ---------- Shaders: the GPU turns every pixel into its ASCII cell ----------
const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
const FRAG = `
precision highp float;
uniform sampler2D video, atlas;
uniform vec2 res, cell;
uniform vec4 box;          // video position and size on screen
uniform vec3 bg;
uniform vec3 rip[6];       // x, y, age
uniform float reveal;
const float N = ${RAMP.length}.;
void main(){
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  float glint = 0.;
  for (int i = 0; i < 6; i++) {
    vec2 d = p - rip[i].xy;
    float len = length(d) + .001, age = rip[i].z;
    float band = max(0., 1. - abs(len - age * res.y * .45) / (cell.y * 3.));
    float e = band * max(0., 1. - age);
    p -= d / len * e * cell.y;
    glint += e * .35;
  }
  vec2 id = floor(p / cell), local = fract(p / cell);
  vec2 uv = ((id + .5) * cell - box.xy) / box.zw;
  float rnd = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
  float order = id.y * cell.y / res.y * .7 + rnd * .3;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. || order > reveal) {
    gl_FragColor = vec4(bg, 1.); return;
  }
  vec2 q = cell / box.zw * .25;
  vec3 c = (texture2D(video, uv - q).rgb + texture2D(video, uv + q).rgb
          + texture2D(video, uv + vec2(q.x, -q.y)).rgb + texture2D(video, uv + vec2(-q.x, q.y)).rgb) * .25;
  float lum = dot(c, vec3(.299, .587, .114));
  float idx = floor(clamp(lum, 0., 1.) * (N - 1.) + .5);
  float ink = texture2D(atlas, vec2((idx + local.x) / N, local.y)).a;
  vec3 fg = min(c * 1.3 + .06 + glint, 1.);
  vec3 back = mix(bg, c * .25, .5);
  gl_FragColor = vec4(mix(back, fg, ink), 1.);
}`;

let U, videoTex, atlasTex, hasFrame = false;
function setup() {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  U = {};
  for (const n of ['video', 'atlas', 'res', 'cell', 'box', 'bg', 'rip', 'reveal']) U[n] = gl.getUniformLocation(prog, n);
  gl.uniform1i(U.video, 0); gl.uniform1i(U.atlas, 1);
  videoTex = texture(0); atlasTex = texture(1);
  gl.activeTexture(gl.TEXTURE1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glyphs());
  hasFrame = false;
}
function texture(unit) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  return t;
}
function glyphs() {                    // draw all characters once
  const w = 32, h = 52, c = document.createElement('canvas');
  c.width = w * RAMP.length; c.height = h;
  const g = c.getContext('2d');
  g.font = 'bold 44px Menlo, Consolas, monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  [...RAMP].forEach((ch, i) => g.fillText(ch, i * w + w / 2, h / 2));
  return c;
}

// ---------- Screen fit ----------
let fill = true, cw = 8, ch = 13;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);
  cw = Math.round(Math.max(5, Math.sqrt(w * h) / 170) * dpr);
  ch = Math.round(cw * 1.65);
}
new ResizeObserver(resize).observe(canvas);

// ---------- Background colour from the video ----------
const tiny = document.createElement('canvas'); tiny.width = tiny.height = 8;
const tg = tiny.getContext('2d', { willReadFrequently: true });
const bg = [0, 0, 0], target = [0, 0, 0];
const theme = document.querySelector('meta[name=theme-color]');
function sampleColour() {
  if (video.readyState < 2) return;
  tg.drawImage(video, 0, 0, 8, 8);
  const d = tg.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
  for (let k = 0; k < 3; k++) target[k] = sum[k] / 64 / 255 * 0.28;
  theme.content = `rgb(${target.map(v => Math.round(v * 255))})`;
}
setInterval(sampleColour, 250);

// ---------- Touch and mouse ripples ----------
const rip = new Float32Array(18).fill(9);
let next = 0, lastRipple = 0, idleTimer;
function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => video.src && !video.paused && document.body.classList.add('idle'), 3000);
}
function ripple(e) {
  wake();
  if (e.type === 'pointermove' && e.timeStamp - lastRipple < 130) return;
  lastRipple = e.timeStamp;
  const k = canvas.width / canvas.clientWidth;
  rip.set([e.clientX * k, e.clientY * k, 0], next * 3);
  next = (next + 1) % 6;
}
canvas.addEventListener('pointermove', ripple);
canvas.addEventListener('pointerdown', ripple);
addEventListener('keydown', wake);

// ---------- Loading a video ----------
let url, started = 0;
function load(file) {
  if (!file) return;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(file);      // stays on the device, nothing is uploaded
  hasFrame = false;
  msg.textContent = 'Loading…';
  video.src = url;
  video.play().catch(() => { $('play').textContent = 'Play'; });
}
video.onloadeddata = () => {
  msg.textContent = ''; started = performance.now();
  $('play').disabled = $('sound').disabled = false;
  sampleColour(); wake();
};
video.onerror = () => {
  msg.textContent = 'This video format will not play here. Try an MP4 (H.264) or WebM file.';
  $('play').disabled = $('sound').disabled = true;
};
video.onplay = () => { $('play').textContent = 'Pause'; };
video.onpause = () => { $('play').textContent = 'Play'; wake(); };
$('file').onchange = e => load(e.target.files[0]);
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); load(e.dataTransfer.files[0]); });
$('play').onclick = () => video.paused ? video.play() : video.pause();
$('fit').onclick = e => { fill = !fill; e.target.textContent = fill ? 'Show whole video' : 'Fill screen'; };
$('sound').onclick = e => { video.muted = !video.muted; e.target.textContent = video.muted ? 'Sound on' : 'Sound off'; };

// ---------- Render loop ----------
// Upload a frame to the GPU only when the video has a new one.
let fresh = true;
const hasRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
if (hasRVFC) {
  const onFrame = () => { fresh = true; video.requestVideoFrameCallback(onFrame); };
  video.requestVideoFrameCallback(onFrame);
}
let last = performance.now();
function draw(now) {
  requestAnimationFrame(draw);
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (video.readyState >= 2 && (fresh || !hasFrame || !hasRVFC)) {
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    hasFrame = true; fresh = false;
  }
  for (let i = 0; i < 3; i++) bg[i] += (target[i] - bg[i]) * Math.min(1, dt * 4);
  for (let i = 2; i < 18; i += 3) rip[i] = Math.min(9, rip[i] + dt);
  const W = canvas.width, H = canvas.height;
  const vw = video.videoWidth || W, vh = video.videoHeight || H;
  const s = (fill ? Math.max : Math.min)(W / vw, H / vh);
  gl.uniform2f(U.res, W, H);
  gl.uniform2f(U.cell, cw, ch);
  gl.uniform4f(U.box, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
  gl.uniform3fv(U.bg, bg);
  gl.uniform3fv(U.rip, rip);
  gl.uniform1f(U.reveal, hasFrame ? (now - started) / 1500 : -1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => { setup(); resize(); });
setup(); resize(); wake();
requestAnimationFrame(draw);
})();
