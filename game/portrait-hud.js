// Portrait HUD + closer chase camera. Landscape keeps the original layout.
// The 2D canvas is 1280x720 stretched to the full portrait viewport by CSS;
// portrait drawing below counter-scales into CSS-pixel coordinates so panels
// anchor to the screen edges undistorted instead of clustering mid-screen.
(function () {
  const isP = () => innerHeight > innerWidth;
  const scr = fn => {
    x.save();
    x.setTransform(W / innerWidth, 0, 0, H / innerHeight, 0, 0);
    fn(innerWidth, innerHeight);
    x.restore();
  };
  // Sky/particle effects keep their 1280x720 layout, letterboxed undistorted.
  const letterbox = orig => function () {
    if (!isP()) return orig();
    scr((vw, vh) => {
      const s = vw / W;
      x.translate(0, (vh - H * s) / 2);
      x.scale(s, s);
      orig();
    });
  };
  drawConstellation = letterbox(drawConstellation);
  drawGoldWaves = letterbox(drawGoldWaves);
  drawParticles = letterbox(drawParticles);

  const tapeP = (px, py, label, val, unit, col) => {
    glass(px, py, 76, 94, 14);
    x.textAlign = "center";
    x.fillStyle = col; x.font = "800 11px system-ui";
    x.fillText(label, px + 38, py + 20);
    x.fillStyle = "#fff"; x.font = "900 27px system-ui";
    x.fillText(Math.round(val), px + 38, py + 52);
    x.fillStyle = "#cfe3ee"; x.font = "700 12px system-ui";
    x.fillText(unit, px + 38, py + 72);
    x.strokeStyle = "rgba(255,255,255,.5)"; x.lineWidth = 2;
    x.beginPath();
    x.moveTo(px + 10, py + 84); x.lineTo(px + 66, py + 84);
    x.stroke();
  };

  const origMap = drawMap;
  drawMap = function () {
    if (!isP()) return origMap();
    scr((vw, vh) => {
      const big = UI.bigMap;
      const s = big ? Math.min(vw - 36, 430) : 104;
      const mx = big ? (vw - s) / 2 : vw - s - 10;
      const my = big ? (vh - s) / 2 - 30 : vh - s - 158;
      const sc = s / 1e3, P = (gx, gz) => [mx + (gx + 500) * sc, my + (500 - gz) * sc];
      if (big) { x.fillStyle = "rgba(5,10,24,.55)"; x.fillRect(0, 0, vw, vh); }
      x.save(); x.shadowColor = "rgba(0,0,0,.4)"; x.shadowBlur = 12;
      x.fillStyle = "#f4e7c8"; roundRect(mx - 6, my - 6, s + 12, s + 28, 12); x.fill(); x.restore();
      x.save(); roundRect(mx, my, s, s, 8); x.clip();
      x.fillStyle = "#4fc3c9"; x.fillRect(mx, my, s, s);
      x.save(); x.translate(mx + s / 2, my + s / 2); x.scale(-1, -1);
      x.drawImage(TC, -s / 2, -s / 2, s, s); x.restore();
      for (const b of BLD) {
        const [a, c] = P(b[0] - b[2] + 3, b[1] + b[3] - 3);
        x.fillStyle = b[5]; x.fillRect(a, c, (b[2] - 3) * 2 * sc, (b[3] - 3) * 2 * sc);
      }
      const [ra, rc] = P(-58, 430);
      x.fillStyle = "#3a3f4a"; x.fillRect(ra, rc, 116 * sc, 860 * sc);
      const nx = rings.find(q => !q.got);
      for (const r of rings) {
        if (r.got) continue;
        const [a, c] = P(r.x, r.z), pl = r === nx ? 1 + .35 * Math.sin(S.t * 6) : 1;
        x.fillStyle = "#ffd166"; x.strokeStyle = "#fff"; x.lineWidth = 1.2;
        x.beginPath(); x.arc(a, c, (big ? 6 : 3.6) * pl, 0, TAU); x.fill(); x.stroke();
      }
      const [a, c] = P(clamp(S.px, -490, 490), clamp(S.pz, -490, 490));
      x.save(); x.translate(a, c); x.rotate(S.hdg);
      x.fillStyle = "#e63946"; x.strokeStyle = "#fff"; x.lineWidth = 1.4;
      const k = big ? 1.5 : 1;
      x.beginPath(); x.moveTo(0, -9 * k); x.lineTo(6 * k, 7 * k);
      x.lineTo(0, 3 * k); x.lineTo(-6 * k, 7 * k); x.closePath(); x.fill(); x.stroke();
      x.restore(); x.restore();
      x.strokeStyle = "#b9854e"; x.lineWidth = 2; roundRect(mx, my, s, s, 8); x.stroke();
      x.fillStyle = "#7a4b22"; x.textAlign = "left";
      x.font = "900 " + (big ? 16 : 11) + "px system-ui";
      x.fillText("N ▲", mx + 5, my + (big ? 20 : 14));
      x.font = "800 " + (big ? 14 : 9.5) + "px system-ui";
      x.fillText(big ? "LANTERN COVE · 1 × 1 km" : "LANTERN COVE", mx, my + s + (big ? 20 : 15));
    });
  };

  const origHud = hud;
  hud = function () {
    if (!isP()) return origHud();
    if (S.mode !== "fly" && S.mode !== "pause") return; // title/done: overlay only
    scr((vw, vh) => {
      x.shadowColor = "rgba(4,12,24,.72)"; x.shadowBlur = 3; x.shadowOffsetY = 1;
      const hdg = ((S.hdg * 180 / Math.PI) % 360 + 360) % 360;
      const hdgDeg = Math.round(hdg) % 360;
      // Compass below the stacked top bars. Labels sit at fixed bearings and
      // slide by the true continuous heading offset, so cardinal letters
      // stay visible across the whole window instead of only appearing when
      // the rounded heading lands on an exact multiple of 15.
      const cw = Math.min(248, vw - 96), cx = vw / 2;
      glass(cx - cw / 2, 92, cw, 46, 14);
      x.textAlign = "center";
      const CARD = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
      x.save();
      roundRect(cx - cw / 2, 92, cw, 46, 14); x.clip();
      for (let deg = 0; deg < 360; deg += 15) {
        const off = ((deg - hdg + 540) % 360) - 180;
        if (Math.abs(off) > 62) continue;
        const px = cx + off * (cw / 124), card = deg % 90 === 0, inter = deg % 45 === 0;
        x.globalAlpha = clamp((62 - Math.abs(off)) / 10, 0, 1); // fade at the glass edge, no half-letters
        x.strokeStyle = card ? "rgba(255,209,102,.85)" : "rgba(217,236,247,.45)";
        x.lineWidth = card ? 2 : 1.2;
        x.beginPath(); x.moveTo(px, 97); x.lineTo(px, card ? 104 : 101); x.stroke();
        x.fillStyle = card ? "#ffd166" : inter ? "#ffe9b0" : "#d9ecf7";
        x.font = card ? "900 15px system-ui" : inter ? "800 12px system-ui" : "700 11px system-ui";
        x.fillText(CARD[deg] || String(deg), px, 117);
      }
      x.restore();
      x.fillStyle = "#ffdf8e";
      x.beginPath(); x.moveTo(cx, 118); x.lineTo(cx - 6, 126); x.lineTo(cx + 6, 126); x.closePath(); x.fill();
      x.fillStyle = "#fff"; x.font = "900 13px system-ui";
      x.fillText("HDG " + String(hdgDeg).padStart(3, "0") + "°", cx, 136);
      // Horizon, left edge under the top bars.
      x.save(); x.translate(41, 254);
      x.beginPath(); x.arc(0, 0, 27, 0, TAU); x.clip();
      x.rotate(-S.bank); x.translate(0, S.pitch * 36);
      x.fillStyle = "#5fa8cf"; x.fillRect(-36, -46, 72, 46);
      x.fillStyle = "#8a6a44"; x.fillRect(-36, 0, 72, 46);
      x.strokeStyle = "#fff"; x.lineWidth = 2;
      x.beginPath(); x.moveTo(-36, 0); x.lineTo(36, 0); x.stroke();
      x.restore();
      x.strokeStyle = "#ffe3a1"; x.lineWidth = 2.5;
      x.beginPath(); x.arc(41, 254, 27, 0, TAU); x.stroke();
      x.strokeStyle = "#ffd166"; x.lineWidth = 4; x.lineCap = "round";
      x.beginPath(); x.moveTo(24, 254); x.lineTo(36, 254); x.lineTo(41, 259);
      x.lineTo(46, 254); x.lineTo(58, 254); x.stroke();
      // Score, right edge below the round buttons.
      glass(vw - 150, 398, 140, 62, 14);
      x.textAlign = "left";
      x.fillStyle = "#ffd166"; x.font = "900 17px system-ui";
      x.save(); x.translate(vw - 138, 422);
      const sp = 1 + .22 * easeBack(S.scorePop); x.scale(sp, sp);
      x.fillText("SCORE " + Math.round(S.scoreShown), 0, 0); x.restore();
      x.fillStyle = "#fff"; x.font = "800 13px system-ui";
      x.fillText("Lanterns " + S.rings + " / " + rings.length, vw - 138, 442);
      x.fillStyle = S.time < 30 ? "#ff8a7a" : "#bfe8ff";
      x.fillText("Dawn in " + Math.ceil(S.time) + "s", vw - 138, 458);
      // Altitude / speed tapes on the edges, lower third.
      if (S.cam === "chase") {
        tapeP(10, vh - 372, "ALTITUDE", S.alt, "ft", "#ffd166");
        tapeP(vw - 86, vh - 372, "SPEED", S.spd, "kt", "#7ee2a8");
      }
      // Throttle, bottom-left above REM.
      glass(10, vh - 182, 158, 36, 12);
      x.fillStyle = "#fff3c4"; x.font = "800 12px system-ui"; x.textAlign = "left";
      x.fillText("THR", 20, vh - 159);
      x.fillStyle = "#26394d"; roundRect(56, vh - 170, 100, 13, 7); x.fill();
      const tg = x.createLinearGradient(56, 0, 156, 0);
      tg.addColorStop(0, "#b97a1e"); tg.addColorStop(.6, "#f2c14e"); tg.addColorStop(1, "#ffe9a8");
      x.fillStyle = tg; roundRect(56, vh - 170, 100 * S.thr, 13, 7); x.fill();
      // Mission banner, small, under the compass.
      if (S.msgT > 0) {
        const age = 3.2 - S.msgT, inn = easeOut(clamp(age / .35, 0, 1)), out = clamp(S.msgT / .4, 0, 1);
        x.save(); x.globalAlpha = Math.min(inn, out);
        x.translate(0, (1 - inn) * -16);
        let fs = 15; x.font = "900 " + fs + "px system-ui";
        while (x.measureText(S.msg).width > vw - 178 && fs > 10) { fs--; x.font = "900 " + fs + "px system-ui"; }
        const w = Math.min(vw - 176, x.measureText(S.msg).width + 26);
        const bcx = (vw - 66) / 2;
        glass(bcx - w / 2, 148, w, 36, 14);
        x.fillStyle = "#fff3c4"; x.textAlign = "center";
        x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 5;
        x.fillText(S.msg, bcx, 171);
        x.restore();
      }
      if (S.stall && S.mode === "fly") {
        x.fillStyle = "rgba(160,30,25,.9)";
        roundRect(vw / 2 - 104, 196, 208, 38, 12); x.fill();
        x.fillStyle = "#fff"; x.font = "900 17px system-ui"; x.textAlign = "center";
        x.fillText("STALL — NOSE DOWN", vw / 2, 220);
      }
      if (S.cam !== "chase") { // simple cockpit frame, bottom edge
        x.fillStyle = "#1d2733";
        roundRect(10, vh - 372, vw - 20, 118, 20); x.fill();
        x.strokeStyle = "#c9a45c"; x.lineWidth = 2.5;
        roundRect(10, vh - 372, vw - 20, 118, 20); x.stroke();
        x.textAlign = "center"; x.fillStyle = "#fff3c4";
        x.font = "800 13px system-ui";
        x.fillText("ALT " + Math.round(S.alt) + " ft    SPD " + Math.round(S.spd) +
          " kt    HDG " + String(hdgDeg).padStart(3, "0") + "°", vw / 2, vh - 316);
        x.fillStyle = "#26394d"; roundRect(vw / 2 - 90, vh - 296, 180, 14, 7); x.fill();
        x.fillStyle = "#f2c14e"; roundRect(vw / 2 - 90, vh - 296, 180 * S.thr, 14, 7); x.fill();
      }
    });
    drawMap();
  };

  const origCockpit = drawCockpit;
  drawCockpit = function () { if (!isP()) origCockpit(); };

  const origNext = drawNext;
  drawNext = function () {
    if (!isP()) return origNext();
    const nr = rings.find(q => !q.got);
    if (!nr || S.mode !== "fly") return;
    const rel = (Math.atan2(nr.x - S.px, nr.z - S.pz) - S.hdg + Math.PI * 3) % TAU - Math.PI;
    scr((vw, vh) => {
      x.save(); x.translate(vw / 2, vh - 404); x.rotate(rel);
      x.fillStyle = "#ffd166";
      x.beginPath(); x.moveTo(0, -20); x.lineTo(11, 12); x.lineTo(0, 5); x.lineTo(-11, 12);
      x.closePath(); x.fill(); x.restore();
      const v = new T.Vector3(-nr.x, nr.alt + 60, nr.z).project(CAM);
      const d = Math.hypot(nr.x - S.px, nr.z - S.pz, nr.alt - S.alt);
      if (v.z < 1 && Math.abs(v.x) < .95 && Math.abs(v.y) < .9 && d > 140) {
        const tx = "NEXT LANTERN  " + Math.round(d) + " m";
        x.font = "800 13px system-ui"; x.textAlign = "center";
        const w = x.measureText(tx).width + 26;
        const cx = clamp(vw / 2 + v.x * vw / 2, w / 2 + 8, vw - w / 2 - 8);
        const cy = clamp(vh / 2 - v.y * vh / 2, 206, vh - 440);
        glass(cx - w / 2, cy - 14, w, 28, 14);
        x.fillStyle = "#fff3c4"; x.fillText(tx, cx, cy + 5);
      }
    });
  };

  const origOverlay = overlay;
  overlay = function () {
    if (!isP()) return origOverlay();
    if (S.mode === "fly") return;
    scr((vw, vh) => {
      x.fillStyle = "rgba(5,10,24,.30)"; x.fillRect(0, 0, vw, vh);
      x.textAlign = "center";
      if (S.mode === "title") {
        x.save(); x.shadowColor = "rgba(255,170,60,.55)"; x.shadowBlur = 20;
        x.fillStyle = "#ffe9b0"; x.font = "900 44px Georgia,serif";
        x.fillText("LANTERN SKIFF", vw / 2, 150); x.restore();
        x.fillStyle = "#fff"; x.font = "800 17px system-ui";
        x.fillText("D A W N   C O U R I E R", vw / 2, 182);
        x.font = "600 15px system-ui"; x.fillStyle = "#eaf4ff";
        x.fillText("Fly to the floating paper lanterns", vw / 2, 226);
        x.fillText("over Lantern Cove, then land on", vw / 2, 248);
        x.fillText("the lit runway before dawn breaks.", vw / 2, 270);
        x.fillText("Each ring: +250 and +8 seconds.", vw / 2, 300);
        x.fillText("Landing needs 3+ rings.", vw / 2, 322);
        x.fillStyle = "rgba(8,18,32,.8)";
        roundRect(24, vh * .52, vw - 48, 92, 18); x.fill();
        x.strokeStyle = "#ffd166"; x.lineWidth = 2;
        roundRect(24, vh * .52, vw - 48, 92, 18); x.stroke();
        x.fillStyle = "#fff3c4"; x.font = "800 16px system-ui";
        x.fillText("Drag to steer · BOOST / REM", vw / 2, vh * .52 + 38);
        x.fillText("📷 camera · 🗺 map · ⚙ menu", vw / 2, vh * .52 + 66);
        const pulse = .72 + .28 * Math.sin(S.t * 4);
        x.fillStyle = "rgba(8,18,32,.85)";
        roundRect(24, vh - 196, vw - 48, 50, 25); x.fill();
        x.strokeStyle = "rgba(255,209,102," + pulse + ")"; x.lineWidth = 2;
        roundRect(24, vh - 196, vw - 48, 50, 25); x.stroke();
        x.fillStyle = "rgba(255,225,150," + pulse + ")";
        x.font = "900 19px system-ui";
        x.fillText("KETUK UNTUK TERBANG", vw / 2, vh - 164);
      } else if (S.mode === "pause") {
        x.fillStyle = "#fff3c4"; x.font = "900 42px system-ui";
        x.fillText("PAUSED", vw / 2, vh * .42);
        x.fillStyle = "#fff"; x.font = "700 17px system-ui";
        x.fillText("Ketuk ⏸ untuk lanjut terbang", vw / 2, vh * .42 + 40);
      } else {
        x.fillStyle = S.landed ? "#b9ffd2" : "#ffb0a1";
        x.font = "900 36px Georgia,serif";
        x.fillText(S.landed ? "DAWN DELIVERED" : S.crash ? "FLIGHT ENDED" : "DAWN HAS BROKEN", vw / 2, vh * .36);
        x.fillStyle = "#fff"; x.font = "800 22px system-ui";
        x.fillText("Score " + S.score + "  ·  Lanterns " + S.rings + " / " + rings.length, vw / 2, vh * .36 + 48);
        x.font = "700 15px system-ui"; x.fillStyle = "#eaf4ff";
        x.fillText(S.landed ? "Every lit lantern reached the islands." : "The archipelago keeps its lanterns", vw / 2, vh * .36 + 88);
        x.fillText(S.landed ? "The runway crew waves you in." : "a little longer. Try the rings in order.", vw / 2, vh * .36 + 112);
        x.fillStyle = "#ffd166"; x.font = "900 20px system-ui";
        x.fillText("KETUK UNTUK TERBANG LAGI", vw / 2, vh - 196);
      }
    });
  };

  setInterval(() => document.body.classList.toggle("lc-title",
    S.mode !== "fly" && S.mode !== "pause"), 250);

  // Bigger plane + closer chase camera (visual only, hitbox unchanged).
  const origV3 = window.v3;
  window.v3 = function (dt) {
    origV3(dt);
    const p = isP();
    pm.scale.setScalar(p ? 3.5 : 3.1);
    if (S.cam === "chase" && !V3.wide) {
      CAM.position.lerp(P3, p ? .34 : .26);
      CAM.position.y += p ? 4 : 2;
      CAM.lookAt(P3.x + FW.x * (p ? 52 : 68), P3.y + S.pitch * 55 + 8, P3.z + FW.z * (p ? 52 : 68));
      CAM.rotateZ(-S.bank * .05);
      if (p) { CAM.fov = Math.min(CAM.fov, 76) + (S.boost || 0) * 2; CAM.updateProjectionMatrix(); }
    }
  };
})();
