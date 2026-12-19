import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export async function sculpture(canvas, url, signal, view = [0.22, 0.13, 1]) {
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
    camera = new T.PerspectiveCamera(31, 1, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.zoomSpeed = 0.7;
  const material = new T.MeshStandardMaterial({
    color: 0x99714e,
    metalness: 0.27,
    roughness: 0.66,
  });
  object.traverse((child) => {
    if (child.isMesh) {
      child.material.dispose();
      child.material = material;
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
  function reset() {
    const fit = Math.max(size.y, Math.max(size.x, size.z) / camera.aspect);
    const distance = fit * 2.12 + size.z * 0.46;
    camera.position
      .set(...view)
      .normalize()
      .multiplyScalar(distance);
    controls.minDistance = distance * 0.36;
    controls.maxDistance = distance * 2.1;
    controls.update();
    render();
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    reset();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", render);
  resize();
  return {
    reset,
    turn(angle) {
      camera.position.applyAxisAngle(new T.Vector3(0, 1, 0), angle);
      controls.update();
    },
    finish(clay) {
      material.color.setHex(clay ? 0xe3cdb1 : 0x99714e);
      material.metalness = clay ? 0 : 0.27;
      render();
    },
    dispose() {
      observer.disconnect();
      controls.dispose();
      object.traverse((o) => o.geometry?.dispose());
      material.dispose();
      renderer.dispose();
    },
  };
}
