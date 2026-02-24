/**
 * main.js — Scene setup, render loop, wires everything together.
 */

(() => {
    /* ---------- Resizer ---------- */
    const resizer = document.getElementById('resizer');
    const sidebar = document.getElementById('sidebar');
    let isResizing = false;

    resizer.addEventListener('mousedown', () => {
        isResizing = true;
        document.body.style.cursor = 'ew-resize';
        resizer.classList.add('active');
    });
    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        let w = window.innerWidth - e.clientX;
        if (w < 320) w = 320;
        if (w > 800) w = 800;
        sidebar.style.width = w + 'px';
        onResize();
    });
    document.addEventListener('mouseup', () => {
        if (!isResizing) return;
        isResizing = false;
        document.body.style.cursor = '';
        resizer.classList.remove('active');
    });

    /* ---------- Three.js Scene ---------- */
    const container = document.getElementById('canvas-container');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0f);
    scene.fog = new THREE.Fog(0x0a0a0f, 25, 50);

    const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.1, 100);
    camera.position.set(12, 10, 16);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 4, 0);
    controls.maxPolarAngle = Math.PI * 0.48;

    /* Lighting */
    const amb = new THREE.AmbientLight(0x404050, 0.5);
    scene.add(amb);

    const hemi = new THREE.HemisphereLight(0x76b900, 0x111118, 0.3);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(8, 18, 10);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.near = 0.5;
    dir.shadow.camera.far = 40;
    dir.shadow.camera.left = -12;
    dir.shadow.camera.right = 12;
    dir.shadow.camera.top = 12;
    dir.shadow.camera.bottom = -12;
    scene.add(dir);

    const accent = new THREE.PointLight(0x76b900, 0.4, 20);
    accent.position.set(-5, 8, 5);
    scene.add(accent);

    /* Floor */
    const gridHelper = new THREE.GridHelper(24, 24, 0x222233, 0x191924);
    scene.add(gridHelper);

    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x111118, metalness: 0.2, roughness: 0.8 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    /* Robot arm */
    scene.add(ARM.group);

    /* Target sphere */
    const targetGeo = new THREE.SphereGeometry(0.3, 32, 32);
    const targetMat = new THREE.MeshStandardMaterial({
        color: 0xffa94d,
        emissive: 0xffa94d,
        emissiveIntensity: 0.6,
        metalness: 0.2,
        roughness: 0.4
    });
    const target = new THREE.Mesh(targetGeo, targetMat);
    target.position.set(3, 5, 2);
    scene.add(target);
    window.targetMesh = target;
    window.TARGET_POS = target.position;

    /* Target ring glow */
    const ringGeo = new THREE.TorusGeometry(0.5, 0.03, 16, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: 0.4 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    target.add(ring);

    /* HUD */
    const hud = document.getElementById('hud');

    function updateHUD() {
        const ee = ARM.getEEPosition();
        const tp = target.position;
        const dist = ee.distanceTo(tp);
        const cls = dist < 0.5 ? 'val-green' : 'val-red';
        hud.innerHTML =
            `<strong>EE</strong>  (${ee.x.toFixed(2)}, ${ee.y.toFixed(2)}, ${ee.z.toFixed(2)})<br>` +
            `<strong>TGT</strong> (${tp.x.toFixed(2)}, ${tp.y.toFixed(2)}, ${tp.z.toFixed(2)})<br>` +
            `<strong>Δ</strong>   <span class="${cls}">${dist.toFixed(3)}</span>`;
    }

    /* Resize */
    function onResize() {
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
    }
    window.addEventListener('resize', onResize);

    /* ---------- Render Loop ---------- */
    let clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        const dt = clock.getDelta();
        controls.update();

        // Animate target ring
        ring.rotation.z += dt * 1.5;

        // Solver mode from course
        const mode = COURSE.getSolverMode();
        if (mode === 'ccd') {
            IK.solveCCD(scene, ARM.joints, ARM.jointAxes, ARM.jointAxisIndex,
                ARM.jointLimits, ARM.endEffector, target.position);
        } else if (mode === 'jacobian') {
            IK.solveJacobianTranspose(scene, ARM.joints, ARM.jointAxes, ARM.jointAxisIndex,
                ARM.jointLimits, ARM.endEffector, target.position);
        } else {
            ARM.setAngles(COURSE.getCurrentAngles());
        }

        scene.updateMatrixWorld(true);
        updateHUD();
        renderer.render(scene, camera);
    }

    /* ---------- Init Course ---------- */
    COURSE.init(
        document.getElementById('sidebar-content'),
        document.getElementById('step-indicator'),
        (angles) => ARM.setAngles(angles)
    );

    // Wait for MathJax to be ready
    setTimeout(() => {
        COURSE.goTo(0);
        animate();
    }, 300);
})();
