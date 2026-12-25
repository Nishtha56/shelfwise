import { useEffect, useRef } from 'react';
import {
  BoxGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
} from 'three';

const CARTONS = [0xc89b6d, 0xd9b38c, 0xb5835a, 0x047857, 0x0ea5e9, 0xf59e0b];
const FLOOR = -3.6;

function buildStockroom() {
  const cube = new BoxGeometry(1, 1, 1);
  const materials = new Map();
  const material = (color) => {
    if (!materials.has(color)) materials.set(color, new MeshStandardMaterial({ color, roughness: 0.75 }));
    return materials.get(color);
  };
  const block = (parent, color, [w, h, d], [x, y, z], turn = 0) => {
    const mesh = new Mesh(cube, material(color));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  };
  const carton = (parent, color, [w, h, d], [x, y, z], turn) => {
    const box = new Group();
    block(box, color, [w, h, d], [0, 0, 0]);
    block(box, 0xf1e3c6, [w * 0.18, 0.02, d + 0.02], [0, h / 2, 0]); // packing tape
    block(box, 0xffffff, [w * 0.45, h * 0.28, 0.02], [0, -h * 0.08, d / 2]); // label
    box.position.set(x, y, z);
    box.rotation.y = turn;
    parent.add(box);
  };

  // A fixed pattern rather than random numbers, so the room looks the same on every visit.
  const rack = (seed) => {
    const group = new Group();
    for (const x of [-1.9, 1.9]) for (const z of [-0.6, 0.6]) block(group, 0x94a3b8, [0.12, 6.4, 0.12], [x, FLOOR + 3.2, z]);
    for (let level = 0; level < 4; level += 1) {
      const y = FLOOR + 0.3 + level * 1.7;
      block(group, 0xea7a2f, [3.9, 0.12, 1.35], [0, y, 0]);
      let x = -1.75;
      for (let i = 0; x < 1.1; i += 1) {
        const n = seed + level * 3 + i * 5;
        const w = 0.6 + (n % 4) * 0.12;
        const h = 0.6 + (n % 3) * 0.25;
        carton(group, CARTONS[n % CARTONS.length], [w, h, 0.9], [x + w / 2, y + 0.06 + h / 2, 0], ((n % 5) - 2) * 0.05);
        x += w + 0.12;
      }
    }
    return group;
  };

  const pallet = new Group();
  for (const x of [-0.9, 0, 0.9]) block(pallet, 0x8b5e34, [0.3, 0.2, 1.6], [x, FLOOR + 0.1, 0]);
  block(pallet, 0xa8743f, [2.2, 0.1, 1.6], [0, FLOOR + 0.25, 0]);
  carton(pallet, CARTONS[0], [1, 0.8, 1.2], [-0.55, FLOOR + 0.7, 0], 0.04);
  carton(pallet, CARTONS[2], [1, 0.8, 1.2], [0.55, FLOOR + 0.7, 0], -0.05);
  carton(pallet, CARTONS[1], [1.1, 0.7, 1.1], [0.05, FLOOR + 1.45, 0], 0.25);

  const dispose = () => {
    cube.dispose();
    materials.forEach((m) => m.dispose());
  };
  return { left: rack(1), right: rack(4), pallet, dispose };
}

export default function ShelfScene() {
  const host = useRef(null);

  useEffect(() => {
    const element = host.current;
    let renderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return undefined; // No WebGL: the plain gradient background remains.
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    element.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(40, 1, 0.1, 100);
    const { left, right, pallet, dispose } = buildStockroom();

    const floorGeometry = new PlaneGeometry(60, 30);
    const floorMaterial = new ShadowMaterial({ opacity: 0.45 });
    const floor = new Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR;
    floor.receiveShadow = true;

    const sun = new DirectionalLight(0xffffff, 2);
    sun.position.set(4, 9, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10 });
    scene.add(left, right, pallet, floor, sun, new HemisphereLight(0xffffff, 0x94a3b8, 1.6));

    const pointer = { x: 0, y: 0 };
    const onPointer = (e) => {
      pointer.x = e.clientX / window.innerWidth - 0.5;
      pointer.y = e.clientY / window.innerHeight - 0.5;
    };
    const draw = (time = 0) => {
      camera.position.set(Math.sin(time / 6000) * 0.7 + pointer.x * 1.2, 1 - pointer.y * 0.6, 14);
      camera.lookAt(0, -0.4, 0);
      renderer.render(scene, camera);
    };

    // Racks sit at the screen edges, clear of the form in the middle.
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = element;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const edge = Math.max(3.4, 5.1 * camera.aspect - 2.4);
      left.position.set(-edge, 0, -0.5);
      left.rotation.y = 0.45;
      right.position.set(edge, 0, -0.5);
      right.rotation.y = -0.45;
      pallet.position.set(edge - 2.6, 0, 2.2);
      pallet.rotation.y = -0.5;
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) {
      window.addEventListener('pointermove', onPointer);
      renderer.setAnimationLoop(draw);
    }

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('pointermove', onPointer);
      observer.disconnect();
      dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" />;
}
