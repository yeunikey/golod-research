import * as T from "three";
function setup(canvas, z) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const s = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.z = z;
  const resize = () => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  };
  const obs = new ResizeObserver(resize);
  obs.observe(canvas);
  resize();
  let last = -Infinity;
  return [
    s,
    (fn) =>
      renderer.setAnimationLoop((t) => {
        if (!canvas.isConnected || t - last < 30) return;
        last = t;
        fn(t / 1000);
        renderer.render(s, camera);
        if (!canvas.dataset.ready) canvas.dataset.ready = "true";
      }),
    () => {
      obs.disconnect();
      renderer.setAnimationLoop(null);
      s.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  ];
}
export function guide(c) {
  const [s, loop, dispose] = setup(c, 8.2);
  s.add(new T.HemisphereLight(0xfff5e7, 0xffdac2, 1.7));
  const light = new T.DirectionalLight(0xfff5e2, 2);
  light.position.set(4, 6, 6);
  s.add(light);
  const head = new T.Group();
  s.add(head);
  head.position.y = 0.46;
  head.scale.set(0.83, 0.94, 0.9);
  function ball(x, y, z, w, h, d, color, parent = head) {
    const o = new T.Mesh(
      new T.SphereGeometry(1, 32, 20),
      new T.MeshStandardMaterial({ color }),
    );
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    parent.add(o);
    return o;
  }
  const skin = 0xc39172,
    ink = 0x282421,
    coat = 0x343632,
    gold = 0xa78a60;
  ball(0, -0.92, 0, 0.38, 0.63, 0.39, skin, s);
  ball(0, -2, 0, 1.87, 1.18, 0.83, coat, s);
  ball(0, -1.2, 0.28, 0.52, 0.55, 0.45, 0xf4e4c8, s);
  ball(0, 0, 0, 1, 1.19, 0.93, skin);
  ball(0, 0.43, -0.24, 1.08, 1.06, 0.94, ink);
  ball(0, 1, 0, 1.06, 0.55, 0.97, coat);
  ball(0, 0.91, 0, 1.076, 0.13, 0.99, gold);
  ball(0, 0.99, 0, 1.074, 0.07, 1, coat);
  const eyes = [];
  for (const j of [-1, 1]) {
    ball(j * 0.98, -0.08, 0, 0.17, 0.32, 0.2, skin);
    ball(j * 0.39, 0.18, 0.858, 0.24, 0.052, 0.048, ink).rotation.z = j * -0.12;
    eyes.push(ball(j * 0.38, -0.034, 0.862, 0.095, 0.105, 0.055, ink));
    ball(j * 0.36, 0, 0.912, 0.027, 0.027, 0.016, 0xffffff);
    ball(j * 0.32, -1.66, 0.715, 0.063, 0.88, 0.08, gold, s).rotation.z =
      -j * 0.44;
    for (let i = 0; i < 4; i++)
      ball(
        j * (0.12 + i * 0.21),
        1.14,
        0.947 - i * i * 0.03,
        0.048,
        0.11,
        0.04,
        gold,
      ).rotation.z = j * 0.6;
  }
  ball(0, -0.24, 0.91, 0.136, 0.14, 0.13, 0xc78055);
  for (const j of [-1, 1]) {
    const ring = new T.Mesh(
      new T.TorusGeometry(0.275, 0.022, 8, 48),
      new T.MeshStandardMaterial({ color: ink }),
    );
    ring.position.set(j * 0.38, -0.04, 0.95);
    head.add(ring);
    ball(0.16 * j, -0.43, 0.86, 0.21, 0.066, 0.05, ink).rotation.z = -j * 0.16;
  }
  ball(0, 0, 0.973, 0.12, 0.02, 0.025, ink);
  const lips = ball(0, -0.53, 0.843, 0.205, 0.035, 0.038, 0x743f35);
  loop((t) => {
    const voice = Number(c.dataset.mouth || 0) / 9;
    const talk = c.parentNode.classList.contains("talk");
    head.rotation.y = -0.14 + Math.sin(t * 0.9) * 0.15;
    head.rotation.x = 0.04 * Math.sin(t * (talk ? 8 : 1.7)) + voice * 0.022;
    head.rotation.z = Math.sin(t * 0.65) * 0.027;
    head.position.y = 0.46 + 0.021 * Math.sin(t * 1.7);
    eyes.forEach((e) => (e.scale.y = Math.sin(t * 2) > 0.993 ? 0.012 : 0.105));
    lips.scale.y = voice
      ? 0.033 + voice * 0.085
      : talk
        ? 0.045 + 0.05 * Math.abs(Math.sin(t * 12))
        : 0.033;
    lips.position.y = -0.53 - voice * 0.036;
  });
  return dispose;
}
export async function scene(canvas, id, url, upload) {
  const [response, texture] = await Promise.all([
    upload
      ? fetch("/scene", {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: upload,
        })
      : fetch("/scene" + id + ".bin"),
    new T.TextureLoader().loadAsync(url),
  ]);
  if (!response.ok) {
    texture.dispose();
    throw Error("No scene");
  }
  const buffer = await response.arrayBuffer();
  const [w, h, fx, fy, cx, cy] = new Float32Array(buffer, 0, 6);
  const z = new Float32Array(buffer, 24, w * h),
    confidence = new Uint8Array(buffer, 24 + w * h * 4);
  const positions = new Float32Array(w * h * 3),
    uv = new Float32Array(w * h * 2),
    faces = [],
    points = [];
  // Back-project each original pixel ray with the camera parameters estimated by DA3.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        d = z[i];
      positions.set(
        [((x + 0.5 - cx) * d) / fx, ((cy - y - 0.5) * d) / fy, 1 - d],
        i * 3,
      );
      uv.set([(x + 0.5) / w, 1 - (y + 0.5) / h], i * 2);
      if (confidence[i]) points.push(i);
      if (x < w - 1 && y < h - 1) {
        const a = i + 1,
          b = i + w,
          k = b + 1;
        if (Math.abs(z[i] - z[k]) < Math.abs(z[a] - z[b])) {
          triangle(i, b, k);
          triangle(i, k, a);
        } else {
          triangle(i, b, a);
          triangle(a, b, k);
        }
      }
    }
  function triangle(i, j, k) {
    if (Math.max(z[i], z[j], z[k]) < 1.095 * Math.min(z[i], z[j], z[k]))
      faces.push(i, j, k);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  const cloudGeometry = new T.BufferGeometry();
  cloudGeometry.setAttribute("position", geometry.attributes.position);
  cloudGeometry.setAttribute("uv", geometry.attributes.uv);
  cloudGeometry.setIndex(points);
  texture.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshBasicMaterial({
    map: texture,
    side: T.DoubleSide,
  });
  const dots = new T.ShaderMaterial({
    uniforms: { photo: { value: texture }, size: { value: 2.3 } },
    vertexShader:
      "varying vec2 vUv;uniform float size;void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size; }",
    fragmentShader:
      "#include <common>\nvarying vec2 vUv;uniform sampler2D photo;void main(){if(distance(gl_PointCoord,vec2(.5))>.5)discard;gl_FragColor=texture2D(photo,vUv);\n#include <colorspace_fragment>\n}",
  });
  const surface = new T.Mesh(geometry, material),
    cloud = new T.Points(cloudGeometry, dots);
  const group = new T.Group(),
    space = new T.Scene();
  group.add(surface, cloud);
  space.add(group);
  cloud.visible = false;
  const camera = new T.PerspectiveCamera(45, 1, 0.01, 15);
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  camera.position.z = 1;
  let scale = 1,
    turn = 0,
    tilt = 0;
  function draw() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const fit = Math.min(width / w, height / h) * 0.9 * scale;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[0] = (2 * fx * fit) / width;
    camera.projectionMatrix.elements[5] = (2 * fy * fit) / height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    group.rotation.set(tilt, turn, 0);
    dots.uniforms.size.value = Math.max(
      1.2,
      fit * renderer.getPixelRatio() * 0.93,
    );
    renderer.render(space, camera);
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    draw();
  });
  resize.observe(canvas);

  const pointers = new Map();
  const gap = () => {
    const [a, b] = pointers.values();
    return b ? Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])) : 0;
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
  };
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const previous = pointers.get(e.pointerId),
      dist = gap();
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (dist) scale = T.MathUtils.clamp((scale * gap()) / dist, 0.6, 3);
    else {
      const max = cloud.visible || material.wireframe ? 1.4 : 0.32;
      turn = T.MathUtils.clamp(
        turn + (e.clientX - previous[0]) * 0.002,
        -max,
        max,
      );
      tilt = T.MathUtils.clamp(
        tilt + (e.clientY - previous[1]) * 0.002,
        -max,
        max,
      );
    }
    draw();
  };
  canvas.onlostpointercapture =
    canvas.onpointerup =
    canvas.onpointercancel =
      (e) => pointers.delete(e.pointerId);
  canvas.onwheel = (e) => {
    e.preventDefault();
    scale = T.MathUtils.clamp(scale * Math.exp(-e.deltaY * 0.001), 0.6, 3);
    draw();
  };
  function save() {
    // A vertex-coloured PLY mesh can be inspected independently of the viewer.
    const img = document.createElement("canvas");
    img.width = w;
    img.height = h;
    const ctx = img.getContext("2d");
    ctx.drawImage(texture.image, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const head = [
      "ply",
      "format binary_little_endian 1.0",
      "comment DA3 relative scale",
      "element vertex " + w * h,
      "property float x",
      "property float y",
      "property float z",
      "property uchar red",
      "property uchar green",
      "property uchar blue",
      "element face " + faces.length / 3,
      "property list uchar int vertex_indices",
      "end_header",
      "",
    ].join("\n");
    const data = new DataView(
      new ArrayBuffer(15 * w * h + (13 * faces.length) / 3),
    );
    let at = 0;
    for (let i = 0; i < w * h; i++) {
      for (let j = 0; j < 3; j++) {
        data.setFloat32(at, positions[3 * i + j], true);
        at += 4;
      }
      for (let j = 0; j < 3; j++) data.setUint8(at++, rgba[4 * i + j]);
    }
    for (let i = 0; i < faces.length; i += 3) {
      data.setUint8(at++, 3);
      for (let j = 0; j < 3; j++) {
        data.setInt32(at, faces[i + j], true);
        at += 4;
      }
    }
    const a = document.createElement("a");
    a.download = "asharshylyk-" + (upload ? "local" : id) + ".ply";
    a.href = URL.createObjectURL(
      new Blob([head, data.buffer], { type: "application/octet-stream" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return {
    save,
    mode(name) {
      surface.visible = name !== "cloud";
      cloud.visible = name === "cloud";
      material.wireframe = name === "wire";
      if (name === "mesh") {
        turn = T.MathUtils.clamp(turn, -0.32, 0.32);
        tilt = T.MathUtils.clamp(tilt, -0.32, 0.32);
      }
      draw();
    },
    reset() {
      scale = 1;
      turn = tilt = 0;
      draw();
    },
    dispose() {
      resize.disconnect();
      renderer.dispose();
      geometry.dispose();
      cloudGeometry.dispose();
      texture.dispose();
      dots.dispose();
      material.dispose();
    },
  };
}
