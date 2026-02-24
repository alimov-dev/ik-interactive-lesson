/**
 * main.js — Scene setup, animated solver render loop, solver HUD, wires everything.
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
    scene.add(new THREE.AmbientLight(0x404050, 0.5));
    scene.add(new THREE.HemisphereLight(0x76b900, 0x111118, 0.3));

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

    scene.add(new THREE.PointLight(0x76b900, 0.4, 20).translateX(-5).translateY(8).translateZ(5));

    /* Floor */
    scene.add(new THREE.GridHelper(24, 24, 0x222233, 0x191924));

    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 24),
        new THREE.MeshStandardMaterial({ color: 0x111118, metalness: 0.2, roughness: 0.8 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    /* Robot arm */
    scene.add(ARM.group);

    /* Target sphere */
    const target = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 32, 32),
        new THREE.MeshStandardMaterial({
            color: 0xffa94d,
            emissive: 0xffa94d,
            emissiveIntensity: 0.6,
            metalness: 0.2,
            roughness: 0.4
        })
    );
    target.position.set(3, 5, 2);
    scene.add(target);
    window.targetMesh = target;
    window.TARGET_POS = target.position;

    /* Target ring */
    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.5, 0.03, 16, 64),
        new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: 0.4 })
    );
    ring.rotation.x = Math.PI / 2;
    target.add(ring);

    /* HUD */
    const hud = document.getElementById('hud');
    const solverHud = document.getElementById('solver-hud');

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

    function updateSolverHUD() {
        const st = IK.state;
        if (!st.active) {
            solverHud.classList.remove('visible');
            return;
        }
        solverHud.classList.add('visible');
        const pct = st.maxIter > 0 ? Math.min(100, (st.iteration / st.maxIter) * 100) : 0;
        const status = st.converged ? '<span style="color:var(--accent)">✓ Converged</span>' :
            st.iteration >= st.maxIter ? '<span style="color:var(--red)">Max iterations</span>' :
                'Solving...';
        solverHud.innerHTML =
            `<div class="solver-name">${st.name}</div>` +
            `Iteration: ${st.iteration} / ${st.maxIter}<br>` +
            `Error: ${st.error.toFixed(4)}<br>` +
            `${status}` +
            `<div class="iter-bar"><div class="iter-fill" style="width:${pct}%"></div></div>`;
    }

    /* Resize */
    function onResize() {
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
    }
    window.addEventListener('resize', onResize);

    /* ---------- Animation Timer for Stepped Solvers ---------- */
    let stepAccumulator = 0;
    const STEP_INTERVAL = 0.12; // seconds between IK steps (visible animation speed)

    /* ---------- Render Loop ---------- */
    const clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        const dt = clock.getDelta();
        controls.update();
        ring.rotation.z += dt * 1.5;

        const mode = COURSE.getSolverMode();

        if (mode === 'ccd') {
            // Instant solve (all iterations at once)
            IK.solveCCD(scene, ARM.joints, ARM.jointAxes, ARM.jointAxisIndex,
                ARM.jointLimits, ARM.endEffector, target.position);
        } else if (mode === 'jacobian') {
            // Instant solve
            IK.solveJacobianTranspose(scene, ARM.joints, ARM.jointAxes, ARM.jointAxisIndex,
                ARM.jointLimits, ARM.endEffector, target.position);
        } else if (mode === 'ccd-animated') {
            // Animated: one step per interval
            stepAccumulator += dt;
            if (stepAccumulator >= STEP_INTERVAL && !IK.state.converged && IK.state.iteration < IK.state.maxIter) {
                stepAccumulator = 0;
                IK.ccdStep(scene, ARM.joints, ARM.jointAxes, ARM.jointAxisIndex,
                    ARM.jointLimits, ARM.endEffector, target.position);
            }
        } else if (mode === 'jacobian-animated') {
            // Animated: one step per interval
            stepAccumulator += dt;
            if (stepAccumulator >= STEP_INTERVAL && !IK.state.converged && IK.state.iteration < IK.state.maxIter) {
                stepAccumulator = 0;
                IK.jacobianStep(scene, ARM.joints, ARM.jointAxes, ARM.jointAxisIndex,
                    ARM.jointLimits, ARM.endEffector, target.position);
            }
        } else {
            // Manual FK mode
            ARM.setAngles(COURSE.getCurrentAngles());
        }

        scene.updateMatrixWorld(true);
        updateHUD();
        updateSolverHUD();
        renderer.render(scene, camera);
    }

    /* ---------- Init Course ---------- */
    COURSE.init(
        document.getElementById('sidebar-content'),
        document.getElementById('step-indicator'),
        (angles) => ARM.setAngles(angles)
    );

    setTimeout(() => {
        COURSE.goTo(0);
        animate();
    }, 300);
})();
