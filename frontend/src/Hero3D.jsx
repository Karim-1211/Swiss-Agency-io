import { useEffect, useRef } from "react";
import * as THREE from "three";

function Hero3D() {
  const mountRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    const width = mount.clientWidth;
    const height = mount.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100);
    camera.position.z = 6;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    mount.appendChild(renderer.domElement);

    const colors = [0xe32636, 0x36bffa, 0xc8a45d];
    const meshes = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.BoxGeometry(1.2, 1.2, 0.15);
      const mat = new THREE.MeshStandardMaterial({ color: colors[i] });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(i * 2.2 - 2.2, Math.sin(i) * 0.6, 0);
      scene.add(mesh);
      meshes.push(mesh);
    }

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(3, 3, 5);
    scene.add(dirLight);

    let mouseX = 0;
    function handleMouseMove(e) {
      const rect = mount.getBoundingClientRect();
      mouseX = (e.clientX - rect.left) / rect.width - 0.5;
    }
    mount.addEventListener("mousemove", handleMouseMove);

    let frameId;
    function animate(t) {
      frameId = requestAnimationFrame(animate);
      meshes.forEach((m, i) => {
        m.rotation.x = t * 0.0003 + i;
        m.rotation.y = t * 0.0004 + i;
        m.position.y = Math.sin(t * 0.0006 + i) * 0.6;
      });
      camera.position.x += (mouseX * 2 - camera.position.x) * 0.05;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    }
    requestAnimationFrame(animate);

    function handleResize() {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", handleResize);
      mount.removeEventListener("mousemove", handleMouseMove);
      mount.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} style={{ width: "100%", height: "280px" }} />;
}

export default Hero3D;