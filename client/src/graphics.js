// v0.8 — pipeline de rendu : post-traitement pmndrs « postprocessing » + occlusion ambiante N8AO,
// avec 4 préréglages de qualité (détection automatique sur mobile, modifiable dans les Réglages).
import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, VignetteEffect,
  ToneMappingEffect, ToneMappingMode, HueSaturationEffect, BrightnessContrastEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

export const QUALITY = ['Bas', 'Moyen', 'Élevé', 'Ultra'];
// pr : pixel ratio max ; post : post-traitement ; ao : occlusion ambiante ; shadow : taille de la carte d'ombres
const PRESETS = [
  { pr: 1, post: false, ao: 0, shadow: 0, bloom: false },
  { pr: 1.5, post: true, ao: 0, shadow: 1024, bloom: true },
  { pr: 1.75, post: true, ao: 1, shadow: 2048, bloom: true },
  { pr: 2, post: true, ao: 2, shadow: 4096, bloom: true },
];

export class Graphics {
  constructor(renderer, scene, camera, isTouch) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    const saved = localStorage.getItem('dz_quality');
    this.level = saved !== null ? Math.max(0, Math.min(3, Number(saved))) : isTouch ? 1 : 2;
    this.exposure = 1;
    this.composer = null;
    this.onShadowChange = null;
    this.build();
  }

  get preset() { return PRESETS[this.level]; }
  get shadowSize() { return this.preset.shadow; }

  setLevel(level) {
    const before = this.preset.shadow > 0;
    this.level = Math.max(0, Math.min(3, level));
    localStorage.setItem('dz_quality', String(this.level));
    this.build();
    if ((this.preset.shadow > 0) !== before || this.preset.shadow) this.onShadowChange?.();
  }

  setExposure(e) {
    this.exposure = e;
    this.renderer.toneMappingExposure = e;
  }

  build() {
    const r = this.renderer;
    const P = this.preset;
    this.composer?.dispose();
    this.composer = null;
    r.setPixelRatio(Math.min(window.devicePixelRatio, P.pr));
    r.shadowMap.enabled = P.shadow > 0;
    r.shadowMap.type = this.level >= 3 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (!P.post) {
      r.toneMapping = THREE.ACESFilmicToneMapping;
      this.resize();
      return;
    }
    // Avec le compositeur, la tonalité est appliquée en fin de chaîne (après le bloom).
    r.toneMapping = THREE.NoToneMapping;
    const composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    composer.addPass(new RenderPass(this.scene, this.camera));
    if (P.ao) {
      const size = r.getDrawingBufferSize(new THREE.Vector2());
      const ao = new N8AOPostPass(this.scene, this.camera, size.x, size.y);
      ao.configuration.aoRadius = 2.2;
      ao.configuration.distanceFalloff = 0.8;
      ao.configuration.intensity = 2.2;
      ao.configuration.halfRes = P.ao < 2;
      ao.configuration.depthAwareUpsampling = true;
      ao.configuration.gammaCorrection = false;
      ao.setQualityMode(P.ao < 2 ? 'Performance' : 'Medium');
      composer.addPass(ao);
    }
    const effects = [];
    if (P.bloom) effects.push(new BloomEffect({ intensity: 0.9, luminanceThreshold: 0.82, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.6 }));
    effects.push(new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
    // Étalonnage léger : un peu plus de contraste et de saturation, vignette discrète.
    effects.push(new BrightnessContrastEffect({ contrast: 0.06 }));
    effects.push(new HueSaturationEffect({ saturation: 0.08 }));
    effects.push(new VignetteEffect({ offset: 0.32, darkness: 0.42 }));
    composer.addPass(new EffectPass(this.camera, ...effects));
    // Anticrénelage en dernier (sur l'image finale).
    composer.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: this.level >= 3 ? SMAAPreset.HIGH : SMAAPreset.MEDIUM })));
    this.composer = composer;
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h, false);
  }

  render(dt) {
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
