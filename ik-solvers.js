/**
 * ik-solvers.js — IK Algorithms with step-by-step animation support.
 *
 * Each solver has:
 *  - A full solve() that runs to completion (for instant mode)
 *  - A step() that does exactly ONE iteration (for animated mode)
 *  - State tracking (iteration count, converged, error) exposed to the HUD
 */

const IK = (() => {

    // Shared solver state for HUD display
    const state = {
        active: false,
        name: '',
        iteration: 0,
        maxIter: 0,
        error: Infinity,
        converged: false
    };

    function resetState(name, maxIter) {
        state.active = true;
        state.name = name;
        state.iteration = 0;
        state.maxIter = maxIter;
        state.error = Infinity;
        state.converged = false;
    }

    function deactivate() {
        state.active = false;
    }

    /* ========================================================
     *  CCD — Cyclic Coordinate Descent
     * ======================================================== */

    /**
     * One CCD iteration (sweeps all joints tip→base once).
     * Returns true if converged.
     */
    function ccdStep(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options = {}) {
        const tol = options.tolerance || 0.08;
        const damping = options.damping || 0.5;
        const maxDelta = options.maxDelta || 0.12;

        scene.updateMatrixWorld(true);

        const eeCheck = new THREE.Vector3();
        endEffector.getWorldPosition(eeCheck);
        state.error = eeCheck.distanceTo(targetPos);
        if (state.error < tol) {
            state.converged = true;
            return true;
        }

        for (let i = joints.length - 1; i >= 0; i--) {
            scene.updateMatrixWorld(true);

            const ee = new THREE.Vector3();
            endEffector.getWorldPosition(ee);

            const jp = new THREE.Vector3();
            joints[i].getWorldPosition(jp);

            const vEE = new THREE.Vector3().subVectors(ee, jp);
            const vT = new THREE.Vector3().subVectors(targetPos, jp);

            if (vEE.length() < 0.001 || vT.length() < 0.001) continue;
            vEE.normalize();
            vT.normalize();

            const dot = Math.max(-1, Math.min(1, vEE.dot(vT)));
            let angle = Math.acos(dot);
            if (Math.abs(angle) < 0.0005) continue;

            const axisWorld = new THREE.Vector3().crossVectors(vEE, vT);
            if (axisWorld.length() < 0.0001) continue;
            axisWorld.normalize();

            const invRot = new THREE.Matrix4().extractRotation(joints[i].matrixWorld).invert();
            const axisLocal = axisWorld.clone().applyMatrix4(invRot).normalize();

            const allowed = new THREE.Vector3();
            if (jointAxisIndex[i] === 0) allowed.set(1, 0, 0);
            if (jointAxisIndex[i] === 1) allowed.set(0, 1, 0);
            if (jointAxisIndex[i] === 2) allowed.set(0, 0, 1);

            const proj = axisLocal.dot(allowed);
            let delta = angle * proj * damping;
            delta = Math.max(-maxDelta, Math.min(maxDelta, delta));

            const ax = jointAxes[i];
            joints[i].rotation[ax] += delta;
            joints[i].rotation[ax] = Math.max(jointLimits[i][0], Math.min(jointLimits[i][1], joints[i].rotation[ax]));
        }

        state.iteration++;
        scene.updateMatrixWorld(true);
        const finalEE = new THREE.Vector3();
        endEffector.getWorldPosition(finalEE);
        state.error = finalEE.distanceTo(targetPos);
        state.converged = state.error < tol;
        return state.converged;
    }

    /**
     * Full CCD solve (runs all iterations).
     */
    function solveCCD(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options = {}) {
        const maxIter = options.maxIter || 20;
        resetState('CCD', maxIter);
        for (let it = 0; it < maxIter; it++) {
            if (ccdStep(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options)) break;
        }
    }


    /* ========================================================
     *  Jacobian Transpose
     * ======================================================== */

    /**
     * One Jacobian Transpose iteration.
     */
    function jacobianStep(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options = {}) {
        const tol = options.tolerance || 0.08;
        const alpha = options.alpha || 0.01;
        const eps = 0.0001;

        scene.updateMatrixWorld(true);

        const eePos = new THREE.Vector3();
        endEffector.getWorldPosition(eePos);
        const error = new THREE.Vector3().subVectors(targetPos, eePos);
        state.error = error.length();
        if (state.error < tol) {
            state.converged = true;
            return true;
        }

        // Numerical Jacobian columns
        const J = [];
        for (let i = 0; i < joints.length; i++) {
            const ax = jointAxes[i];
            const orig = joints[i].rotation[ax];

            joints[i].rotation[ax] = orig + eps;
            scene.updateMatrixWorld(true);
            const pPlus = new THREE.Vector3();
            endEffector.getWorldPosition(pPlus);

            joints[i].rotation[ax] = orig;
            scene.updateMatrixWorld(true);

            const col = new THREE.Vector3().subVectors(pPlus, eePos).divideScalar(eps);
            J.push(col);
        }

        // deltaTheta = alpha * J^T * error
        for (let i = 0; i < joints.length; i++) {
            const delta = alpha * J[i].dot(error);
            const ax = jointAxes[i];
            joints[i].rotation[ax] += delta;
            joints[i].rotation[ax] = Math.max(jointLimits[i][0], Math.min(jointLimits[i][1], joints[i].rotation[ax]));
        }

        state.iteration++;
        scene.updateMatrixWorld(true);
        const finalEE = new THREE.Vector3();
        endEffector.getWorldPosition(finalEE);
        state.error = finalEE.distanceTo(targetPos);
        state.converged = state.error < tol;
        return state.converged;
    }

    /**
     * Full Jacobian Transpose solve.
     */
    function solveJacobianTranspose(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options = {}) {
        const maxIter = options.maxIter || 40;
        resetState('Jacobian Transpose', maxIter);
        for (let it = 0; it < maxIter; it++) {
            if (jacobianStep(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options)) break;
        }
    }


    /* ========================================================
     *  2-Link Planar Helpers (for Module 6)
     * ======================================================== */

    function fk2D(L1, L2, theta1, theta2) {
        const x1 = L1 * Math.cos(theta1);
        const y1 = L1 * Math.sin(theta1);
        const x2 = x1 + L2 * Math.cos(theta1 + theta2);
        const y2 = y1 + L2 * Math.sin(theta1 + theta2);
        return { elbow: { x: x1, y: y1 }, tip: { x: x2, y: y2 } };
    }

    function ik2D(L1, L2, tx, ty) {
        const d = Math.sqrt(tx * tx + ty * ty);
        if (d > L1 + L2 || d < Math.abs(L1 - L2)) return null;
        const cosTheta2 = (tx * tx + ty * ty - L1 * L1 - L2 * L2) / (2 * L1 * L2);
        const theta2 = Math.acos(Math.max(-1, Math.min(1, cosTheta2)));
        const k1 = L1 + L2 * Math.cos(theta2);
        const k2 = L2 * Math.sin(theta2);
        const theta1 = Math.atan2(ty, tx) - Math.atan2(k2, k1);
        return { theta1, theta2 };
    }

    return {
        state,
        resetState,
        deactivate,
        ccdStep,
        solveCCD,
        jacobianStep,
        solveJacobianTranspose,
        fk2D,
        ik2D
    };
})();
