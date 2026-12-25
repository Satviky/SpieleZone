import * as THREE from 'https://esm.sh/three@0.180.0';

export class LevelOne {
  constructor(container, { blind = false, onProgress = () => {} } = {}) {
    this.container = container;
    this.blind = blind;
    this.onProgress = onProgress;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#b7c7c0');
    this.scene.fog = new THREE.Fog('#b7c7c0', 28, 150);
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 250);
    this.camera.position.set(0, 4.3, 9);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.append(this.renderer.domElement);
    this.clock = new THREE.Clock();
    this.distance = 0;
    this.roadMarks = [];
    this.buildWorld();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.animate();
  }

  buildWorld() {
    const hemi = new THREE.HemisphereLight('#e8f0e8', '#425447', 2.1);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff3d8', 2.2);
    sun.position.set(-12, 22, 10);
    sun.castShadow = true;
    this.scene.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: '#536a52', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const road = new THREE.Mesh(new THREE.PlaneGeometry(9, 220), new THREE.MeshStandardMaterial({ color: '#343a3b', roughness: 0.96 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -65);
    road.receiveShadow = true;
    this.scene.add(road);

    const edgeMat = new THREE.MeshStandardMaterial({ color: '#c6c0a8' });
    for (const x of [-4.35, 4.35]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 220), edgeMat);
      edge.position.set(x, 0.025, -65);
      this.scene.add(edge);
    }
    const dashMat = new THREE.MeshStandardMaterial({ color: '#d8d3b8' });
    for (let i = 0; i < 24; i++) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 2.5), dashMat);
      dash.position.set(0, 0.035, 12 - i * 8);
      this.scene.add(dash);
      this.roadMarks.push(dash);
    }

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4c4034' });
    const leafMats = ['#294b3b', '#355b43', '#42664a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
    for (let i = 0; i < 52; i++) {
      const side = i % 2 ? 1 : -1;
      const z = 12 - Math.floor(i / 2) * 7.8 - Math.random() * 3;
      const x = side * (7 + Math.random() * 15);
      const h = 5 + Math.random() * 7;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, h * 0.55, 7), trunkMat);
      trunk.position.set(x, h * 0.275, z);
      trunk.castShadow = true;
      this.scene.add(trunk);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.7 + Math.random(), h * 0.72, 7), leafMats[i % leafMats.length]);
      crown.position.set(x, h * 0.78, z);
      crown.castShadow = true;
      this.scene.add(crown);
    }

    const marker = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.9, 4, 8), new THREE.MeshStandardMaterial({ color: '#d1a36d' }));
    marker.position.set(0, 0.95, 3);
    marker.castShadow = true;
    this.scene.add(marker);
    this.playerMarker = marker;

    const sign = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), trunkMat);
    post.position.y = 1.4;
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.9, 0.18), new THREE.MeshStandardMaterial({ color: '#d8c69b' }));
    board.position.set(0, 2.5, 0);
    sign.add(post, board);
    sign.position.set(-6.2, 0, -23);
    this.scene.add(sign);
  }

  setDistance(value) {
    this.distance = Math.max(0, Math.min(100, value));
    this.playerMarker.position.z = 3 - this.distance * 0.7;
    this.camera.position.z = 9 - this.distance * 0.7;
    this.camera.lookAt(0, 1.2, this.playerMarker.position.z - 8);
    this.onProgress(this.distance);
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  animate = () => {
    this.frame = requestAnimationFrame(this.animate);
    const elapsed = this.clock.getElapsedTime();
    this.playerMarker.position.y = 0.95 + Math.sin(elapsed * 2) * 0.035;
    this.renderer.render(this.scene, this.camera);
  };

  destroy() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    this.renderer.dispose();
    this.scene.traverse((obj) => {
      obj.geometry?.dispose?.();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material?.dispose?.();
    });
    this.renderer.domElement.remove();
  }
}
