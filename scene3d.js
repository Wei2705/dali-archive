// 大理文庙 · 三层真 3D 裸眼视差与光学景深引擎
// 三层独立纵深平面（远景苍山天空 / 中景文庙焦平面 / 前景蓝花楹花枝）
// + 黄金角圆盘散景虚化（DoF Bokeh）+ 昼夜波浪过渡 + 宫灯暖窗微颤 + 穿插式 3D 蓝花楹飘瓣

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const LAYER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vScreenUv;

  void main() {
    vUv = uv;
    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vScreenUv = (clipPos.xy / max(clipPos.w, 0.0001)) * 0.5 + 0.5;
    gl_Position = clipPos;
  }
`;

// 通用三层着色器：支持平滑圆盘光学景深虚化、昼夜波浪过渡、夜晚宫灯微颤、前景花枝微风轻摇
const LAYER_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uTexDay;
  uniform sampler2D uTexNight;
  uniform float uNight;          // 0.0 = 白昼, 1.0 = 夜晚
  uniform float uTime;
  uniform float uBlurRadius;     // 光学景深模糊半径（像素感，0 = 清晰焦平面）
  uniform float uHasAlpha;       // 0.0 = 不透明背景层, 1.0 = 透明前景/中景层
  uniform float uWarmGlow;       // 1.0 = 启用夜晚宫灯与暖窗微颤光晕（仅建筑层）
  uniform float uWindSway;       // 1.0 = 启用前景花枝微风摇曳（仅花枝层）
  uniform float uVignette;       // 仅背景层或全局轻微胶片暗角
  uniform vec2 uTexelSize;       // 1.0 / vec2(2000.0, 1125.0)

  varying vec2 vUv;
  varying vec2 vScreenUv;

  // 13 采样黄金角圆盘散景模糊（带预乘 Alpha 防透明边缘黑/白晕）
  vec4 sampleBokeh(sampler2D tex, vec2 uv, float radius) {
    if (radius <= 0.01) {
      return texture2D(tex, uv);
    }
    vec2 r = uTexelSize * radius;
    // 中心 + 内圈 4 点 + 外圈 8 点（柔和真实散景）
    vec4 acc = vec4(0.0);
    float wSum = 0.0;

    // Center
    vec4 c0 = texture2D(tex, uv);
    float a0 = mix(1.0, c0.a, uHasAlpha);
    acc += vec4(c0.rgb * a0, a0) * 1.4;
    wSum += 1.4;

    // Inner ring (4 samples, r * 0.48)
    const vec2 ring1[4] = vec2[4](
      vec2( 0.48,  0.14),
      vec2(-0.14,  0.48),
      vec2(-0.48, -0.14),
      vec2( 0.14, -0.48)
    );
    for (int i = 0; i < 4; i++) {
      vec2 suv = clamp(uv + ring1[i] * r, 0.001, 0.999);
      vec4 s = texture2D(tex, suv);
      float sa = mix(1.0, s.a, uHasAlpha);
      acc += vec4(s.rgb * sa, sa) * 1.0;
      wSum += 1.0;
    }

    // Outer ring (8 samples, r * 1.0)
    const vec2 ring2[8] = vec2[8](
      vec2( 1.000,  0.000),
      vec2( 0.707,  0.707),
      vec2( 0.000,  1.000),
      vec2(-0.707,  0.707),
      vec2(-1.000,  0.000),
      vec2(-0.707, -0.707),
      vec2( 0.000, -1.000),
      vec2( 0.707, -0.707)
    );
    for (int i = 0; i < 8; i++) {
      vec2 suv = clamp(uv + ring2[i] * r, 0.001, 0.999);
      vec4 s = texture2D(tex, suv);
      float sa = mix(1.0, s.a, uHasAlpha);
      acc += vec4(s.rgb * sa, sa) * 0.72;
      wSum += 0.72;
    }

    vec4 avg = acc / wSum;
    float outAlpha = avg.a;
    vec3 outRgb = outAlpha > 0.001 ? (avg.rgb / outAlpha) : vec3(0.0);
    return vec4(outRgb, outAlpha);
  }

  void main() {
    vec2 uv = vUv;

    // 前景蓝花楹花枝微风自然轻摇（靠近画面外角锚定不动，内侧枝梢轻摆）
    if (uWindSway > 0.5) {
      float edgePinX = min(uv.x, 1.0 - uv.x); // 0 在左右边缘, 0.5 在中轴
      float edgePinY = 1.0 - uv.y;            // 0 在顶部边缘
      float swayWeight = smoothstep(0.02, 0.24, edgePinX) * 0.65 + smoothstep(0.02, 0.35, edgePinY) * 0.35;
      float swayX = sin(uTime * 1.15 + uv.y * 5.2 + uv.x * 3.0) * 0.0036 * swayWeight;
      float swayY = cos(uTime * 0.88 + uv.x * 4.5) * 0.0022 * swayWeight;
      uv = clamp(uv + vec2(swayX, swayY), 0.001, 0.999);
    }

    vec4 daySample = sampleBokeh(uTexDay, uv, uBlurRadius);
    vec4 nightSample = sampleBokeh(uTexNight, uv, uBlurRadius);

    float alpha = mix(1.0, max(daySample.a, nightSample.a), uHasAlpha);
    if (uHasAlpha > 0.5 && alpha < 0.008) {
      discard;
    }

    vec3 colDay = daySample.rgb;
    vec3 colNight = nightSample.rgb;

    // 诗意晨昏波浪过渡（与原版保持一致的屏幕空间自上而下垂幕过渡）
    float sweep = smoothstep(
      uNight * 1.35 - 0.35,
      uNight * 1.35 + 0.05,
      (1.0 - vScreenUv.y) * 0.45 + 0.25
    );
    float nightBlend = clamp(mix(uNight, 1.0 - sweep, 0.35), 0.0, 1.0);
    nightBlend = smoothstep(0.02, 0.98, uNight) * 0.65 + nightBlend * 0.35;
    if (uNight < 0.001) nightBlend = 0.0;
    if (uNight > 0.999) nightBlend = 1.0;

    // 建筑层夜晚宫灯与雕花暖窗微颤光晕
    vec3 nightFinal = colNight;
    if (uWarmGlow > 0.5) {
      float warmMask = smoothstep(0.50, 0.86, colNight.r)
                     * smoothstep(0.26, 0.70, colNight.g)
                     * (1.0 - smoothstep(0.44, 0.76, colNight.b));
      float flicker = 1.0 + sin(uTime * 2.3 + uv.x * 9.0) * 0.045
                          + cos(uTime * 3.7 + uv.y * 7.0) * 0.024;
      nightFinal = colNight
                 + colNight * warmMask * (flicker - 1.0) * 1.75
                 + vec3(0.12, 0.06, 0.01) * warmMask * (0.5 + 0.5 * sin(uTime * 1.8));
    }

    vec3 color = mix(colDay, nightFinal, nightBlend);

    // 柔和胶片暗角（统一在屏幕空间施加，保证三层边缘融合自然）
    if (uVignette > 0.001) {
      float dist = length((vScreenUv - 0.5) * vec2(1.15, 1.0));
      color *= 1.0 - smoothstep(0.62, 1.08, dist) * uVignette;
    }

    gl_FragColor = vec4(color, alpha);
  }
`;

// 柔和半透明蓝花楹花瓣剪影贴图
function createPetalTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  const grad = ctx.createRadialGradient(30, 28, 4, 32, 32, 28);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.65, 'rgba(235, 224, 255, 0.78)');
  grad.addColorStop(1, 'rgba(210, 190, 250, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(32, 6);
  ctx.bezierCurveTo(50, 16, 52, 42, 32, 58);
  ctx.bezierCurveTo(12, 42, 14, 16, 32, 6);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function initDaliScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f1419);

  // 真 3D 透视相机：焦平面落在 z = 0（文庙建筑层）
  const CAM_FOV = 38;
  const CAM_BASE_Z = 10.0;
  const IMAGE_ASPECT = 16 / 9;
  const camera = new THREE.PerspectiveCamera(CAM_FOV, IMAGE_ASPECT, 0.1, 60);
  camera.position.set(0, 0, CAM_BASE_Z);

  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const loadTex = (url) => {
    const t = loader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(8, maxAniso);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  // 加载三层白昼 + 夜晚共 6 张独立资产
  const texBgDay = loadTex('./assets/wenmiao-bg-day.jpg');
  const texBgNight = loadTex('./assets/wenmiao-bg-night.jpg');
  const texBldgDay = loadTex('./assets/wenmiao-building-day.png');
  const texBldgNight = loadTex('./assets/wenmiao-building-night.png');
  const texFlowerDay = loadTex('./assets/wenmiao-flowers-day.png');
  const texFlowerNight = loadTex('./assets/wenmiao-flowers-night.png');

  const texelSize = new THREE.Vector2(1 / 2000, 1 / 1125);

  const createLayerMesh = ({
    texDay,
    texNight,
    z,
    overscan,
    blurRadius,
    hasAlpha,
    warmGlow = 0,
    windSway = 0,
    vignette = 0.12,
    renderOrder = 0,
    uvRect = null,
  }) => {
    const uniforms = {
      uTexDay: { value: texDay },
      uTexNight: { value: texNight },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uBlurRadius: { value: blurRadius },
      uHasAlpha: { value: hasAlpha },
      uWarmGlow: { value: warmGlow },
      uWindSway: { value: windSway },
      uVignette: { value: vignette },
      uTexelSize: { value: texelSize },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: LAYER_VERTEX_SHADER,
      fragmentShader: LAYER_FRAGMENT_SHADER,
      uniforms,
      transparent: hasAlpha > 0.5,
      depthWrite: false,
      depthTest: true,
    });

    const geom = new THREE.PlaneGeometry(1, 1);
    if (uvRect) {
      const [u0, v0, u1, v1] = uvRect;
      const uvAttr = geom.attributes.uv;
      // PlaneGeometry 默认顶点顺序: 左上(0,1), 右上(1,1), 左下(0,0), 右下(1,0)
      uvAttr.setXY(0, u0, v1);
      uvAttr.setXY(1, u1, v1);
      uvAttr.setXY(2, u0, v0);
      uvAttr.setXY(3, u1, v0);
      uvAttr.needsUpdate = true;
    }

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, 0, z);
    mesh.renderOrder = renderOrder;
    scene.add(mesh);

    return { mesh, uniforms, z, overscan, uvRect };
  };

  // ---------- 三层真实 3D 纵深布局（强冲击感裸眼视差） ----------
  // 1. 远景背景层：苍山天空 / 月夜山影，z = -5.8，中度远景光学虚化
  const bgLayer = createLayerMesh({
    texDay: texBgDay,
    texNight: texBgNight,
    z: -5.8,
    overscan: 1.24,
    blurRadius: 4.8,
    hasAlpha: 0.0,
    warmGlow: 0.0,
    windSway: 0.0,
    vignette: 0.14,
    renderOrder: 1,
  });

  // 2. 中景建筑层：大理文庙主体，z = 0.0，绝对清晰焦平面（blur = 0）+ 宫灯微颤
  const bldgLayer = createLayerMesh({
    texDay: texBldgDay,
    texNight: texBldgNight,
    z: 0.0,
    overscan: 1.15,
    blurRadius: 0.0,
    hasAlpha: 1.0,
    warmGlow: 1.0,
    windSway: 0.0,
    vignette: 0.10,
    renderOrder: 3,
  });

  // 3. 前景花枝层：拆分为左上 & 右上两块独立 3D 花枝平面，锚定在视口可见双角并向画面中段舒展探入
  const flowerLeftLayer = createLayerMesh({
    texDay: texFlowerDay,
    texNight: texFlowerNight,
    z: 3.2,
    overscan: 1.0,
    blurRadius: 4.6,
    hasAlpha: 1.0,
    warmGlow: 0.0,
    windSway: 1.0,
    vignette: 0.05,
    renderOrder: 5,
    uvRect: [0.0, 0.46, 0.44, 1.0],
  });

  const flowerRightLayer = createLayerMesh({
    texDay: texFlowerDay,
    texNight: texFlowerNight,
    z: 3.2,
    overscan: 1.0,
    blurRadius: 4.6,
    hasAlpha: 1.0,
    warmGlow: 0.0,
    windSway: 1.0,
    vignette: 0.05,
    renderOrder: 5,
    uvRect: [0.56, 0.46, 1.0, 1.0],
  });

  const fullLayers = [bgLayer, bldgLayer];
  const layers = [bgLayer, bldgLayer, flowerLeftLayer, flowerRightLayer];

  // ---------- 真实 3D 蓝花楹飘瓣（穿插在建筑前后不同纵深） ----------
  const petalTexture = createPetalTexture();

  const createPetalSwarm = (count, zMin, zMax, scaleBase, opacityBase, renderOrder) => {
    const geom = new THREE.PlaneGeometry(scaleBase, scaleBase);
    const mat = new THREE.MeshBasicMaterial({
      map: petalTexture,
      color: 0xb79df2,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: opacityBase,
      depthWrite: false,
      depthTest: true,
    });
    const inst = new THREE.InstancedMesh(geom, mat, count);
    inst.renderOrder = renderOrder;
    scene.add(inst);

    const states = Array.from({ length: count }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const baseX = fromLeft ? -6.2 + (i % 9) * 0.56 : 6.2 - (i % 9) * 0.56;
      const zRatio = ((i * 37) % 100) / 100;
      return {
        x: baseX + ((i * 19) % 30) * 0.08 - 1.2,
        y: ((i * 29) % 80) / 10 - 3.8,
        z: zMin + zRatio * (zMax - zMin),
        speedY: 0.24 + (i % 6) * 0.045,
        driftX: (fromLeft ? 1 : -1) * (0.15 + (i % 4) * 0.04),
        phase: i * 0.85,
        fromLeft,
      };
    });
    return { inst, mat, states, baseOpacity: opacityBase };
  };

  // 后景飘瓣：在苍山与文庙飞檐之间飘落（renderOrder 2，位于背景与建筑之间）
  const backPetals = createPetalSwarm(22, -3.4, -0.8, 0.16, 0.56, 2);
  // 前景飘瓣：在文庙与前景蓝花楹之间飘落（renderOrder 4，位于建筑与花枝之间）
  const frontPetals = createPetalSwarm(34, 0.7, 2.8, 0.14, 0.82, 4);

  // ---------- 按视口比例自适应缩放三层平面（背景与建筑 cover 过扫；花枝双角锚定向中舒展） ----------
  const updateLayerScales = (w, h) => {
    const canvasAspect = w / Math.max(h, 1);
    const halfFovRad = THREE.MathUtils.degToRad(CAM_FOV * 0.5);
    const tanHalfFov = Math.tan(halfFovRad);

    for (const layer of fullLayers) {
      const dist = CAM_BASE_Z - layer.z;
      const visH = 2.0 * dist * tanHalfFov;
      const visW = visH * canvasAspect;

      let planeW;
      let planeH;
      if (canvasAspect >= IMAGE_ASPECT) {
        planeW = visW * layer.overscan;
        planeH = planeW / IMAGE_ASPECT;
      } else {
        planeH = visH * layer.overscan;
        planeW = planeH * IMAGE_ASPECT;
      }
      layer.mesh.scale.set(planeW, planeH, 1);
    }

    // 前景双角蓝花楹：无论宽屏或窄屏，始终以视口可见双角外缘为锚点，让花枝饱满探入画面中段
    const fDist = CAM_BASE_Z - flowerLeftLayer.z;
    const fVisH = 2.0 * fDist * tanHalfFov;
    const fVisW = fVisH * canvasAspect;
    const cropAspect = (0.44 * IMAGE_ASPECT) / 0.54; // 约 1.4485

    const flowerW = Math.max(fVisW * 0.80, fVisH * 0.86 * cropAspect);
    const flowerH = flowerW / cropAspect;

    // 外缘留出 9% 视差过扫余量，强拖拽时不脱边，内侧花枝深入画面 26%~34%
    const anchorLeftX = -fVisW * 0.59;
    const anchorRightX = fVisW * 0.59;
    const anchorTopY = fVisH * 0.57;

    flowerLeftLayer.mesh.scale.set(flowerW, flowerH, 1);
    flowerLeftLayer.mesh.position.set(anchorLeftX + flowerW * 0.5, anchorTopY - flowerH * 0.5, flowerLeftLayer.z);

    flowerRightLayer.mesh.scale.set(flowerW, flowerH, 1);
    flowerRightLayer.mesh.position.set(anchorRightX - flowerW * 0.5, anchorTopY - flowerH * 0.5, flowerRightLayer.z);
  };

  // ---------- 丝滑交互（悬停强视差 + tanh 柔和阻尼拖拽） ----------
  let targetNight = 0;
  let currentNight = 0;

  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let dragRawX = 0;
  let dragRawY = 0;
  let hoverX = 0;
  let hoverY = 0;
  let currentX = 0;
  let currentY = 0;

  const onPointerDown = (e) => {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.style.cursor = 'grabbing';
  };

  const onPointerMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      hoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      hoverY = -((e.clientY - rect.top) / rect.height - 0.5) * 2;
    }
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    dragRawX = Math.max(-1.8, Math.min(1.8, dragRawX + dx * 0.0034));
    dragRawY = Math.max(-1.4, Math.min(1.4, dragRawY - dy * 0.0030));
  };

  const onPointerUp = () => {
    isDragging = false;
    canvas.style.cursor = 'grab';
  };

  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);

  const resize = () => {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(rect.width, 320);
    const h = Math.max(rect.height, 360);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    updateLayerScales(w, h);
  };
  resize();
  window.addEventListener('resize', resize);

  // ---------- 主渲染循环 ----------
  const clock = new THREE.Clock();
  const dummy = new THREE.Object3D();
  const dayPetalColor = new THREE.Color(0xa98be8);
  const nightPetalColor = new THREE.Color(0xe5c48b);
  let rafId = 0;

  const updatePetals = (swarm, dt, t) => {
    swarm.mat.color.lerpColors(dayPetalColor, nightPetalColor, currentNight * 0.65);
    swarm.mat.opacity = swarm.baseOpacity * (1.0 - currentNight * 0.22);

    const { states, inst } = swarm;
    for (let i = 0; i < states.length; i++) {
      const p = states[i];
      p.y -= p.speedY * dt;
      p.x += (Math.sin(t * 0.85 + p.phase) * 0.22 + p.driftX) * dt;
      if (p.y < -4.2) {
        p.y = 4.0 + (i % 5) * 0.24;
        p.x = p.fromLeft ? -6.2 + (i % 9) * 0.56 : 6.2 - (i % 9) * 0.56;
      }
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(t * 0.85 + p.phase, t * 1.15 + p.phase, t * 0.52);
      const s = 0.72 + (i % 4) * 0.2;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  const animate = () => {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsedTime();

    currentNight += (targetNight - currentNight) * Math.min(1, dt * 2.8);

    // 强冲击感裸眼 3D 视差：悬停即见三层明显错位，拖拽幅度更大且渐近柔和限幅
    const breathX = Math.sin(t * 0.42) * 0.14;
    const breathY = Math.cos(t * 0.31) * 0.08;
    const targetX = Math.tanh(dragRawX * 0.9 + hoverX * 0.68) * 0.98 + breathX;
    const targetY = Math.tanh(dragRawY * 0.85 + hoverY * 0.56) * 0.92 + breathY;

    currentX += (targetX - currentX) * Math.min(1, dt * 4.8);
    currentY += (targetY - currentY) * Math.min(1, dt * 4.8);

    // 真 3D 透视相机大位移 + 焦点微内倾：建筑稳居焦平面，花枝大幅掠过，苍山深远错位
    camera.position.x = currentX * 1.32;
    camera.position.y = currentY * 0.68;
    camera.position.z = CAM_BASE_Z + Math.sin(t * 0.28) * 0.12;
    camera.lookAt(currentX * 0.12, currentY * 0.06, -1.2);

    // 同步三层着色器 Uniform
    for (const layer of layers) {
      layer.uniforms.uNight.value = currentNight;
      layer.uniforms.uTime.value = t;
    }

    updatePetals(backPetals, dt, t);
    updatePetals(frontPetals, dt, t);

    renderer.render(scene, camera);
  };
  animate();

  return {
    setTheme(mode) {
      targetNight = mode === 'night' ? 1 : 0;
    },
    resetView() {
      dragRawX = 0;
      dragRawY = 0;
    },
    dispose() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', resize);
      renderer.dispose();
    },
  };
}
