import * as THREE from "three";
import { meta, setup, applyAction } from "./logic.js";
import { text } from "./strings.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const debugMode = params.has("debug");
const coarse = matchMedia("(pointer: coarse)");
const track = meta.track;
const TAU = Math.PI * 2;
const held = new Set();
let touchMask = 0;
let phase = "menu";
let ready = false;
let savedTick = 0;
let savedAt = 0;
let countdownAt = 0;
let lastTime = 0;
let accumulator = 0;
let bestTime = null;
let audio;
let engine;
let engineGain;
let lastEventTick = -1;
let hudAt = 0;
let frameCount = 0;
let frameWindow = 0;
let measuredFps = 0;
let storageAvailable = true;
let restoreError = false;
const STORAGE = { best: "magnet-racer:best:v1", race: "magnet-racer:race:v1" };

function storageGet(store, key) {
  try {
    return store.getItem(key);
  } catch (error) {
    storageAvailable = false;
    console.warn("Browser storage is unavailable:", error);
    return null;
  }
}
function storageSet(store, key, value) {
  try {
    store.setItem(key, value);
    return true;
  } catch (error) {
    storageAvailable = false;
    console.warn("Could not save the local race record:", error);
    $("best").textContent = text.storageError;
    return false;
  }
}
const id = "local-driver";
const storedBest = Number(storageGet(localStorage, STORAGE.best));
if (Number.isFinite(storedBest) && storedBest > 0) bestTime = storedBest;
let state = setup([id]);
const savedRace = storageGet(localStorage, STORAGE.race);
if (savedRace) {
  try {
    const saved = JSON.parse(savedRace);
    const defaults = setup([id]);
    const validFields = saved?.version === 1 && saved.state && Object.keys(defaults).every((key) =>
      typeof saved.state[key] === typeof defaults[key] &&
      (typeof defaults[key] !== "number" || Number.isFinite(saved.state[key]))
    );
    const race = saved?.state;
    if (!validFields || race.player !== id || !Number.isInteger(race.tick) || race.tick < 0 ||
      race.distance < 0 || race.distance > track.length || race.speed < 0 || race.speed > 84 ||
      race.battery < 0 || race.battery > 100 || Math.abs(race.lateral) > 8.4 ||
      !Number.isInteger(race.checkpoint) || race.checkpoint < 0 || race.checkpoint > 5 ||
      race.penalty < 0 || (race.finished && race.distance !== track.length)) {
      throw new Error("The saved race has invalid state.");
    }
    state = { ...defaults, ...race };
    savedTick = state.tick;
  } catch (error) {
    console.warn("Could not restore the saved race:", error);
    restoreError = true;
  }
}
$("motion").checked = matchMedia("(prefers-reduced-motion: reduce)").matches;
$("boost-hint").textContent = coarse.matches ? text.touchBoost : text.keyboardBoost;

function formatTime(seconds) {
  const centiseconds = Math.floor(seconds * 100);
  return `${String(Math.floor(centiseconds / 6000)).padStart(2, "0")}:${String(Math.floor(centiseconds / 100) % 60).padStart(2, "0")}.${String(centiseconds % 100).padStart(2, "0")}`;
}
function showBest() {
  $("best").textContent = !storageAvailable ? text.storageError : restoreError ? text.restoreError : bestTime ? `${text.personalBest} ${formatTime(bestTime)}` : text.firstRecord;
}
showBest();

// The banked coordinate frame drives the road, vehicle, gates, and chase camera.
const frame = {
  center: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  normal: new THREE.Vector3(),
};
const baseRight = new THREE.Vector3();
const baseNormal = new THREE.Vector3();
function rollAt(distance) {
  const s = distance % track.length;
  for (let i = 1; i < track.rolls.length; i++) {
    if (s <= track.rolls[i][0]) {
      const [a, start] = track.rolls[i - 1];
      const [b, end] = track.rolls[i];
      const t = (s - a) / (b - a);
      return start + (end - start) * (t * t * (3 - 2 * t));
    }
  }
  return 0;
}
function frameAt(distance) {
  const a = distance / track.length * TAU;
  frame.center.set(190 * Math.sin(a), 36 + 12 * Math.sin(a * 2), 190 * Math.cos(a));
  frame.tangent.set(190 * Math.cos(a), 24 * Math.cos(a * 2), -190 * Math.sin(a)).normalize();
  baseRight.set(Math.sin(a), 0, Math.cos(a));
  baseNormal.crossVectors(baseRight, frame.tangent).normalize();
  baseRight.crossVectors(frame.tangent, baseNormal).normalize();
  const roll = rollAt(distance);
  frame.right.copy(baseRight).multiplyScalar(Math.cos(roll)).addScaledVector(baseNormal, Math.sin(roll));
  frame.normal.copy(baseNormal).multiplyScalar(Math.cos(roll)).addScaledVector(baseRight, -Math.sin(roll));
  return frame;
}

let renderer;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b1b2b");
scene.fog = new THREE.FogExp2("#0b1b2b", 0.0027);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1100);
const scratch = new THREE.Vector3();
const forward = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const transform = new THREE.Object3D();
const car = new THREE.Group();
const flames = [];
const cameraPosition = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const cameraNormal = new THREE.Vector3(0, 1, 0);
const visualPosition = new THREE.Vector3();
const targetRotation = new THREE.Quaternion();

const materials = {
  road: new THREE.MeshStandardMaterial({ color: "#223b4c", roughness: 0.7, metalness: 0.55, side: THREE.DoubleSide }),
  rail: new THREE.MeshBasicMaterial({ color: "#68e9dc", side: THREE.DoubleSide }),
  stripe: new THREE.MeshBasicMaterial({ color: "#88a6b5", side: THREE.DoubleSide }),
  coral: new THREE.MeshStandardMaterial({ color: "#ff725c", roughness: 0.35, metalness: 0.45, flatShading: true }),
  black: new THREE.MeshStandardMaterial({ color: "#081520", roughness: 0.2, metalness: 0.75 }),
  glass: new THREE.MeshStandardMaterial({ color: "#8ecde0", roughness: 0.13, metalness: 0.7 }),
  amber: new THREE.MeshBasicMaterial({ color: "#ffb85c" }),
  dark: new THREE.MeshStandardMaterial({ color: "#182d3d", roughness: 0.8, metalness: 0.3 }),
};
const cube = new THREE.BoxGeometry(1, 1, 1);
function box(group, material, position, scale) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  group.add(mesh);
  return mesh;
}
function place(at, lane, height, scale) {
  const f = frameAt(at);
  forward.copy(f.tangent).negate();
  matrix.makeBasis(f.right, f.normal, forward);
  transform.position.copy(f.center).addScaledVector(f.right, lane).addScaledVector(f.normal, height);
  transform.quaternion.setFromRotationMatrix(matrix);
  transform.scale.set(...scale);
  transform.updateMatrix();
  return transform.matrix;
}
function roadRibbon(offset, width, lift, material) {
  const positions = [];
  const indices = [];
  const point = new THREE.Vector3();
  for (let s = 0; s < track.length; s += 2) {
    if (s >= track.gap[0] - 2 && s <= track.gap[1]) continue;
    const index = positions.length / 3;
    for (const at of [s, s + 2]) {
      const f = frameAt(at);
      for (const side of [-1, 1]) {
        point.copy(f.center).addScaledVector(f.right, offset + side * width / 2).addScaledVector(f.normal, lift);
        positions.push(point.x, point.y, point.z);
      }
    }
    indices.push(index, index + 2, index + 1, index + 1, index + 2, index + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  scene.add(new THREE.Mesh(geometry, material));
}
function buildWorld() {
  renderer = new THREE.WebGLRenderer({ canvas: $("world"), antialias: true, alpha: false, preserveDrawingBuffer: debugMode });
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse.matches ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  scene.add(new THREE.HemisphereLight("#b9e7ff", "#234154", 2.5));
  const sun = new THREE.DirectionalLight("#ffd1ae", 3);
  sun.position.set(-150, 250, 80);
  scene.add(sun);
  roadRibbon(0, 18, 0, materials.road);
  roadRibbon(-8.9, 0.22, 0.09, materials.rail);
  roadRibbon(8.9, 0.22, 0.09, materials.rail);
  roadRibbon(-6.7, 0.045, 0.02, materials.stripe);
  roadRibbon(6.7, 0.045, 0.02, materials.stripe);
  const markings = new THREE.InstancedMesh(cube, materials.stripe, 116);
  let markingCount = 0;
  for (let at = 5; at < track.length; at += 10) {
    if (at >= 863 && at <= 907) continue;
    markings.setMatrixAt(markingCount++, place(at, 0, 0.025, [0.09, 0.02, 2.7]));
  }
  markings.count = markingCount;
  scene.add(markings);
  const gantries = new THREE.InstancedMesh(cube, materials.rail, 18);
  const supports = new THREE.InstancedMesh(cube, materials.dark, 36);
  for (let i = 0; i < 6; i++) {
    const at = i * 200;
    gantries.setMatrixAt(i * 3, place(at, -8.8, 3.5, [0.22, 7, 0.3]));
    gantries.setMatrixAt(i * 3 + 1, place(at, 8.8, 3.5, [0.22, 7, 0.3]));
    gantries.setMatrixAt(i * 3 + 2, place(at, 0, 7, [18, 0.22, 0.3]));
  }
  for (let i = 0; i < 18; i++) {
    const at = i * track.length / 18;
    for (let j = 0; j < 2; j++) supports.setMatrixAt(i * 2 + j, place(at, j ? 8.7 : -8.7, -5, [0.4, 10, 0.6]));
  }
  scene.add(gantries, supports);
  const pads = new THREE.InstancedMesh(cube, materials.amber, track.pads.length * 4);
  track.pads.forEach(([at, lane], i) => {
    for (let j = 0; j < 4; j++) pads.setMatrixAt(i * 4 + j, place(at - 5 + j * 3, lane, 0.055, [4, 0.05, 0.9]));
  });
  scene.add(pads);
  const barriers = new THREE.InstancedMesh(cube, materials.coral, track.barriers.length);
  track.barriers.forEach(([at, lane], i) => barriers.setMatrixAt(i, place(at, lane, 0.7, [4, 1.4, 3])));
  scene.add(barriers);
  const jumpRim = new THREE.InstancedMesh(cube, materials.amber, 6);
  for (let i = 0; i < 6; i++) jumpRim.setMatrixAt(i, place(844 + i * 4, 0, 0.04, [i < 4 ? 2 + i : 18, 0.04, 0.25]));
  scene.add(jumpRim);

  const buildings = new THREE.InstancedMesh(cube, materials.dark, 180);
  const windows = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: "#456c83" }), 360);
  let seed = 73;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 180; i++) {
    const angle = random() * TAU;
    let radius = 40 + random() * 420;
    if (radius > 155 && radius < 224) radius += 100;
    const height = 8 + random() * 85;
    const width = 7 + random() * 14;
    const depth = 7 + random() * 14;
    transform.position.set(Math.sin(angle) * radius, -55 + height / 2, Math.cos(angle) * radius);
    transform.rotation.set(0, angle, 0);
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    buildings.setMatrixAt(i, transform.matrix);
    for (let j = 0; j < 2; j++) {
      transform.position.y = -53 + height * (j ? 0.75 : 0.45);
      transform.scale.set(width + 0.08, 0.8, depth + 0.08);
      transform.updateMatrix();
      windows.setMatrixAt(i * 2 + j, transform.matrix);
    }
  }
  scene.add(buildings, windows);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2200), new THREE.MeshBasicMaterial({ color: "#112638" }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -56;
  scene.add(floor);
  const grid = new THREE.GridHelper(1800, 90, "#24465a", "#18354a");
  grid.position.y = -55.8;
  scene.add(grid);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(24, 24, 16), new THREE.MeshBasicMaterial({ color: "#efd4b4", fog: false }));
  moon.position.set(-350, 170, -450);
  scene.add(moon);
  const stars = [];
  for (let i = 0; i < 380; i++) stars.push((random() - 0.5) * 1800, 180 + random() * 420, (random() - 0.5) * 1800);
  const starsGeometry = new THREE.BufferGeometry();
  starsGeometry.setAttribute("position", new THREE.Float32BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starsGeometry, new THREE.PointsMaterial({ size: 1.3, color: "#8bb6ce", fog: false })));

  box(car, materials.black, [0, 0.15, 0.1], [1.7, 0.45, 3.8]);
  box(car, materials.coral, [-0.94, 0.37, 0.05], [0.65, 0.5, 4.1]);
  box(car, materials.coral, [0.94, 0.37, 0.05], [0.65, 0.5, 4.1]);
  const nose = box(car, materials.coral, [0, 0.46, -1.25], [1.8, 0.23, 1.5]);
  nose.rotation.x = -0.15;
  const cockpit = box(car, materials.glass, [0, 0.7, -0.1], [1.15, 0.6, 1.8]);
  cockpit.rotation.x = -0.15;
  box(car, materials.black, [0, 1.02, 0.05], [0.1, 0.08, 1.7]);
  box(car, materials.coral, [0, 0.65, 1.75], [2.8, 0.18, 0.45]);
  for (const side of [-1, 1]) {
    box(car, materials.rail, [side * 1.16, 0.07, -0.15], [0.15, 0.1, 3.45]);
    box(car, materials.rail, [side * 0.94, 0.4, -2.03], [0.45, 0.08, 0.05]);
    const exhaust = new THREE.Mesh(new THREE.ConeGeometry(0.23, 1.5, 8), materials.rail);
    exhaust.position.set(side * 0.95, 0.22, 2.6);
    exhaust.rotation.x = -Math.PI / 2;
    car.add(exhaust);
    flames.push(exhaust);
  }
  scene.add(car);
  const f = frameAt(0);
  camera.position.copy(f.center).addScaledVector(f.tangent, -25).addScaledVector(f.normal, 10).addScaledVector(f.right, -15);
  lookTarget.copy(f.center);
  camera.lookAt(lookTarget);
}

function connection(textValue, isError = false) {
  $("connection").textContent = textValue;
  $("connection").classList.toggle("error", isError);
}
function saveRace() {
  if (storageSet(localStorage, STORAGE.race, JSON.stringify({ version: 1, state }))) {
    savedTick = state.tick;
    connection(state.finished ? text.saved : text.connected);
  } else {
    connection(text.storageError, true);
  }
}

function clearControls() {
  held.clear();
  touchMask = 0;
  for (const button of document.querySelectorAll("#touch button")) button.classList.remove("active");
}
function showRace() {
  $("menu").hidden = true;
  $("hud").hidden = false;
  $("pause").hidden = false;
  $("touch").hidden = !coarse.matches;
  document.body.classList.add("racing");
  $("settings").open = false;
}
function beginCountdown() {
  clearControls();
  showRace();
  phase = "countdown";
  countdownAt = performance.now();
  accumulator = 0;
}
function resumeRace() {
  clearControls();
  showRace();
  phase = "racing";
  accumulator = 0;
}
function pauseRace() {
  if (phase !== "racing" && phase !== "countdown") return;
  phase = "paused";
  clearControls();
  saveRace();
  $("menu").hidden = false;
  $("touch").hidden = true;
  $("countdown").textContent = "";
  $("headline").textContent = text.paused;
  $("description").textContent = text.pauseDescription;
  $("start").firstChild.textContent = text.resume;
  $("start").disabled = !ready;
  $("pause").hidden = true;
  document.body.classList.remove("racing");
}
function restartRace() {
  if (!ready) return;
  clearControls();
  state = setup([id]);
  restoreError = false;
  savedTick = 0;
  lastEventTick = -1;
  saveRace();
  beginCountdown();
}
function finishRace(record = true) {
  phase = "finished";
  clearControls();
  saveRace();
  const total = state.tick / 60 + state.penalty;
  const improved = !bestTime || total < bestTime;
  if (record && improved) {
    bestTime = total;
    storageSet(localStorage, STORAGE.best, String(total));
  }
  $("menu").hidden = false;
  $("touch").hidden = true;
  $("pause").hidden = true;
  $("headline").textContent = text.finished;
  $("description").textContent = `${formatTime(total)} / ${total < 27 ? text.gold : total < 33 ? text.silver : text.bronze}. ${state.crashes} ${text.recoveries}. ${record && improved ? text.newBest : text.tryAgain}`;
  $("start").firstChild.textContent = text.raceAgain;
  $("start").disabled = !ready;
  document.body.classList.remove("racing");
  showBest();
}
$("start").addEventListener("click", () => {
  if (!ready) return;
  if (state.finished) restartRace();
  else if (state.tick > 0) resumeRace();
  else beginCountdown();
});
$("pause").addEventListener("click", pauseRace);
$("contrast").addEventListener("change", () => document.body.classList.toggle("high-contrast", $("contrast").checked));

const bindings = { KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8, ShiftLeft: 16, ShiftRight: 16, Space: 32 };
window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
  if (event.code === "Escape" || event.code === "KeyP") {
    if (!event.repeat) phase === "paused" && ready ? resumeRace() : pauseRace();
    return;
  }
  if (event.code === "KeyR" && !event.repeat && (phase === "racing" || phase === "paused" || phase === "finished")) restartRace();
  if (bindings[event.code] && (phase === "racing" || phase === "countdown")) {
    event.preventDefault();
    held.add(event.code);
  }
});
window.addEventListener("keyup", (event) => held.delete(event.code));
window.addEventListener("blur", () => { clearControls(); pauseRace(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { clearControls(); pauseRace(); }
});
window.addEventListener("pagehide", saveRace);
for (const button of document.querySelectorAll("#touch button")) {
  const bit = Number(button.dataset.control);
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touchMask |= bit;
    button.classList.add("active");
  });
  const release = () => {
    touchMask &= ~bit;
    button.classList.remove("active");
  };
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
}
let gamepadStartHeld = false;
let gamepadJumpHeld = false;
function inputMask() {
  let mask = touchMask;
  for (const code of held) mask |= bindings[code] || 0;
  const pad = navigator.getGamepads?.()[0];
  if (pad) {
    if (pad.axes[0] < -0.15) mask |= 4;
    if (pad.axes[0] > 0.15) mask |= 8;
    if (pad.buttons[7]?.value > 0.1) mask |= 1;
    if (pad.buttons[6]?.value > 0.1) mask |= 2;
    if (pad.buttons[0]?.pressed) mask |= 32;
    if (pad.buttons[1]?.pressed) mask |= 16;
  }
  return mask;
}
function handleGamepadMenu() {
  const pad = navigator.getGamepads?.()[0];
  if (!pad) return;
  const start = Boolean(pad.buttons[9]?.pressed);
  const jump = Boolean(pad.buttons[0]?.pressed);
  if (start && !gamepadStartHeld) phase === "paused" && ready ? resumeRace() : pauseRace();
  if (jump && !gamepadJumpHeld && (phase === "menu" || phase === "finished") && ready) $("start").click();
  gamepadStartHeld = start;
  gamepadJumpHeld = jump;
}

async function initAudio() {
  if (!$("sound").checked) {
    if (engineGain) engineGain.gain.value = 0;
    return;
  }
  try {
    if (!audio) {
      audio = new AudioContext();
      engine = audio.createOscillator();
      engine.type = "sawtooth";
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 380;
      engineGain = audio.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter).connect(engineGain).connect(audio.destination);
      engine.start();
    }
    await audio.resume();
  } catch (error) {
    console.warn("Engine audio could not start:", error);
    $("sound").checked = false;
    connection(text.audioError, true);
  }
}
$("sound").addEventListener("change", initAudio);
function soundEvent(event) {
  if (!audio || !$("sound").checked) return;
  const note = audio.createOscillator();
  const gain = audio.createGain();
  note.frequency.setValueAtTime(event === "jump" ? 220 : event === "respawn" ? 95 : 600, audio.currentTime);
  note.frequency.exponentialRampToValueAtTime(event === "jump" ? 880 : 180, audio.currentTime + 0.22);
  gain.gain.setValueAtTime(0.05, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25);
  note.connect(gain).connect(audio.destination);
  note.start();
  note.stop(audio.currentTime + 0.26);
}

function updateHud(now) {
  if (now - hudAt < 80) return;
  hudAt = now;
  $("timer").textContent = formatTime(state.tick / 60 + state.penalty);
  $("speed").textContent = String(Math.round(state.speed * 3.6)).padStart(3, "0");
  $("gates").textContent = `${state.finished ? 6 : state.checkpoint} / 6`;
  $("charge").textContent = `${Math.round(state.battery)}%`;
  $("energy-fill").style.width = `${state.battery}%`;
  $("magnet").textContent = state.attached ? text.locked : state.magnet ? text.reconnectingMagnet : text.freeFlight;
  $("magnet").style.color = state.attached ? "" : "#ffbf74";
  $("route-progress").textContent = state.tick ? `${Math.round(state.distance / track.length * 100)}%` : text.ready;
  const a = state.distance / track.length * TAU;
  $("map-car").setAttribute("cx", String(100 + 82 * Math.sin(a)));
  $("map-car").setAttribute("cy", String(70 + 49 * Math.cos(a)));
  let notice = "";
  if (state.tick - state.eventTick < 100) notice = text.events[state.event] || "";
  else if (state.distance > 815 && state.distance < 870) notice = coarse.matches ? text.touchJumpWarning : text.jumpWarning;
  else if (state.distance > 475 && state.distance < 555) notice = text.inverted;
  else if (state.distance > 210 && state.distance < 280) notice = text.wallRide;
  else if (state.tick < 220 && phase === "racing") notice = coarse.matches ? text.touchGo : text.driveHint;
  $("notice").textContent = notice;
  if (debugMode) $("debug").textContent = `FPS ${measuredFps.toFixed(0)} / DRAWS ${renderer.info.render.calls}\nTICK ${state.tick} / SAVED ${savedTick}\nS ${state.distance.toFixed(1)} / H ${state.height.toFixed(2)}\nPHASE ${phase}`;
}
function animate(now) {
  requestAnimationFrame(animate);
  const elapsed = Math.min((now - (lastTime || now)) / 1000, 0.1);
  lastTime = now;
  frameCount += 1;
  if (now - frameWindow > 1000) {
    measuredFps = frameCount * 1000 / (now - frameWindow);
    frameCount = 0;
    frameWindow = now;
  }
  handleGamepadMenu();
  if (phase === "countdown") {
    const left = 3 - Math.floor((now - countdownAt) / 1000);
    $("countdown").textContent = left > 0 ? String(left) : text.go;
    if (now - countdownAt >= 3000) phase = "racing";
  }
  if (phase === "racing") {
    if (now - countdownAt > 3500) $("countdown").textContent = "";
    accumulator += elapsed;
    while (accumulator >= 1 / 60 && !state.finished) {
      const mask = inputMask();
      state = applyAction(state, id, { frames: [mask] });
      accumulator -= 1 / 60;
      if (state.eventTick !== lastEventTick) {
        lastEventTick = state.eventTick;
        if (state.eventTick === state.tick) soundEvent(state.event);
      }
    }
    if (now - savedAt >= 500) {
      savedAt = now;
      saveRace();
    }
    if (state.finished) finishRace();
  } else accumulator = 0;
  const f = frameAt(state.distance);
  visualPosition.copy(f.center).addScaledVector(f.right, state.lateral).addScaledVector(f.normal, 0.75 + state.height);
  car.position.copy(visualPosition);
  forward.copy(f.tangent).negate();
  matrix.makeBasis(f.right, f.normal, forward);
  targetRotation.setFromRotationMatrix(matrix);
  car.quaternion.slerp(targetRotation, 1 - Math.exp(-12 * elapsed));
  for (const flame of flames) {
    flame.scale.set(1, phase === "racing" ? 0.5 + state.speed / 50 + ((state.lastMask & 16) && state.battery > 0 ? 1 : 0) : 0.3, 1);
  }
  const driving = phase === "racing" || phase === "countdown";
  if (driving) {
    cameraPosition.copy(visualPosition).addScaledVector(f.tangent, -11 - state.speed * 0.045).addScaledVector(f.normal, 5.2);
    cameraTarget.copy(visualPosition).addScaledVector(f.tangent, 16).addScaledVector(f.normal, 1);
    cameraNormal.copy(f.normal);
  } else {
    cameraPosition.copy(visualPosition).addScaledVector(f.tangent, -19).addScaledVector(f.normal, 8.5).addScaledVector(f.right, -14);
    cameraTarget.copy(visualPosition).addScaledVector(f.tangent, 9).addScaledVector(f.right, -4);
    cameraNormal.copy(f.normal);
  }
  const smooth = 1 - Math.exp(($("motion").checked ? -16 : -6) * elapsed);
  camera.position.lerp(cameraPosition, smooth);
  lookTarget.lerp(cameraTarget, smooth);
  camera.up.lerp(cameraNormal, smooth).normalize();
  camera.lookAt(lookTarget);
  const desiredFov = driving && !$("motion").checked ? 62 + state.speed * 0.1 : 62;
  if (Math.abs(camera.fov - desiredFov) > 0.05) {
    camera.fov += (desiredFov - camera.fov) * smooth;
    camera.updateProjectionMatrix();
  }
  if (engine && engineGain) {
    engine.frequency.value = 45 + state.speed * 2.1;
    engineGain.gain.value = $("sound").checked && phase === "racing" ? 0.015 + state.speed * 0.0002 : 0;
  }
  renderer.render(scene, camera);
  updateHud(now);
}
window.addEventListener("resize", () => {
  if (!renderer) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  $("boost-hint").textContent = coarse.matches ? text.touchBoost : text.keyboardBoost;
  $("touch").hidden = !coarse.matches || (phase !== "racing" && phase !== "countdown");
});
$("world").addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  pauseRace();
  ready = false;
  $("start").disabled = true;
  connection(text.graphicsLost, true);
});

try {
  buildWorld();
  if (debugMode) {
    $("debug").hidden = false;
    window.__magnet = {
      snapshot: () => ({ ...state, phase, savedTick, fps: measuredFps, draws: renderer.info.render.calls }),
      frameAt: (s) => {
        const f = frameAt(s);
        return { normal: f.normal.toArray(), tangent: f.tangent.toArray(), roll: rollAt(s) };
      },
    };
  }
  ready = true;
  $("start").disabled = false;
  $("start").firstChild.textContent = state.finished ? text.raceAgain : state.tick > 0 ? text.resume : text.start;
  connection(storageAvailable ? text.connected : text.storageError, !storageAvailable);
  if (state.finished) finishRace(false);
  requestAnimationFrame(animate);
} catch (error) {
  console.error("Magnet Racer could not initialize:", error);
  $("headline").textContent = text.graphicsError;
  $("description").textContent = text.graphicsHelp;
  $("start").firstChild.textContent = text.unavailable;
  connection(text.graphicsHelp, true);
}
