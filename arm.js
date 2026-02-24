/**
 * arm.js — 6-DOF Robotic Arm Construction (Three.js)
 * Builds the kinematic chain and exposes joint groups + helpers.
 */

const ARM = (() => {
    const materials = {
        base: new THREE.MeshStandardMaterial({ color: 0x1a1a24, metalness: 0.6, roughness: 0.3 }),
        link1: new THREE.MeshStandardMaterial({ color: 0x76b900, metalness: 0.4, roughness: 0.35 }),
        link2: new THREE.MeshStandardMaterial({ color: 0x5a8f00, metalness: 0.4, roughness: 0.35 }),
        joint: new THREE.MeshStandardMaterial({ color: 0x555566, metalness: 0.7, roughness: 0.25 }),
        ee: new THREE.MeshStandardMaterial({ color: 0xff4a6a, metalness: 0.3, roughness: 0.4 }),
        ghost: new THREE.MeshStandardMaterial({ color: 0x76b900, transparent: true, opacity: 0.15 })
    };

    function cyl(r, h, mat) {
        const g = new THREE.CylinderGeometry(r, r, h, 32);
        const m = new THREE.Mesh(g, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        return m;
    }

    function box(w, h, d, mat) {
        const g = new THREE.BoxGeometry(w, h, d);
        const m = new THREE.Mesh(g, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        return m;
    }

    // DH-like parameters for the arm
    // Link lengths (d along joint axis / a along common normal)
    const L = [0.5, 2.0, 3.0, 2.5, 1.0, 0.8, 0.5]; // base_h, link1_h, link2_h, link3_h, link4_h, link5_h, ee_h

    const joints = [];
    const jointAxes = []; // which euler axis: 'y','z','z','y','z','y'
    const jointAxisIndex = []; // 0=x,1=y,2=z

    const jointLimits = [
        [-Math.PI, Math.PI],         // J1: base rotation, full spin
        [-Math.PI * 0.6, Math.PI * 0.6], // J2: shoulder
        [-Math.PI * 0.75, Math.PI * 0.75], // J3: elbow
        [-Math.PI, Math.PI],         // J4: wrist roll
        [-Math.PI * 0.5, Math.PI * 0.5], // J5: wrist pitch
        [-Math.PI, Math.PI]          // J6: tool roll
    ];

    const group = new THREE.Group();
    let endEffector;

    function build() {
        // Base plate
        const basePlate = cyl(1.4, 0.3, materials.base);
        basePlate.position.y = 0.15;
        group.add(basePlate);

        // Rotating base cylinder
        const baseTurret = cyl(1.0, L[0], materials.joint);
        baseTurret.position.y = L[0] / 2 + 0.3;
        group.add(baseTurret);

        // J1 — base rotation (Y-axis)
        const j1 = new THREE.Group();
        j1.position.y = 0.3 + L[0];
        group.add(j1);
        joints.push(j1); jointAxes.push('y'); jointAxisIndex.push(1);

        const shoulder = cyl(0.7, L[1], materials.link1);
        shoulder.position.y = L[1] / 2;
        j1.add(shoulder);

        // J2 — shoulder (Z-axis, pitch)
        const j2 = new THREE.Group();
        j2.position.y = L[1];
        j1.add(j2);
        joints.push(j2); jointAxes.push('z'); jointAxisIndex.push(2);

        const j2Hub = cyl(0.55, 1.2, materials.joint);
        j2Hub.rotation.x = Math.PI / 2;
        j2.add(j2Hub);

        const upperArm = box(0.7, L[2], 0.7, materials.link2);
        upperArm.position.y = L[2] / 2;
        j2.add(upperArm);

        // J3 — elbow (Z-axis, pitch)
        const j3 = new THREE.Group();
        j3.position.y = L[2];
        j2.add(j3);
        joints.push(j3); jointAxes.push('z'); jointAxisIndex.push(2);

        const j3Hub = cyl(0.45, 1.0, materials.joint);
        j3Hub.rotation.x = Math.PI / 2;
        j3.add(j3Hub);

        const forearm = box(0.55, L[3], 0.55, materials.link1);
        forearm.position.y = L[3] / 2;
        j3.add(forearm);

        // J4 — wrist roll (Y-axis)
        const j4 = new THREE.Group();
        j4.position.y = L[3];
        j3.add(j4);
        joints.push(j4); jointAxes.push('y'); jointAxisIndex.push(1);

        const wrist1 = cyl(0.35, L[4], materials.link2);
        wrist1.position.y = L[4] / 2;
        j4.add(wrist1);

        // J5 — wrist pitch (Z-axis)
        const j5 = new THREE.Group();
        j5.position.y = L[4];
        j4.add(j5);
        joints.push(j5); jointAxes.push('z'); jointAxisIndex.push(2);

        const j5Hub = cyl(0.28, 0.7, materials.joint);
        j5Hub.rotation.x = Math.PI / 2;
        j5.add(j5Hub);

        const wrist2 = box(0.35, L[5], 0.35, materials.link1);
        wrist2.position.y = L[5] / 2;
        j5.add(wrist2);

        // J6 — tool roll (Y-axis)
        const j6 = new THREE.Group();
        j6.position.y = L[5];
        j5.add(j6);
        joints.push(j6); jointAxes.push('y'); jointAxisIndex.push(1);

        // End-effector
        endEffector = new THREE.Group();
        endEffector.position.y = L[6];
        j6.add(endEffector);

        const eeTip = cyl(0.18, 0.4, materials.ee);
        endEffector.add(eeTip);

        const g1 = box(0.08, 0.35, 0.3, materials.base);
        g1.position.set(0.14, 0.38, 0);
        endEffector.add(g1);
        const g2 = box(0.08, 0.35, 0.3, materials.base);
        g2.position.set(-0.14, 0.38, 0);
        endEffector.add(g2);
    }

    function setAngles(angles) {
        for (let i = 0; i < 6; i++) {
            const ax = jointAxes[i];
            joints[i].rotation[ax] = Math.max(jointLimits[i][0], Math.min(jointLimits[i][1], angles[i]));
        }
    }

    function getAngles() {
        return joints.map((j, i) => j.rotation[jointAxes[i]]);
    }

    function getEEPosition() {
        const v = new THREE.Vector3();
        endEffector.getWorldPosition(v);
        return v;
    }

    function getJointPosition(i) {
        const v = new THREE.Vector3();
        joints[i].getWorldPosition(v);
        return v;
    }

    build();

    return {
        group,
        joints,
        jointAxes,
        jointAxisIndex,
        jointLimits,
        endEffector,
        linkLengths: L,
        materials,
        setAngles,
        getAngles,
        getEEPosition,
        getJointPosition,
        cyl,
        box
    };
})();
