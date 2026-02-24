/**
 * course.js — 10-Step Interactive IK Course
 *
 * Discovery-first pedagogy: each step poses a question or challenge *before*
 * revealing the answer, then lets the learner interact with the 3D arm.
 *
 * Steps:
 *  0  Feel the Problem       – manually move joints, experience the pain
 *  1  Forward Kinematics     – what FK computes, quiz
 *  2  Rotation Matrices      – SO(3), rotation about axes, interactive
 *  3  Homogeneous Transforms – composing rotations + translations
 *  4  DH Parameters          – Denavit-Hartenberg convention, table
 *  5  The IK Problem         – formal definition, why it's hard
 *  6  Analytical IK (2-Link) – derive closed-form for 2R, interactive solver
 *  7  Jacobian               – differential kinematics, J^T method
 *  8  CCD Algorithm          – iterative heuristic, watch it run
 *  9  Sandbox                – full playground with both solvers
 */

const COURSE = (() => {
    const TOTAL_STEPS = 10;
    let currentStep = 0;
    let contentDiv, indicatorDiv;
    let onArmUpdate; // callback
    let currentAngles = [0, 0, 0, 0, 0, 0];
    let solverMode = 'off'; // 'off' | 'ccd' | 'jacobian'

    function init(contentEl, indicatorEl, armUpdateCb) {
        contentDiv = contentEl;
        indicatorDiv = indicatorEl;
        onArmUpdate = armUpdateCb;
    }

    function renderIndicator() {
        let html = '';
        for (let i = 0; i < TOTAL_STEPS; i++) {
            const cls = i < currentStep ? 'completed' : i === currentStep ? 'active' : '';
            html += `<div class="step-dot ${cls}"></div>`;
        }
        indicatorDiv.innerHTML = html;
    }

    function typeset() {
        if (window.MathJax && MathJax.typesetPromise) {
            MathJax.typesetPromise([contentDiv]).catch(() => { });
        }
    }

    function goTo(step) {
        currentStep = Math.max(0, Math.min(TOTAL_STEPS - 1, step));
        solverMode = 'off';
        renderIndicator();
        steps[currentStep]();
        contentDiv.scrollTop = 0;
        typeset();
    }

    function next() { goTo(currentStep + 1); }
    function prev() { goTo(currentStep - 1); }

    function sliderHTML(id, label, min, max, value, step = '0.01') {
        const deg = (value * 180 / Math.PI).toFixed(0);
        return `<div class="slider-group">
            <label>${label} <span id="${id}-val">${deg}°</span></label>
            <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}">
        </div>`;
    }

    function quizFeedback(fbId, correct, msgOk, msgErr) {
        const fb = document.getElementById(fbId);
        if (correct) {
            fb.className = 'feedback show success';
            fb.innerHTML = msgOk;
        } else {
            fb.className = 'feedback show error';
            fb.innerHTML = msgErr;
        }
        typeset();
    }

    function nav(showPrev = true) {
        return `<div style="display:flex;gap:10px;margin-top:24px;">
            ${showPrev && currentStep > 0 ? '<button class="btn btn-secondary" id="prev-btn" style="flex:1;">← Back</button>' : ''}
            <button class="btn" id="next-btn" style="flex:1;">Continue →</button>
        </div>`;
    }

    function wireNav() {
        const nb = document.getElementById('next-btn');
        const pb = document.getElementById('prev-btn');
        if (nb) nb.addEventListener('click', next);
        if (pb) pb.addEventListener('click', prev);
    }

    function wireJointSliders(count = 6) {
        for (let i = 0; i < count; i++) {
            const sl = document.getElementById('j' + (i + 1));
            const vd = document.getElementById('j' + (i + 1) + '-val');
            if (!sl) continue;
            sl.addEventListener('input', (e) => {
                currentAngles[i] = parseFloat(e.target.value);
                vd.innerText = (currentAngles[i] * 180 / Math.PI).toFixed(0) + '°';
                if (onArmUpdate) onArmUpdate(currentAngles);
            });
        }
    }

    /* ============================================================
     *  STEP DEFINITIONS
     * ============================================================ */

    const steps = [

        // --- STEP 0: Feel the Problem ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 0 / 9</div>
                <h1>Feel the Problem</h1>
                <p>On the left is a <strong>6-DOF industrial robotic arm</strong>. The <span style="color:var(--red)">red tip</span> is the <em>end-effector</em>. The <span style="color:var(--orange)">orange sphere</span> is the target.</p>
                <p><strong>Your challenge:</strong> Use the sliders below to rotate each joint and try to make the red tip touch the orange target.</p>

                <div class="callout warning">⏱ <strong>Time yourself.</strong> How long does it take you to get the distance below 0.5 units?</div>

                <div id="joint-sliders"></div>

                <div class="feedback" id="reach-fb"></div>

                ${nav(false)}
            `;

            const sc = document.getElementById('joint-sliders');
            for (let i = 0; i < 6; i++) {
                sc.innerHTML += sliderHTML('j' + (i + 1), `Joint ${i + 1}`,
                    ARM.jointLimits[i][0], ARM.jointLimits[i][1], currentAngles[i]);
            }
            wireJointSliders();
            wireNav();

            // live distance check
            const checkReach = () => {
                const ee = ARM.getEEPosition();
                const t = window.TARGET_POS;
                if (!t) return;
                const d = ee.distanceTo(t);
                if (d < 0.5) {
                    const fb = document.getElementById('reach-fb');
                    if (fb) {
                        fb.className = 'feedback show success';
                        fb.innerHTML = `<strong>Nice!</strong> Distance: ${d.toFixed(3)}. Was it easy? Imagine doing this 1000× per second in a factory...`;
                    }
                }
            };
            // attach to all sliders
            for (let i = 0; i < 6; i++) {
                const sl = document.getElementById('j' + (i + 1));
                if (sl) sl.addEventListener('input', checkReach);
            }
        },

        // --- STEP 1: Forward Kinematics ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 1 / 9</div>
                <h1>Forward Kinematics</h1>
                <p>What you just did — <em>guessing angles to reach a point</em> — is incredibly hard for humans. But the <strong>opposite direction</strong> is easy for a computer:</p>

                <div class="callout info">💡 <strong>Think first:</strong> If I give you all 6 joint angles, can you compute where the tip ends up?</div>

                <p>Yes! That's <strong>Forward Kinematics (FK)</strong>:</p>
                <div class="math-block highlight">
                    $$ \\mathbf{p}_{\\text{tip}} = f(\\theta_1, \\theta_2, \\theta_3, \\theta_4, \\theta_5, \\theta_6) $$
                </div>

                <p>Each joint applies a <strong>rotation</strong>, and each link adds a <strong>translation</strong>. We chain them together from base to tip.</p>

                <hr class="sep">
                <p><strong>Question:</strong> We know the target $\\mathbf{p}_{\\text{target}}$. We want $\\boldsymbol{\\theta}$. What operation do we need?</p>

                <button class="quiz-option" data-correct="false" id="q1a">Differentiate $f$</button>
                <button class="quiz-option" data-correct="true" id="q1b">Invert $f$ → find $f^{-1}$</button>
                <button class="quiz-option" data-correct="false" id="q1c">Multiply $f$ by the target vector</button>
                <button class="quiz-option" data-correct="false" id="q1d">Take the determinant of $f$</button>

                <div class="feedback" id="q1-fb"></div>
                <div id="nav-area"></div>
            `;

            document.querySelectorAll('.quiz-option').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    document.querySelectorAll('.quiz-option').forEach(b => {
                        b.classList.add('disabled');
                        b.classList.remove('correct', 'incorrect');
                    });
                    const correct = e.target.dataset.correct === 'true';
                    e.target.classList.add(correct ? 'correct' : 'incorrect');
                    quizFeedback('q1-fb', correct,
                        '<strong>Exactly!</strong> We need $f^{-1}$ — this is <strong>Inverse Kinematics</strong>. But inverting $f$ is surprisingly hard...',
                        'Not quite. We have the <em>output</em> (position) and need the <em>input</em> (angles). We need the inverse!');
                    if (correct) {
                        document.getElementById('nav-area').innerHTML = nav();
                        wireNav();
                    }
                });
            });
        },

        // --- STEP 2: Rotation Matrices ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 2 / 9</div>
                <h1>Rotation Matrices</h1>
                <p>Before we can build FK, we need to represent <strong>rotations</strong> mathematically. In robotics, we use $3 \\times 3$ rotation matrices from <strong>SO(3)</strong>.</p>

                <p>A rotation by angle $\\theta$ <strong>about the Z-axis</strong>:</p>
                <div class="math-block">
                    $$ R_z(\\theta) = \\begin{bmatrix} \\cos\\theta & -\\sin\\theta & 0 \\\\ \\sin\\theta & \\cos\\theta & 0 \\\\ 0 & 0 & 1 \\end{bmatrix} $$
                </div>

                <p>And about the <strong>X-axis</strong>:</p>
                <div class="math-block">
                    $$ R_x(\\alpha) = \\begin{bmatrix} 1 & 0 & 0 \\\\ 0 & \\cos\\alpha & -\\sin\\alpha \\\\ 0 & \\sin\\alpha & \\cos\\alpha \\end{bmatrix} $$
                </div>

                <div class="callout info">🧠 <strong>Discovery question:</strong> What happens when you multiply two rotation matrices together? Try $R_z(30°) \\cdot R_z(45°)$. What single rotation should this equal?</div>

                <div class="input-challenge">
                    <label>Your answer (degrees):</label>
                    <input type="number" id="rot-answer" placeholder="e.g. 90">
                    <button class="btn btn-small" style="margin-top:10px" id="rot-check">Check</button>
                </div>
                <div class="feedback" id="rot-fb"></div>

                <div class="callout nvidia">⚡ <strong>NVIDIA insight:</strong> GPUs can multiply millions of 4×4 matrices per second. This is why real-time robotics simulation runs on CUDA cores.</div>

                ${nav()}
            `;
            wireNav();

            document.getElementById('rot-check').addEventListener('click', () => {
                const val = parseFloat(document.getElementById('rot-answer').value);
                quizFeedback('rot-fb', Math.abs(val - 75) < 1,
                    '<strong>Correct!</strong> $R_z(30°) \\cdot R_z(45°) = R_z(75°)$. Rotations about the same axis simply <em>add</em>.',
                    `You answered ${val}°. Hint: rotations about the <em>same</em> axis compose by adding the angles. $30 + 45 = ?$`);
            });
        },

        // --- STEP 3: Homogeneous Transforms ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 3 / 9</div>
                <h1>Homogeneous Transforms</h1>
                <p>A joint does two things: <strong>rotate</strong> and <strong>translate</strong> to the next joint. We combine both into a single $4 \\times 4$ matrix:</p>
                <div class="math-block highlight">
                    $$ T = \\begin{bmatrix} R_{3\\times3} & \\mathbf{d}_{3\\times1} \\\\ \\mathbf{0}_{1\\times3} & 1 \\end{bmatrix} $$
                </div>
                <p>where $R$ is the rotation matrix and $\\mathbf{d}$ is the translation vector.</p>

                <p>The <strong>full FK</strong> chains them from base to tip:</p>
                <div class="math-block">
                    $$ T_0^6 = T_0^1 \\cdot T_1^2 \\cdot T_2^3 \\cdot T_3^4 \\cdot T_4^5 \\cdot T_5^6 $$
                </div>

                <div class="callout info">🧠 <strong>Think:</strong> If link 2 is 3 units long along Y and joint 2 rotates by $\\theta_2$ about Z, what does $T_1^2$ look like?</div>

                <div class="math-block">
                    $$ T_1^2(\\theta_2) = \\begin{bmatrix} \\cos\\theta_2 & -\\sin\\theta_2 & 0 & 0 \\\\ \\sin\\theta_2 & \\cos\\theta_2 & 0 & 3 \\\\ 0 & 0 & 1 & 0 \\\\ 0 & 0 & 0 & 1 \\end{bmatrix} $$
                </div>
                <p>The $3$ sits in the <em>translation column</em>, row 2 (Y-direction), because link 2 extends upward before rotation.</p>

                <div class="callout nvidia">⚡ <strong>Implementation note:</strong> In Three.js (and in GPU pipelines), every <code>Object3D</code> stores its local $T$ as <code>.matrix</code>. The scene graph multiplies them automatically — that's your FK chain!</div>

                ${nav()}
            `;
            wireNav();
        },

        // --- STEP 4: DH Parameters ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 4 / 9</div>
                <h1>Denavit-Hartenberg Parameters</h1>
                <p>Instead of defining arbitrary transforms, roboticists use a <strong>standard convention</strong> with just <strong>4 parameters per joint</strong>:</p>

                <div class="math-block">
                    $$ T_i = R_z(\\theta_i) \\cdot T_z(d_i) \\cdot T_x(a_i) \\cdot R_x(\\alpha_i) $$
                </div>

                <table class="ik-table">
                    <tr><th>Param</th><th>Symbol</th><th>Meaning</th></tr>
                    <tr><td>Joint angle</td><td>$\\theta_i$</td><td>Rotation about $z_{i-1}$</td></tr>
                    <tr><td>Link offset</td><td>$d_i$</td><td>Translation along $z_{i-1}$</td></tr>
                    <tr><td>Link length</td><td>$a_i$</td><td>Translation along $x_i$</td></tr>
                    <tr><td>Link twist</td><td>$\\alpha_i$</td><td>Rotation about $x_i$</td></tr>
                </table>

                <p>For our arm (simplified DH table):</p>
                <table class="ik-table">
                    <tr><th>Joint</th><th>$\\theta$</th><th>$d$</th><th>$a$</th><th>$\\alpha$</th></tr>
                    <tr><td>1</td><td>$\\theta_1$</td><td>0.8</td><td>0</td><td>$\\pi/2$</td></tr>
                    <tr><td>2</td><td>$\\theta_2$</td><td>0</td><td>3.0</td><td>0</td></tr>
                    <tr><td>3</td><td>$\\theta_3$</td><td>0</td><td>2.5</td><td>$\\pi/2$</td></tr>
                    <tr><td>4</td><td>$\\theta_4$</td><td>1.0</td><td>0</td><td>$-\\pi/2$</td></tr>
                    <tr><td>5</td><td>$\\theta_5$</td><td>0</td><td>0</td><td>$\\pi/2$</td></tr>
                    <tr><td>6</td><td>$\\theta_6$</td><td>0.5</td><td>0</td><td>0</td></tr>
                </table>

                <div class="callout info">🧠 <strong>Question:</strong> How many total transform matrices do you multiply to get the full FK from base to end-effector?</div>

                <div class="input-challenge">
                    <label>Your answer:</label>
                    <input type="number" id="dh-answer" placeholder="?">
                    <button class="btn btn-small" style="margin-top:10px" id="dh-check">Check</button>
                </div>
                <div class="feedback" id="dh-fb"></div>

                ${nav()}
            `;
            wireNav();

            document.getElementById('dh-check').addEventListener('click', () => {
                const val = parseFloat(document.getElementById('dh-answer').value);
                quizFeedback('dh-fb', val === 6,
                    '<strong>Yes!</strong> 6 joints → 6 transforms multiplied in sequence: $T_0^6 = T_1 \\cdot T_2 \\cdot T_3 \\cdot T_4 \\cdot T_5 \\cdot T_6$.',
                    `Not quite. Each joint contributes exactly one $T_i$ matrix. How many joints do we have?`);
            });
        },

        // --- STEP 5: The IK Problem ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 5 / 9</div>
                <h1>The Inverse Kinematics Problem</h1>
                <p>Now the core challenge. Given a desired end-effector pose $\\mathbf{X}_d = (x, y, z, \\phi, \\psi, \\gamma)$, find joint angles:</p>
                <div class="math-block highlight">
                    $$ \\boldsymbol{\\theta}^\\star = f^{-1}(\\mathbf{X}_d) $$
                </div>

                <p><strong>Why is this hard?</strong></p>
                <ul style="color:var(--text-dim);font-size:0.9rem;line-height:1.8;padding-left:20px;margin:10px 0;">
                    <li>$f$ involves chains of $\\sin$ and $\\cos$ — <strong>nonlinear</strong></li>
                    <li><strong>Multiple solutions</strong> — elbow-up vs elbow-down, etc.</li>
                    <li><strong>No solution</strong> if the target is out of reach (workspace limits)</li>
                    <li><strong>Singularities</strong> — configurations where the arm loses a DOF</li>
                </ul>

                <div class="callout warning">⚠️ <strong>Key insight:</strong> For a 6-DOF arm with 6 unknowns and 6 equations $(x,y,z,\\text{roll},\\text{pitch},\\text{yaw})$, the system is <em>exactly determined</em> — but may still have 0, 1, 2, …, up to 16 solutions!</div>

                <p>There are two families of solutions:</p>
                <table class="ik-table">
                    <tr><th>Approach</th><th>Analytical</th><th>Numerical</th></tr>
                    <tr><td>Method</td><td>Closed-form algebra</td><td>Iterative optimization</td></tr>
                    <tr><td>Speed</td><td>Instant ($\\mu$s)</td><td>Slower (ms)</td></tr>
                    <tr><td>Generality</td><td>Specific geometry only</td><td>Any robot</td></tr>
                    <tr><td>Finds all solutions?</td><td>Yes</td><td>Only one (local)</td></tr>
                </table>

                <p>Let's start with the analytical approach on a simple arm, then move to numerical methods for our 6-DOF beast.</p>

                ${nav()}
            `;
            wireNav();
        },

        // --- STEP 6: Analytical IK (2-Link) ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 6 / 9</div>
                <h1>Analytical IK: 2-Link Arm</h1>
                <p>Let's derive a <strong>closed-form IK solution</strong> for a simple 2-link planar arm with lengths $L_1$ and $L_2$.</p>

                <p>Target is at $(p_x, p_y)$. We need $\\theta_1, \\theta_2$.</p>

                <div class="callout info">🧠 <strong>Discovery:</strong> The distance from the origin to the target is $d = \\sqrt{p_x^2 + p_y^2}$. Using the <strong>law of cosines</strong> on the triangle formed by the two links and $d$, can you derive $\\theta_2$?</div>

                <p><strong>Step 1 — Elbow angle $\\theta_2$</strong> (law of cosines):</p>
                <div class="math-block">
                    $$ \\cos\\theta_2 = \\frac{p_x^2 + p_y^2 - L_1^2 - L_2^2}{2 L_1 L_2} $$
                </div>

                <p><strong>Step 2 — Shoulder angle $\\theta_1$</strong>:</p>
                <div class="math-block">
                    $$ \\theta_1 = \\text{atan2}(p_y, p_x) - \\text{atan2}(L_2 \\sin\\theta_2,\\; L_1 + L_2 \\cos\\theta_2) $$
                </div>

                <hr class="sep">
                <p><strong>Try it!</strong> Set a target below and see the analytical solution compute $\\theta_1, \\theta_2$ instantly. ($L_1 = 3$, $L_2 = 2.5$).</p>

                <div class="input-challenge">
                    <div class="input-row">
                        <div>
                            <label>Target X</label>
                            <input type="number" id="ik2d-tx" value="4" step="0.1">
                        </div>
                        <div>
                            <label>Target Y</label>
                            <input type="number" id="ik2d-ty" value="3" step="0.1">
                        </div>
                    </div>
                    <button class="btn btn-small" id="ik2d-solve" style="margin-top:10px;">Solve Analytically</button>
                </div>
                <div id="ik2d-result"></div>

                <div class="callout warning">⚠️ <strong>Notice:</strong> If $d > L_1 + L_2$, no solution exists — the target is unreachable! Also, $\\pm \\theta_2$ gives two solutions (elbow-up / elbow-down).</div>

                ${nav()}
            `;
            wireNav();

            document.getElementById('ik2d-solve').addEventListener('click', () => {
                const tx = parseFloat(document.getElementById('ik2d-tx').value);
                const ty = parseFloat(document.getElementById('ik2d-ty').value);
                const L1 = 3, L2 = 2.5;
                const result = IK.ik2D(L1, L2, tx, ty);
                const resDiv = document.getElementById('ik2d-result');

                if (!result) {
                    resDiv.innerHTML = `<div class="feedback show error"><strong>No solution!</strong> Target distance ${Math.sqrt(tx * tx + ty * ty).toFixed(2)} exceeds max reach ${(L1 + L2).toFixed(1)}.</div>`;
                } else {
                    const d1 = (result.theta1 * 180 / Math.PI).toFixed(1);
                    const d2 = (result.theta2 * 180 / Math.PI).toFixed(1);
                    const fk = IK.fk2D(L1, L2, result.theta1, result.theta2);
                    resDiv.innerHTML = `
                        <div class="feedback show success">
                            <strong>Solution found!</strong><br>
                            $\\theta_1 = ${d1}°$, $\\theta_2 = ${d2}°$<br>
                            Verification: tip = (${fk.tip.x.toFixed(3)}, ${fk.tip.y.toFixed(3)})
                        </div>`;
                    typeset();
                }
            });
        },

        // --- STEP 7: Jacobian ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 7 / 9</div>
                <h1>The Jacobian Matrix</h1>
                <p>For a 6-DOF arm, analytical IK is often <strong>impossible</strong> in closed form. Instead, we use <strong>differential kinematics</strong>.</p>

                <div class="callout info">🧠 <strong>Think:</strong> If we nudge joint $i$ by a tiny $\\delta\\theta_i$, how does the end-effector position change? This is a derivative!</div>

                <p>The <strong>Jacobian</strong> $J$ maps joint velocities to end-effector velocity:</p>
                <div class="math-block highlight">
                    $$ \\dot{\\mathbf{x}} = J(\\boldsymbol{\\theta}) \\, \\dot{\\boldsymbol{\\theta}} $$
                </div>

                <p>$J$ is a $6 \\times 6$ matrix (3 position rows + 3 orientation rows).</p>

                <p>To solve IK iteratively, we compute the <strong>position error</strong> $\\mathbf{e} = \\mathbf{x}_d - \\mathbf{x}_{\\text{current}}$ and update:</p>

                <div class="math-block">
                    $$ \\Delta\\boldsymbol{\\theta} = \\alpha \\, J^T \\, \\mathbf{e} $$
                </div>

                <p>where $\\alpha$ is a step size (learning rate). We repeat until $\\|\\mathbf{e}\\| < \\epsilon$.</p>

                <div class="callout nvidia">⚡ <strong>Why $J^T$ instead of $J^{-1}$?</strong> Computing the full inverse is expensive and $J$ may be singular (at singularities, rank drops). $J^T$ always exists and points in a descent direction. This is the <strong>Jacobian Transpose</strong> method.</div>

                <p>Other variants:</p>
                <ul style="color:var(--text-dim);font-size:0.88rem;line-height:1.8;padding-left:20px;margin:10px 0;">
                    <li><strong>Jacobian Pseudoinverse</strong> ($J^+$): least-squares optimal, but expensive</li>
                    <li><strong>Damped Least Squares</strong> (Levenberg-Marquardt): adds $\\lambda I$ for stability near singularities</li>
                    <li><strong>CCD:</strong> avoids computing $J$ entirely — next module!</li>
                </ul>

                <hr class="sep">
                <p><strong>Watch it work!</strong> Enable the Jacobian Transpose solver and move the target.</p>

                <div class="toggle-container">
                    <strong>Jacobian Transpose Solver</strong>
                    <label class="switch">
                        <input type="checkbox" id="jt-toggle">
                        <span class="toggle-slider"></span>
                    </label>
                </div>

                <div id="target-sliders-jt"></div>
                <div class="feedback" id="jt-fb"></div>

                ${nav()}
            `;
            wireNav();

            const sc = document.getElementById('target-sliders-jt');
            const tp = window.TARGET_POS;
            sc.innerHTML = `
                <div class="slider-group"><label>Target X <span id="jtx-v">${tp.x.toFixed(1)}</span></label><input type="range" id="jtx" min="-7" max="7" step="0.1" value="${tp.x}"></div>
                <div class="slider-group"><label>Target Y <span id="jty-v">${tp.y.toFixed(1)}</span></label><input type="range" id="jty" min="0" max="10" step="0.1" value="${tp.y}"></div>
                <div class="slider-group"><label>Target Z <span id="jtz-v">${tp.z.toFixed(1)}</span></label><input type="range" id="jtz" min="-7" max="7" step="0.1" value="${tp.z}"></div>
            `;
            ['x', 'y', 'z'].forEach(a => {
                const sl = document.getElementById('jt' + a);
                const vd = document.getElementById('jt' + a + '-v');
                sl.addEventListener('input', (e) => {
                    window.TARGET_POS[a] = parseFloat(e.target.value);
                    vd.innerText = window.TARGET_POS[a].toFixed(1);
                    if (window.targetMesh) window.targetMesh.position[a] = window.TARGET_POS[a];
                });
            });

            document.getElementById('jt-toggle').addEventListener('change', (e) => {
                solverMode = e.target.checked ? 'jacobian' : 'off';
            });
        },

        // --- STEP 8: CCD Algorithm ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 8 / 9</div>
                <h1>Cyclic Coordinate Descent</h1>
                <p><strong>CCD</strong> is a beautifully simple heuristic that avoids computing the Jacobian entirely.</p>

                <div class="callout info">🧠 <strong>Intuition:</strong> Imagine you're playing darts. Instead of computing the optimal throw angle, you just rotate your wrist a bit toward the target, then your elbow, then your shoulder — and repeat. Each adjustment is trivial!</div>

                <p><strong>Algorithm:</strong></p>
                <div class="code-block"><span class="keyword">for</span> iteration <span class="keyword">in</span> <span class="num">1</span>..<span class="num">max_iter</span>:
    <span class="keyword">for</span> i <span class="keyword">from</span> tip_joint <span class="keyword">down to</span> base_joint:
        <span class="comment">// Vector from joint_i to end-effector</span>
        v_ee = ee_pos - joint_pos[i]
        <span class="comment">// Vector from joint_i to target</span>
        v_tgt = target - joint_pos[i]
        <span class="comment">// Rotate joint_i to align v_ee → v_tgt</span>
        angle = <span class="fn">acos</span>(<span class="fn">dot</span>(v_ee, v_tgt))
        axis = <span class="fn">cross</span>(v_ee, v_tgt)
        joint[i].rotate(axis, angle * damping)
    <span class="keyword">if</span> ||ee - target|| < tolerance: <span class="keyword">break</span></div>

                <p>Advantages: <strong>fast, simple, no matrix inversions</strong>. Disadvantage: may oscillate or get stuck in local minima.</p>

                <hr class="sep">
                <p><strong>Watch CCD in action!</strong></p>

                <div class="toggle-container">
                    <strong>CCD Solver</strong>
                    <label class="switch">
                        <input type="checkbox" id="ccd-toggle">
                        <span class="toggle-slider"></span>
                    </label>
                </div>

                <div id="target-sliders-ccd"></div>
                <div class="feedback" id="ccd-fb"></div>

                ${nav()}
            `;
            wireNav();

            const sc = document.getElementById('target-sliders-ccd');
            const tp = window.TARGET_POS;
            sc.innerHTML = `
                <div class="slider-group"><label>Target X <span id="cx-v">${tp.x.toFixed(1)}</span></label><input type="range" id="cx" min="-7" max="7" step="0.1" value="${tp.x}"></div>
                <div class="slider-group"><label>Target Y <span id="cy-v">${tp.y.toFixed(1)}</span></label><input type="range" id="cy" min="0" max="10" step="0.1" value="${tp.y}"></div>
                <div class="slider-group"><label>Target Z <span id="cz-v">${tp.z.toFixed(1)}</span></label><input type="range" id="cz" min="-7" max="7" step="0.1" value="${tp.z}"></div>
            `;
            ['x', 'y', 'z'].forEach(a => {
                const sl = document.getElementById('c' + a);
                const vd = document.getElementById('c' + a + '-v');
                sl.addEventListener('input', (e) => {
                    window.TARGET_POS[a] = parseFloat(e.target.value);
                    vd.innerText = window.TARGET_POS[a].toFixed(1);
                    if (window.targetMesh) window.targetMesh.position[a] = window.TARGET_POS[a];
                });
            });

            document.getElementById('ccd-toggle').addEventListener('change', (e) => {
                solverMode = e.target.checked ? 'ccd' : 'off';
            });
        },

        // --- STEP 9: Full Sandbox ---
        () => {
            contentDiv.innerHTML = `
                <div class="subtitle">Module 9 / 9</div>
                <h1>🎮 IK Sandbox</h1>
                <p>You now understand the full pipeline. Play freely!</p>

                <div class="toggle-container">
                    <strong>Solver</strong>
                    <select id="solver-select" style="background:var(--surface-3);color:var(--text);border:1px solid var(--border);padding:8px 12px;border-radius:6px;font-family:inherit;">
                        <option value="off">Manual (FK)</option>
                        <option value="ccd" selected>CCD</option>
                        <option value="jacobian">Jacobian Transpose</option>
                    </select>
                </div>

                <div id="sandbox-sliders"></div>

                <hr class="sep">
                <p style="font-size:0.85rem;color:var(--text-dim);">Target position:</p>
                <div id="target-sliders-sb"></div>

                <hr class="sep">
                <p style="font-size:0.85rem;color:var(--text-dim);">Joint angles (manual mode):</p>
                <div id="joint-sliders-sb"></div>

                <div class="callout success" style="margin-top:24px;">
                    🎓 <strong>Congratulations!</strong> You've completed the IK course. You now understand:
                    <ul style="margin:8px 0 0 16px;line-height:1.8;">
                        <li>Forward Kinematics & transform chains</li>
                        <li>Rotation matrices & DH parameters</li>
                        <li>The IK problem & why it's hard</li>
                        <li>Analytical IK for simple arms</li>
                        <li>Jacobian Transpose iterative method</li>
                        <li>CCD — practical, fast, GPU-friendly</li>
                    </ul>
                </div>

                <button class="btn btn-secondary" id="restart-btn" style="margin-top:16px;">↺ Restart Course</button>
            `;

            solverMode = 'ccd';

            // Target sliders
            const tsc = document.getElementById('target-sliders-sb');
            const tp = window.TARGET_POS;
            tsc.innerHTML = `
                <div class="slider-group"><label>X <span id="sbx-v">${tp.x.toFixed(1)}</span></label><input type="range" id="sbx" min="-7" max="7" step="0.1" value="${tp.x}"></div>
                <div class="slider-group"><label>Y <span id="sby-v">${tp.y.toFixed(1)}</span></label><input type="range" id="sby" min="0" max="10" step="0.1" value="${tp.y}"></div>
                <div class="slider-group"><label>Z <span id="sbz-v">${tp.z.toFixed(1)}</span></label><input type="range" id="sbz" min="-7" max="7" step="0.1" value="${tp.z}"></div>
            `;
            ['x', 'y', 'z'].forEach(a => {
                const sl = document.getElementById('sb' + a);
                const vd = document.getElementById('sb' + a + '-v');
                sl.addEventListener('input', (e) => {
                    window.TARGET_POS[a] = parseFloat(e.target.value);
                    vd.innerText = window.TARGET_POS[a].toFixed(1);
                    if (window.targetMesh) window.targetMesh.position[a] = window.TARGET_POS[a];
                });
            });

            // Joint sliders
            const jsc = document.getElementById('joint-sliders-sb');
            for (let i = 0; i < 6; i++) {
                jsc.innerHTML += sliderHTML('sbj' + (i + 1), `J${i + 1}`,
                    ARM.jointLimits[i][0], ARM.jointLimits[i][1], currentAngles[i]);
            }
            for (let i = 0; i < 6; i++) {
                const sl = document.getElementById('sbj' + (i + 1));
                const vd = document.getElementById('sbj' + (i + 1) + '-val');
                if (!sl) continue;
                sl.addEventListener('input', (e) => {
                    currentAngles[i] = parseFloat(e.target.value);
                    vd.innerText = (currentAngles[i] * 180 / Math.PI).toFixed(0) + '°';
                    if (solverMode === 'off' && onArmUpdate) onArmUpdate(currentAngles);
                });
            }

            document.getElementById('solver-select').addEventListener('change', (e) => {
                solverMode = e.target.value;
            });

            document.getElementById('restart-btn').addEventListener('click', () => {
                currentAngles = [0, 0, 0, 0, 0, 0];
                solverMode = 'off';
                if (onArmUpdate) onArmUpdate(currentAngles);
                window.TARGET_POS.set(3, 5, 2);
                if (window.targetMesh) window.targetMesh.position.copy(window.TARGET_POS);
                goTo(0);
            });
        }
    ];

    function getSolverMode() { return solverMode; }
    function getCurrentAngles() { return currentAngles; }
    function setCurrentAngles(a) { currentAngles = a.slice(); }

    return {
        init,
        goTo,
        next,
        prev,
        getSolverMode,
        getCurrentAngles,
        setCurrentAngles,
        TOTAL_STEPS
    };
})();
