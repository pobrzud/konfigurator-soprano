import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";

const defaults = {
  width: 220,
  height: 240,
  depth: 39,
  color: "dab",
};

const limits = {
  width: { od: 180, do: 290 },
  height: { od: 220, do: 260 },
  depth: { od: 35, do: 42 },
};

const els = {
  width: document.getElementById("width"),
  height: document.getElementById("height"),
  widthRange: document.getElementById("widthRange"),
  heightRange: document.getElementById("heightRange"),
  depth: document.getElementById("depth"),
  depthRange: document.getElementById("depthRange"),
  widthRangeText: document.getElementById("widthRangeText"),
  heightRangeText: document.getElementById("heightRangeText"),
  depthRangeText: document.getElementById("depthRangeText"),
  colorCorpus: document.getElementById("colorCorpus"),
  colorFronts: document.getElementById("colorFronts"),
  colorBack: document.getElementById("colorBack"),
  tilesCorpus: document.getElementById("tilesCorpus"),
  tilesFronts: document.getElementById("tilesFronts"),
  tilesBack: document.getElementById("tilesBack"),
  handleChoice: document.getElementById("handleChoice"),
  tilesHandles: document.getElementById("tilesHandles"),
  canvas: document.getElementById("view3d"),
  view2d: document.getElementById("view2d"),
  caption: document.getElementById("caption"),
  status: document.getElementById("status"),
  note: document.getElementById("note"),
  reset: document.getElementById("reset"),
  measureLabel: document.getElementById("measureLabel"),
  show3d: document.getElementById("show3d"),
  show2d: document.getElementById("show2d"),
  stage3d: document.getElementById("stage3d"),
  stage2d: document.getElementById("stage2d"),
  openDoors: document.getElementById("openDoors"),
  openDrawers: document.getElementById("openDrawers"),
  closeMotion: document.getElementById("closeMotion"),
  motionSwitch: document.getElementById("motionSwitch"),
  ledToggle: document.getElementById("ledToggle"),
  tilesLed: document.getElementById("tilesLed"),
};

let ledEnabled = true;
const WIDTH_BASE_MM = 2200;
const WIDTH_LEFT_END = 438;
const WIDTH_RIGHT_START = 1762;
const WIDTH_MIDDLE = 1324;

let viewMode = "3d";

let catalog = { domyslny: defaults.color, kolory: [] };
let colorCodes = {
  L28: { id: "l28", nazwa: "L28", opis: "czarny", kod: "L28", typ: "solid", wartosc: "#333333" },
  L29: { id: "grafit", nazwa: "L29", opis: "grafitowy", kod: "L29", typ: "solid", wartosc: "#444444" },
  L27: { id: "l27", nazwa: "L27", opis: "kremowy biały", kod: "L27", typ: "solid", wartosc: "#ece8e1" },
  D12: { id: "dab", nazwa: "D12", opis: "dąb", kod: "D12", typ: "wood", plik: "dane1/SOPRANO_Zabudowa_220x240/textures/H1698.jpg" },
  D00: { id: "h1319", nazwa: "D00", opis: "dąb tyłu", kod: "D00", typ: "wood", plik: "dane1/SOPRANO_Zabudowa_220x240/textures/H1319.jpg" },
};
let model = null;
let handleCatalog = {};
let bodyMeshesReady = false;
let handleCatalogReady = false;
const handleGeometryCache = new Map();
const FULL_HANDLE_FRONTS = ["SOPRANO_1241", "SOPRANO_1202", "SOPRANO_1203", "SOPRANO_1204", "SOPRANO_1209", "SOPRANO_1214"];
const FRAME_HANDLE_FRONTS = ["SOPRANO_1242", "SOPRANO_1231"];
let furniture = null;
let stand = null;
let articleRoot = null;
let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let material = null;
let framed = false;
let measureMode = false;
let measurePicks = [];
let measureLine = null;
let measurePoints = null;
let view2dRects = [];
let view2dMap = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const panels = [];
const handleMeshes = [];
const motions = [];
const motionClock = new THREE.Clock();
let motionPointer = null;
const TILE_U = 1600;
const TILE_V = 1120;
const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function colorById(id) {
  return catalog.kolory.find((item) => item.id === id) || catalog.kolory[0];
}

function colorSelects() {
  return [els.colorCorpus, els.colorFronts, els.colorBack].filter(Boolean);
}

function codedColor(code) {
  const item = colorCodes[code] || {};
  return {
    id: item.id,
    nazwa: item.nazwa || item.kod || code,
    opis: item.opis || "",
    kod: item.kod || code,
    typ: item.typ || "solid",
    wartosc: item.wartosc,
    plik: item.plik,
  };
}

function graphiteColor() {
  return codedColor("L29");
}

function l27Color() {
  return codedColor("L27");
}

function l28Color() {
  return codedColor("L28");
}

function d12Color() {
  return codedColor("D12");
}

function d00Color() {
  return codedColor("D00");
}

function isBlackPart(part) {
  return part.dxfMaterial === "Anodized - Black" || part.kolor === "#0a0a0a";
}

function frontSettingColor() {
  const base = colorById(catalog.domyslny || defaults.color);
  return {
    id: "front",
    nazwa: base.nazwa,
    kod: base.id === "dab" ? "D12" : (base.kod || base.nazwa),
    typ: base.typ,
    plik: base.plik,
    wartosc: base.wartosc,
  };
}

function colorCode(item) {
  if (item.kod) return item.kod;
  if (item.id === "h1319") return "D00";
  if (item.id === "dab") return "D12";
  if (item.id === "buk") return "W_BEECH1";
  if (item.id === "gold") return "Glossy Gold";
  return item.nazwa;
}

function tileHost(select) {
  if (select === els.colorCorpus) return els.tilesCorpus;
  if (select === els.colorFronts) return els.tilesFronts;
  return els.tilesBack;
}

function colorsForSelect(select) {
  if (select === els.colorFronts) return [graphiteColor(), l27Color()];
  if (select === els.colorCorpus) return [l28Color()];
  if (select === els.colorBack) return [d00Color(), d12Color()];
  return catalog.kolory;
}

function paintTiles(select) {
  const host = tileHost(select);
  if (!host) return;
  host.querySelectorAll(".color-tile").forEach((tile) => {
    tile.classList.toggle("on", tile.dataset.colorId === select.value);
  });
}

function fillColorSelect() {
  colorSelects().forEach((select) => {
    const host = tileHost(select);
    if (!host) return;
    host.innerHTML = "";
    colorsForSelect(select).forEach((item) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "color-tile";
      tile.dataset.colorId = item.id;
      const swatch = document.createElement("span");
      swatch.className = "color-swatch";
      if (item.typ === "wood" && item.plik) swatch.style.backgroundImage = "url('" + item.plik + "')";
      else swatch.style.background = item.wartosc || "#b78455";
      const code = document.createElement("span");
      code.className = "color-code";
      code.textContent = select === els.colorFronts && item.id === "front" ? colorCode(item) : (item.kod || colorCode(item));
      tile.appendChild(swatch);
      tile.appendChild(code);
      tile.addEventListener("click", () => {
        if (select.disabled || viewMode === "2d") return;
        select.value = item.id;
        paintTiles(select);
        if (select === els.colorCorpus) return;
        renderPreview(false).catch((error) => {
          els.status.textContent = error.message;
        });
      });
      host.appendChild(tile);
    });
    paintTiles(select);
  });
}

function selectedColors() {
  const fallback = catalog.domyslny || defaults.color;
  const frontChoice = els.colorFronts.value === "l27" ? l27Color() : graphiteColor();
  return {
    korpus: l28Color(),
    fronty: frontChoice,
    tyl: els.colorBack.value === "dab" || els.colorBack.value === "d12" ? d12Color() : d00Color(),
  };
}

function setColorValues(id) {
  if (els.colorCorpus) els.colorCorpus.value = "l28";
  if (els.colorBack) els.colorBack.value = "h1319";
  if (els.colorFronts) els.colorFronts.value = "grafit";
  colorSelects().forEach((select) => paintTiles(select));
}

function setColorControlsDisabled(disabled) {
  colorSelects().forEach((select) => {
    select.disabled = disabled;
    const host = tileHost(select);
    if (!host) return;
    host.querySelectorAll(".color-tile").forEach((tile) => {
      tile.disabled = disabled;
    });
  });
  if (els.tilesHandles) {
    els.tilesHandles.querySelectorAll(".color-tile").forEach((tile) => {
      if ("disabled" in tile) tile.disabled = disabled;
      tile.classList.toggle("is-disabled", disabled);
    });
  }
}

function isSidePanel(part) {
  const kod = String(part.kod || "");
  return kod === "SOPRANO_1008" || kod === "SOPRANO_1238";
}

function isOakBack(part) {
  const kod = String(part.kod || "");
  return kod === "SOPRANO_1199" || kod === "SOPRANO_1237" || part.dxfMaterial === "H1319";
}

function isFullFront(part) {
  const material = String(part.material || "");
  if (!material.endsWith("_D") && !material.endsWith("_S")) return false;
  const box = partWorldBox(part);
  const dims = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z].sort((a, b) => a - b);
  return dims[1] > 80 && dims[2] > 80;
}

function isFrontColorPart(part) {
  if (isSidePanel(part)) return true;
  if (isFullFront(part)) return true;
  return part.dxfMaterial === "Dark Gray" || part.kolor === "#444444";
}

function colorGroupOf(part) {
  const kod = String(part.kod || "");
  const material = String(part.material || "");
  if (isFrontColorPart(part)) {
    return "fronty";
  }
  if (
    isOakBack(part) ||
    kod === "SOPRANO_1175" ||
    kod === "SOPRANO_1221" ||
    (material.includes("PIL") && !material.includes("dno_szuf"))
  ) {
    return "tyl";
  }
  return "korpus";
}

function deg(value) {
  return THREE.MathUtils.degToRad(Number(value) || 0);
}

function roleOf(part) {
  if (part.rola) return part.rola;
  const mat = String(part.material || "").toUpperCase();
  if (mat.includes("SZYBA") || mat.includes("GLASS")) return "glass";
  if (mat.includes("PIL")) return "hdf";
  return "wood";
}

function grainAxis(part) {
  const dims = [part.rozmiar.x, part.rozmiar.y, part.rozmiar.z];
  const thick = dims[0] <= dims[1] && dims[0] <= dims[2] ? 0 : dims[1] <= dims[2] ? 1 : 2;
  const euler = new THREE.Euler(deg(part.obrot.x), deg(part.obrot.y), deg(part.obrot.z), "ZYX");
  const axes = [
    new THREE.Vector3(1, 0, 0).applyEuler(euler),
    new THREE.Vector3(0, 1, 0).applyEuler(euler),
    new THREE.Vector3(0, 0, 1).applyEuler(euler),
  ];
  let upright = -1;
  let align = 0;
  for (let i = 0; i < 3; i += 1) {
    if (i === thick) continue;
    const score = Math.abs(axes[i].z);
    if (score > align) {
      align = score;
      upright = i;
    }
  }
  const face = [0, 1, 2].filter((axis) => axis !== thick);
  let grain = align > 0.7 ? upright : (dims[face[0]] >= dims[face[1]] ? face[0] : face[1]);
  if (Number(part.uslojenie) === 90) grain = face[0] === grain ? face[1] : face[0];
  if (String(part.material || "").endsWith("_S")) {
    grain = face[0];
    if (Math.abs(axes[face[1]].z) < Math.abs(axes[face[0]].z)) grain = face[1];
  }
  return grain;
}

function applyBoardUVs(geometry, part) {
  const size = [part.rozmiar.x, part.rozmiar.y, part.rozmiar.z];
  const grain = grainAxis(part);
  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const face = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
    const coords = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    let uAxis = grain === face ? (face === 0 ? 1 : 0) : grain;
    if (uAxis === face) uAxis = [0, 1, 2].find((axis) => axis !== face);
    const vAxis = [0, 1, 2].find((axis) => axis !== face && axis !== uAxis);
    const u = (coords[uAxis] + size[uAxis] / 2) / Math.max(size[uAxis], 1);
    const v = (coords[vAxis] + size[vAxis] / 2) / Math.max(size[vAxis], 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function roundedSideGeometry(part) {
  const length = part.rozmiar.x;
  const depth = part.rozmiar.y;
  const thick = part.rozmiar.z;
  const radius = Math.min(Number(part.zaokraglenie.promien) || 0, thick, depth);
  const halfDepth = depth / 2;
  const halfThick = thick / 2;
  // Shape X is thickness, shape Y is depth. rotateY maps +shapeX to -Z.
  // Outer face of the left side is local +Z, so outer is shape X = -halfThick.
  // Front edge is local Y = 0, which is shape Y = -halfDepth.
  const shape = new THREE.Shape();
  shape.moveTo(halfThick, -halfDepth);
  shape.lineTo(halfThick, halfDepth);
  shape.lineTo(-halfThick, halfDepth);
  shape.lineTo(-halfThick, -halfDepth + radius);
  shape.absarc(-halfThick + radius, -halfDepth + radius, radius, Math.PI, Math.PI * 1.5, false);
  shape.lineTo(halfThick, -halfDepth);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geometry.rotateY(Math.PI / 2);
  geometry.translate(-length / 2, 0, 0);
  geometry.computeVertexNormals();
  return geometry;
}

function articleWorldMin(part) {
  const euler = new THREE.Euler(deg(part.obrot.x), deg(part.obrot.y), deg(part.obrot.z), "ZYX");
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const size = part.rozmiar;
  for (const x of [0, size.x]) {
    for (const y of [0, size.y]) {
      for (const z of [0, size.z]) {
        const corner = new THREE.Vector3(x, y, z).applyEuler(euler);
        corner.x += part.pozycja.x;
        corner.y += part.pozycja.y;
        corner.z += part.pozycja.z;
        min.min(corner);
      }
    }
  }
  return min;
}

function meshFromSat(data, part) {
  const source = data.pozycje;
  const positions = new Float32Array(source.length);
  const meshMin = [Infinity, Infinity, Infinity];
  for (let i = 0; i < source.length; i += 3) {
    meshMin[0] = Math.min(meshMin[0], source[i]);
    meshMin[1] = Math.min(meshMin[1], source[i + 1]);
    meshMin[2] = Math.min(meshMin[2], source[i + 2]);
  }
  const shift = [0, 0, 0];
  if (part) {
    const target = articleWorldMin(part);
    shift[0] = target.x - meshMin[0];
    shift[1] = target.y - meshMin[1];
    shift[2] = target.z - meshMin[2];
  }
  for (let i = 0; i < source.length; i += 3) {
    positions[i] = source[i] + shift[0];
    positions[i + 1] = source[i + 1] + shift[1];
    positions[i + 2] = source[i + 2] + shift[2];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(data.indeksy);
  geometry.computeVertexNormals();
  applySatUVs(geometry, part);
  return geometry;
}

function applySatUVs(geometry, part) {
  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const grainWorld = new THREE.Vector3(0, 0, 1);
  if (part) {
    const grain = grainAxis(part);
    const euler = new THREE.Euler(deg(part.obrot.x), deg(part.obrot.y), deg(part.obrot.z), "ZYX");
    grainWorld.set(grain === 0 ? 1 : 0, grain === 1 ? 1 : 0, grain === 2 ? 1 : 0).applyEuler(euler);
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.count; i += 1) {
    const coords = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], coords[axis]);
      max[axis] = Math.max(max[axis], coords[axis]);
    }
  }
  for (let i = 0; i < pos.count; i += 1) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const face = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
    const axes = [0, 1, 2].filter((axis) => axis !== face);
    const score = (axis) => Math.abs(axis === 0 ? grainWorld.x : axis === 1 ? grainWorld.y : grainWorld.z);
    const uAxis = score(axes[0]) >= score(axes[1]) ? axes[0] : axes[1];
    const vAxis = axes[0] === uAxis ? axes[1] : axes[0];
    const coords = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const uSpan = Math.max(max[uAxis] - min[uAxis], 1);
    const vSpan = Math.max(max[vAxis] - min[vAxis], 1);
    uv[i * 2] = (coords[uAxis] - min[uAxis]) / uSpan;
    uv[i * 2 + 1] = (coords[vAxis] - min[vAxis]) / vSpan;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

const edgeMaterial = new THREE.MeshBasicMaterial({
  color: "#4a4742",
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});

function addPanelEdges(mesh) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 42);
  const position = edges.getAttribute("position");
  const up = new THREE.Vector3(0, 1, 0);
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const direction = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 2) {
    start.fromBufferAttribute(position, i);
    end.fromBufferAttribute(position, i + 1);
    direction.subVectors(end, start);
    const length = direction.length();
    if (length < 80) continue;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, length, 5), edgeMaterial);
    tube.position.copy(start).add(end).multiplyScalar(0.5);
    tube.quaternion.setFromUnitVectors(up, direction.normalize());
    tube.userData.kind = "edge";
    tube.castShadow = false;
    tube.receiveShadow = false;
    tube.raycast = () => {};
    mesh.add(tube);
  }
  edges.dispose();
}

function cachedHandleGeometry(key, data) {
  if (handleGeometryCache.has(key)) return handleGeometryCache.get(key);
  const geometry = meshFromSat(data, null);
  handleGeometryCache.set(key, geometry);
  return geometry;
}

function makeCachedHandleLod(geometry, materialForMesh) {
  const group = new THREE.Group();
  const full = new THREE.Mesh(geometry, materialForMesh);
  const lod = new THREE.Mesh(geometry, materialForMesh);
  full.castShadow = true;
  full.receiveShadow = true;
  lod.castShadow = true;
  lod.receiveShadow = true;
  lod.visible = false;
  full.userData.lod = "full";
  lod.userData.lod = "far";
  group.add(full, lod);
  group.userData.lodPair = true;
  return group;
}

function makeLodGroup(fullData, lodData, materialForMesh, part) {
  const group = new THREE.Group();
  const full = new THREE.Mesh(meshFromSat(fullData, part), materialForMesh);
  const lod = new THREE.Mesh(meshFromSat(lodData || fullData, part), materialForMesh);
  full.castShadow = true;
  full.receiveShadow = true;
  lod.castShadow = true;
  lod.receiveShadow = true;
  lod.visible = false;
  full.userData.lod = "full";
  lod.userData.lod = "far";
  if (part) addPanelEdges(full);
  group.add(full, lod);
  group.userData.lodPair = true;
  return group;
}

function makePanel(part) {
  if (part.siatka && part.siatka.indeksy && part.siatka.indeksy.length) {
    const lod = part.lodDrugorzedny ? part.siatkaLod : part.siatka;
    const group = makeLodGroup(part.siatka, lod, material, part);
    group.traverse((node) => {
      if (!node.isMesh || node.userData.kind === "edge") return;
      node.userData.role = roleOf(part);
      node.userData.part = part;
      panels.push(node);
    });
    return group;
  }
  const sx = part.rozmiar.x;
  const sy = part.rozmiar.y;
  const sz = part.rozmiar.z;
  const geometry = part.zaokraglenie ? roundedSideGeometry(part) : new THREE.BoxGeometry(sx, sy, sz);
  applyBoardUVs(geometry, part);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(sx / 2, sy / 2, sz / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.role = roleOf(part);
  mesh.userData.part = part;
  panels.push(mesh);
  addPanelEdges(mesh);

  const pivot = new THREE.Group();
  pivot.add(mesh);
  pivot.rotation.order = "ZYX";
  pivot.rotation.set(deg(part.obrot.x), deg(part.obrot.y), deg(part.obrot.z));
  pivot.position.set(part.pozycja.x, part.pozycja.y, part.pozycja.z);
  return pivot;
}

function handleWorldBox(handle, position) {
  const mesh = handle.siatkaLod || handle.siatka || {};
  const pts = mesh.pozycje || [];
  const euler = new THREE.Euler(deg(handle.obrot.x), deg(handle.obrot.y), deg(handle.obrot.z), "ZYX");
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < pts.length; i += 3) {
    const point = new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]).applyEuler(euler);
    point.x += position.x;
    point.y += position.y;
    point.z += position.z;
    min.min(point);
    max.max(point);
  }
  return { min, max };
}

function seatedHandlePosition(handle) {
  const position = {
    x: handle.pozycja.x,
    y: handle.pozycja.y,
    z: handle.pozycja.z,
  };
  if (!model || !handle.drzwi) return position;
  const front = model.czesci.find((part) => part.kod === handle.drzwi)
    || model.czesci.find((part) => part.kod === "SOPRANO_1243" && handle.drzwi === "SOPRANO_1242")
    || model.czesci.find((part) => part.kod === "SOPRANO_1232" && handle.drzwi === "SOPRANO_1231");
  if (!front) return position;
  const frontBox = partWorldBox(front);
  const handleBox = handleWorldBox(handle, position);
  if (!Number.isFinite(handleBox.max.y)) return position;
  const buried = handleBox.max.y - frontBox.min.y;
  if (buried > 0.05) position.y -= buried;
  return position;
}

function sliceHandleBody(mesh, body) {
  const from = body.od * 3;
  const to = (body.od + body.ile) * 3;
  const source = mesh.indeksy.slice(from, to);
  const used = new Map();
  const pozycje = [];
  const indeksy = source.map((index) => {
    if (!used.has(index)) {
      used.set(index, used.size);
      pozycje.push(mesh.pozycje[index * 3], mesh.pozycje[index * 3 + 1], mesh.pozycje[index * 3 + 2]);
    }
    return used.get(index);
  });
  return { pozycje, indeksy, trojkaty: body.ile };
}

function makeHandle(handle) {
  const code = handle.nazwa || handle.kod;
  const gold = code === "U26";
  const silver = code === "U37";
  const metal = new THREE.MeshStandardMaterial({
    color: gold ? "#c6a15b" : silver ? "#d5d8dc" : "#c5c1b7",
    roughness: gold || silver ? 0.22 : 0.32,
    metalness: gold || silver ? 0.9 : 0.72,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  const group = new THREE.Group();
  if (code === "U26" && handle.siatka && handle.siatka.ciala && handle.siatka.ciala.length > 1) {
    const black = new THREE.MeshStandardMaterial({
      color: "#1c1c1c",
      roughness: 0.34,
      metalness: 0.42,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    handle.siatka.ciala.forEach((body, index) => {
      const slice = sliceHandleBody(handle.siatka, body);
      group.add(makeCachedHandleLod(cachedHandleGeometry(code + ":" + index, slice), index === 0 ? black : metal));
    });
  } else if (handle.siatka && handle.siatka.indeksy && handle.siatka.indeksy.length) {
    const meshData = handle.siatkaLod || handle.siatka;
    group.add(makeCachedHandleLod(cachedHandleGeometry(code, meshData), metal));
  } else {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(50, 16, 5), metal);
    mesh.position.set(16, 0, 2.5);
    mesh.castShadow = true;
    group.add(mesh);
  }
  const seated = seatedHandlePosition(handle);
  group.rotation.order = "ZYX";
  group.rotation.set(deg(handle.obrot.x), deg(handle.obrot.y), deg(handle.obrot.z));
  group.position.set(seated.x, seated.y, seated.z);
  group.userData.kind = "handle";
  group.userData.handle = handle;
  group.traverse((node) => {
    if (!node.isMesh) return;
    node.userData.role = "metal";
    node.userData.part = { kod: handle.drzwi || handle.id, rola: "metal", kolor: "#c5c1b7" };
    handleMeshes.push(node);
  });
  return group;
}

function makeHinge(hinge) {
  const metal = new THREE.MeshStandardMaterial({ color: "#c5c1b7", roughness: 0.32, metalness: 0.72, transparent: false, opacity: 1, depthWrite: true });
  const group = new THREE.Group();
  if (hinge.siatka && hinge.siatka.indeksy && hinge.siatka.indeksy.length) {
    group.add(makeLodGroup(hinge.siatkaLod || hinge.siatka, hinge.siatkaLod || hinge.siatka, metal, null));
  }
  group.userData.kind = "hinge";
  group.userData.hinge = hinge;
  group.traverse((node) => {
    if (!node.isMesh) return;
    node.userData.role = "metal";
    node.userData.part = { kod: hinge.nazwa || hinge.id, rola: "metal", kolor: "#c5c1b7" };
  });
  return group;
}

function handleRotation(code, frontCode) {
  const drawer = frontCode === "SOPRANO_1204" || frontCode === "SOPRANO_1209" || frontCode === "SOPRANO_1214";
  if (code === "U37") return drawer ? { x: 90, y: -90, z: 0 } : { x: 90, y: 0, z: 0 };
  return drawer ? { x: -90, y: 0, z: 180 } : { x: 90, y: -90, z: 0 };
}

function handlesForBuild(data) {
  const choice = els.handleChoice ? els.handleChoice.value : "";
  if (choice === "brak") return [];
  const base = (data.uchwyty || []).filter((handle) => !FRAME_HANDLE_FRONTS.includes(handle.drzwi));
  if ((choice !== "U26" && choice !== "U37") || !handleCatalog[choice]) return base;
  const mesh = handleCatalog[choice];
  const kept = base.filter((handle) => !FULL_HANDLE_FRONTS.includes(handle.drzwi));
  FULL_HANDLE_FRONTS.forEach((code) => {
    const source = (data.uchwyty || []).find((handle) => handle.drzwi === code);
    if (!source) return;
    kept.push({
      id: choice + "-" + code,
      nazwa: choice,
      kod: choice,
      drzwi: code,
      pozycja: { x: source.pozycja.x, y: source.pozycja.y, z: source.pozycja.z },
      obrot: handleRotation(choice, code),
      siatka: mesh,
      siatkaLod: mesh,
    });
  });
  return kept;
}

function fillHandleTiles() {
  if (!els.tilesHandles || !els.handleChoice) return;
  els.tilesHandles.innerHTML = "";
  const none = document.createElement("a");
  none.href = "#";
  none.className = "color-tile handle-none";
  none.dataset.handleId = "brak";
  none.textContent = "brak";
  none.addEventListener("click", (event) => {
    event.preventDefault();
    if (viewMode === "2d") return;
    els.handleChoice.value = "brak";
    paintHandleTiles();
    rebuildFurniture();
  });
  els.tilesHandles.appendChild(none);
  ["U26", "U37"].forEach((code) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "color-tile handle-tile";
    tile.dataset.handleId = code;
    const label = document.createElement("span");
    label.className = "color-code";
    label.textContent = code;
    const preview = document.createElement("img");
    preview.className = "handle-preview";
    preview.src = "img/uchwyt-" + code + ".png?v=u26-black-rod";
    preview.alt = "Uchwyt " + code;
    tile.appendChild(label);
    tile.appendChild(preview);
    tile.addEventListener("click", () => {
      if (viewMode === "2d") return;
      ensureHandleCatalog().then(() => {
        els.handleChoice.value = code;
        paintHandleTiles();
        rebuildFurniture();
      }).catch((error) => {
        els.status.textContent = error.message;
      });
    });
    els.tilesHandles.appendChild(tile);
  });
  paintHandleTiles();
}

function paintHandleTiles() {
  if (!els.tilesHandles || !els.handleChoice) return;
  els.tilesHandles.querySelectorAll(".color-tile").forEach((tile) => {
    tile.classList.toggle("on", tile.dataset.handleId === els.handleChoice.value);
  });
}

function rebuildFurniture() {
  if (!scene || !model) return;
  if (furniture) scene.remove(furniture);
  furniture = buildFurniture(model);
  furniture.traverse((node) => {
    if (node.isMesh) node.layers.enable(1);
  });
  scene.add(furniture);
  renderPreview(false).then(() => {
    frameSelectedHandle();
  }).catch((error) => {
    els.status.textContent = error.message;
  });
}

function buildFurniture(data) {
  panels.length = 0;
  handleMeshes.length = 0;
  motions.length = 0;
  const article = new THREE.Group();
  data.czesci.forEach((part) => {
    if (part.pomin) return;
    article.add(makePanel(part));
  });
  handlesForBuild(data).forEach((handle) => {
    article.add(makeHandle(handle));
  });
  (data.zawiasy || []).forEach((hinge) => {
    article.add(makeHinge(hinge));
  });
  articleRoot = article;
  setupMotion();
  addLedLighting(article);
  rememberWidthLayout();
  applyLedVisibility();

  stand = new THREE.Group();
  stand.rotation.x = -Math.PI / 2;
  stand.add(article);

  const root = new THREE.Group();
  root.add(stand);
  return root;
}

const DOOR_ASSEMBLIES = [
  { id: "left-low", codes: ["SOPRANO_1241"], handles: ["SOPRANO_1241"] },
  { id: "left-high", codes: ["SOPRANO_1240", "SOPRANO_1243", "SOPRANO_1244", "SOPRANO_1245", "SOPRANO_1246"], handles: ["SOPRANO_1242"] },
  { id: "mid-left", codes: ["SOPRANO_1202"], handles: ["SOPRANO_1202"] },
  { id: "mid-right", codes: ["SOPRANO_1203"], handles: ["SOPRANO_1203"] },
  { id: "right", codes: ["SOPRANO_1232", "SOPRANO_1233", "SOPRANO_1234", "SOPRANO_1235", "SOPRANO_1236"], handles: ["SOPRANO_1231"] },
];

function panelRootForPart(part) {
  const mesh = panels.find((item) => item.userData.part === part && item.userData.lod !== "far")
    || panels.find((item) => item.userData.part === part);
  if (!mesh || !articleRoot) return null;
  let node = mesh;
  while (node.parent && node.parent !== articleRoot) node = node.parent;
  return node.parent === articleRoot ? node : null;
}

function unionPartBox(parts) {
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  parts.forEach((part) => {
    const box = partWorldBox(part);
    min.min(box.min);
    max.max(box.max);
  });
  return { min, max };
}

function attachToMotion(group, objects) {
  articleRoot.updateMatrixWorld(true);
  group.updateMatrixWorld(true);
  objects.forEach((object) => {
    if (object) group.attach(object);
  });
}

function setupMotion() {
  if (!articleRoot || !model) return;
  const partsByCode = new Map(model.czesci.map((part) => [part.kod, part]));
  const used = new Set();

  DOOR_ASSEMBLIES.forEach((assembly) => {
    const parts = assembly.codes.map((code) => partsByCode.get(code)).filter((part) => part && !part.pomin);
    if (!parts.length) return;
    const box = unionPartBox(parts);
    const satBoxes = parts.map((part) => part.sat).filter((sat) => sat && sat.min && sat.max);
    const satMinX = satBoxes.length ? Math.min(...satBoxes.map((sat) => sat.min[0])) : box.min.x;
    const satMaxX = satBoxes.length ? Math.max(...satBoxes.map((sat) => sat.max[0])) : box.max.x;
    const satMinZ = satBoxes.length ? Math.min(...satBoxes.map((sat) => sat.min[2])) : box.min.z;
    const satMaxZ = satBoxes.length ? Math.max(...satBoxes.map((sat) => sat.max[2])) : box.max.z;
    const cups = (model.zawiasy || []).filter((hinge) => {
      const name = String(hinge.nazwa || "");
      if (!name.includes("75T")) return false;
      const pos = hinge.pozycja || {};
      if (!(pos.z >= satMinZ - 30 && pos.z <= satMaxZ + 30 && pos.x >= satMinX - 18 && pos.x <= satMaxX + 18)) return false;
      if (assembly.id === "left-low") return pos.x <= (satMinX + satMaxX) / 2;
      return true;
    });
    const hingeSatX = cups.length
      ? cups.reduce((sum, hinge) => sum + hinge.pozycja.x, 0) / cups.length
      : (assembly.id === "left-low" || (satMinX + satMaxX) / 2 < 1100 ? satMinX : satMaxX);
    const left = assembly.id === "left-low" ? true : hingeSatX <= (satMinX + satMaxX) / 2;
    const anchor = parts[0];
    const hingeX = anchor.sat && anchor.sat.min
      ? hingeSatX + (articleWorldMin(anchor).x - anchor.sat.min[0])
      : hingeSatX;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, box.max.y, 0);
    pivot.userData.motionId = assembly.id;
    articleRoot.add(pivot);

    const objects = parts.map((part) => panelRootForPart(part));
    articleRoot.children.slice().forEach((child) => {
      if (child.userData.kind === "handle" && assembly.handles.includes(child.userData.handle.drzwi)) objects.push(child);
      if (child.userData.kind === "hinge" && cups.includes(child.userData.hinge)) objects.push(child);
    });
    attachToMotion(pivot, objects);
    const codes = new Set(assembly.codes.concat(assembly.handles));
    codes.forEach((code) => used.add(code));
    motions.push({
      id: assembly.id,
      kind: "door",
      group: pivot,
      codes,
      current: 0,
      target: 0,
      openAngle: left ? -Math.PI / 2 : Math.PI / 2,
    });
  });

  model.czesci.filter((part) => String(part.material || "").endsWith("_S")).forEach((front) => {
    const frontBox = partWorldBox(front);
    const drawerParts = model.czesci.filter((part) => {
      if (part.pomin || part === front) return false;
      if (!isDrawerPart(part) || String(part.material || "").endsWith("_S")) return false;
      const box = partWorldBox(part);
      return box.min.z < frontBox.max.z && frontBox.min.z < box.max.z;
    });
    const group = new THREE.Group();
    group.userData.motionId = front.kod;
    articleRoot.add(group);
    const objects = [panelRootForPart(front)].concat(drawerParts.map((part) => panelRootForPart(part)));
    articleRoot.children.slice().forEach((child) => {
      if (child.userData.kind === "handle" && child.userData.handle.drzwi === front.kod) objects.push(child);
    });
    attachToMotion(group, objects);
    const codes = new Set([front.kod].concat(drawerParts.map((part) => part.kod)));
    codes.forEach((code) => used.add(code));
    motions.push({
      id: front.kod,
      kind: "drawer",
      group,
      codes,
      current: 0,
      target: 0,
      travel: -280,
    });
  });

  motionClock.getDelta();
  syncMotionButtons();
}

function applyMotion(motion) {
  if (motion.kind === "door") motion.group.rotation.z = motion.openAngle * motion.current;
  else motion.group.position.y = motion.travel * motion.current;
}

function updateMotion() {
  if (!motions.length) return;
  const dt = Math.min(motionClock.getDelta(), 0.05);
  const speed = 2.6;
  motions.forEach((motion) => {
    if (motion.current === motion.target) return;
    const step = speed * dt;
    if (motion.current < motion.target) motion.current = Math.min(motion.target, motion.current + step);
    else motion.current = Math.max(motion.target, motion.current - step);
    applyMotion(motion);
  });
}

function setMotionTargets(kind, open) {
  motions.forEach((motion) => {
    if (!kind || motion.kind === kind) motion.target = open ? 1 : 0;
  });
  syncMotionButtons();
}

function toggleMotion(motion) {
  if (!motion) return;
  motion.target = motion.target > 0.5 ? 0 : 1;
  syncMotionButtons();
}

function motionForCode(code) {
  return motions.find((motion) => motion.codes.has(code)) || null;
}

function pickMotion(clientX, clientY) {
  const rect = els.canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(
    panels.concat(handleMeshes).filter((mesh) => mesh.visible),
    false
  );
  for (const hit of hits) {
    const code = hit.object.userData.part && hit.object.userData.part.kod;
    const motion = motionForCode(code);
    if (motion) return motion;
  }
  return null;
}

function syncMotionButtons() {
  if (!els.openDoors || !els.openDrawers) return;
  const doorsOpen = motions.some((motion) => motion.kind === "door" && motion.target > 0.5);
  const drawersOpen = motions.some((motion) => motion.kind === "drawer" && motion.target > 0.5);
  els.openDoors.textContent = doorsOpen ? "Zamknij drzwi" : "Otwórz drzwi";
  els.openDrawers.textContent = drawersOpen ? "Wsuń szuflady" : "Wysuń szuflady";
  els.openDoors.classList.toggle("on", doorsOpen);
  els.openDrawers.classList.toggle("on", drawersOpen);
}

function runMotionAction(action) {
  if (viewMode !== "3d") return;
  action();
}

function addLedStrip(parent, start, end, aim, intensity, angle, distance) {
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const position = start.clone().lerp(end, t);
    const spot = new THREE.SpotLight("#ffc48a", intensity, distance || 1100, angle, 0.88, 1.7);
    spot.position.copy(position);
    spot.target.position.copy(position).add(aim);
    parent.add(spot);
    parent.add(spot.target);
  }
}

function addLedHousing(article, min, max) {
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(size[0], size[1], size[2]),
    new THREE.MeshBasicMaterial({ color: "#ffd7a8" })
  );
  mesh.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2 + 370, (min[2] + max[2]) / 2);
  mesh.userData.kind = "led";
  article.add(mesh);
}

function addLedLighting(article) {
  const strips = [
    { min: [44.08, -126.5, 595.0], max: [57.08, -113.5, 2400.0], aim: [180, 0, 0], intensity: 1400 },
    { min: [418.92, -126.5, 595.0], max: [431.92, -113.5, 2400.0], aim: [-180, 0, 0], intensity: 1400 },
    { min: [1768.03, -126.5, -7.13], max: [1781.03, -113.5, 2400.0], aim: [180, 0, 0], intensity: 1400 },
    { min: [2142.87, -126.5, 41.0], max: [2155.87, -113.5, 2400.0], aim: [-180, 0, 0], intensity: 1400 },
    { min: [456.0, -130.0, 1911.23], max: [1744.0, -117.0, 1924.23], aim: [0, 40, -220], intensity: 1600 },
  ];
  strips.forEach((strip) => {
    addLedHousing(article, strip.min, strip.max);
    const start = new THREE.Vector3(
      (strip.min[0] + strip.max[0]) / 2,
      (strip.min[1] + strip.max[1]) / 2 + 370,
      strip.min[2] + 20
    );
    const end = new THREE.Vector3(start.x, start.y, strip.max[2] - 20);
    if (strip.max[0] - strip.min[0] > strip.max[2] - strip.min[2]) {
      start.set(strip.min[0] + 20, start.y, (strip.min[2] + strip.max[2]) / 2);
      end.set(strip.max[0] - 20, start.y, start.z);
    }
    addLedStrip(
      article,
      start,
      end,
      new THREE.Vector3(strip.aim[0], strip.aim[1], strip.aim[2]),
      strip.intensity,
      Math.PI / 3.4,
      900
    );
  });
}

function placeFurniture() {
  furniture.position.set(0, 0, 0);
  furniture.rotation.set(0, 0, 0);
  furniture.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(furniture);
  const center = box.getCenter(new THREE.Vector3());
  furniture.position.set(-center.x, -box.min.y, -center.z);
  furniture.updateMatrixWorld(true);
}

function frameSelectedHandle() {
  const choice = els.handleChoice ? els.handleChoice.value : "";
  if ((choice !== "U26" && choice !== "U37") || !handleMeshes.length || !camera || !controls) {
    frameCamera();
    return;
  }
  const box = new THREE.Box3();
  handleMeshes.forEach((mesh) => {
    if (mesh.visible) box.expandByObject(mesh);
  });
  if (box.isEmpty()) {
    frameCamera();
    return;
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const fit = Math.max(size.x, size.y, size.z, 20);
  const distance = (fit * 0.85) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(center.x + fit * 0.35, center.y + fit * 0.2, center.z + distance);
  camera.near = 1;
  camera.far = 20000;
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.minDistance = distance * 0.35;
  controls.maxDistance = distance * 4;
  controls.update();
}

function frameCamera() {
  const box = new THREE.Box3().setFromObject(furniture);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const fit = Math.max(size.y, size.x / Math.max(camera.aspect, 0.6));
  const distance = (fit * 0.62) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(center.x, center.y, center.z + distance);
  camera.near = 10;
  camera.far = 20000;
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.minDistance = distance * 0.35;
  controls.maxDistance = distance * 3;
  controls.update();
  window.__frontView = {
    camera: camera.position.toArray(),
    target: controls.target.toArray(),
  };
  window.__lodDistance = distance * 1.35;
}

function syncSliders(widthCm, heightCm) {
  if (els.widthRange) els.widthRange.value = String(widthCm);
  if (els.heightRange) els.heightRange.value = String(heightCm);
}

function settingField(settings, name, legacy) {
  return settings[name] || settings[legacy] || {};
}

function depthCm(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return number >= 100 ? number / 10 : number;
}

function applyFurnitureSettings(settings) {
  const width = settingField(settings, "Szerokość zabudowy", "szerokoscZabudowy");
  const height = settingField(settings, "Wysokość zabudowy", "wysokoscZabudowy");
  const depth = settingField(settings, "Głębokość zabudowy", "glebokoscZabudowy");
  limits.width = { od: Number(width.od) || limits.width.od, do: Number(width.do) || limits.width.do };
  limits.height = { od: Number(height.od) || limits.height.od, do: Number(height.do) || limits.height.do };
  limits.depth = { od: depthCm(depth.od, limits.depth.od), do: depthCm(depth.do, limits.depth.do) };
  const modelWidth = Number(model && model.bazaCm && model.bazaCm.szerokosc);
  defaults.width = Number.isFinite(modelWidth) && modelWidth > 0 ? modelWidth : defaults.width;
  const heightDefault = Number(height.domyślna);
  defaults.height = Number.isFinite(heightDefault) ? heightDefault : Number(height.aktualna) || defaults.height;
  const modelDepth = Number(model && model.bryła && model.bryła.y);
  defaults.depth = Number.isFinite(modelDepth) && modelDepth > 0 ? modelDepth / 10 : depthCm(depth.domyślna, defaults.depth);
  const currentWidth = Number(width.aktualna) || defaults.width;
  const currentHeight = Number(height.aktualna) || defaults.height;
  const currentDepth = depthCm(depth.aktualna, defaults.depth);

  function bind(range, field, label, limit, value) {
    if (range) {
      range.min = String(limit.od);
      range.max = String(limit.do);
      range.value = String(value);
    }
    if (field) {
      field.min = String(limit.od);
      field.max = String(limit.do);
      field.value = String(value);
    }
    if (label) label.textContent = limit.od + "-" + limit.do + " cm";
  }

  bind(els.widthRange, els.width, els.widthRangeText, limits.width, currentWidth);
  bind(els.heightRange, els.height, els.heightRangeText, limits.height, currentHeight);
  bind(els.depthRange, els.depth, els.depthRangeText, limits.depth, currentDepth);
}

function partWorldBox(part) {
  const euler = new THREE.Euler(deg(part.obrot.x), deg(part.obrot.y), deg(part.obrot.z), "ZYX");
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const size = part.rozmiar;
  for (const x of [0, size.x]) {
    for (const y of [0, size.y]) {
      for (const z of [0, size.z]) {
        const corner = new THREE.Vector3(x, y, z).applyEuler(euler);
        corner.x += part.pozycja.x;
        corner.y += part.pozycja.y;
        corner.z += part.pozycja.z;
        min.min(corner);
        max.max(corner);
      }
    }
  }
  return { min, max };
}

function drawView2d() {
  const canvas = els.view2d;
  if (!canvas || !model) return;
  const stage = canvas.parentElement;
  const canvasWidth = Math.max(stage.clientWidth, 220);
  const height = Math.max(stage.clientHeight, 280);
  const sideBand = Math.min(250, Math.max(180, canvasWidth * 0.28));
  const width = canvasWidth - sideBand;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvasWidth * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, canvasWidth, height);
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, canvasWidth, height);

  const widthMm = clamp(els.width.value, limits.width.od, limits.width.do, defaults.width) * 10;
  const heightScale = clamp(els.height.value, 100, 280, defaults.height) / model.bazaCm.wysokosc;
  const rects = [];
  model.czesci.forEach((part) => {
    if (part.pomin || roleOf(part) === "glass") return;
    const shelf = isShelfPart(part);
    const drawer = isDrawerPart(part);
    const outline = isSidePart(part) || isBackPart(part) || isBottomPart(part);
    if (!shelf && !drawer && !outline) return;
    const box = partWorldBox(part);
    rects.push({
      part,
      x0: mapWidthX(box.min.x, widthMm),
      x1: mapWidthX(box.max.x, widthMm),
      z0: box.min.z * heightScale,
      z1: box.max.z * heightScale,
      role: roleOf(part),
      front: outline,
      shelf,
      side: isSidePart(part),
    });
  });
  if (!rects.length) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  rects.forEach((rect) => {
    minX = Math.min(minX, rect.x0);
    maxX = Math.max(maxX, rect.x1);
    minZ = Math.min(minZ, rect.z0);
    maxZ = Math.max(maxZ, rect.z1);
  });
  const padLeft = 52;
  const padRight = 28;
  const padTop = 40;
  const padBottom = 64;
  const spanX = Math.max(maxX - minX, 1);
  const spanZ = Math.max(maxZ - minZ, 1);
  const scale = Math.min((width - padLeft - padRight) / spanX, (height - padTop - padBottom) / spanZ);
  const originX = padLeft + (width - padLeft - padRight - spanX * scale) / 2;
  const originY = padTop + (height - padTop - padBottom - spanZ * scale) / 2;
  view2dMap = { minX, maxX, minZ, maxZ, scale, originX, originY, heightScale };

  view2dRects = [];
  rects.forEach((rect) => {
    const x = originX + (rect.x0 - minX) * scale;
    const y = originY + (maxZ - rect.z1) * scale;
    const w = Math.max((rect.x1 - rect.x0) * scale, 1);
    const h = Math.max((rect.z1 - rect.z0) * scale, 1);
    const selected = measurePicks.some((mesh) => mesh.userData.part === rect.part);
    ctx.strokeStyle = selected ? "#8a4b2f" : "#3f342b";
    ctx.lineWidth = selected ? 2 : 1;
    if (!rect.front) {
      ctx.fillStyle = selected ? "#f0d2b4" : rect.shelf ? "#e7d3b4" : "#efe6d8";
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeRect(x, y, w, h);
    view2dRects.push({ part: rect.part, x, y, w, h });
  });

  drawShelfGaps(ctx, rects);
  drawSideGaps(ctx, rects);
  drawOverallDims(ctx);
  drawSideView(ctx, width, canvasWidth, height, heightScale);
  if (measurePoints) drawView2dMeasure(ctx);
}

function isFrontPart(part) {
  const material = String(part.material || "");
  return material.endsWith("_D") || material.endsWith("_S");
}

function isDrawerPart(part) {
  const material = String(part.material || "");
  return material.endsWith("_S") || material.includes("dno_szuf") || material.includes(";16");
}

function isSidePart(part) {
  if (isFrontPart(part) || isDrawerPart(part) || roleOf(part) === "glass") return false;
  const box = partWorldBox(part);
  const thickness = box.max.x - box.min.x;
  const height = box.max.z - box.min.z;
  return thickness > 8 && thickness < 50 && height > 400;
}

function isBackPart(part) {
  if (isFrontPart(part) || isDrawerPart(part) || roleOf(part) === "glass") return false;
  const box = partWorldBox(part);
  const depth = box.max.y - box.min.y;
  const width = box.max.x - box.min.x;
  const height = box.max.z - box.min.z;
  return depth > 1 && depth < 30 && width > 200 && height > 200;
}

function isShelfPart(part) {
  if (isFrontPart(part) || roleOf(part) === "glass" || roleOf(part) === "metal") return false;
  const box = partWorldBox(part);
  const thickness = box.max.z - box.min.z;
  const width = box.max.x - box.min.x;
  return thickness > 8 && thickness < 32 && width > 200;
}

function isBottomPart(part) {
  if (isFrontPart(part) || isDrawerPart(part) || roleOf(part) === "glass") return false;
  const box = partWorldBox(part);
  const thickness = box.max.z - box.min.z;
  const width = box.max.x - box.min.x;
  return thickness >= 32 && thickness <= 45 && width > 200 && box.min.z < 50;
}

function drawArrowHead(ctx, x, y, pointing) {
  const length = 6;
  const half = 2.2;
  const baseX = x - Math.cos(pointing) * length;
  const baseY = y - Math.sin(pointing) * length;
  const sideX = Math.sin(pointing) * half;
  const sideY = -Math.cos(pointing) * half;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(baseX + sideX, baseY + sideY);
  ctx.lineTo(baseX - sideX, baseY - sideY);
  ctx.closePath();
  ctx.fill();
}

function drawDimLine(ctx, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy);
  if (length < 1) return;
  const angle = Math.atan2(dy, dx);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  if (length < 18) {
    drawArrowHead(ctx, x0, y0, angle);
    drawArrowHead(ctx, x1, y1, angle + Math.PI);
    return;
  }
  drawArrowHead(ctx, x0, y0, angle + Math.PI);
  drawArrowHead(ctx, x1, y1, angle);
}

function drawShelfGaps(ctx, rects) {
  const shelves = rects.filter((rect) => rect.shelf).sort((a, b) => a.x0 - b.x0 || a.z0 - b.z0);
  const groups = [];
  shelves.forEach((shelf) => {
    const group = groups.find((item) => Math.abs(item.x0 - shelf.x0) < 8 && Math.abs(item.x1 - shelf.x1) < 8);
    if (group) group.shelves.push(shelf);
    else groups.push({ x0: shelf.x0, x1: shelf.x1, shelves: [shelf] });
  });
  ctx.font = "700 12px Segoe UI, Arial, sans-serif";
  ctx.fillStyle = "#8a4b2f";
  ctx.strokeStyle = "#8a4b2f";
  ctx.lineWidth = 1;
  groups.forEach((group) => {
    const stack = group.shelves.slice().sort((a, b) => a.z0 - b.z0);
    for (let i = 0; i < stack.length - 1; i += 1) {
      const lower = stack[i];
      const upper = stack[i + 1];
      const gap = upper.z0 - lower.z1;
      if (gap <= 0.5) continue;
      const divided = shelves.some((other) => {
        if (other === lower || other === upper) return false;
        if (other.x0 >= lower.x1 - 8 || other.x1 <= lower.x0 + 8) return false;
        return other.z0 >= lower.z1 - 0.5 && other.z1 <= upper.z0 + 0.5;
      });
      if (divided) continue;
      const x = view2dMap.originX + ((lower.x0 + lower.x1) / 2 - view2dMap.minX) * view2dMap.scale;
      const yTop = view2dMap.originY + (view2dMap.maxZ - upper.z0) * view2dMap.scale;
      const yBottom = view2dMap.originY + (view2dMap.maxZ - lower.z1) * view2dMap.scale;
      drawDimLine(ctx, x, yTop, x, yBottom);
      ctx.fillText(formatCm(gap), x + 4, (yTop + yBottom) / 2 + 4);
    }
  });

  groups.forEach((group) => {
    if (group.shelves.length !== 1) return;
    const shelf = group.shelves[0];
    const overlapping = shelves.filter((other) => other !== shelf && other.x0 < shelf.x1 - 8 && other.x1 > shelf.x0 + 8);
    const below = overlapping.filter((other) => other.z1 <= shelf.z0 + 0.5).sort((a, b) => b.z1 - a.z1)[0];
    const above = overlapping.filter((other) => other.z0 >= shelf.z1 - 0.5).sort((a, b) => a.z0 - b.z0)[0];
    [[below, shelf], [shelf, above]].forEach((pair) => {
      const lower = pair[0];
      const upper = pair[1];
      if (!lower || !upper) return;
      const gap = upper.z0 - lower.z1;
      if (gap <= 0.5) return;
      const x = view2dMap.originX + ((shelf.x0 + shelf.x1) / 2 - view2dMap.minX) * view2dMap.scale;
      const yTop = view2dMap.originY + (view2dMap.maxZ - upper.z0) * view2dMap.scale;
      const yBottom = view2dMap.originY + (view2dMap.maxZ - lower.z1) * view2dMap.scale;
      drawDimLine(ctx, x, yTop, x, yBottom);
      ctx.fillText(formatCm(gap), x + 4, (yTop + yBottom) / 2 + 4);
    });
  });
}

function drawSideGaps(ctx, rects) {
  const sides = rects.filter((rect) => rect.side);
  const furnitureTop = view2dMap.originY;
  const furnitureBottom = view2dMap.originY + (view2dMap.maxZ - view2dMap.minZ) * view2dMap.scale;
  const midZ = (view2dMap.minZ + view2dMap.maxZ) / 2;
  const spanZ = view2dMap.maxZ - view2dMap.minZ;
  const labels = [];
  ctx.font = "700 12px Segoe UI, Arial, sans-serif";
  ctx.fillStyle = "#8a4b2f";
  ctx.strokeStyle = "#8a4b2f";
  ctx.lineWidth = 1;
  sides.forEach((left) => {
    sides.forEach((right) => {
      if (right === left || right.x0 < left.x1 - 0.5) return;
      const overlapZ0 = Math.max(left.z0, right.z0);
      const overlapZ1 = Math.min(left.z1, right.z1);
      if (overlapZ1 - overlapZ0 < 40) return;
      const blocked = sides.some((middle) => {
        if (middle === left || middle === right) return false;
        if (middle.x0 < left.x1 - 0.5 || middle.x1 > right.x0 + 0.5) return false;
        return Math.min(overlapZ1, middle.z1) - Math.max(overlapZ0, middle.z0) > 40;
      });
      if (blocked) return;
      const gap = right.x0 - left.x1;
      if (gap <= 0.5) return;
      const x0 = view2dMap.originX + (left.x1 - view2dMap.minX) * view2dMap.scale;
      const x1 = view2dMap.originX + (right.x0 - view2dMap.minX) * view2dMap.scale;
      const fullHeight = overlapZ1 - overlapZ0 > spanZ * 0.7;
      const bottom = !fullHeight && (overlapZ0 + overlapZ1) / 2 < midZ;
      labels.push({ x0, x1, text: formatCm(gap), bottom });
    });
  });

  function placeRow(items) {
    const rows = [];
    items.sort((a, b) => a.x0 - b.x0).forEach((item) => {
      const width = ctx.measureText(item.text).width;
      const left = (item.x0 + item.x1) / 2 - width / 2;
      const right = left + width;
      let row = rows.findIndex((end) => left > end + 6);
      if (row < 0) {
        row = rows.length;
        rows.push(right);
      } else {
        rows[row] = right;
      }
      item.row = row;
      item.labelLeft = left;
    });
  }

  const topItems = labels.filter((item) => !item.bottom);
  const bottomItems = labels.filter((item) => item.bottom);
  placeRow(topItems);
  placeRow(bottomItems);

  function drawOutside(item, edgeY, lineY, upward) {
    ctx.beginPath();
    ctx.moveTo(item.x0, edgeY);
    ctx.lineTo(item.x0, lineY);
    ctx.moveTo(item.x1, edgeY);
    ctx.lineTo(item.x1, lineY);
    ctx.stroke();
    drawDimLine(ctx, item.x0, lineY, item.x1, lineY);
    ctx.fillText(item.text, item.labelLeft, upward ? lineY - 3 : lineY + 12);
  }

  topItems.forEach((item) => {
    drawOutside(item, furnitureTop, furnitureTop - 16 - item.row * 16, true);
  });
  bottomItems.forEach((item) => {
    drawOutside(item, furnitureBottom, furnitureBottom + 16 + item.row * 16, false);
  });
}

function drawOverallDims(ctx) {
  const left = view2dMap.originX;
  const right = view2dMap.originX + (view2dMap.maxX - view2dMap.minX) * view2dMap.scale;
  const top = view2dMap.originY;
  const bottom = view2dMap.originY + (view2dMap.maxZ - view2dMap.minZ) * view2dMap.scale;
  const widthText = formatCm(view2dMap.maxX - view2dMap.minX);
  const heightText = formatCm(view2dMap.maxZ - view2dMap.minZ);
  ctx.font = "700 12px Segoe UI, Arial, sans-serif";
  ctx.fillStyle = "#8a4b2f";
  ctx.strokeStyle = "#8a4b2f";
  ctx.lineWidth = 1;

  const widthY = bottom + 48;
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(left, widthY);
  ctx.moveTo(right, bottom);
  ctx.lineTo(right, widthY);
  ctx.stroke();
  drawDimLine(ctx, left, widthY, right, widthY);
  ctx.fillText(widthText, (left + right) / 2 - ctx.measureText(widthText).width / 2, widthY + 12);

  const heightX = left - 28;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(heightX, top);
  ctx.moveTo(left, bottom);
  ctx.lineTo(heightX, bottom);
  ctx.stroke();
  drawDimLine(ctx, heightX, top, heightX, bottom);
  ctx.save();
  ctx.translate(heightX - 6, (top + bottom) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(heightText, -ctx.measureText(heightText).width / 2, 0);
  ctx.restore();
}

function drawSideView(ctx, left, right, height, heightScale) {
  const parts = [];
  model.czesci.forEach((part) => {
    if (part.pomin || roleOf(part) === "glass") return;
    const material = String(part.material || "");
    const drawerFront = material.endsWith("_S");
    const door = material.endsWith("_D");
    const side = isSidePart(part);
    const bottom = isBottomPart(part);
    if (!drawerFront && !door && !side && !bottom) return;
    const box = partWorldBox(part);
    parts.push({
      part,
      drawerFront,
      door,
      side,
      bottom,
      x0: box.min.x,
      y0: box.min.y,
      y1: box.max.y,
      z0: box.min.z * heightScale,
      z1: box.max.z * heightScale,
    });
  });
  if (!parts.length) return;

  const sides = parts.filter((part) => part.side);
  const plinths = parts.filter((part) => part.bottom);
  const depthParts = sides.concat(plinths);
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  depthParts.forEach((part) => {
    minY = Math.min(minY, part.y0);
    maxY = Math.max(maxY, part.y1);
  });
  sides.forEach((part) => {
    maxY = Math.max(maxY, part.y1);
  });
  parts.forEach((part) => {
    minZ = Math.min(minZ, part.z0);
    maxZ = Math.max(maxZ, part.z1);
  });

  const padLeft = 18;
  const padRight = 18;
  const padTop = 40;
  const padBottom = 64;
  const spanY = Math.max(maxY - minY, 1);
  const spanZ = Math.max(maxZ - minZ, 1);
  const areaWidth = right - left;
  const scale = Math.min((areaWidth - padLeft - padRight) / spanY, (height - padTop - padBottom) / spanZ);
  const originX = left + padLeft + (areaWidth - padLeft - padRight - spanY * scale) / 2;
  const originY = padTop + (height - padTop - padBottom - spanZ * scale) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, 0, areaWidth, height);
  ctx.clip();
  ctx.fillStyle = "#6b645b";
  ctx.font = "13px Segoe UI, Arial, sans-serif";
  ctx.fillText("Rzut z boku", left + 14, 24);

  parts.slice().sort((a, b) => Number(a.side) - Number(b.side)).forEach((part) => {
    const y0 = Math.max(part.y0, minY);
    const y1 = Math.min(part.y1, maxY);
    if (y1 - y0 < 0.5) return;
    const x = originX + (y0 - minY) * scale;
    const y = originY + (maxZ - part.z1) * scale;
    const w = Math.max((y1 - y0) * scale, 1);
    const h = Math.max((part.z1 - part.z0) * scale, 1);
    ctx.strokeStyle = part.door || part.drawerFront ? "#5c4030" : "#3f342b";
    ctx.lineWidth = part.door || part.drawerFront ? 1.5 : 1;
    if (!part.side) {
      ctx.fillStyle = part.door || part.drawerFront ? "#e4c7a4" : "#f7f1e6";
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeRect(x, y, w, h);
  });

  const dimLeft = originX;
  const dimRight = originX + spanY * scale;
  const dimBottom = originY + spanZ * scale;
  const dimY = dimBottom + 28;
  const depthText = formatCm((model.bazaCm.glebokosc || 0) * 10);
  ctx.strokeStyle = "#8a4b2f";
  ctx.fillStyle = "#8a4b2f";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(dimLeft, dimBottom);
  ctx.lineTo(dimLeft, dimY);
  ctx.moveTo(dimRight, dimBottom);
  ctx.lineTo(dimRight, dimY);
  ctx.stroke();
  drawDimLine(ctx, dimLeft, dimY, dimRight, dimY);
  ctx.font = "700 12px Segoe UI, Arial, sans-serif";
  ctx.fillText(depthText, (dimLeft + dimRight) / 2 - ctx.measureText(depthText).width / 2, dimY + 14);
  ctx.restore();
}

function drawView2dMeasure(ctx) {
  if (!measurePoints || !view2dMap) return;
  const a = projectTo2d(measurePoints.a);
  const b = projectTo2d(measurePoints.b);
  if (!a || !b) return;
  ctx.strokeStyle = "#8a4b2f";
  ctx.fillStyle = "#8a4b2f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  const label = formatCm(measurePoints.distance);
  ctx.font = "700 13px Segoe UI, Arial, sans-serif";
  ctx.fillText(label, (a.x + b.x) / 2 + 6, (a.y + b.y) / 2 - 6);
}

function projectTo2d(point) {
  if (!view2dMap) return null;
  return {
    x: view2dMap.originX + (point.x - view2dMap.minX) * view2dMap.scale,
    y: view2dMap.originY + (view2dMap.maxZ - point.z) * view2dMap.scale,
  };
}

function formatMm(value) {
  const rounded = Math.round(value * 10) / 10;
  return (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + " mm";
}

function formatCm(value) {
  return String(Math.round(value / 10)) + " cm";
}

function scaledArticleBox(part) {
  const box = partWorldBox(part);
  const widthMm = clamp(els.width.value, limits.width.od, limits.width.do, defaults.width) * 10;
  const heightScale = clamp(els.height.value, 100, 280, defaults.height) / model.bazaCm.wysokosc;
  return {
    min: new THREE.Vector3(mapWidthX(box.min.x, widthMm), box.min.y, box.min.z * heightScale),
    max: new THREE.Vector3(mapWidthX(box.max.x, widthMm), box.max.y, box.max.z * heightScale),
  };
}

function closestBoxPoints(a, b) {
  const pointA = new THREE.Vector3();
  const pointB = new THREE.Vector3();
  ["x", "y", "z"].forEach((axis) => {
    if (a.max[axis] < b.min[axis]) {
      pointA[axis] = a.max[axis];
      pointB[axis] = b.min[axis];
    } else if (b.max[axis] < a.min[axis]) {
      pointA[axis] = a.min[axis];
      pointB[axis] = b.max[axis];
    } else {
      const low = Math.max(a.min[axis], b.min[axis]);
      const high = Math.min(a.max[axis], b.max[axis]);
      pointA[axis] = (low + high) / 2;
      pointB[axis] = pointA[axis];
    }
  });
  return { a: pointA, b: pointB, distance: pointA.distanceTo(pointB) };
}

function clearMeasureLine() {
  if (measureLine) {
    scene.remove(measureLine);
    measureLine.geometry.dispose();
    measureLine.material.dispose();
    measureLine = null;
  }
  measurePoints = null;
  if (els.measureLabel) els.measureLabel.hidden = true;
}

function showMeasure() {
  if (measurePicks.length < 2) return;
  const boxA = scaledArticleBox(measurePicks[0].userData.part);
  const boxB = scaledArticleBox(measurePicks[1].userData.part);
  measurePoints = closestBoxPoints(boxA, boxB);
  clearMeasureLineKeepPoints();
  const codeA = measurePicks[0].userData.part.kod || measurePicks[0].userData.part.id;
  const codeB = measurePicks[1].userData.part.kod || measurePicks[1].userData.part.id;
  const text = codeA + " – " + codeB + ": " + formatMm(measurePoints.distance);
  els.measureReadout.textContent = text;
  els.measureLabel.textContent = formatMm(measurePoints.distance);
  els.measureLabel.hidden = false;
  updateMeasureLabel();
  drawView2d();
}

function clearMeasureLineKeepPoints() {
  if (!measureLine) return;
  scene.remove(measureLine);
  measureLine.geometry.dispose();
  measureLine.material.dispose();
  measureLine = null;
}

function updateMeasureLabel() {
  if (!measurePoints || !els.measureLabel || els.measureLabel.hidden || !camera || !renderer) return;
  const mid = measurePoints.a.clone().add(measurePoints.b).multiplyScalar(0.5);
  mid.project(camera);
  const stage = els.canvas.parentElement;
  const x = (mid.x * 0.5 + 0.5) * stage.clientWidth;
  const y = (-mid.y * 0.5 + 0.5) * stage.clientHeight;
  els.measureLabel.style.left = x + "px";
  els.measureLabel.style.top = y + "px";
}

function pickPanel(clientX, clientY) {
  const rect = els.canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(panels.filter((mesh) => mesh.visible), false);
  return hits.length ? hits[0].object : null;
}

function meshForPart(part) {
  return panels.find((mesh) => mesh.userData.part === part && mesh.userData.lod !== "far") || panels.find((mesh) => mesh.userData.part === part);
}

function addMeasurePick(mesh) {
  if (!mesh || !mesh.userData.part) return;
  if (measurePicks.length === 2) {
    measurePicks = [];
    clearMeasureLine();
  }
  if (measurePicks.some((item) => item.userData.part === mesh.userData.part)) return;
  measurePicks.push(mesh);
  if (measurePicks.length === 1) {
    els.measureReadout.textContent = "Wskazano " + (mesh.userData.part.kod || mesh.userData.part.id) + ". Wskaż drugi element.";
    drawView2d();
    return;
  }
  showMeasure();
}

function setMeasureMode(on) {
  measureMode = on;
  if (els.measure) els.measure.classList.toggle("on", on);
  els.canvas.classList.toggle("measuring", on);
  if (els.view2d) els.view2d.classList.toggle("measuring", on);
  if (els.measure) els.measure.textContent = on ? "Zakończ wymiarowanie" : "Wymiarowanie";
  if (!on) {
    measurePicks = [];
    clearMeasureLine();
    if (els.measureReadout) els.measureReadout.textContent = "Wymiarowanie działa w widoku 2D. Wskaż dwa elementy.";
    drawView2d();
  } else if (els.measureReadout) {
    els.measureReadout.textContent = "Wskaż pierwszy element w widoku 2D.";
  }
}

function setViewMode(mode) {
  viewMode = mode;
  const show2d = mode === "2d";
  els.stage3d.hidden = show2d;
  els.stage2d.hidden = !show2d;
  els.show3d.classList.toggle("on", !show2d);
  els.show2d.classList.toggle("on", show2d);
  els.show3d.setAttribute("aria-selected", String(!show2d));
  els.show2d.setAttribute("aria-selected", String(show2d));
  if (els.motionSwitch) els.motionSwitch.hidden = show2d;
  els.status.textContent = show2d ? "Podgląd 2D" : "Podgląd 3D";
  els.note.textContent = show2d
    ? "Rzut z przodu. Wymiary są pokazane automatycznie."
    : "Obróć model myszą i przybliż kółkiem. Drzwi i szuflady otworzysz przyciskiem albo kliknięciem frontu.";
  setColorControlsDisabled(show2d);
  if (show2d) drawView2d();
  else resize();
}

function mapWidthX(x, widthMm) {
  const delta = widthMm - WIDTH_BASE_MM;
  if (x <= WIDTH_LEFT_END) return x;
  if (x >= WIDTH_RIGHT_START) return x + delta;
  const middle = WIDTH_MIDDLE + delta;
  return WIDTH_LEFT_END + (x - WIDTH_LEFT_END) * (middle / WIDTH_MIDDLE);
}

function articleCoordX(object) {
  const point = new THREE.Vector3();
  object.getWorldPosition(point);
  articleRoot.worldToLocal(point);
  return point.x;
}

function setArticleX(object, nextX) {
  const point = new THREE.Vector3();
  object.getWorldPosition(point);
  articleRoot.worldToLocal(point);
  point.x = nextX;
  articleRoot.localToWorld(point);
  object.parent.worldToLocal(point);
  object.position.copy(point);
}

function insideRigidHandle(node) {
  let current = node;
  while (current) {
    if (current.userData && current.userData.kind === "handle") return true;
    current = current.parent;
  }
  return false;
}

function hingeGroupOf(node) {
  let current = node;
  while (current) {
    if (current.userData && current.userData.kind === "hinge") return current;
    current = current.parent;
  }
  return null;
}

function rememberWidthLayout() {
  if (!articleRoot) return;
  articleRoot.updateMatrixWorld(true);
  articleRoot.traverse((node) => {
    if (
      node.userData.kind === "handle"
      || node.userData.kind === "led"
      || node.userData.motionId
      || node.isLight
      || (node.parent && node.parent.isLight)
    ) {
      node.userData.widthArticleX = articleCoordX(node);
    }
    if (!node.isMesh || node.userData.kind === "edge" || node.userData.kind === "led") return;
    const hinge = hingeGroupOf(node);
    if (hinge) {
      const hingeX = hinge.userData.hinge && hinge.userData.hinge.pozycja
        ? hinge.userData.hinge.pozycja.x
        : articleCoordX(hinge);
      node.userData.widthBase = Float32Array.from(node.geometry.getAttribute("position").array);
      node.userData.widthHingeX = hingeX;
      return;
    }
    if (insideRigidHandle(node)) return;
    node.userData.widthBase = Float32Array.from(node.geometry.getAttribute("position").array);
  });
}

function applyWidthLayout(widthCm) {
  if (!articleRoot) return;
  const widthMm = widthCm * 10;
  const saved = motions.map((motion) => ({ motion, current: motion.current, target: motion.target }));
  motions.forEach((motion) => {
    motion.current = 0;
    motion.target = 0;
    applyMotion(motion);
  });
  articleRoot.updateMatrixWorld(true);
  articleRoot.traverse((node) => {
    if (!node.isMesh || !node.userData.widthBase) return;
    const position = node.geometry.getAttribute("position");
    const base = node.userData.widthBase;
    if (node.userData.widthHingeX != null) {
      const shift = mapWidthX(node.userData.widthHingeX, widthMm) - node.userData.widthHingeX;
      for (let i = 0; i < position.count; i += 1) position.setX(i, base[i * 3] + shift);
      position.needsUpdate = true;
      node.geometry.computeVertexNormals();
      node.geometry.computeBoundingBox();
      node.geometry.computeBoundingSphere();
      return;
    }
    for (let i = 0; i < position.count; i += 1) position.setX(i, mapWidthX(base[i * 3], widthMm));
    position.needsUpdate = true;
    node.geometry.computeVertexNormals();
    node.geometry.computeBoundingSphere();
    const edges = node.children.filter((child) => child.userData.kind === "edge");
    edges.forEach((edge) => {
      node.remove(edge);
      edge.geometry.dispose();
    });
    if (node.userData.part) addPanelEdges(node);
  });
  const movers = [];
  articleRoot.traverse((node) => {
    if (node.userData.widthArticleX != null) movers.push(node);
  });
  movers.forEach((node) => {
    const mapped = mapWidthX(node.userData.widthArticleX, widthMm);
    if (node.userData.motionId) {
      const before = articleCoordX(node);
      setArticleX(node, mapped);
      const shift = mapped - before;
      node.children.forEach((child) => {
        child.position.x -= shift;
      });
      return;
    }
    if (node.userData.kind === "led" && node.geometry && node.geometry.parameters && node.geometry.parameters.width > 200) {
      const span = node.geometry.parameters.width;
      const left = mapWidthX(node.userData.widthArticleX - span / 2, widthMm);
      const right = mapWidthX(node.userData.widthArticleX + span / 2, widthMm);
      node.scale.x = (right - left) / span;
      setArticleX(node, (left + right) / 2);
      return;
    }
    setArticleX(node, mapped);
  });
  saved.forEach((item) => {
    item.motion.current = item.current;
    item.motion.target = item.target;
    applyMotion(item.motion);
  });
}

function setLedEnabled(on) {
  ledEnabled = Boolean(on);
  applyLedVisibility();
}

function applyLedVisibility() {
  if (articleRoot) {
    articleRoot.traverse((node) => {
      if (node.userData.kind === "led" || node.isLight || (node.parent && node.parent.isLight)) {
        node.visible = ledEnabled;
      }
    });
  }
  if (els.ledToggle) {
    els.ledToggle.classList.toggle("on", ledEnabled);
    els.ledToggle.setAttribute("aria-pressed", String(ledEnabled));
    els.ledToggle.textContent = ledEnabled ? "LED" : "bez LED";
  }
  if (els.tilesLed) {
    els.tilesLed.querySelectorAll(".color-tile").forEach((tile) => {
      tile.classList.toggle("on", (tile.dataset.led === "on") === ledEnabled);
    });
  }
}

function applySize(shouldFrame) {
  if (!furniture || !model || !stand) return;
  const width = clamp(els.width.value, limits.width.od, limits.width.do, defaults.width);
  const height = clamp(els.height.value, limits.height.od, limits.height.do, defaults.height);
  const scaleHeight = height / model.bazaCm.wysokosc;
  els.width.value = String(width);
  els.height.value = String(height);
  syncSliders(width, height);
  furniture.scale.set(1, 1, 1);
  stand.scale.set(1, 1, scaleHeight);
  applyWidthLayout(width);
  placeFurniture();
  if (measurePicks.length === 2) showMeasure();
  else drawView2d();
  if (shouldFrame || !framed) {
    frameCamera();
    framed = true;
  }
}

async function loadTexture(path) {
  if (textureCache.has(path)) return textureCache.get(path);
  const texture = await textureLoader.loadAsync(path);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(1, 1);
  texture.offset.set(0, 0);
  texture.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
  textureCache.set(path, texture);
  return texture;
}

function panelShift(part) {
  const code = String(part.kod || part.id || "0");
  let hash = 0;
  for (let i = 0; i < code.length; i += 1) hash = (hash * 33 + code.charCodeAt(i)) >>> 0;
  return [(hash % 7) * 0.11, ((hash >> 3) % 5) * 0.15];
}

function makeOpaque(material) {
  material.transparent = false;
  material.opacity = 1;
  material.depthWrite = true;
  material.alphaTest = 0;
  material.side = THREE.FrontSide;
  return material;
}

async function materialFor(color, mesh) {
  const part = mesh.userData.part || {};
  const role = mesh.userData.role || "wood";
  const next = new THREE.MeshStandardMaterial({
    roughness: role === "hdf" ? 0.86 : 0.62,
    metalness: 0.02,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  if (isBlackPart(part)) {
    next.color.set(l28Color().wartosc || "#333333");
    next.map = null;
    next.roughness = 0.34;
    next.metalness = 0.55;
    return makeOpaque(next);
  }
  if (role === "glass") {
    next.color.set("#e7f2f6");
    next.transparent = true;
    next.opacity = 0.18;
    next.roughness = 0.06;
    next.metalness = 0.04;
    next.depthWrite = false;
    if (part.tekstura) {
      const glassMap = await loadTexture(part.tekstura);
      next.map = glassMap.clone();
      next.map.wrapS = THREE.RepeatWrapping;
      next.map.wrapT = THREE.RepeatWrapping;
      next.map.needsUpdate = true;
    }
    return next;
  }
  if (isOakBack(part) && color && color.plik) {
    const backMap = await loadTexture(color.plik);
    const map = backMap.clone();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
    next.map = map;
    next.color.set("#ffffff");
    next.roughness = 0.62;
    next.metalness = 0.02;
    return makeOpaque(next);
  }
  if (isFrontColorPart(part) && color) {
    if (color.typ === "solid") {
      next.color.set(color.wartosc || "#444444");
      next.map = null;
      next.roughness = 0.34;
      next.metalness = 0.2;
      return makeOpaque(next);
    }
    if (color.plik) {
      const frontMap = await loadTexture(color.plik);
      const map = frontMap.clone();
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      map.needsUpdate = true;
      next.map = map;
      next.color.set("#ffffff");
      return makeOpaque(next);
    }
  }
  if (part.kolor === "#ffd600") {
    const gold = colorById("gold");
    next.color.set((gold && gold.wartosc) || part.kolor || "#ffd600");
    next.map = null;
    next.roughness = 0.28;
    next.metalness = 0.35;
    return makeOpaque(next);
  }
  if (part.kolor) {
    next.color.set(part.kolor);
    next.map = null;
    next.roughness = role === "solid" ? 0.34 : 0.62;
    next.metalness = role === "solid" ? 0.55 : 0.02;
    return makeOpaque(next);
  }
  if (role === "hdf" && !part.tekstura && colorGroupOf(part) !== "fronty") {
    next.color.set("#e4dccf");
    return makeOpaque(next);
  }
  const fixedMaterial = role === "metal" || role === "solid";
  const useChoice = !fixedMaterial && color && color.id !== (catalog.domyslny || defaults.color);
  const source = useChoice ? color : null;
  const texturePath = source && source.typ === "wood" ? source.plik : part.tekstura;
  if (!texturePath) {
    next.color.set("#b78455");
    return makeOpaque(next);
  }
  if (source && source.typ === "solid") {
    next.color.set(source.wartosc || "#b78455");
    return makeOpaque(next);
  }
  if (role === "metal") {
    next.roughness = 0.38;
    next.metalness = 0.62;
  }
  const base = await loadTexture(texturePath);
  const map = base.clone();
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 1);
  map.offset.set(0, 0);
  map.needsUpdate = true;
  next.map = map;
  next.color.set("#ffffff");
  return makeOpaque(next);
}

async function applyColor(colors) {
  for (const mesh of panels) {
    if (mesh.userData.kind === "edge") continue;
    const part = mesh.userData.part || {};
    const group = colorGroupOf(part);
    const color = group === "korpus" ? null : colors[group];
    mesh.material = await materialFor(color, mesh);
    if ((mesh.userData.role || "wood") !== "glass") makeOpaque(mesh.material);
  }
  material = panels[0] ? panels[0].material : material;
}

function updateCaption(colors) {
  const width = clamp(els.width.value, limits.width.od, limits.width.do, defaults.width);
  const height = clamp(els.height.value, limits.height.od, limits.height.do, defaults.height);
  const korpus = colors && colors.korpus ? colors.korpus.nazwa : "";
  const fronty = colors && colors.fronty ? colors.fronty.nazwa : "";
  const tyl = colors && colors.tyl ? colors.tyl.nazwa : "";
  els.caption.textContent =
    "Zabudowa " + width + " × " + height + " cm, korpus " + korpus + ", fronty " + fronty + ", tył " + tyl;
}

async function renderPreview(shouldFrame) {
  const colors = selectedColors();
  if (colors.korpus) els.colorCorpus.value = colors.korpus.id;
  if (colors.fronty) els.colorFronts.value = colors.fronty.id;
  if (colors.tyl) els.colorBack.value = colors.tyl.id;
  applySize(shouldFrame);
  await applyColor(colors);
  updateCaption(colors);
  els.status.textContent = viewMode === "2d" ? "Podgląd 2D" : "Podgląd 3D";
}

function reset() {
  els.width.value = String(defaults.width);
  els.height.value = String(defaults.height);
  if (els.depth) els.depth.value = String(defaults.depth);
  if (els.depthRange) els.depthRange.value = String(defaults.depth);
  setColorValues(catalog.domyslny || defaults.color);
  if (els.handleChoice) els.handleChoice.value = "brak";
  paintHandleTiles();
  ledEnabled = true;
  rebuildFurniture();
  els.status.textContent = "Przywrócono ustawienia";
}

function resize() {
  if (viewMode === "2d") {
    drawView2d();
    return;
  }
  if (!renderer || !camera || els.stage3d.hidden) return;
  const stage = els.canvas.parentElement;
  const width = Math.max(stage.clientWidth, 320);
  const height = Math.max(stage.clientHeight, 420);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function updateLod() {
  if (!furniture || !camera || !controls) return;
  const distance = camera.position.distanceTo(controls.target);
  const far = distance > (window.__lodDistance || 4200);
  furniture.traverse((node) => {
    if (!node.userData || !node.userData.lodPair) return;
    node.children[0].visible = !far;
    node.children[1].visible = far;
  });
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  updateMotion();
  updateLod();
  updateMeasureLabel();
  renderer.render(scene, camera);
}

function initScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color("#f7f7f7");

  camera = new THREE.PerspectiveCamera(40, 1, 10, 20000);
  camera.layers.enable(1);
  renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;

  controls = new OrbitControls(camera, els.canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;

  scene.add(new THREE.AmbientLight("#ffffff", 0.48));
  const key = new THREE.DirectionalLight("#ffffff", 1.28);
  key.position.set(1800, 3200, 2200);
  key.castShadow = true;
  scene.add(key);
  const fill = new THREE.DirectionalLight("#fff4e4", 0.50);
  fill.position.set(-1600, 1400, -800);
  scene.add(fill);
  const front = new THREE.DirectionalLight("#ffffff", 3.15);
  front.position.set(0, 1600, 3000);
  front.target.position.set(0, 400, 0);
  scene.add(front);
  scene.add(front.target);

  material = new THREE.MeshStandardMaterial({
    color: "#b78455",
    roughness: 0.72,
    metalness: 0.04,
  });

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(2800, 48),
    new THREE.MeshBasicMaterial({ color: "#e7dfd2" })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  floor.receiveShadow = false;
  scene.add(floor);

  resize();
  window.addEventListener("resize", resize);
  animate();
}

async function readJson(url, label) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Nie udało się wczytać " + label);
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error("Uszkodzony plik " + label + ": " + error.message);
  }
}

async function ensureHandleCatalog() {
  if (handleCatalogReady) return handleCatalog;
  handleCatalog = await readJson("js/uchwyty-wybor.json?v=u26-black-rod", "uchwytów");
  handleCatalogReady = true;
  return handleCatalog;
}

function attachMeshPayload(target, payload) {
  if (!target || !payload) return;
  if (payload.siatka) target.siatka = payload.siatka;
  if (payload.siatkaLod) target.siatkaLod = payload.siatkaLod;
}

async function ensureBodyMeshes() {
  if (bodyMeshesReady || !model) return;
  const meshes = await readJson("js/model-siatki.json?v=siatki-ok", "geometrii bryły");
  (model.czesci || []).forEach((part) => {
    attachMeshPayload(part, (meshes.czesci || {})[String(part.kod || part.id)]);
  });
  (model.zawiasy || []).forEach((hinge) => {
    attachMeshPayload(hinge, (meshes.zawiasy || {})[String(hinge.id || hinge.nazwa)]);
  });
  (model.uchwyty || []).forEach((handle) => {
    attachMeshPayload(handle, (meshes.uchwyty || {})[String(handle.id || handle.drzwi || handle.nazwa)]);
  });
  bodyMeshesReady = true;
}

async function loadAll() {
  const [catalogData, modelData, settingsData, codes] = await Promise.all([
    readJson("js/kolory.json", "kolorów"),
    readJson("js/model-3d.json?v=siatki-ok", "modelu 3D"),
    readJson("settings.json", "ustawień mebla"),
    readJson("js/kody-kolorow.json", "kodów kolorów"),
  ]);
  catalog = catalogData;
  model = modelData;
  applyFurnitureSettings(settingsData);
  if (codes && codes.kody) colorCodes = codes.kody;
  defaults.color = catalog.domyslny || defaults.color;
  if (!catalog.kolory.some((item) => item.id === "h1319")) {
    catalog.kolory.push({
      id: "h1319",
      nazwa: "D00",
      kod: "D00",
      typ: "wood",
      plik: "dane1/SOPRANO_Zabudowa_220x240/textures/H1319.jpg",
    });
  }
  fillColorSelect();
  if (els.handleChoice) els.handleChoice.value = "brak";
  fillHandleTiles();
  setColorValues(defaults.color);

  initScene();
  await ensureBodyMeshes();
  furniture = buildFurniture(model);
  furniture.traverse((node) => {
    if (node.isMesh) node.layers.enable(1);
  });
  scene.add(furniture);
  await renderPreview(true);
  setViewMode("3d");
}

els.width.addEventListener("change", () => {
  renderPreview(true).catch((error) => {
    els.status.textContent = error.message;
  });
});
els.height.addEventListener("change", () => {
  renderPreview(true).catch((error) => {
    els.status.textContent = error.message;
  });
});
els.widthRange.addEventListener("input", () => {
  els.width.value = String(Number(els.widthRange.value));
  applySize(false);
  updateCaption(selectedColors());
});
els.heightRange.addEventListener("input", () => {
  els.height.value = String(Number(els.heightRange.value));
  applySize(false);
  updateCaption(selectedColors());
});
els.depthRange.addEventListener("input", () => {
  els.depth.value = String(Number(els.depthRange.value));
});
els.depth.addEventListener("change", () => {
  const depth = clamp(els.depth.value, limits.depth.od, limits.depth.do, defaults.depth);
  els.depth.value = String(depth);
  els.depthRange.value = String(depth);
});
colorSelects().forEach((select) => {
  select.addEventListener("change", () => {
    if (viewMode === "2d") return;
    renderPreview(false).catch((error) => {
      els.status.textContent = error.message;
    });
  });
});
els.reset.addEventListener("click", reset);
els.show3d.addEventListener("click", () => {
  ensureBodyMeshes().then(() => {
    if (!furniture) {
      furniture = buildFurniture(model);
      furniture.traverse((node) => {
        if (node.isMesh) node.layers.enable(1);
      });
      scene.add(furniture);
    }
    setViewMode("3d");
    return renderPreview(false);
  }).catch((error) => {
    els.status.textContent = error.message;
  });
});
els.show2d.addEventListener("click", () => setViewMode("2d"));
if (els.openDoors) {
  els.openDoors.addEventListener("click", () => {
    runMotionAction(() => {
      const open = motions.some((motion) => motion.kind === "door" && motion.target > 0.5);
      setMotionTargets("door", !open);
    });
  });
}
if (els.openDrawers) {
  els.openDrawers.addEventListener("click", () => {
    runMotionAction(() => {
      const open = motions.some((motion) => motion.kind === "drawer" && motion.target > 0.5);
      setMotionTargets("drawer", !open);
    });
  });
}
if (els.closeMotion) {
  els.closeMotion.addEventListener("click", () => {
    runMotionAction(() => setMotionTargets(null, false));
  });
}
if (els.ledToggle) {
  els.ledToggle.addEventListener("click", () => setLedEnabled(!ledEnabled));
}
if (els.tilesLed) {
  els.tilesLed.querySelectorAll(".color-tile").forEach((tile) => {
    tile.addEventListener("click", () => setLedEnabled(tile.dataset.led === "on"));
  });
}
els.canvas.addEventListener("pointerdown", (event) => {
  motionPointer = { x: event.clientX, y: event.clientY };
});
els.canvas.addEventListener("pointerup", (event) => {
  if (!motionPointer || viewMode !== "3d") return;
  const dx = event.clientX - motionPointer.x;
  const dy = event.clientY - motionPointer.y;
  motionPointer = null;
  if (dx * dx + dy * dy > 16) return;
  toggleMotion(pickMotion(event.clientX, event.clientY));
});

loadAll().catch((error) => {
  els.status.textContent = error.message;
});
