// 3D-Ansicht für Caps in der Logo-Vorschau. Das Modell ist ein 3D-Scan einer echten Kappe aus unserer Werkstatt
// (assets/3d/kappe.bin + kappe.jpg, erzeugt mit Katalog-Werkzeug/3d-scan). Die Textur ist grau, die Stofffarbe kommt aus der Vorschau.
// Wird erst geladen, wenn jemand die 3D-Ansicht öffnet. Braucht js/three.module.min.js (three.js r160, MIT-Lizenz).
import * as THREE from './three.module.min.js';

export function start(leinwand) {
  const renderer = new THREE.WebGLRenderer({ canvas: leinwand, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(30, 4 / 5, .1, 50);
  kamera.position.set(0, 1.7, 6.9); kamera.lookAt(0, .7, .35);
  szene.add(new THREE.HemisphereLight(0xffffff, 0xb5afa6, 2.1));
  const sonne = new THREE.DirectionalLight(0xffffff, 1.1); sonne.position.set(2.6, 4.2, 4); szene.add(sonne);
  const kappe = new THREE.Group(); szene.add(kappe);
  const stoff = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 1, metalness: 0, side: THREE.DoubleSide });

  // Fläche vorn auf der Krone, auf die Logo und Text gelegt werden (folgt der Form des Scans)
  const FX = .8, FY0 = .42, FY1 = 1.42, GN = 56, GM = 40, MB = 1024, MH = Math.round(MB * (FY1 - FY0) / (2 * FX));
  const mal = document.createElement('canvas'); mal.width = MB; mal.height = MH;
  const motivBild = new THREE.CanvasTexture(mal); motivBild.colorSpace = THREE.SRGBColorSpace; motivBild.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  let drehY = -.6, drehX = .05, offen = false, wunsch = null, da = false;
  const male = () => { offen = false; kappe.rotation.set(drehX, drehY, 0); renderer.render(szene, kamera); };
  const bitte = () => { if (!offen) { offen = true; requestAnimationFrame(male); } };
  const passe = () => { const b = leinwand.clientWidth || 400, h = leinwand.clientHeight || 500; renderer.setSize(b, h, false); kamera.aspect = b / h; kamera.updateProjectionMatrix(); bitte(); };
  if (window.ResizeObserver) new ResizeObserver(passe).observe(leinwand); passe();

  function baue(puffer, bild) {
    const k = new DataView(puffer), n = k.getUint32(4, true), ni = k.getUint32(8, true), lo = [], hi = [];
    for (let i = 0; i < 3; i++) { lo.push(k.getFloat32(12 + i * 4, true)); hi.push(k.getFloat32(24 + i * 4, true)); }
    const qp = new Uint16Array(puffer.slice(36, 36 + n * 6)), quv = new Uint16Array(puffer.slice(36 + n * 6, 36 + n * 10)), ind = new Uint16Array(puffer.slice(36 + n * 10, 36 + n * 10 + ni * 2));
    const ort = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 3; i++) ort[i] = lo[i % 3] + qp[i] / 65535 * (hi[i % 3] - lo[i % 3]);
    for (let i = 0; i < n * 2; i++) uv[i] = quv[i] / 65535;
    const form = new THREE.BufferGeometry(); form.setAttribute('position', new THREE.BufferAttribute(ort, 3)); form.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); form.setIndex(new THREE.BufferAttribute(ind, 1)); form.computeVertexNormals();
    bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = motivBild.anisotropy; stoff.map = bild; stoff.needsUpdate = true;
    kappe.add(new THREE.Mesh(form, stoff));

    // Höhe der Oberfläche über einem Raster von vorn gesehen (vorderster Punkt je Rasterpunkt)
    const tief = new Float32Array((GN + 1) * (GM + 1)).fill(-9), dx = 2 * FX / GN, dy = (FY1 - FY0) / GM;
    for (let t = 0; t < ni; t += 3) {
      const a = ind[t] * 3, b = ind[t + 1] * 3, c = ind[t + 2] * 3;
      const ax = ort[a], ay = ort[a + 1], az = ort[a + 2], bx = ort[b], by = ort[b + 1], bz = ort[b + 2], cx = ort[c], cy = ort[c + 1], cz = ort[c + 2];
      if (Math.max(az, bz, cz) < .1) continue;
      const fl = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(fl) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + FX) / dx)), i1 = Math.min(GN, Math.floor((Math.max(ax, bx, cx) + FX) / dx));
      const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - FY0) / dy)), j1 = Math.min(GM, Math.floor((Math.max(ay, by, cy) - FY0) / dy));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = -FX + i * dx, py = FY0 + j * dy;
        const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / fl, v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / fl, w = 1 - u - v;
        if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
        const z = u * az + v * bz + w * cz, q = j * (GN + 1) + i; if (z > tief[q]) tief[q] = z;
      }
    }
    // leicht glätten, damit kleine Beulen des Scans das Motiv nicht verziehen
    for (let lauf = 0; lauf < 2; lauf++) {
      const alt = tief.slice();
      for (let j = 1; j < GM; j++) for (let i = 1; i < GN; i++) { const q = j * (GN + 1) + i; if (alt[q] < -8) continue; let s = 0, m = 0; for (const o of [0, -1, 1, -GN - 1, GN + 1]) if (alt[q + o] > -8) { s += alt[q + o]; m++; } tief[q] = s / m; }
    }
    const fo = [], fuv = [], fi = [];
    for (let j = 0; j <= GM; j++) for (let i = 0; i <= GN; i++) { fo.push(-FX + i * dx, FY0 + j * dy, tief[j * (GN + 1) + i] + .012); fuv.push(i / GN, j / GM); }
    for (let j = 0; j < GM; j++) for (let i = 0; i < GN; i++) {
      const p = j * (GN + 1) + i, e = [p, p + 1, p + GN + 1, p + GN + 2], z = e.map(q => tief[q]);
      if (Math.min(...z) < -8 || Math.max(...z) - Math.min(...z) > .12) continue;
      fi.push(e[0], e[1], e[2], e[1], e[3], e[2]);
    }
    const fform = new THREE.BufferGeometry(); fform.setAttribute('position', new THREE.Float32BufferAttribute(fo, 3)); fform.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2)); fform.setIndex(fi); fform.computeVertexNormals();
    kappe.add(new THREE.Mesh(fform, new THREE.MeshStandardMaterial({ map: motivBild, transparent: true, roughness: .9, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
    da = true; if (wunsch) setze(...wunsch); bitte();
  }
  Promise.all([fetch('/assets/3d/kappe.bin').then(r => { if (!r.ok) throw new Error('Modell fehlt'); return r.arrayBuffer(); }), new THREE.TextureLoader().loadAsync('/assets/3d/kappe.jpg')])
    .then(([p, b]) => baue(p, b)).catch(e => { console.error('3D-Kappe:', e); leinwand.dispatchEvent(new CustomEvent('kappe3dfehler')); });

  // Drehen mit Maus oder Finger, Pfeiltasten gehen auch
  let zieh = null;
  leinwand.addEventListener('pointerdown', ev => { zieh = { x: ev.clientX, y: ev.clientY }; try { leinwand.setPointerCapture(ev.pointerId); } catch (e) {} });
  leinwand.addEventListener('pointermove', ev => { if (!zieh) return; drehY += (ev.clientX - zieh.x) * .011; drehX = Math.min(.9, Math.max(-.45, drehX + (ev.clientY - zieh.y) * .008)); zieh = { x: ev.clientX, y: ev.clientY }; bitte(); });
  ['pointerup', 'pointercancel'].forEach(n => leinwand.addEventListener(n, () => { zieh = null; }));
  leinwand.addEventListener('keydown', ev => { const w = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[ev.key]; if (!w) return; ev.preventDefault(); drehY += w[0]; drehX = Math.min(.9, Math.max(-.45, drehX + w[1])); bitte(); });

  // farbe: [r, g, b]; motive: [{ bild, x, y, b }] – x, y, b wie auf der Bühne (Anteile), bild ist ein fertig gezeichnetes Motiv
  function setze(farbe, motive) {
    wunsch = [farbe, motive]; if (!da) return;
    const [r, g, b] = farbe; stoff.color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    const x = mal.getContext('2d'), px = MB / (2 * FX); x.clearRect(0, 0, MB, MH);
    (motive || []).forEach(m => {
      const bw = m.bild.width || m.bild.naturalWidth || 1, bh = m.bild.height || m.bild.naturalHeight || 1;
      const pb = m.b * 2.6 * px, ph = pb * bh / bw, mx = MB / 2 + (m.x - .5) * 2 * px, my = MH * .5 + (m.y - .5) * 1.8 * px;
      x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 4; x.shadowOffsetY = 2; x.drawImage(m.bild, mx - pb / 2, my - ph / 2, pb, ph); x.restore();
    });
    motivBild.needsUpdate = true; bitte();
  }
  return { setze, nachVorn() { drehY = -.6; drehX = .05; bitte(); }, passe };
}
