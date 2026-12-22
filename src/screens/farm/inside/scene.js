/* eslint-disable */
/**
 * "내 온실 들어가 보기" 3D 장면 (담당: 최준원) — 12-15 시안 H "미니어처 온실"의 farmvr.js를 그대로 옮김 (12-21).
 * 1인칭 · 바닥 찍어 이동 · 손에 든 도구 · 기둥에 달린 환경제어기 화면을 직접 눌러 조작.
 * 시안과 다른 점: 전역 THREE 대신 import, 선화(G) 그림체 뺌, 세로 화면에서 손 위치·크기, 작물을 묶어 그리기(휴대폰 속도), 화면을 나갈 때 정리(dispose) 보강, 웹 전용.
 * 온실 모습·온습도·제어기 값은 게임 값(src/sim/hand-work.ts insideView·insideClimate)을 받아 그림 (12-21).
 * 한 일은 work로 모아 알리고(엔진 반영은 season.ts runWeek), 덜 익은 열매·건강한 잎은 안 따짐(게임에 해당 규칙이 없음).
 *
 * create(canvas, { onEvent, farm, set, options, work, climate }) → { setTool, enterVR, dispose }
 */
import * as T from 'three';

var SPAN = 6, SPANS = 3, LEN = 20, SIDE = 2.8, RISE = 1.9;
var W = SPAN * SPANS, HW = W / 2, HL = LEN / 2, BED = 8.2, STEP = 1.6, EYE = 1.6;
var BEDS = [];
for (var s = 0; s < SPANS; s++) { var c0 = -HW + SPAN / 2 + s * SPAN; BEDS.push(c0 - 1.5, c0 + 1.5); }
function rnd(n) { var x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); }

var LOOKS = {
  toy: {
    bg: 0xf6dcc4, fog: 0xf6dcc4, floor: 0xeadfca, ground: 0xb9d39a, bed: 0xb98a63, mulch: 0x8b6a52,
    frame: 0xffffff, edge: 0x8b6a52, cover: 0xffffff, coverOp: 0.18,
    stem: 0x7cb85a, leaf: 0x8fca6a, leaf2: 0xa4d67e, sick: 0xe8c35a, shoot: 0xc6ef9a,
    red: 0xf0705a, orange: 0xf6a45a, green: 0xbfe08a, flower: 0xffe36e, outline: 0x6b4f3a,
    lit: true, panel: '#FFF8EE', panelText: '#4A3A2C', accent: '#E9785A',
  },
};

export function create(canvas, opts) {
  var L = LOOKS.toy, emit = opts.onEvent || function () {}, F = opts.farm;
  // 미리보기(12-22, 설정 화면 오른쪽): 손·조작 없이 통로를 천천히 걸으며 둘러봄
  var preview = !!opts.preview;
  var work = JSON.parse(JSON.stringify(opts.work));
  var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preview ? 1.25 : 2));
  renderer.xr.enabled = true;
  var scene = new T.Scene();
  scene.background = new T.Color(L.bg);
  scene.fog = new T.Fog(L.fog, 8, 34);
  var camera = new T.PerspectiveCamera(70, 1, 0.03, 120);
  var rig = new T.Group(); rig.add(camera); scene.add(rig);

  var cache = {};
  function M(hex, extra) {
    var key = hex + (extra ? JSON.stringify(extra) : '');
    if (!cache[key]) cache[key] = L.lit ? new T.MeshLambertMaterial(Object.assign({ color: hex, flatShading: true }, extra || {})) : new T.MeshBasicMaterial(Object.assign({ color: hex }, extra || {}));
    return cache[key];
  }
  var edgeMat = new T.LineBasicMaterial({ color: L.edge, transparent: true, opacity: L.lit ? 0.55 : 0.9 });
  function outline(mesh, thr) { var e = new T.LineSegments(new T.EdgesGeometry(mesh.geometry, thr || 25), edgeMat); mesh.add(e); return mesh; }
  if (L.lit) {
    scene.add(new T.HemisphereLight(0xfff4e6, 0xc7b08f, 1.1));
    var sun = new T.DirectionalLight(0xffe2c4, 1.1); sun.position.set(-8, 14, 6); scene.add(sun);
  }

  var floorMesh = new T.Mesh(new T.PlaneGeometry(W, LEN), M(L.floor)); floorMesh.rotation.x = -Math.PI / 2; floorMesh.userData = { kind: 'floor' };
  var ground = new T.Mesh(new T.PlaneGeometry(140, 140), M(L.ground)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01;
  scene.add(ground, floorMesh);
  // 바닥 격자(선화 느낌)
  if (!L.lit) { var grid = new T.GridHelper(W, 18, 0x23382a, 0x1b2a1f); grid.scale.z = LEN / W; grid.position.y = 0.005; scene.add(grid); }

  // 온실 선
  var frameMat = new T.LineBasicMaterial({ color: L.frame, transparent: true, opacity: L.lit ? 0.9 : 0.85 });
  var pts = [];
  function seg(a, b) { pts.push(a[0], a[1], a[2], b[0], b[1], b[2]); }
  for (var i = 0; i < SPANS; i++) {
    var cx = -HW + SPAN / 2 + i * SPAN;
    for (var z = -HL; z <= HL + 0.01; z += 2.5) {
      var prev = null;
      for (var t = 0; t <= 1.0001; t += 1 / 16) { var a = Math.PI * (1 - t), p = [cx + Math.cos(a) * SPAN / 2, SIDE + Math.sin(a) * RISE, z]; if (prev) seg(prev, p); prev = p; }
    }
    seg([cx, SIDE + RISE, -HL], [cx, SIDE + RISE, HL]);
  }
  for (var gx = -HW; gx <= HW + 0.01; gx += SPAN) {
    seg([gx, SIDE, -HL], [gx, SIDE, HL]);
    for (var pz = -HL; pz <= HL + 0.01; pz += 2.5) seg([gx, 0, pz], [gx, SIDE, pz]);
  }
  seg([-HW, 0.9, -HL], [-HW, 0.9, HL]); seg([HW, 0.9, -HL], [HW, 0.9, HL]);
  var fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  scene.add(new T.LineSegments(fg, frameMat));
  var coverMat = new T.MeshBasicMaterial({ color: L.cover, transparent: true, opacity: L.coverOp, side: T.DoubleSide, depthWrite: false });
  for (var k = 0; k < SPANS; k++) {
    var cg = new T.CylinderGeometry(SPAN / 2, SPAN / 2, LEN, 24, 1, true, Math.PI / 2, Math.PI); cg.rotateX(Math.PI / 2); cg.scale(1, RISE / (SPAN / 2), 1);
    var cm = new T.Mesh(cg, coverMat); cm.position.set(-HW + SPAN / 2 + k * SPAN, SIDE, 0); scene.add(cm);
  }
  [[-HW, Math.PI / 2], [HW, -Math.PI / 2]].forEach(function (w) { var m = new T.Mesh(new T.PlaneGeometry(LEN, SIDE), coverMat); m.position.set(w[0], SIDE / 2, 0); m.rotation.y = w[1]; scene.add(m); });

  // 천창 (제어기로 여닫음)
  var vents = [];
  for (var v = 0; v < SPANS; v++) {
    var piv = new T.Group(); piv.position.set(-HW + SPAN / 2 + v * SPAN, SIDE + RISE, 0);
    var flap = outline(new T.Mesh(new T.BoxGeometry(1.1, 0.03, LEN - 2), M(L.cover, { transparent: true, opacity: 0.25 })), 10); flap.position.x = 0.55; piv.add(flap);
    vents.push(piv); scene.add(piv);
  }
  // 보온커튼 (z 방향으로 펼쳐짐)
  var curtain = new T.Mesh(new T.PlaneGeometry(W - 0.2, 1), new T.MeshBasicMaterial({ color: L.lit ? 0xfff1d6 : 0xe8e4d6, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }));
  curtain.rotation.x = -Math.PI / 2; curtain.position.set(0, SIDE - 0.05, -HL + 0.1); scene.add(curtain);
  var curtainOpen = 0.04;

  var picks = [];
  function P(m, d) { m.userData = d; picks.push(m); return m; }

  // 두둑·작물
  var stemG = new T.CylinderGeometry(0.02, 0.03, 1, 5);
  var leafG = new T.ConeGeometry(0.1, 0.42, 4); leafG.rotateZ(-Math.PI / 2); leafG.translate(0.24, 0, 0); leafG.scale(1, 0.35, 1);
  var fruitG = new T.IcosahedronGeometry(0.06, 1);
  var shootG = new T.ConeGeometry(0.035, 0.18, 4);
  var flowerG = new T.OctahedronGeometry(0.03);
  // 곁순은 안 딴 주가 길수록 많이 보임
  var shootRate = [0.12, 0.45][F.suckerWeeks] || 0.7;
  // 병해충 종류별 색 (잎 피해 leafBy · 포기 피해 plantBy · 눈에 보이는 해충). 색은 그림용
  var HARM_COLOR = {
    leafMold: 0xe8c35a, lateBlight: 0x6b4a2e, earlyBlight: 0xa0703f, powderyMildew: 0xf1efe2, grayMold: 0x9b9a90, whiteMold: 0xe4e2d4,
    spiderMite: 0xd6d39a, thrips: 0xcfd5c4, whitefly: 0xd9cf7a, aphid: 0xc4cc6a,
    bacterialWilt: 0x9aa070, rootRot: 0x9aa070, tylcv: 0xd9d36a, tswv: 0xa6784e, mosaic: 0xb5d98a, cmv: 0xb5d98a,
  };
  var WILT = { bacterialWilt: 1, rootRot: 1 };
  // 포기째 걸린 병: 전체 포기 중 그 비율만큼 (rnd로 고정된 포기)
  function plantHarmOf(sd) {
    var x = rnd(sd * 13 + 5) * 100, acc = 0;
    for (var i = 0; i < F.plantHarm.length; i++) { acc += F.plantHarm[i].pct; if (x < acc) return F.plantHarm[i]; }
    return null;
  }
  var weak = F.vitality < 40, dry = F.soil < F.soilDry;
  var parts = [], bedMeshes = [], leaves = [], plantSpots = [], sickTotal = 0, shootTotal = 0;
  BEDS.forEach(function (bx, bi) {
    var bed = outline(new T.Mesh(new T.BoxGeometry(0.7, 0.25, BED * 2), M(L.bed)));
    bed.position.set(bx, 0.25 / 2, 0); P(bed, { kind: 'bed', bed: bi }); bedMeshes.push(bed); scene.add(bed);
    for (var zz = -BED + 0.6, n = 0; zz <= BED - 0.5; zz += STEP, n++) {
      var sd = bi * 100 + n, g = new T.Group(); g.position.set(bx, 0.25, zz);
      var ph = plantHarmOf(sd), wilt = ph && WILT[ph.id];
      var h = Math.min(2.05, F.height * (0.92 + rnd(sd) * 0.15));
      var stem = new T.Mesh(stemG, M(L.stem)); stem.scale.y = h; stem.position.y = h / 2; P(stem, { kind: 'stem', bed: bi, harm: ph }); g.add(stem);
      var th0 = Math.min(0.55, h * 0.4);
      // 수확이 시작되면 익은 화방 아래 잎은 걷어 내 줄기만 남음
      var leafFrom = F.stripped ? th0 - 0.1 : Math.min(0.3, h * 0.4);
      for (var lh = Math.min(0.3, h * 0.4), q = 0; lh < h; lh += 0.16, q++) {
        if (lh < leafFrom) continue;
        var ang = q * 2.4 + rnd(sd + q), top = lh > h * 0.6;
        var col = ph ? (wilt || top || ph.id === 'mosaic' || ph.id === 'cmv' ? (ph.id === 'mosaic' || ph.id === 'cmv') && q % 2 ? L.leaf : HARM_COLOR[ph.id] : (q % 2 ? L.leaf : L.leaf2)) : weak ? (q % 2 ? 0xa8c878 : 0xb8d48e) : (q % 2 ? L.leaf : L.leaf2);
        var lf = new T.Mesh(leafG, M(col));
        lf.position.y = lh; lf.rotation.y = ang; lf.rotation.z = wilt ? -0.95 : dry ? -0.6 : -0.25;
        if (ph && !wilt && top && ph.id === 'tylcv') lf.scale.set(0.75, 1, 0.6);
        P(lf, { kind: 'leaf', sick: false, bed: bi, harm: ph }); g.add(lf); if (!ph) leaves.push([lh + rnd(sd * 3 + q) * 0.5, lf]);
        if (q > 1 && q % 3 !== 0 && rnd(sd * 7 + q) < shootRate) {
          var sh = new T.Mesh(shootG, M(L.shoot)); var sa = ang + 0.5;
          sh.position.set(Math.cos(sa) * 0.06, lh + 0.08, -Math.sin(sa) * 0.06); sh.rotation.z = -0.5; sh.rotation.y = sa;
          P(sh, { kind: 'shoot', bed: bi }); g.add(sh); shootTotal++;
        }
      }
      plantSpots.push([bx, zz, h]);
      // 화방: 아래가 먼저 핀 것. 셋 이하면 시안 높이(0.55·0.95·1.35) 그대로, 많으면 좁혀 그림. 열매 수 = 착과율, 기형과·열과는 그 비율만큼
      var gap = Math.max(0.1, Math.min(0.4, (h - 0.35 - th0) / Math.max(1, F.trusses.length - 1)));
      F.trusses.forEach(function (tr, ti) {
        var th = th0 + ti * gap;
        if (th > h - 0.1) return;
        for (var f = 0; f < tr.fruits; f++) {
          var ripe = tr.state === 'ripe', k = sd * 31 + ti * 7 + f;
          var cracked = rnd(k) < tr.cracked, odd = rnd(k + 3) < tr.malformed;
          var fr = new T.Mesh(fruitG, M(cracked && tr.state !== 'green' ? 0xa8452f : ripe ? (f < 3 ? L.red : L.orange) : tr.state === 'turning' && f < 2 ? L.orange : L.green));
          var fa = f * 1.6 + ti * 0.9;
          fr.position.set(Math.cos(fa) * 0.1, th - (f % 2) * 0.06, Math.sin(fa) * 0.1);
          if (odd) fr.scale.set(tr.size * 1.25, tr.size * 0.7, tr.size); else fr.scale.setScalar(tr.size);
          if (!L.lit) outline(fr, 40);
          P(fr, { kind: 'fruit', ripe: ripe, truss: tr, bed: bi, cracked: cracked, odd: odd }); g.add(fr);
        }
      });
      if (F.flowering) for (var fl = 0; fl < 3; fl++) { var fw = new T.Mesh(flowerG, M(L.flower)); fw.position.set(0.08, h - 0.15 + fl * 0.04, fl * 0.05); g.add(fw); }
      g.updateMatrixWorld(true);
      g.children.forEach(function (m) { m.isPart = true; parts.push(m); });
    }
  });
  // 병든 잎: 엔진의 잎 피해 비율만큼, 아래 잎부터. 병해충마다 그 몫만큼 색을 나눔
  leaves.sort(function (a, b) { return a[0] - b[0]; });
  sickTotal = Math.min(leaves.length, F.sickPct >= 0.1 ? Math.max(1, Math.round(leaves.length * F.sickPct / 100)) : 0);
  var hi = 0, left = sickTotal;
  F.leafHarm.forEach(function (hm, i) {
    var m = i === F.leafHarm.length - 1 ? left : Math.min(left, Math.round(sickTotal * hm.pct / Math.max(0.1, F.sickPct)));
    leaves.slice(hi, hi + m).forEach(function (l) { l[1].material = M(HARM_COLOR[hm.id] || L.sick); l[1].userData.sick = true; l[1].userData.harm = hm; });
    hi += m; left -= m;
  });
  // 해충: 위험이 주의 이상이면 포기 사이에 점으로 보임 (가루이는 날아다님)
  var BUG = { whitefly: [0xffffff, 0.045, 1], aphid: [0x3d5a2a, 0.03, 0], thrips: [0xe8c83a, 0.025, 0], spiderMite: [0xc0503a, 0.02, 0] };
  var bugClouds = [];
  F.bugs.forEach(function (b, bi2) {
    var spec = BUG[b.id]; if (!spec) return;
    var n = Math.min(260, 40 + Math.round(b.pct * 2)), pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var sp = plantSpots[Math.floor(rnd(bi2 * 977 + i) * plantSpots.length)];
      pos[i * 3] = sp[0] + (rnd(i * 3 + bi2) - 0.5) * 0.5; pos[i * 3 + 1] = 0.35 + rnd(i * 5 + bi2) * sp[2] * (b.id === 'spiderMite' ? 0.5 : 0.95); pos[i * 3 + 2] = sp[1] + (rnd(i * 7 + bi2) - 0.5) * 0.5;
    }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    var pts = new T.Points(geo, new T.PointsMaterial({ color: spec[0], size: spec[1] })); scene.add(pts);
    if (spec[2]) bugClouds.push({ geo: geo, base: pos.slice() });
  });
  // 작물 부품(잎·열매·줄기·곁순·꽃 약 1,900개)은 같은 모양끼리 한 번에 그림. 낱개 Mesh는 화면에 넣지 않고
  // 위치·종류를 기억하는 데만 쓰다가, 따거나 자르면(vanish) 그때 꺼내 움직임을 보여 줌
  var ZERO = new T.Matrix4().makeScale(0, 0, 0), batches = [];
  var white = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  [stemG, leafG, fruitG, shootG, flowerG].forEach(function (geo) {
    var list = parts.filter(function (m) { return m.geometry === geo; });
    if (!list.length) return;
    var im = new T.InstancedMesh(geo, white, list.length);
    list.forEach(function (m, i) { im.setMatrixAt(i, m.matrixWorld); im.setColorAt(i, m.material.color); m.batch = im; m.slot = i; });
    im.parts = list; im.computeBoundingSphere(); scene.add(im);
    if (geo !== flowerG) batches.push(im);
  });
  // 이번 주에 이미 따거나 자른 것, 물 준 두둑
  parts.forEach(function (m, i) { m.no = i; });
  work.gone.forEach(function (i) { var m = parts[i]; if (m) { m.batch.setMatrixAt(m.slot, ZERO); m.userData = { kind: 'gone' }; } });
  function wetBed(i) { bedMeshes[i].material = M(L.lit ? 0x8f6446 : 0x22180f); }
  work.wetBeds.forEach(wetBed);

  // 환경제어기 (기둥에 달린 화면, 직접 누름)
  var panelCanvas = document.createElement('canvas'); panelCanvas.width = 640; panelCanvas.height = 420;
  var ptex = new T.CanvasTexture(panelCanvas); ptex.colorSpace = T.SRGBColorSpace;
  var panel = new T.Mesh(new T.PlaneGeometry(1.2, 0.79), new T.MeshBasicMaterial({ map: ptex }));
  panel.position.set(-HW + SPAN, 1.5, 5.6); panel.rotation.y = 0; P(panel, { kind: 'panel' });
  var post = new T.Mesh(new T.BoxGeometry(0.1, 1.2, 0.1), M(L.lit ? 0xd8c8b0 : 0x2f4a33)); post.position.set(-HW + SPAN, 0.6, 5.55);
  scene.add(panel, post);
  // 센서 + 떠 있는 값
  var sens = outline(new T.Mesh(new T.BoxGeometry(0.26, 0.3, 0.14), M(L.lit ? 0xffffff : 0x23382a))); sens.position.set(HW - SPAN, 1.7, 2); P(sens, { kind: 'sensor' });
  var spole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.6, 6), M(L.lit ? 0xd8c8b0 : 0x2f4a33)); spole.position.set(HW - SPAN, 0.8, 2);
  var tagCanvas = document.createElement('canvas'); tagCanvas.width = 256; tagCanvas.height = 96;
  var tagTex = new T.CanvasTexture(tagCanvas); tagTex.colorSpace = T.SRGBColorSpace;
  var tag = new T.Sprite(new T.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false })); tag.scale.set(0.9, 0.34, 1); tag.position.set(HW - SPAN, 2.15, 2);
  scene.add(sens, spole, tag);

  // 순간이동 표시
  var ringMat = new T.MeshBasicMaterial({ color: L.lit ? 0xe9785a : 0x9fd27e, transparent: true, opacity: 0.9, side: T.DoubleSide });
  var ring = new T.Mesh(new T.RingGeometry(0.22, 0.3, 32), ringMat); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
  var mark = new T.Mesh(new T.RingGeometry(0.1, 0.14, 24), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, depthTest: false, transparent: true })); mark.renderOrder = 9; mark.visible = false; scene.add(mark);

  // 손에 든 도구 (카메라에 붙음)
  var hand = new T.Group(); hand.position.set(0.32, -0.3, -0.62); camera.add(hand); hand.visible = !preview;
  var toolModels = {};
  function tm(name, build) { var g = new T.Group(); build(g); g.visible = false; hand.add(g); toolModels[name] = g; }
  var skin = M(L.lit ? 0xf3c9a6 : 0x9fd27e), dark = M(L.lit ? 0x6b4f3a : 0x2f4a33), metal = M(L.lit ? 0xb8c4cc : 0xd9e2d6);
  tm('hand', function (g) {
    var palm = outline(new T.Mesh(new T.BoxGeometry(0.1, 0.04, 0.12), skin)); g.add(palm);
    for (var i = 0; i < 4; i++) { var f = outline(new T.Mesh(new T.BoxGeometry(0.02, 0.025, 0.08), skin)); f.position.set(-0.036 + i * 0.024, 0, -0.09); f.rotation.x = 0.25; g.add(f); }
    var th = outline(new T.Mesh(new T.BoxGeometry(0.025, 0.025, 0.06), skin)); th.position.set(-0.065, 0, -0.01); th.rotation.y = 0.6; g.add(th);
    g.rotation.set(0.5, 0.2, 0);
  });
  tm('scissors', function (g) {
    var b1 = outline(new T.Mesh(new T.BoxGeometry(0.018, 0.008, 0.16), metal)); b1.position.z = -0.08; b1.rotation.y = 0.12; g.add(b1);
    var b2 = outline(new T.Mesh(new T.BoxGeometry(0.018, 0.008, 0.16), metal)); b2.position.z = -0.08; b2.rotation.y = -0.12; g.add(b2);
    [-0.03, 0.03].forEach(function (x) { var r = new T.Mesh(new T.TorusGeometry(0.025, 0.008, 6, 12), M(L.lit ? 0xe9785a : 0xf2c94c)); r.position.set(x, 0, 0.03); r.rotation.x = Math.PI / 2; g.add(r); });
    g.rotation.set(0.4, -0.3, 0); g.userData.blades = [b1, b2];
  });
  tm('basket', function (g) {
    var b = outline(new T.Mesh(new T.CylinderGeometry(0.11, 0.08, 0.1, 8, 1, true), M(L.lit ? 0xd9a066 : 0x4a3524, { side: T.DoubleSide })), 10); g.add(b);
    var hd = new T.Mesh(new T.TorusGeometry(0.1, 0.008, 6, 16, Math.PI), dark); hd.position.y = 0.04; g.add(hd);
    g.position.set(0, -0.04, 0.02); g.userData.fill = [];
  });
  tm('water', function (g) {
    var body = outline(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.22, 8), M(L.lit ? 0x6fa8dc : 0x6fa8dc))); body.rotation.x = Math.PI / 2; g.add(body);
    var noz = outline(new T.Mesh(new T.CylinderGeometry(0.012, 0.02, 0.08, 8), metal)); noz.rotation.x = Math.PI / 2; noz.position.z = -0.15; g.add(noz);
    g.rotation.set(0.3, -0.2, 0);
  });

  // 상태
  var st = { tool: 'hand', set: Object.assign({}, opts.set), night: false, inT: 0, hum: 0, outT: 0, vent: 0, curtain: 0, autoWater: false };
  var IRR = ['적게', '보통', '많이'];
  var BTN = [];
  function drawPanel() {
    var g = panelCanvas.getContext('2d'), w = 640, h = 420;
    g.fillStyle = L.panel; g.fillRect(0, 0, w, h);
    g.strokeStyle = L.accent; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = L.accent; g.font = 'bold 28px sans-serif'; g.fillText(F.has.complex ? '복합 환경제어기' : '단순 환경제어기', 28, 50);
    g.fillStyle = L.panelText; g.font = '24px sans-serif';
    g.fillText('안 ' + st.inT.toFixed(1) + '℃   습도 ' + Math.round(st.hum) + '%   바깥 ' + st.outT.toFixed(1) + '℃', 28, 92);
    var open = ventOpen();
    g.fillText('천창 ' + Math.round(open * 100) + '% 열림 · 커튼 ' + (curtainTarget() > 0.5 ? '닫힘' : '열림'), 28, 128);
    BTN = [];
    var rows = [['천창 여는 온도', F.has.vent ? st.set.ventDay + '℃' : '없음', 'vent'], ['보온커튼', F.has.curtain ? (st.set.curtainAuto ? '자동' : '끔') : '없음', 'cur'], ['관수량', F.has.irr ? IRR[st.set.waterPerDay] : '손으로', 'irr'], ['시간', st.night ? '밤' : '낮', 'time']];
    rows.forEach(function (r, i) {
      var y = 160 + i * 62;
      g.fillStyle = L.panelText; g.font = '26px sans-serif'; g.fillText(r[0], 28, y + 38);
      [['−', 330], ['+', 560]].forEach(function (b) {
        g.fillStyle = L.accent; g.fillRect(b[1], y + 6, 52, 46);
        g.fillStyle = L.panel; g.font = 'bold 34px sans-serif'; g.fillText(b[0], b[1] + 15, y + 42);
        BTN.push({ x: b[1], y: y + 6, w: 52, h: 46, key: r[2], d: b[0] === '+' ? 1 : -1 });
      });
      g.fillStyle = L.panelText; g.font = 'bold 28px sans-serif'; var tw = g.measureText(r[1]).width; g.fillText(r[1], 471 - tw / 2, y + 40);
    });
    ptex.needsUpdate = true;
    var c = tagCanvas.getContext('2d'); c.clearRect(0, 0, 256, 96);
    c.fillStyle = L.lit ? 'rgba(255,248,238,.92)' : 'rgba(14,23,17,.88)'; c.fillRect(0, 0, 256, 96);
    c.strokeStyle = L.accent; c.lineWidth = 4; c.strokeRect(2, 2, 252, 92);
    c.fillStyle = L.panelText; c.font = 'bold 34px sans-serif'; c.fillText(st.inT.toFixed(1) + '℃', 16, 44);
    c.font = '26px sans-serif'; c.fillText('습도 ' + Math.round(st.hum) + '%', 16, 80);
    tagTex.needsUpdate = true;
  }
  function ventOpen() { return st.vent; }
  function curtainTarget() { return st.curtain; }
  function climate() {
    Object.assign(st, opts.climate(st.set, st.night));
    scene.background.set(st.night ? (L.lit ? 0x2b2a4a : 0x070c09) : L.bg);
    scene.fog.color.set(st.night ? (L.lit ? 0x2b2a4a : 0x070c09) : L.fog);
    scene.fog.near = 6 - Math.max(0, st.hum - 75) * 0.15; scene.fog.far = 34 - Math.max(0, st.hum - 75) * 0.8;
    drawPanel();
    emit({ type: 'climate', autoWater: st.autoWater });
  }
  function pressPanel(uv) {
    var x = uv.x * 640, y = (1 - uv.y) * 420;
    for (var i = 0; i < BTN.length; i++) {
      var b = BTN[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        swing();
        var need = { vent: ['vent', '천창 개폐기'], cur: ['curtain', '보온커튼'], irr: ['irr', '관수 장비'] }[b.key];
        if (need && !F.has[need[0]]) { emit({ type: 'msg', text: need[1] + ' 없음 · 설계에서 안 고른 장비예요' }); return; }
        var step = function (list, v) { return list[Math.max(0, Math.min(list.length - 1, list.indexOf(v) + b.d))]; };
        if (b.key === 'vent') st.set.ventDay = step(opts.options.ventDay, st.set.ventDay);
        if (b.key === 'cur') st.set.curtainAuto = b.d > 0;
        if (b.key === 'irr') st.set.waterPerDay = step(opts.options.waterPerDay, st.set.waterPerDay);
        if (b.key === 'time') st.night = b.d > 0;
        climate();
        if (need) emit({ type: 'set', set: Object.assign({}, st.set) });
        var msg = {
          vent: '천창 여는 온도 ' + st.set.ventDay + '℃ · ' + (st.night ? '낮에만 열려요' : '천창 ' + Math.round(st.vent * 100) + '% 열림'),
          cur: st.set.curtainAuto ? '보온커튼 자동 · 밤에 바깥이 10℃ 아래면 닫혀요' : '보온커튼 끔 · 밤에도 열어 둬요',
          irr: '관수량 ' + IRR[st.set.waterPerDay] + (st.autoWater ? ' · 이번 주는 자동으로 물을 줘요' : ' · 이번 주는 물을 더 안 줘요'),
          time: st.night ? '밤이 됐어요' : '낮이 됐어요',
        }[b.key];
        emit({ type: 'msg', text: msg });
        return;
      }
    }
    emit({ type: 'msg', text: '제어기 버튼(− +)을 눌러 설정을 바꿔요' });
  }

  // 세로 화면에서는 손이 화면 밖으로 나가지 않게 안쪽으로
  var handX = 0.32;
  function resize() { var w = canvas.clientWidth || 800, h = canvas.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); handX = Math.min(0.32, 0.3 * camera.aspect); hand.scale.setScalar(camera.aspect < 0.8 ? 0.7 : 1); }
  var ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(canvas); resize();

  var me = { x: 0, z: HL - 0.8, yaw: 0.22, pitch: -0.1 }, glide = null;
  var ray = new T.Raycaster(), ndc = new T.Vector2(), down = null, hover = null, keys = {};
  var targets = picks.filter(function (m) { return !m.isPart; }).concat(batches, [floorMesh]);
  function wants(k) {
    if (k === 'floor' || k === 'panel') return true;
    if (st.tool === 'scissors') return k === 'shoot' || k === 'leaf';
    if (st.tool === 'basket') return k === 'fruit';
    if (st.tool === 'water') return k === 'bed' || k === 'stem' || k === 'leaf' || k === 'fruit';
    return k === 'sensor' || k === 'bed' || k === 'fruit' || k === 'leaf' || k === 'shoot' || k === 'stem';
  }
  function cast(ev) {
    var r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    var hs = ray.intersectObjects(targets, false);
    for (var i = 0; i < hs.length; i++) {
      var o = hs[i].object.parts ? hs[i].object.parts[hs[i].instanceId] : hs[i].object; if (!o.visible || !o.userData.kind || o.userData.kind === 'gone') continue;
      if (hs[i].distance > 9 && o.userData.kind !== 'floor') continue;
      if (wants(o.userData.kind)) return { o: o, p: hs[i].point, uv: hs[i].uv, d: hs[i].distance };
      if (o.userData.kind !== 'bed') return null;
    }
    return null;
  }
  function blocked(x, z) {
    if (Math.abs(x) > HW - 0.35 || Math.abs(z) > HL - 0.35) return true;
    for (var i = 0; i < BEDS.length; i++) if (Math.abs(x - BEDS[i]) < 0.6 && Math.abs(z) < BED + 0.3) return true;
    return false;
  }
  function aisle(x, z) {
    if (!blocked(x, z)) return [x, z];
    var best = null;
    for (var ax = -HW + 0.6; ax <= HW - 0.6; ax += 0.15) if (!blocked(ax, z) && (!best || Math.abs(ax - x) < Math.abs(best - x))) best = ax;
    return best === null ? null : [best, Math.max(-HL + 0.5, Math.min(HL - 0.5, z))];
  }
  canvas.tabIndex = 0;
  function onDown(ev) { down = { x: ev.clientX, y: ev.clientY, moved: false }; canvas.setPointerCapture && canvas.setPointerCapture(ev.pointerId); canvas.focus && canvas.focus(); }
  function onMove(ev) {
    if (down) {
      var dx = ev.clientX - down.x, dy = ev.clientY - down.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) down.moved = true;
      if (down.moved) { me.yaw -= dx * 0.004; me.pitch = Math.max(-1.2, Math.min(1, me.pitch - dy * 0.004)); down.x = ev.clientX; down.y = ev.clientY; }
      return;
    }
    hover = cast(ev);
    canvas.style.cursor = hover ? 'pointer' : 'grab';
  }
  function onUp(ev) {
    var d = down; down = null; if (!d || d.moved) return;
    var h = cast(ev);
    // 손가락은 살짝 빗나가기 쉬워서, 도구를 들었을 때 바로 옆에 딸 것이 있으면 걷지 않고 그것을 잡음
    if (ev.pointerType === 'touch' && st.tool !== 'hand' && (!h || h.o.userData.kind === 'floor')) {
      for (var ri = 1; ri <= 2; ri++) for (var di = 0; di < 8; di++) {
        var near = cast({ clientX: ev.clientX + Math.cos(di * Math.PI / 4) * ri * 9, clientY: ev.clientY + Math.sin(di * Math.PI / 4) * ri * 9 });
        if (near && near.o.userData.kind !== 'floor' && near.o.userData.kind !== 'panel') { h = near; ri = 3; break; }
      }
    }
    if (!h) return;
    var u = h.o.userData;
    if (u.kind === 'floor') { var a = aisle(h.p.x, h.p.z); if (a) { glide = { fx: me.x, fz: me.z, tx: a[0], tz: a[1], t: 0 }; } return; }
    if (u.kind === 'panel') { pressPanel(h.uv); return; }
    act(h.o, u, h.p);
  }
  function onKey(ev, on) {
    var k = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' }[ev.code];
    if (k) { keys[k] = on; ev.preventDefault(); }
    if (on && /^Digit[1-4]$/.test(ev.code)) { var tl = ['hand', 'scissors', 'basket', 'water'][+ev.code.slice(5) - 1]; setTool(tl); emit({ type: 'tool', tool: tl }); }
  }
  var kd = function (e) { onKey(e, true); }, ku = function (e) { onKey(e, false); };
  if (!preview) { canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); }
  var leave = function () { hover = null; down = null; };
  canvas.addEventListener('pointerleave', leave); canvas.addEventListener('pointercancel', leave);
  canvas.addEventListener('keydown', kd); canvas.addEventListener('keyup', ku);

  var anims = [], swingT = 0;
  function swing() { swingT = 0.35; }
  function vanish(o, toHand) {
    o.userData = { kind: 'gone' }; work.gone.push(o.no);
    var start = o.getWorldPosition(new T.Vector3());
    if (o.batch) { o.batch.setMatrixAt(o.slot, ZERO); o.batch.instanceMatrix.needsUpdate = true; }
    o.parent.remove(o); scene.add(o); o.position.copy(start);
    anims.push({ t: 0, dur: 0.45, run: function (k) {
      if (toHand) { var hp = hand.getWorldPosition(new T.Vector3()); o.position.lerpVectors(start, hp, k); }
      else o.position.y = start.y - k * 0.4;
      o.scale.setScalar(Math.max(0.01, 1 - k));
    }, done: function () { scene.remove(o); } });
  }
  function act(o, u, at) {
    swing();
    if (st.tool === 'basket' && u.kind === 'fruit' && u.ripe) {
      vanish(o, true); work.fruit++; if (work.picked.indexOf(u.truss.no) < 0) work.picked.push(u.truss.no);
      did('바구니에 담았어요 · ' + u.truss.no + '화방 · 수확 ' + work.fruit + '개');
    } else if (st.tool === 'scissors' && u.kind === 'shoot') {
      vanish(o, false); work.shoot++;
      did('곁순을 잘랐어요 · ' + (F.autoPrune ? '이번 주는 설정대로 따는 주예요' : '양분이 열매로 가요 · 손으로 옮는 병은 조심해요'));
    } else if (st.tool === 'scissors' && u.kind === 'leaf' && u.sick) {
      vanish(o, false); work.leaf++;
      did('병든 잎을 잘랐어요 · ' + (F.autoPrune ? '이번 주는 설정대로 따는 주예요' : work.leaf === 1 ? '이번 주 잎 정리로 반영돼요' : '번지는 걸 줄여요 · 손으로 옮는 병은 조심해요'));
    } else if (st.tool === 'scissors' && u.kind === 'leaf') {
      emit({ type: 'msg', text: u.harm ? u.harm.name + ((u.harm.name.charCodeAt(u.harm.name.length - 1) - 0xac00) % 28 ? '은' : '는') + ' 포기째 걸리는 병이라 잎을 잘라도 낫지 않아요' : '건강한 잎이에요 · 광합성을 하니 남겨 둬요' });
    } else if (st.tool === 'water') {
      work.water++; if (work.wetBeds.indexOf(u.bed) < 0) work.wetBeds.push(u.bed);
      wetBed(u.bed); drops(BEDS[u.bed], o.batch ? o.getWorldPosition(new T.Vector3()).z : at.z);
      did(st.autoWater ? '이번 주는 자동으로도 물을 줘요 · 더 줘도 같아요'
        : F.soilAfter > F.soilWet ? '흙이 너무 젖어요 · 뿌리병과 열과 위험이 커져요'
        : F.soil < F.soilDry ? '바짝 마른 흙에 물을 줬어요 · 익던 열매가 터질 수 있어요'
        : '물을 줬어요 · 흙 수분 ' + F.soil + ' → ' + F.soilAfter);
    } else {
      var fruitText = !u.truss ? '' : u.ripe ? u.truss.no + '화방 · 빨갛게 익었어요 · 바구니로 따요' : u.truss.no + '화방 · 아직 덜 익었어요 · ' + (u.truss.ripeOn ? u.truss.ripeOn + '쯤 익어요' : '이번 작기 안에는 익기 어려워요');
      var soilText = '흙 수분 ' + F.soil + ' · ' + (F.soil < F.soilDry ? '바짝 말랐어요' : F.soil > F.soilWet ? '너무 젖었어요' : F.soil < F.soilDry + 20 ? '말라 가요' : '적당해요');
      var t = { sensor: '온도·습도 센서 · 이 값으로 제어기가 천창·커튼을 움직여요', fruit: fruitText, leaf: u.harm && !u.sick ? u.harm.name + '에 걸린 포기예요' : u.sick ? u.harm.name + ' 피해를 입은 잎 · 가위로 잘라요' : F.vitality < 40 ? '활력이 떨어져 잎이 옅어요' : '건강한 잎', shoot: '잎겨드랑이의 곁순 · 가위로 잘라요', stem: u.harm ? u.harm.name + '에 걸린 포기예요' : '토마토 줄기 · 줄에 감겨 위로 자라요', bed: soilText }[u.kind];
      if (u.kind === 'fruit' && (u.cracked || u.odd)) t = (u.cracked ? '껍질이 터진 열매(열과)' : '모양이 일그러진 열매(기형과)') + ' · ' + t;
      emit({ type: 'msg', text: t || '' });
    }
  }
  function did(text) { emit({ type: 'work', work: JSON.parse(JSON.stringify(work)) }); emit({ type: 'msg', text: text }); }
  function drops(x, z) {
    var n = 70, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { pos[i * 3] = x + (Math.random() - 0.5) * 0.5; pos[i * 3 + 1] = 0.5 + Math.random() * 0.6; pos[i * 3 + 2] = z + (Math.random() - 0.5) * 1.4; }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    var pt = new T.Points(geo, new T.PointsMaterial({ color: 0x8ec5ff, size: 0.05, transparent: true })); scene.add(pt);
    anims.push({ t: 0, dur: 1.1, run: function (k) { var a = geo.attributes.position.array; for (var i = 0; i < n; i++) a[i * 3 + 1] = Math.max(0.26, a[i * 3 + 1] - 0.03); geo.attributes.position.needsUpdate = true; pt.material.opacity = 1 - k; }, done: function () { scene.remove(pt); } });
  }
  function setTool(t) { st.tool = t; for (var k in toolModels) toolModels[k].visible = k === t; hover = null; }
  setTool('hand');

  var last = performance.now(), alive = true, look = new T.Vector3(), clock = 0;
  function frame(now) {
    if (!alive) return;
    var dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
    var f = (keys.f ? 1 : 0) - (keys.b ? 1 : 0), r = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    if (f || r) {
      glide = null;
      var sp = 2.2 * dt, sx = -Math.sin(me.yaw), sz = -Math.cos(me.yaw);
      var nx = me.x + (sx * f - sz * r) * sp, nz = me.z + (sz * f + sx * r) * sp;
      if (!blocked(nx, me.z)) me.x = nx; if (!blocked(me.x, nz)) me.z = nz;
    }
    if (glide) { glide.t = Math.min(1, glide.t + dt / 0.45); var e = 1 - Math.pow(1 - glide.t, 3); me.x = glide.fx + (glide.tx - glide.fx) * e; me.z = glide.fz + (glide.tz - glide.fz) * e; if (glide.t >= 1) glide = null; }
    if (preview) {
      // 가운데 통로를 앞뒤로 천천히 걸으며 좌우를 둘러봄
      var span = LEN - 3, ph = (clock * 0.32) % (span * 2), d = ph < span ? ph : span * 2 - ph;
      me.x = 0; me.z = HL - 1.5 - d; me.yaw = (ph < span ? 0 : Math.PI) + Math.sin(clock * 0.35) * 0.65; me.pitch = -0.14 + Math.sin(clock * 0.23) * 0.06;
    }
    var bob = glide ? Math.sin(glide.t * Math.PI) * 0.03 : preview ? Math.sin(clock * 3.2) * 0.012 : 0;
    if (!renderer.xr.isPresenting) {
      rig.position.set(me.x, 0, me.z);
      camera.position.set(0, EYE + bob, 0);
      look.set(-Math.sin(me.yaw) * Math.cos(me.pitch), EYE + Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));
      camera.lookAt(look.add(rig.position));
    } else rig.position.set(me.x, 0, me.z);
    // 천창·커튼
    var vo = ventOpen(); vents.forEach(function (p) { p.rotation.z += (vo * 0.6 - p.rotation.z) * Math.min(1, dt * 3); });
    curtainOpen += (Math.max(0.04, curtainTarget()) - curtainOpen) * Math.min(1, dt * 2);
    curtain.scale.y = curtainOpen * (LEN - 0.2); curtain.position.z = -HL + 0.1 + curtain.scale.y / 2;
    // 손 흔들림·휘두르기
    swingT = Math.max(0, swingT - dt);
    var sw = Math.sin((0.35 - swingT) / 0.35 * Math.PI) * (swingT > 0 ? 1 : 0);
    hand.position.set(handX, -0.3 + Math.sin(clock * 2) * 0.005 + sw * 0.05, -0.62 - sw * 0.12);
    hand.rotation.x = -sw * 0.6;
    var sc = toolModels.scissors.userData.blades; sc[0].rotation.y = 0.12 + sw * 0.25; sc[1].rotation.y = -0.12 - sw * 0.25;
    bugClouds.forEach(function (c) { var a = c.geo.attributes.position.array; for (var j = 0; j < a.length; j += 3) { a[j] = c.base[j] + Math.sin(clock * 2 + j) * 0.06; a[j + 1] = c.base[j + 1] + Math.sin(clock * 3 + j * 0.7) * 0.05; } c.geo.attributes.position.needsUpdate = true; });
    for (var i = anims.length - 1; i >= 0; i--) { var an = anims[i]; an.t += dt; var kk = Math.min(1, an.t / an.dur); an.run(kk); if (kk >= 1) { an.done && an.done(); anims.splice(i, 1); } }
    // 가리키는 곳 표시
    ring.visible = false; mark.visible = false;
    if (hover) {
      var hk = hover.o.userData.kind;
      if (hk === 'floor') { var a = aisle(hover.p.x, hover.p.z); if (a) { ring.visible = true; ring.position.set(a[0], 0.02, a[1]); ring.scale.setScalar(1 + Math.sin(clock * 6) * 0.08); } }
      else if (hk !== 'gone' && hk !== 'panel') { mark.visible = true; hover.o.getWorldPosition(mark.position); mark.lookAt(camera.getWorldPosition(new T.Vector3())); mark.scale.setScalar(hk === 'fruit' ? 0.8 : hk === 'shoot' ? 0.9 : 1.6); }
    }
    renderer.render(scene, camera);
  }
  climate();
  rig.position.set(me.x, 0, me.z);
  renderer.setAnimationLoop(frame);
  emit({ type: 'ready', sickTotal: sickTotal });

  return {
    setTool: setTool,
    enterVR: function () {
      if (!navigator.xr) return Promise.reject('no-xr');
      return navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }).then(function (s) { return renderer.xr.setSession(s); });
    },
    dispose: function () {
      alive = false; renderer.setAnimationLoop(null); if (ro) ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', leave); canvas.removeEventListener('pointercancel', leave);
      canvas.removeEventListener('keydown', kd); canvas.removeEventListener('keyup', ku);
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      });
      renderer.dispose();
      // 3D 연결(WebGL)을 바로 돌려줌 — 안 하면 들락날락할 때 쌓여서 새 장면을 못 만듦
      renderer.forceContextLoss();
    },
  };
}
