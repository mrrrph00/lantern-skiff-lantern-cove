// Lantern Cove realism layer, written for this entry.
// It sits on top of the base game and owns four things the base game
// handled too coarsely: the lighting rig, the shoreline foam, the
// building detail that makes the map read as a real city, and a guard
// that keeps the HUD above the WebGL canvas when graphics quality
// changes. Gameplay, controls, score and HUD layout are untouched.
(function () {
  "use strict";
  if (typeof THREE === "undefined" || typeof SC3 === "undefined") return;
  const T = THREE;
  const CITY = { x: 9500, z: -6500 };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mixColor = (a, b, t) =>
    new T.Color(a).lerp(new T.Color(b), clamp01(t));

  // ---------------------------------------------------------------
  // 1. HUD guard.
  // Changing quality toggles a CSS filter on the WebGL canvas; a
  // filtered element creates its own stacking context and can paint
  // over the 2D HUD canvas, which is exactly how the HUD used to
  // vanish on a graphics switch. Pin the layer order in code as
  // well as in CSS, and re-pin it whenever the quality class flips.
  // ---------------------------------------------------------------
  const hudCanvas = document.getElementById("c");
  const glCanvas = document.getElementById("g");
  const paintLayer = document.getElementById("paint");
  function pinHudLayers() {
    if (glCanvas) {
      glCanvas.style.position = "relative";
      glCanvas.style.zIndex = "0";
    }
    if (paintLayer) {
      paintLayer.style.zIndex = "1";
      paintLayer.style.pointerEvents = "none";
    }
    if (hudCanvas) {
      hudCanvas.style.position = "relative";
      hudCanvas.style.zIndex = "2";
    }
    for (const id of ["ui", "v2hud", "v3hud", "v3menu"]) {
      const el = document.getElementById(id);
      if (el) el.style.zIndex = "6";
    }
  }
  pinHudLayers();
  new MutationObserver(pinHudLayers).observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  addEventListener("resize", pinHudLayers);

  // ---------------------------------------------------------------
  // 2. Lighting rig.
  // The base game has one directional sun and one hemisphere light,
  // which leaves shadowed faces flat. Add a soft sky fill from the
  // opposite side and a warm ground bounce, then drive exposure and
  // fill strength from the in-game hour so dawn stays warm, noon
  // stays clean and night keeps readable silhouettes instead of
  // crushing to black.
  // ---------------------------------------------------------------
  const skyFill = new T.DirectionalLight(0xbdd2f2, 0.1);
  skyFill.position.set(-4000, 6000, -3000);
  SC3.add(skyFill);
  const groundBounce = new T.HemisphereLight(0xffe3c0, 0x2e4a52, 0.07);
  SC3.add(groundBounce);

  // SkyBrew-style grade, part 1: material albedos.
  // The washed-out look was not one bad light; it was near-white
  // albedos (facade texture #f2efe8, pale ground canvas, white
  // instanced houses) lit by hemisphere + ambient + two fills.
  // SkyBrew reads "real" because its concrete, asphalt and sea sit
  // in the mid-tones and the warm sun does the modelling. Pull the
  // big surfaces down into that range once; per-frame light levels
  // are handled in updateLighting below.
  function tintMaterial(mat, hex) {
    if (mat && mat.color) mat.color.set(hex);
  }
  try {
    // Real-map city: warm concrete tint over the window texture, so
    // facades read as sunlit stone and the glass goes blue-grey.
    if (typeof CM !== "undefined") tintMaterial(CM, "#a08b72");
    // Painted ground map (roads, parks, blocks): deepen the whole
    // canvas so asphalt and grass separate from the sand.
    if (typeof GR !== "undefined") tintMaterial(GR.material, "#7e7460");
    if (typeof TOWN !== "undefined") tintMaterial(TOWN.material, "#8a7a62");
    if (typeof PAD !== "undefined") tintMaterial(PAD.material, "#7d7a72");
    if (typeof RWY !== "undefined") tintMaterial(RWY.material, "#b8b4ac");
    // Instanced town houses and their roofs.
    if (typeof BI !== "undefined") tintMaterial(BI.material, "#a98a6e");
    if (typeof RI !== "undefined") tintMaterial(RI.material, "#9a7a68");
    // Sky dome: take the milk out of the gradient.
    if (typeof DOME !== "undefined")
      DOME.material.color.setRGB(0.8, 0.66, 0.62);
    // Facade texture repaint: darker blue-grey glass with mullions
    // and floor slabs, the pixel detail that makes an extruded
    // footprint read as a real building in SkyBrew. The base
    // texture was near-white with pale windows.
    if (typeof WD !== "undefined" && WD.image && WD.image.getContext) {
      const q = WD.image.getContext("2d");
      q.fillStyle = "#cfc2ae";
      q.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r++) {
        // floor slab shadow line
        q.fillStyle = "rgba(70,58,44,.55)";
        q.fillRect(0, r * 32 + 30, 256, 2);
        for (let c = 0; c < 6; c++) {
          const x = c * 42 + 7;
          const y = r * 32 + 6;
          const v = ((r * 7 + c * 13) % 5) / 5;
          const gr = q.createLinearGradient(0, y, 0, y + 20);
          gr.addColorStop(0, v > 0.6 ? "#8fb0c8" : "#5d7d99");
          gr.addColorStop(1, v > 0.6 ? "#4e6d88" : "#33485e");
          q.fillStyle = "#2e3238";
          q.fillRect(x - 2, y - 2, 32, 24);
          q.fillStyle = gr;
          q.fillRect(x, y, 28, 20);
          // mullion cross + sky glint
          q.fillStyle = "rgba(30,34,40,.8)";
          q.fillRect(x + 13, y, 2, 20);
          q.fillRect(x, y + 9, 28, 2);
          q.fillStyle = "rgba(255,240,210,.4)";
          q.fillRect(x, y, 28, 4);
        }
      }
      WD.needsUpdate = true;
    }
  } catch (e) {
    /* a renamed base-game global must never break the layer */
  }
  // Dim the flat ambient the base game adds; it lifts every shadow
  // face to the same value and kills modelling.
  SC3.traverse((o) => {
    if (o.isAmbientLight) o.intensity = 0.05;
    // Real shadows at every quality above low: buildings, houses
    // and trees cast; ground planes receive. The shadow camera
    // already follows the plane in the base game.
    if (o.isMesh && o.material && !o.material.isMeshBasicMaterial) {
      const big =
        o.geometry &&
        o.geometry.boundingSphere !== null &&
        o.geometry.type !== "PlaneGeometry";
      if (big && !o.material.transparent) o.castShadow = true;
      if (o.geometry && o.geometry.type === "PlaneGeometry")
        o.receiveShadow = true;
    }
  });
  if (typeof SUN !== "undefined") {
    SUN.shadow.bias = -0.00012;
    SUN.shadow.normalBias = 3.4;
  }
  // A gentle photographic filter on the GL canvas only. The HUD
  // guard above keeps the gauges painted over it.
  if (glCanvas)
    glCanvas.style.filter = "saturate(1.22) contrast(1.1) brightness(0.94)";

  function hourOfDay() {
    return window.V2 && typeof V2.hour === "number" ? V2.hour : 6.4;
  }
  function sunElevation() {
    return Math.sin(((hourOfDay() - 6) / 12) * Math.PI);
  }
  function updateLighting() {
    const el = sunElevation();
    const day = clamp01(el * 2.2 + 0.15);
    const night = clamp01(-el * 3 + 0.25);
    const golden = clamp01(1 - Math.abs(el) * 2.4) * (el > -0.25 ? 1 : 0);
    // Exposure: SkyBrew sits a stop under the old Lantern Cove
    // grade. ACES at ~0.85 keeps the sun warm without blowing the
    // ground and facades to white; night drops further so the lit
    // windows carry the scene.
    R3.toneMappingExposure = 0.79 + golden * 0.05 - night * 0.1;
    skyFill.intensity = 0.04 + day * 0.08;
    skyFill.color.copy(mixColor("#5a6aa8", "#cfe0ff", day));
    groundBounce.intensity = 0.03 + day * 0.05 + golden * 0.04;
    groundBounce.color.copy(mixColor("#8a6a8a", "#ffe3c0", golden));
    groundBounce.groundColor.copy(mixColor("#1c2a3a", "#3a5a5e", day));
    // One warm key light, weak fill: that ratio is what makes
    // SkyBrew shadows read. The base game resets SUN/HEM every
    // frame before this layer runs, so scaling here is stable.
    if (typeof SUN !== "undefined") {
      SUN.intensity *= 0.94;
      SUN.color.lerp(mixColor("#ff8a4a", "#ffd9a8", day), 0.55);
    }
    if (typeof HEM !== "undefined") {
      HEM.intensity *= 0.55;
      HEM.color.lerp(mixColor("#7a86c8", "#bcd4f2", day), 0.5);
      HEM.groundColor.copy(mixColor("#1e3038", "#44584c", day));
    }
    // Fog: deeper and later. Pale fog starting at 2.5 km was
    // bleaching the whole mid-ground; golden haze should only
    // soften the horizon, like SkyBrew's sunset air.
    if (SC3.fog) {
      const fogTone = mixColor("#c97a5e", "#8fb0cc", day).lerp(
        mixColor("#2a2a55", "#c97a5e", golden),
        golden * 0.7
      );
      SC3.fog.color.lerp(fogTone, 0.75);
      if (SC3.fog.near < 3600) SC3.fog.near = 3600;
    }
    // Sea: deep teal with a warm specular path, not pale cyan.
    try {
      if (typeof SEA3 !== "undefined") {
        SEA3.material.color.copy(
          mixColor("#0d3d56", "#146b7d", day).lerp(
            mixColor("#0d3d56", "#1a7d8a", golden),
            golden * 0.6
          )
        );
        SEA3.material.specular
          .copy(mixColor("#ff9a5a", "#ffe0b8", day))
          .multiplyScalar(0.3);
        SEA3.material.shininess = 42;
      }
      // Sun glow sprites: keep the halo, drop the white core wash.
      if (typeof SUNS !== "undefined") SUNS.material.opacity *= 0.72;
      if (typeof SUNC !== "undefined") SUNC.material.opacity *= 0.8;
    } catch (e) {
      /* renamed globals must never break the layer */
    }
    return { el, day, night, golden };
  }

  // ---------------------------------------------------------------
  // 2b. SkyBrew-style surface fixes, found via the scene graph.
  // The city buildings, painted city ground and sun-glitter plane
  // live inside base-game IIFEs, so name-based lookups (CM, GR, GP)
  // silently miss them — that is why the old facade repaint never
  // landed and the windows stayed pale slabs. Walk SC3 instead and
  // recognise each surface by geometry/material signature.
  // ---------------------------------------------------------------
  function paintFacade(mapTex, emissiveTex) {
    // One texture tile covers 28 m x 14.4 m of wall (base UVs), so
    // 10 bays x 5 floors gives ~2.8 m bays and ~2.9 m storeys:
    // real window proportions instead of 4.7 m-wide glass slabs.
    const cols = 10;
    const rows = 5;
    const W = 512;
    const H = 256;
    const lit = [];
    let seed = 712367;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const img = mapTex.image;
    img.width = W;
    img.height = H;
    const q = img.getContext("2d");
    // Warm concrete with subtle per-floor banding and grime.
    q.fillStyle = "#c9bda6";
    q.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) {
      q.fillStyle = rand() > 0.5 ? "rgba(90,76,58,.05)" : "rgba(255,250,238,.05)";
      q.fillRect(rand() * W, rand() * H, 3, 3);
    }
    const bw = W / cols;
    const bh = H / rows;
    for (let r = 0; r < rows; r++) {
      // floor slab shadow + spandrel band under each storey
      q.fillStyle = "rgba(74,62,46,.5)";
      q.fillRect(0, (r + 1) * bh - 3, W, 3);
      q.fillStyle = "rgba(255,248,232,.28)";
      q.fillRect(0, r * bh, W, 2);
      for (let c = 0; c < cols; c++) {
        const x = c * bw;
        const y = r * bh;
        // vertical pier between bays
        q.fillStyle = "rgba(96,82,64,.35)";
        q.fillRect(x, y, 2, bh);
        const wx = x + bw * 0.2;
        const wy = y + bh * 0.16;
        const ww = bw * 0.6;
        const wh = bh * 0.58;
        const roll = rand();
        const isLit = roll > 0.78;
        lit.push(isLit ? 0.45 + rand() * 0.55 : 0);
        // frame + sill shadow
        q.fillStyle = "#33383f";
        q.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        q.fillStyle = "rgba(60,50,38,.45)";
        q.fillRect(wx - 2, wy + wh + 2, ww + 4, 3);
        // glass: varied blue-grey, a few warm lit, some blinds
        const gr = q.createLinearGradient(0, wy, 0, wy + wh);
        if (isLit) {
          gr.addColorStop(0, "#ffd9a0");
          gr.addColorStop(1, "#e8a860");
        } else if (roll > 0.55) {
          gr.addColorStop(0, "#93b4cc");
          gr.addColorStop(1, "#4c6884");
        } else if (roll > 0.3) {
          gr.addColorStop(0, "#6d8aa6");
          gr.addColorStop(1, "#33485e");
        } else {
          gr.addColorStop(0, "#54687e");
          gr.addColorStop(1, "#26364a");
        }
        q.fillStyle = gr;
        q.fillRect(wx, wy, ww, wh);
        if (!isLit && roll < 0.42) {
          // half-drawn blind
          q.fillStyle = "rgba(232,224,204,.75)";
          q.fillRect(wx, wy, ww, wh * (0.3 + rand() * 0.35));
        }
        // mullions + sky glint
        q.fillStyle = "rgba(28,32,38,.85)";
        q.fillRect(wx + ww / 2 - 1, wy, 2, wh);
        q.fillRect(wx, wy + wh * 0.42, ww, 2);
        q.fillStyle = "rgba(255,244,220,.35)";
        q.fillRect(wx, wy, ww, 3);
      }
    }
    mapTex.needsUpdate = true;
    // Emissive twin, same grid: only the lit windows glow at night.
    if (emissiveTex && emissiveTex.image) {
      const eimg = emissiveTex.image;
      eimg.width = W;
      eimg.height = H;
      const e = eimg.getContext("2d");
      e.fillStyle = "#000";
      e.fillRect(0, 0, W, H);
      let k = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++, k++) {
          if (!lit[k]) continue;
          const wx = c * bw + bw * 0.2;
          const wy = r * bh + bh * 0.16;
          e.fillStyle =
            lit[k] > 0.75 ? "#ffd98a" : lit[k] > 0.6 ? "#ffb870" : "#c98a4e";
          e.fillRect(wx, wy, bw * 0.6, bh * 0.58);
          e.fillStyle = "rgba(0,0,0,.8)";
          e.fillRect(wx + bw * 0.3 - 1, wy, 2, bh * 0.58);
        }
      }
      emissiveTex.needsUpdate = true;
    }
  }

  function paintHouseTexture() {
    // Town houses were plain coloured boxes. A small stucco facade
    // with framed windows, shutters and a door reads as housing
    // from the air; instance colour still tints each house.
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const q = c.getContext("2d");
    q.fillStyle = "#e3d7c2";
    q.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) {
      q.fillStyle = "rgba(100,84,62,.05)";
      q.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    const win = (x, y, w, h, warm) => {
      q.fillStyle = "#4a4238";
      q.fillRect(x - 3, y - 3, w + 6, h + 6);
      const gr = q.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, warm ? "#ffd9a0" : "#8fb0c8");
      gr.addColorStop(1, warm ? "#e0a05c" : "#42586e");
      q.fillStyle = gr;
      q.fillRect(x, y, w, h);
      q.fillStyle = "rgba(40,36,30,.85)";
      q.fillRect(x + w / 2 - 1, y, 2, h);
      q.fillRect(x, y + h / 2 - 1, w, 2);
      q.fillStyle = "rgba(255,255,255,.8)";
      q.fillRect(x - 5, y + h + 3, w + 10, 4);
    };
    win(28, 34, 44, 54, false);
    win(106, 34, 44, 54, true);
    win(184, 34, 44, 54, false);
    win(28, 128, 44, 54, true);
    win(184, 128, 44, 54, false);
    // door with step
    q.fillStyle = "#5e4632";
    q.fillRect(108, 150, 40, 106);
    q.fillStyle = "#ffd166";
    q.fillRect(140, 204, 5, 5);
    q.fillStyle = "rgba(70,58,44,.5)";
    q.fillRect(100, 252, 56, 4);
    const tex = new T.CanvasTexture(c);
    tex.encoding = T.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  function paintSeaTexture() {
    // The old sea map was white stroke arcs tiled 340x; multiplied
    // by the sea colour and bumped, they drew hard white lines in
    // the sun path. Repaint as soft tonal patches with no strokes.
    if (typeof SEA3 === "undefined") return;
    const tex = SEA3.material.map;
    if (!tex || !tex.image) return;
    const img = tex.image;
    img.width = img.height = 256;
    const q = img.getContext("2d");
    q.fillStyle = "#bccfcb";
    q.fillRect(0, 0, 256, 256);
    let seed = 99173;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 240; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 14 + rand() * 42;
      const gr = q.createRadialGradient(x, y, 0, x, y, r);
      const tone = rand() > 0.5 ? "190,214,212" : "226,238,236";
      gr.addColorStop(0, "rgba(" + tone + ",.35)");
      gr.addColorStop(1, "rgba(" + tone + ",0)");
      q.fillStyle = gr;
      q.beginPath();
      q.arc(x, y, r, 0, Math.PI * 2);
      q.fill();
    }
    tex.repeat.set(150, 150);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    SEA3.material.bumpScale = 0.1;
    SEA3.material.shininess = 42;
    SEA3.receiveShadow = true;
    SEA3.castShadow = false;
  }

  function softenGlitterPlane(mesh) {
    // 1800x20000 additive plane of white dashes: the "garis putih"
    // in the sun reflection, drawn over land as well as sea.
    // Narrow it, swap dashes for sparse round glints, lift it clear
    // of the runway stack and let the base opacity cap (lo*.15)
    // keep it a sheen instead of stripes.
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    const q = c.getContext("2d");
    let seed = 424243;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < 260; i++) {
      const a = (rand() + rand() + rand()) / 3;
      const x = 64 + (a - 0.5) * 112;
      const y = rand() * 256;
      const r = 1 + rand() * 2.6;
      const gr = q.createRadialGradient(x, y, 0, x, y, r * 2.2);
      gr.addColorStop(0, "rgba(255,240,214,.8)");
      gr.addColorStop(1, "rgba(255,240,214,0)");
      q.fillStyle = gr;
      q.beginPath();
      q.arc(x, y, r * 2.2, 0, Math.PI * 2);
      q.fill();
    }
    const fade = q.createLinearGradient(0, 0, 128, 0);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(0.5, "rgba(0,0,0,0)");
    fade.addColorStop(1, "rgba(0,0,0,1)");
    q.globalCompositeOperation = "destination-out";
    q.fillStyle = fade;
    q.fillRect(0, 0, 128, 256);
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(1, 16);
    mesh.material.map = tex;
    mesh.material.needsUpdate = true;
    mesh.scale.x = 0.42;
    mesh.position.y = 1.1;
    mesh.renderOrder = 4;
  }

  let cityMeshes = 0;
  let groundLayers = 0;
  let glitterSoftened = false;
  try {
    paintSeaTexture();
    const houseTex = paintHouseTexture();
    SC3.traverse((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m) return;
      const par = (o.geometry && o.geometry.parameters) || {};
      // City building shells: vertex-coloured, emissive window map.
      if (m.emissiveMap && m.map && m.vertexColors) {
        if (cityMeshes === 0) paintFacade(m.map, m.emissiveMap);
        m.color.set("#ffffff");
        m.map.anisotropy = 8;
        m.map.encoding = T.sRGBEncoding;
        if (m.emissiveMap) m.emissiveMap.encoding = T.sRGBEncoding;
        o.castShadow = true;
        o.receiveShadow = true;
        cityMeshes++;
        return;
      }
      // Sun glitter plane signature.
      if (par.width === 1800 && par.height === 20000 && m.blending === T.AdditiveBlending) {
        softenGlitterPlane(o);
        glitterSoftened = true;
        return;
      }
      // Flat ground stack: sea/town/city-map/pad/runway. These
      // flickered (z-fighting + transparent sorting + castShadow
      // acne). Separate by renderOrder + polygonOffset, write
      // depth with alphaTest, receive but never cast shadows.
      const flat =
        o.geometry &&
        o.geometry.type === "PlaneGeometry" &&
        o.rotation.x < -1.4 &&
        Math.abs(o.position.y) < 6 &&
        (par.width || 0) > 100;
      if (flat) {
        o.castShadow = false;
        o.receiveShadow = true;
        m.polygonOffset = true;
        if (par.width >= 80000) {
          o.renderOrder = 0; // sea
          m.polygonOffsetFactor = 2;
          m.polygonOffsetUnits = 2;
        } else if (par.width === 1000) {
          o.renderOrder = 1; // painted town ground
          m.alphaTest = 0.03;
          m.depthWrite = true;
          m.polygonOffsetFactor = 1;
          m.polygonOffsetUnits = 1;
        } else if (par.width > 1500) {
          o.renderOrder = 1; // painted real-map city ground
          m.alphaTest = 0.03;
          m.depthWrite = true;
          m.color.set("#8a7d68");
          if (m.map) m.map.anisotropy = 8;
          m.polygonOffsetFactor = 1;
          m.polygonOffsetUnits = 1;
        } else if (par.width === 240) {
          o.renderOrder = 2; // airport pad
          m.polygonOffsetFactor = -1;
          m.polygonOffsetUnits = -1;
        } else if (par.width === 116) {
          o.renderOrder = 3; // runway
          m.polygonOffsetFactor = -2;
          m.polygonOffsetUnits = -2;
          if (m.map) m.map.anisotropy = 8;
        }
        groundLayers++;
        return;
      }
      // Instanced town houses: give the boxes the house facade.
      if (o.isInstancedMesh && m.vertexColors && !m.map && o.count > 40) {
        m.map = houseTex;
        m.needsUpdate = true;
      }
    });
  } catch (e) {
    /* scene-graph fixes must never break the layer */
  }

  // ---------------------------------------------------------------
  // 3. Shoreline foam, thin edition.
  // The old foam stacked a wide additive lagoon disc, a thick ring
  // and a second animated ring, which read as a white tyre around
  // every island. Replace that look with one dashed lace line at
  // the waterline plus a faint second lace a little further out,
  // both breathing slowly. Nothing here is wider than a few metres.
  // ---------------------------------------------------------------
  const foamGroup = new T.Group();
  const foamLines = [];
  function foamRing(radius, opacity, dash, gap) {
    const pts = [];
    const seg = 72;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 7 + radius) * 0.006;
      pts.push(
        new T.Vector3(Math.cos(a) * radius * wobble, 0, Math.sin(a) * radius * wobble)
      );
    }
    const geo = new T.BufferGeometry().setFromPoints(pts);
    const mat = new T.LineDashedMaterial({
      color: 0xffffff,
      transparent: true,
      opacity,
      dashSize: dash,
      gapSize: gap,
      depthWrite: false,
    });
    const line = new T.Line(geo, mat);
    line.computeLineDistances();
    return line;
  }
  if (typeof islands !== "undefined") {
    for (const isle of islands) {
      const inner = foamRing(isle.r * 1.015, 0.5, 26, 18);
      inner.position.set(-isle.x, 1.1, isle.z);
      const outer = foamRing(isle.r * 1.06, 0.22, 18, 30);
      outer.position.set(-isle.x, 1.0, isle.z);
      foamGroup.add(inner, outer);
      foamLines.push({ inner, outer, phase: isle.seed || 0 });
    }
  }
  SC3.add(foamGroup);

  function updateFoam(t, day) {
    for (const f of foamLines) {
      const breathe = 0.5 + 0.5 * Math.sin(t * 0.9 + f.phase);
      f.inner.material.opacity = (0.3 + breathe * 0.28) * (0.35 + day * 0.65);
      f.outer.material.opacity = (0.1 + breathe * 0.14) * (0.35 + day * 0.65);
      const s = 1 + Math.sin(t * 0.55 + f.phase) * 0.004;
      f.inner.scale.set(s, 1, s);
      f.outer.scale.set(2 - s, 1, 2 - s);
    }
  }

  // ---------------------------------------------------------------
  // 4. Building detail for the real-map city.
  // Extruded footprints alone read as coloured blocks. Rooftop
  // plant boxes, water tanks and antenna masts on the taller
  // buildings, plus streetlights along the wider roads, are the
  // small silhouettes that make a city look inhabited from the air.
  // Everything is instanced, so the cost is three draw calls.
  // ---------------------------------------------------------------
  const dummy = new T.Object3D();
  function seededPick(list, stride, cap) {
    const out = [];
    for (let i = 0; i < list.length && out.length < cap; i += stride) {
      out.push(list[i]);
    }
    return out;
  }
  function buildingCentroid(ringPts) {
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (let i = 0; i < ringPts.length; i += 2) {
      sx += ringPts[i];
      sz += ringPts[i + 1];
      n++;
    }
    return [sx / n, sz / n];
  }

  let roofUnits = null;
  let roofTanks = null;
  let antennas = null;
  let streetLights = null;
  const lampGlowMat = new T.MeshBasicMaterial({
    color: 0xffd9a0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });

  function buildCityDetail() {
    if (typeof TKD === "undefined" || !TKD.B) return;
    const tall = TKD.B.filter((b) => b[0] >= 26);
    const roofs = seededPick(tall, 3, 420);
    const roofMat = new T.MeshLambertMaterial({ color: 0x8d9299 });
    roofUnits = new T.InstancedMesh(
      new T.BoxGeometry(7, 3.2, 5),
      roofMat,
      Math.max(roofs.length, 1)
    );
    roofTanks = new T.InstancedMesh(
      new T.CylinderGeometry(2.2, 2.2, 4.4, 8),
      new T.MeshLambertMaterial({ color: 0xa8a29a }),
      Math.max(roofs.length, 1)
    );
    antennas = new T.InstancedMesh(
      new T.CylinderGeometry(0.16, 0.3, 13, 4),
      new T.MeshBasicMaterial({ color: 0x3a3f46 }),
      Math.max(roofs.length, 1)
    );
    roofs.forEach((b, i) => {
      const [cx, cz] = buildingCentroid(b[1]);
      const wx = -(CITY.x + cx);
      const wz = CITY.z + cz;
      const turn = ((i * 37) % 8) * (Math.PI / 8);
      dummy.position.set(wx + 3, b[0] + 1.6, wz - 2);
      dummy.rotation.set(0, turn, 0);
      dummy.scale.setScalar(0.8 + ((i * 13) % 5) * 0.16);
      dummy.updateMatrix();
      roofUnits.setMatrixAt(i, dummy.matrix);
      dummy.position.set(wx - 4, b[0] + 2.2, wz + 3);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.85 + ((i * 7) % 4) * 0.14);
      dummy.updateMatrix();
      roofTanks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(wx, b[0] + 6.5, wz);
      dummy.scale.setScalar(b[0] > 70 ? 1.5 : 1);
      dummy.updateMatrix();
      antennas.setMatrixAt(i, dummy.matrix);
    });
    roofUnits.castShadow = true;
    roofUnits.receiveShadow = true;
    SC3.add(roofUnits, roofTanks, antennas);

    // Streetlights: sample points along the wider OSM roads.
    const lampPts = [];
    if (TKD.R) {
      for (const [w, pts] of TKD.R) {
        if (w < 10) continue;
        for (let i = 0; i + 3 < pts.length; i += 6) {
          lampPts.push([pts[i], pts[i + 1]]);
          if (lampPts.length >= 900) break;
        }
        if (lampPts.length >= 900) break;
      }
    }
    const lampGeo = new T.BufferGeometry();
    const lampPos = new Float32Array(Math.max(lampPts.length, 1) * 3);
    lampPts.forEach((p, i) => {
      lampPos[i * 3] = -(CITY.x + p[0]);
      lampPos[i * 3 + 1] = 7;
      lampPos[i * 3 + 2] = CITY.z + p[1];
    });
    lampGeo.setAttribute("position", new T.BufferAttribute(lampPos, 3));
    streetLights = new T.Points(
      lampGeo,
      new T.PointsMaterial({
        color: 0xffd9a0,
        size: 5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: T.AdditiveBlending,
        sizeAttenuation: true,
      })
    );
    streetLights.frustumCulled = false;
    SC3.add(streetLights);
  }
  buildCityDetail();

  function updateCityDetail(night, quality) {
    if (streetLights) {
      streetLights.material.opacity = night * 0.85;
      streetLights.visible = quality !== "low" || night > 0.4;
    }
    const detailOn = quality !== "low";
    if (antennas) antennas.visible = detailOn;
    if (roofTanks) roofTanks.visible = detailOn;
  }

  // ---------------------------------------------------------------
  // 5. Round park trees.
  // The base game plants cones everywhere, which reads as a pine
  // forest even in city parks. A second instanced canopy of soft
  // spheres in varied greens, scattered over the park polygons of
  // the real map, breaks that uniformity.
  // ---------------------------------------------------------------
  let roundTrees = null;
  function buildRoundTrees() {
    if (typeof TKD === "undefined" || !TKD.PK) return;
    const spots = [];
    let seed = 20261220;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (const ringPts of TKD.PK) {
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      for (let i = 0; i < ringPts.length; i += 2) {
        minX = Math.min(minX, ringPts[i]);
        maxX = Math.max(maxX, ringPts[i]);
        minZ = Math.min(minZ, ringPts[i + 1]);
        maxZ = Math.max(maxZ, ringPts[i + 1]);
      }
      for (let t = 0; t < 90 && spots.length < 650; t++) {
        const px = minX + rand() * (maxX - minX);
        const pz = minZ + rand() * (maxZ - minZ);
        let inside = false;
        for (let i = 0, j = ringPts.length - 2; i < ringPts.length; j = i, i += 2) {
          if (
            ringPts[i + 1] > pz !== ringPts[j + 1] > pz &&
            px <
              ((ringPts[j] - ringPts[i]) * (pz - ringPts[i + 1])) /
                (ringPts[j + 1] - ringPts[i + 1]) +
                ringPts[i]
          ) {
            inside = !inside;
          }
        }
        if (inside) spots.push([px, pz, 0.7 + rand() * 0.9]);
      }
    }
    if (!spots.length) return;
    roundTrees = new T.InstancedMesh(
      new T.IcosahedronGeometry(8, 1),
      new T.MeshLambertMaterial({ flatShading: true }),
      spots.length
    );
    const greens = ["#4d8a4a", "#5d9a52", "#3d7a44", "#6da75c", "#87b06a"];
    spots.forEach((p, i) => {
      dummy.position.set(-(CITY.x + p[0]), 9 * p[2], CITY.z + p[1]);
      dummy.rotation.set(0, i * 1.7, 0);
      dummy.scale.set(p[2], p[2] * 0.82, p[2]);
      dummy.updateMatrix();
      roundTrees.setMatrixAt(i, dummy.matrix);
      roundTrees.setColorAt(i, new T.Color(greens[i % greens.length]));
    });
    roundTrees.castShadow = true;
    SC3.add(roundTrees);
  }
  buildRoundTrees();

  // ---------------------------------------------------------------
  // 6. Sea sparkle near the plane.
  // A field of tiny glints that wraps around the camera gives the
  // water a sense of scale at low altitude, where the tiled wave
  // texture alone looks flat. Points recycle in a 1600 m box.
  // ---------------------------------------------------------------
  const SPARK_N = 420;
  const sparkPos = new Float32Array(SPARK_N * 3);
  for (let i = 0; i < SPARK_N; i++) {
    sparkPos[i * 3] = (Math.random() - 0.5) * 1600;
    sparkPos[i * 3 + 1] = 1.4;
    sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 1600;
  }
  const sparkGeo = new T.BufferGeometry();
  sparkGeo.setAttribute("position", new T.BufferAttribute(sparkPos, 3));
  const sparkles = new T.Points(
    sparkGeo,
    new T.PointsMaterial({
      color: 0xfff2d8,
      size: 2.3,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: T.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  sparkles.frustumCulled = false;
  SC3.add(sparkles);

  function updateSparkles(t, day, quality) {
    sparkles.visible = quality !== "low";
    if (!sparkles.visible || typeof CAM === "undefined") return;
    const cx = CAM.position.x;
    const cz = CAM.position.z;
    for (let i = 0; i < SPARK_N; i++) {
      let dx = sparkPos[i * 3] - cx;
      let dz = sparkPos[i * 3 + 2] - cz;
      if (dx > 800) sparkPos[i * 3] -= 1600;
      else if (dx < -800) sparkPos[i * 3] += 1600;
      if (dz > 800) sparkPos[i * 3 + 2] -= 1600;
      else if (dz < -800) sparkPos[i * 3 + 2] += 1600;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkles.material.opacity =
      (0.1 + 0.1 * Math.sin(t * 2.3)) * (0.25 + day * 0.75);
  }

  // ---------------------------------------------------------------
  // 7. Soft grade overlay.
  // A very light warm vignette ties the sky, sea and city into one
  // photograph. It sits under the HUD (z-index 1) and never takes
  // pointer events, so it cannot swallow a tap or hide a gauge.
  // ---------------------------------------------------------------
  const grade = document.createElement("div");
  grade.id = "lantern-grade";
  grade.style.cssText =
    "position:fixed;inset:0;pointer-events:none;z-index:1;" +
    "background:radial-gradient(115% 90% at 50% 42%,transparent 58%," +
    "rgba(20,14,44,.34) 100%),linear-gradient(180deg," +
    "rgba(255,170,100,.08),transparent 34%,rgba(14,54,84,.12));";
  document.body.appendChild(grade);

  function updateGrade(golden, night) {
    grade.style.opacity = String(0.55 + golden * 0.45);
    grade.style.filter = night > 0.5 ? "saturate(.92)" : "saturate(1.04)";
  }

  // ---------------------------------------------------------------
  // 8. Quality-aware detail budget.
  // Low keeps the foam lace and lighting (they are cheap and carry
  // the look) and drops antennas, tanks, sparkles and half the
  // round trees. The HUD guard above runs at every quality, which
  // is the point: switching graphics must never cost the gauges.
  // ---------------------------------------------------------------
  let lastQuality = "";
  function applyDetailBudget(quality) {
    if (quality === lastQuality) return;
    lastQuality = quality;
    pinHudLayers();
    if (roundTrees) {
      roundTrees.count =
        quality === "low"
          ? Math.floor(roundTrees.instanceMatrix.count / 2)
          : roundTrees.instanceMatrix.count;
    }
    foamGroup.visible = true;
    grade.style.display = quality === "low" ? "none" : "block";
  }

  // ---------------------------------------------------------------
  // Main loop for this layer. It only reads game state; the base
  // game keeps sole ownership of physics, scoring and the HUD.
  // ---------------------------------------------------------------
  let lastFrame = performance.now();
  function realismFrame(now) {
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const t = typeof S !== "undefined" ? S.t : now / 1000;
    const quality = typeof QUALITY !== "undefined" ? QUALITY : "high";
    const light = updateLighting();
    updateFoam(t, light.day);
    updateCityDetail(light.night, quality);
    updateSparkles(t, light.day, quality);
    updateGrade(light.golden, light.night);
    applyDetailBudget(quality);
    void dt;
    requestAnimationFrame(realismFrame);
  }
  requestAnimationFrame(realismFrame);

  // Small public handle for verification: lets a test confirm the
  // layer is alive and which quality it last saw, without reaching
  // into the closure.
  window.__lanternRealism = {
    foamRings: foamLines.length,
    cityMeshes,
    groundLayers,
    glitterSoftened,
    quality: () => lastQuality,
    hudZ: () => (hudCanvas ? getComputedStyle(hudCanvas).zIndex : null),
    glZ: () => (glCanvas ? getComputedStyle(glCanvas).zIndex : null),
  };
})();
