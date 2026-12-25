// 3D-Ansicht für Caps in der Logo-Vorschau. Das Modell ist eine allgemeine Kappenform (kein Nachbau eines bestimmten Artikels).
// Wird erst geladen, wenn jemand die 3D-Ansicht öffnet. Braucht js/three.module.min.js (three.js r160, MIT-Lizenz).
import * as THREE from './three.module.min.js';

export function start(leinwand) {
  const renderer = new THREE.WebGLRenderer({ canvas: leinwand, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(30, 4 / 5, .1, 50);
  kamera.position.set(0, 1.3, 7.3); kamera.lookAt(0, .3, .3);
  szene.add(new THREE.HemisphereLight(0xffffff, 0x9a948c, 1.25));
  const sonne = new THREE.DirectionalLight(0xffffff, 1.7); sonne.position.set(2.6, 4.2, 4); szene.add(sonne);
  const gegen = new THREE.DirectionalLight(0xffffff, .5); gegen.position.set(-3, 1.5, -2.5); szene.add(gegen);
  const kappe = new THREE.Group(); szene.add(kappe);

  // Stoff der Krone: Farbe, feine Körnung, Nähte und das Motiv werden auf eine Fläche gemalt und um die Krone gelegt
  const TB = 2048, TH = 1024, stoff = document.createElement('canvas'); stoff.width = TB; stoff.height = TH;
  const textur = new THREE.CanvasTexture(stoff); textur.colorSpace = THREE.SRGBColorSpace; textur.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const RX = 1, RY = .84, RZ = 1.14;
  // Krone: unten fast senkrecht, oben flach (wie eine weiche Dad Cap), vorn etwas höher als hinten
  const KN = 96, KM = 40, ko = [], kuv = [], ki = [], HOCH = .8, ECK = 2 / 2.7;
  for (let j = 0; j <= KM; j++) for (let i = 0; i <= KN; i++) {
    const t = j / KM, a = t * Math.PI / 2, phi = i / KN * Math.PI * 2, r = Math.pow(Math.cos(a), ECK), vorn = Math.sin(phi);
    ko.push(-Math.cos(phi) * RX * r, HOCH * Math.pow(Math.sin(a), ECK) + .09 * vorn * Math.sin(2 * a), Math.sin(phi) * RZ * r + .05 * Math.sin(2 * a)); kuv.push(i / KN, t);
  }
  for (let j = 0; j < KM; j++) for (let i = 0; i < KN; i++) { const p = j * (KN + 1) + i, q = p + KN + 1; ki.push(p, p + 1, q, p + 1, q + 1, q); }
  const kform = new THREE.BufferGeometry(); kform.setAttribute('position', new THREE.Float32BufferAttribute(ko, 3)); kform.setAttribute('uv', new THREE.Float32BufferAttribute(kuv, 2)); kform.setIndex(ki); kform.computeVertexNormals();
  const krone = new THREE.Mesh(kform, new THREE.MeshStandardMaterial({ map: textur, roughness: .96, metalness: 0, side: THREE.DoubleSide, alphaTest: .5 })); kappe.add(krone);
  // Verschlussriemen hinten mit kleiner Schnalle
  const ro = [], ri = [], RW = .34, RS = 16;
  for (let i = 0; i <= RS; i++) { const phi = Math.PI * 1.5 - RW + 2 * RW * i / RS, x = -Math.cos(phi) * RX * .995, z = Math.sin(phi) * RZ * .995; ro.push(x, .015, z, x, .12, z); }
  for (let i = 0; i < RS; i++) { const p = i * 2; ri.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  const rform = new THREE.BufferGeometry(); rform.setAttribute('position', new THREE.Float32BufferAttribute(ro, 3)); rform.setIndex(ri); rform.computeVertexNormals();
  const stoffFarbe = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: .96, metalness: 0, side: THREE.DoubleSide });
  const knopf = new THREE.Mesh(new THREE.SphereGeometry(.075, 24, 12), stoffFarbe); knopf.scale.set(1, .45, 1); knopf.position.set(0, HOCH + .005, .0); kappe.add(knopf);
  kappe.add(new THREE.Mesh(rform, stoffFarbe));
  const schnalle = new THREE.Mesh(new THREE.BoxGeometry(.13, .14, .03), new THREE.MeshStandardMaterial({ color: 0xb9b3a6, roughness: .35, metalness: .9 })); schnalle.position.set(0, .068, -RZ - .005); kappe.add(schnalle);

  // Schirm: gebogene Fläche vorn, leicht nach unten geneigt, an den Seiten etwas heruntergezogen
  const N = 48, M = 10, A = 1.0, ort = [], nr = [];
  for (let i = 0; i <= N; i++) {
    const a = -A + 2 * A * i / N, lang = .8 * Math.pow(Math.cos(a / A * Math.PI / 2), .7);
    const bx = Math.sin(a) * RX * .995, bz = Math.cos(a) * RZ * .995, ax = Math.sin(a) * RX * 1.02, az = Math.cos(a) * RZ + lang;
    for (let j = 0; j <= M; j++) { const t = j / M, px = bx + (ax - bx) * t, pz = bz + (az - bz) * t; ort.push(px, .012 - t * lang * .22 - px * px * .3 * t, pz); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = i * (M + 1) + j, q = p + M + 1; nr.push(p, p + 1, q, p + 1, q + 1, q); }
  const form = new THREE.BufferGeometry(); form.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); form.setIndex(nr); form.computeVertexNormals();
  kappe.add(new THREE.Mesh(form, stoffFarbe));
  // Unterkante der Krone (Schweißband) als schmaler dunklerer Ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .018, 8, 96), new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 1 })); ring.rotation.x = Math.PI / 2; ring.scale.set(RX, RZ, 1); kappe.add(ring);

  let drehY = -.6, drehX = .05, offen = false;
  const male = () => { offen = false; kappe.rotation.set(drehX, drehY, 0); renderer.render(szene, kamera); };
  const bitte = () => { if (!offen) { offen = true; requestAnimationFrame(male); } };
  const passe = () => { const b = leinwand.clientWidth || 400, h = leinwand.clientHeight || 500; renderer.setSize(b, h, false); kamera.aspect = b / h; kamera.updateProjectionMatrix(); bitte(); };
  if (window.ResizeObserver) new ResizeObserver(passe).observe(leinwand); passe();

  // Drehen mit Maus oder Finger, Pfeiltasten gehen auch
  let zieh = null;
  leinwand.addEventListener('pointerdown', ev => { zieh = { x: ev.clientX, y: ev.clientY }; try { leinwand.setPointerCapture(ev.pointerId); } catch (e) {} });
  leinwand.addEventListener('pointermove', ev => { if (!zieh) return; drehY += (ev.clientX - zieh.x) * .011; drehX = Math.min(.9, Math.max(-.45, drehX + (ev.clientY - zieh.y) * .008)); zieh = { x: ev.clientX, y: ev.clientY }; bitte(); });
  ['pointerup', 'pointercancel'].forEach(n => leinwand.addEventListener(n, () => { zieh = null; }));
  leinwand.addEventListener('keydown', ev => { const w = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[ev.key]; if (!w) return; ev.preventDefault(); drehY += w[0]; drehX = Math.min(.9, Math.max(-.45, drehX + w[1])); bitte(); });

  // farbe: [r, g, b]; motive: [{ bild, x, y, b }] – x, y, b wie auf der Bühne (Anteile), bild ist ein fertig gezeichnetes Motiv
  function setze(farbe, motive) {
    const x = stoff.getContext('2d'), [r, g, b] = farbe, dunkel = 'rgb(' + Math.round(r * .78) + ',' + Math.round(g * .78) + ',' + Math.round(b * .78) + ')';
    x.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')'; x.fillRect(0, 0, TB, TH);
    const bild = x.getImageData(0, 0, TB, TH), d = bild.data;                 // feine Stoffkörnung
    for (let i = 0; i < d.length; i += 4) { const k = 1 + (((i * 2654435761) >>> 0) % 1000 / 1000 - .5) * .07 + ((i >> 2) % 3 === 0 ? -.012 : 0); d[i] = Math.min(255, d[i] * k); d[i + 1] = Math.min(255, d[i + 1] * k); d[i + 2] = Math.min(255, d[i + 2] * k); }
    x.putImageData(bild, 0, 0);
    for (let k = 0; k < 6; k++) {                                              // sechs Nähte, eine davon vorn in der Mitte
      const u = ((.25 + k / 6) % 1) * TB;
      x.strokeStyle = dunkel; x.lineWidth = 3; x.setLineDash([]); x.beginPath(); x.moveTo(u, 0); x.lineTo(u, TH); x.stroke();
      x.lineWidth = 1.5; x.setLineDash([9, 6]); [-9, 9].forEach(v => { x.beginPath(); x.moveTo(u + v, TH * .04); x.lineTo(u + v, TH); x.stroke(); });
    }
    x.setLineDash([]); x.lineWidth = 2; x.strokeStyle = dunkel; x.beginPath(); x.moveTo(0, TH - 22); x.lineTo(TB, TH - 22); x.stroke();
    (motive || []).forEach(m => {
      const bw = m.bild.width || m.bild.naturalWidth || 1, bh = m.bild.height || m.bild.naturalHeight || 1;
      const welt = m.b * 3, pb = 394 * welt, ph = 758 * welt * bh / bw;       // Breite in Stoff-Pixeln, an die Wölbung angepasst
      const u = .25 + (m.x - .5) * .34, v = Math.min(.82, Math.max(.16, .46 - (m.y - .5) * .9));
      x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 4; x.shadowOffsetY = 2; x.drawImage(m.bild, u * TB - pb / 2, (1 - v) * TH - ph / 2, pb, ph); x.restore();
    });
    const ox = .75 * TB, obr = .05 * TB, oho = .34 * TH;
    x.setLineDash([9, 6]); x.lineWidth = 2; x.strokeStyle = dunkel; x.beginPath(); x.ellipse(ox, TH, obr + 14, oho + 14, 0, Math.PI, 0); x.stroke(); x.setLineDash([]);
    x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.ellipse(ox, TH, obr, oho, 0, Math.PI, 0); x.fill(); x.restore();
    textur.needsUpdate = true; stoffFarbe.color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); ring.material.color.setRGB(r * .7 / 255, g * .7 / 255, b * .7 / 255, THREE.SRGBColorSpace);
    bitte();
  }
  return { setze, nachVorn() { drehY = -.6; drehX = .05; bitte(); }, passe };
}
