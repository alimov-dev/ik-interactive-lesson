/**
 * ik-solvers.js — IK Algorithms
 * CCD (Cyclic Coordinate Descent) and Jacobian Transpose solvers.
 */

const IK = (() => {

    /**
     * Cyclic Coordinate Descent (CCD)
     * Iterates from tip to base, rotating each joint to minimize end-effector error.
     */
    function solveCCD(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options = {}) {
        const maxIter = options.maxIter || 20;
        const tol = options.tolerance || 0.08;
        const damping = options.damping || 0.5;
        const maxDelta = options.maxDelta || 0.12;

        for (let iter = 0; iter < maxIter; iter++) {
            const eePos = new THREE.Vector3();
            endEffector.getWorldPosition(eePos);
            if (eePos.distanceTo(targetPos) < tol) return true;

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

                // Transform axis to joint local space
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
        }
        return false;
    }

    /**
     * Jacobian Transpose Method
     * Computes a simple numerical Jacobian column-by-column, then uses J^T * error.
     */
    function solveJacobianTranspose(scene, joints, jointAxes, jointAxisIndex, jointLimits, endEffector, targetPos, options = {}) {
        const maxIter = options.maxIter || 30;
        const tol = options.tolerance || 0.08;
        const alpha = options.alpha || 0.008;
        const eps = 0.0001;

        for (let iter = 0; iter < maxIter; iter++) {
            scene.updateMatrixWorld(true);

            const eePos = new THREE.Vector3();
            endEffector.getWorldPosition(eePos);
            const error = new THREE.Vector3().subVectors(targetPos, eePos);
            if (error.length() < tol) return true;

            // Compute Jacobian columns numerically
            const J = []; // 3xN
            const origAngles = joints.map((j, i) => j.rotation[jointAxes[i]]);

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
        }
        return false;
    }

    /**
     * Forward kinematics for a simple 2-link planar arm (used in tutorials).
     */
    function fk2D(L1, L2, theta1, theta2) {
        const x1 = L1 * Math.cos(theta1);
        const y1 = L1 * Math.sin(theta1);
        const x2 = x1 + L2 * Math.cos(theta1 + theta2);
        const y2 = y1 + L2 * Math.sin(theta1 + theta2);
        return { elbow: { x: x1, y: y1 }, tip: { x: x2, y: y2 } };
    }

    /**
     * Analytical IK for 2-link planar (used in tutorials).
     */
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

    return { solveCCD, solveJacobianTranspose, fk2D, ik2D };
})();
