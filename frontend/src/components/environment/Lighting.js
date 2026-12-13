import * as THREE from "three";

export function setupLighting(scene, laneConfig) {
  const lightingGroup = new THREE.Group();

  // Even ambient fill (zero sky/ground gradient)
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.78);
  lightingGroup.add(ambientLight);

  // Single shadow-casting directional light: crisp 2048x2048 map + tight frustum around plaza
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.82);
  directionalLight.position.set(16, 26, 20);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 2048;
  directionalLight.shadow.mapSize.height = 2048;
  directionalLight.shadow.camera.near = 8;
  directionalLight.shadow.camera.far = 62;
  directionalLight.shadow.camera.left = -15;
  directionalLight.shadow.camera.right = 15;
  directionalLight.shadow.camera.top = 18;
  directionalLight.shadow.camera.bottom = -18;
  directionalLight.shadow.bias = -0.0003;
  directionalLight.shadow.normalBias = 0.035;
  lightingGroup.add(directionalLight);

  // 3 lightweight non-shadow point lights inside the booths only (gantry point light removed)
  const boothLights = {};
  Object.entries(laneConfig).forEach(([plazaId, { x }]) => {
    const islandX = x - 2.5;
    const boothLight = new THREE.PointLight(0xfffbeb, 2.2, 4.2, 2.0);
    boothLight.position.set(islandX + 0.1, 2.2, 0.15);
    boothLight.castShadow = false;
    lightingGroup.add(boothLight);
    boothLights[plazaId] = boothLight;
  });

  scene.add(lightingGroup);
  return { lightingGroup, boothLights, directionalLight };
}
