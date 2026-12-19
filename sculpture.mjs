import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export async function sculpture(canvas, url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error("GLB");
  const { scene: object } = await new GLTFLoader().parseAsync(
    await response.arrayBuffer(),
    "",
  );
  signal.throwIfAborted();
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.zoomSpeed = 0.7;
  const material = new T.MeshStandardMaterial({
    color: 0x99714e,
    metalness: 0.27,
    roughness: 0.66,
  });
  const textured = new Map();
  object.traverse((child) => {
    if (child.isMesh) {
      const original = child.material;
      if (original.map) {
        original.map.anisotropy = Math.min(
          8,
          renderer.capabilities.getMaxAnisotropy(),
        );
        original.roughness = 0.95;
        original.metalness = 0;
        textured.set(child, original);
      } else {
        original.dispose();
        child.material = material;
      }
    }
  });
  const bounds = new T.Box3().setFromObject(object);
  object.position.sub(bounds.getCenter(new T.Vector3()));
  const size = bounds.getSize(new T.Vector3());
  scene.add(object, new T.HemisphereLight(0xfff8e6, 0x8c7763, 1.5));
  function lamp(rgb, power, x, y, z) {
    const l = new T.DirectionalLight(rgb, power);
    l.position.set(x, y, z);
    scene.add(l);
  }
  lamp(0xfff2dc, 2.8, -3, 4, 3);
  lamp(0xffdfaf, 3.4, 3, 3, -3);
  lamp(0xcce2ff, 0.7, 3, 0.5, 1);
  const render = () => renderer.render(scene, camera);
  let frame;
  function reset() {
    cancelAnimationFrame(frame);
    camera.position.set(0, 0, 6);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.minZoom = 0.45;
    controls.maxZoom = 5;
    controls.update();
    render();
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const half = 0.6 * Math.max(size.y, (Math.max(size.x, size.z) * h) / w);
    camera.top = half;
    camera.bottom = -half;
    camera.right = (half * w) / h;
    camera.left = -camera.right;
    renderer.setSize(w, h, false);
    reset();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", render);
  controls.addEventListener("start", () => cancelAnimationFrame(frame));
  resize();
  return {
    reset,
    reveal() {
      reset();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const start = performance.now();
      function tick(time) {
        const t = Math.min(1, (time - start) / 2300);
        const a = 0.42 * (1 - Math.cos(Math.PI * t)) * 0.5;
        camera.position
          .set(Math.sin(a), 0.45 * a, Math.cos(a))
          .multiplyScalar(6);
        controls.update();
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    },
    turn(angle) {
      cancelAnimationFrame(frame);
      camera.position.applyAxisAngle(new T.Vector3(0, 1, 0), angle);
      controls.update();
    },
    finish(clay) {
      for (const [mesh, original] of textured)
        mesh.material = clay ? material : original;
      material.color.setHex(clay ? 0xe3cdb1 : 0x99714e);
      material.metalness = clay ? 0 : 0.27;
      render();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      object.traverse((o) => o.geometry?.dispose());
      for (const original of textured.values()) {
        original.map.dispose();
        original.dispose();
      }
      material.dispose();
      renderer.dispose();
    },
  };
}
