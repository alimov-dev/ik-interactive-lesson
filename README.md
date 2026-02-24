# Inverse Kinematics — Interactive Course

> A **discovery-first, hands-on course** that teaches Inverse Kinematics from intuition to implementation.
> Built with Three.js and MathJax. Features a 6-DOF robotic arm you manipulate in real-time.

---

## How This Course Works

Every module follows the same pedagogy:

1. **🧠 Pose a question / challenge** — you try to figure it out first
2. **📖 Reveal the concept** — the math and theory behind it
3. **🎮 Interact** — manipulate the 3D arm, tweak sliders, run solvers
4. **✅ Quiz yourself** — answer a question to unlock the next module

---

## Prerequisites

Before starting, you should be comfortable with:

| Topic | What you need | Why |
|---|---|---|
| Trigonometry | `sin`, `cos`, `atan2`, unit circle | Every joint rotation uses these |
| Vectors | dot product, cross product, magnitude | Core of every IK algorithm |
| Matrices | multiplication, transpose, inverse (concept) | FK chains are matrix products |
| Basic calculus | concept of a derivative | Jacobian is a matrix of partial derivatives |

Nice-to-have (not required):

- Linear algebra (eigenvalues, rank) — helps understand singularities
- Basic programming (JavaScript) — to read the source code

---

## Course Modules

### Module 0 — Feel the Problem

> **Discovery:** Try to position a robot arm's tip onto a target — by hand.

**Topics covered:**
- What is an **end-effector**?
- What are **degrees of freedom (DOF)**?
- Why manual joint control is impractical for robotics
- The concept of a **workspace** (reachable volume)

**Hidden steps the course takes:**
1. Renders a 6-DOF arm with 6 slider controls (one per joint)
2. Places an orange target sphere in 3D space
3. Shows a live **distance readout** between tip and target
4. Detects when distance < 0.5 units and congratulates you
5. Plants the seed: *"Imagine doing this 1,000× per second in a factory…"*

**Quiz / Challenge:**
- *Get the tip within 0.5 units of the target as fast as you can.*

**Example:** Moving Joint 1 (base rotation) to ≈ 0.3 rad, Joint 2 (shoulder) to ≈ 0.5 rad, etc.

---

### Module 1 — Forward Kinematics (FK)

> **Discovery:** If I give you all 6 joint angles, can you compute where the tip ends up?

**Topics covered:**
- Definition of **Forward Kinematics**: angles → position
- The FK function: $\mathbf{p}_{\text{tip}} = f(\theta_1, \theta_2, \theta_3, \theta_4, \theta_5, \theta_6)$
- Why FK is "easy" for a computer (just matrix multiplications)
- Contrast: **IK (Inverse Kinematics)** = the reverse: position → angles

**Hidden steps:**
1. Connects module 0's frustration to the formal concept
2. Introduces the idea of $f$ as a chain of rotations + translations
3. Asks the key question: *"We know the target. We want the angles. What operation do we need?"*

**Quiz (multiple choice, must answer correctly to proceed):**
- **Q:** We know target $\mathbf{p}_{\text{target}}$ and want $\boldsymbol{\theta}$. What do we need?
  - ❌ Differentiate $f$
  - ✅ Invert $f$ → find $f^{-1}$
  - ❌ Multiply $f$ by the target vector
  - ❌ Take the determinant of $f$

---

### Module 2 — Rotation Matrices

> **Discovery:** What happens when you multiply two rotation matrices about the same axis?

**Topics covered:**
- **SO(3)** — the special orthogonal group of 3D rotations
- Rotation about the **Z-axis**: $R_z(\theta)$ matrix (3×3)
- Rotation about the **X-axis**: $R_x(\alpha)$ matrix (3×3)
- Rotation about the **Y-axis**: $R_y(\beta)$ matrix (3×3, implicit)
- **Composition of rotations** — same-axis rotations add: $R_z(30°) \cdot R_z(45°) = R_z(75°)$
- Key properties: orthogonal, determinant = 1, inverse = transpose

**Hidden steps:**
1. Shows the full $R_z(\theta)$ matrix with cos/sin entries
2. Shows the full $R_x(\alpha)$ matrix
3. Poses the discovery question: *"Try $R_z(30°) \cdot R_z(45°)$. What single rotation is this?"*
4. Input field — you type your answer in degrees
5. NVIDIA insight: *"GPUs multiply millions of 4×4 matrices per second — that's why real-time robotics simulation runs on CUDA cores."*

**Quiz (input):**
- $R_z(30°) \cdot R_z(45°) = R_z(?)°$ → Answer: **75**

---

### Module 3 — Homogeneous Transforms

> **Discovery:** How do we combine rotation AND translation into a single operation?

**Topics covered:**
- The **4×4 homogeneous transformation matrix** $T$:
  ```
  T = | R(3×3)  d(3×1) |
      | 0(1×3)    1    |
  ```
- $R$ = rotation, $\mathbf{d}$ = translation vector
- **Chaining transforms** from base to tip = Forward Kinematics:
  $T_0^6 = T_0^1 \cdot T_1^2 \cdot T_2^3 \cdot T_3^4 \cdot T_4^5 \cdot T_5^6$
- Reading a concrete example: a link that is 3 units long along Y + rotates about Z
- **Implementation insight:** In Three.js (and GPU pipelines), every `Object3D` stores its local $T$ as `.matrix`. The scene graph multiplies them automatically.

**Hidden steps:**
1. Explains why 3×3 isn't enough (can't encode position offset)
2. Shows the general 4×4 form
3. Shows the FK chain formula with superscript notation
4. Walks through a concrete $T_1^2(\theta_2)$ matrix where the translation column encodes link 2's length of 3 units in the Y direction

**Example:**
```
T₁² = | cos θ₂  -sin θ₂  0  0 |
      | sin θ₂   cos θ₂  0  3 |    ← 3 units in Y (link length)
      |   0        0      1  0 |
      |   0        0      0  1 |
```

---

### Module 4 — Denavit-Hartenberg Parameters

> **Discovery:** Is there a standard way to describe ANY robot with just 4 numbers per joint?

**Topics covered:**
- The **DH convention** — 4 parameters per joint:

  | Parameter | Symbol | Meaning |
  |---|---|---|
  | Joint angle | $\theta_i$ | Rotation about $z_{i-1}$ |
  | Link offset | $d_i$ | Translation along $z_{i-1}$ |
  | Link length | $a_i$ | Translation along $x_i$ |
  | Link twist | $\alpha_i$ | Rotation about $x_i$ |

- The DH transform formula: $T_i = R_z(\theta_i) \cdot T_z(d_i) \cdot T_x(a_i) \cdot R_x(\alpha_i)$
- A **complete DH table** for the course's 6-DOF arm (6 rows × 4 columns)
- Why DH parameters are the universal language of robotics

**Hidden steps:**
1. Motivates the convention: instead of arbitrary transforms, roboticists use a standard
2. Shows the parameter table with symbols and meanings
3. Shows the concrete DH table for the course's arm
4. Asks how many total transform matrices you multiply for full FK

**Quiz (input):**
- **Q:** How many transform matrices do you multiply for full FK (base to end-effector)?
- Answer: **6** (one per joint)

---

### Module 5 — The Inverse Kinematics Problem

> **Discovery:** Why can't we just "undo" the FK function?

**Topics covered:**
- **Formal definition**: Given desired pose $\mathbf{X}_d = (x, y, z, \phi, \psi, \gamma)$, find $\boldsymbol{\theta}^* = f^{-1}(\mathbf{X}_d)$
- **Why IK is hard** — four fundamental reasons:
  1. $f$ involves chains of sin/cos → **nonlinear**
  2. **Multiple solutions** — elbow-up vs. elbow-down, shoulder configurations, etc.
  3. **No solution** — target may be unreachable (workspace limits)
  4. **Singularities** — configurations where the arm loses a DOF
- For a 6-DOF arm: 6 unknowns, 6 equations, but 0 to 16 possible solutions!
- **Two families of solutions:**

  | | Analytical | Numerical |
  |---|---|---|
  | Method | Closed-form algebra | Iterative optimization |
  | Speed | Instant (μs) | Slower (ms) |
  | Generality | Specific geometry only | Any robot |
  | Finds all solutions? | Yes | Only one (local) |

**Hidden steps:**
1. Defines the IK problem mathematically
2. Lists all four reasons IK is hard (with LaTeX)
3. Delivers the key insight: even an exactly-determined system can have 0–16 solutions
4. Compares analytical vs. numerical approaches in a table
5. Sets up the next two modules: analytical first (simple arm), then numerical (6-DOF)

---

### Module 6 — Analytical IK: 2-Link Planar Arm

> **Discovery:** For a 2-link arm, can you derive $\theta_2$ from the law of cosines?

**Topics covered:**
- **Closed-form IK** for a 2-link planar arm (2R robot)
- **Step 1 — Elbow angle** $\theta_2$ via the **law of cosines**:
  $\cos\theta_2 = \frac{p_x^2 + p_y^2 - L_1^2 - L_2^2}{2 L_1 L_2}$
- **Step 2 — Shoulder angle** $\theta_1$ via `atan2`:
  $\theta_1 = \text{atan2}(p_y, p_x) - \text{atan2}(L_2 \sin\theta_2, L_1 + L_2 \cos\theta_2)$
- **Reachability check**: $d > L_1 + L_2$ → no solution
- **Multiple solutions**: $\pm\theta_2$ gives elbow-up / elbow-down
- **FK verification**: plug the solved angles back into FK to confirm

**Hidden steps:**
1. Sets up the geometry: 2 links with lengths $L_1 = 3$, $L_2 = 2.5$
2. Guides through the derivation step by step
3. Provides an interactive solver: you input target $(x, y)$ → it computes $\theta_1, \theta_2$ instantly
4. Verifies by running FK on the solved angles
5. Demonstrates failure case when target is unreachable

**Interactive element:**
- Input Target X and Target Y → press "Solve Analytically"
- Shows solved angles in degrees + FK verification of the tip position
- Shows error message when target is out of reach

---

### Module 7 — The Jacobian Matrix

> **Discovery:** If we nudge joint $i$ by a tiny $\delta\theta_i$, how does the end-effector move?

**Topics covered:**
- Why analytical IK fails for 6-DOF arms → need **differential kinematics**
- The **Jacobian matrix** $J$: maps joint velocities to end-effector velocity:
  $\dot{\mathbf{x}} = J(\boldsymbol{\theta}) \, \dot{\boldsymbol{\theta}}$
- $J$ is $6 \times 6$ (3 position rows + 3 orientation rows)
- **Jacobian Transpose method** for iterative IK:
  $\Delta\boldsymbol{\theta} = \alpha \, J^T \, \mathbf{e}$
- Why $J^T$ instead of $J^{-1}$: always exists, no singularity issues, cheaper
- **Alternative methods** (mentioned):
  - Jacobian Pseudoinverse ($J^+$) — least-squares optimal, expensive
  - Damped Least Squares (Levenberg-Marquardt) — adds $\lambda I$ for stability
  - CCD — avoids $J$ entirely (covered in next module)
- **Numerical Jacobian**: perturb each joint by $\epsilon$, measure end-effector change, build $J$ column by column

**Hidden steps:**
1. Connects to the derivative intuition: tiny nudge → tiny response
2. Shows the velocity equation with $J$
3. Derives the iterative update rule
4. Explains why transpose is preferred over inverse
5. Provides interactive toggle: enable/disable the Jacobian Transpose solver
6. Provides target position sliders (X, Y, Z) to watch the solver converge in real-time

**Interactive element:**
- Toggle switch: **Jacobian Transpose Solver** ON/OFF
- Target X/Y/Z sliders → watch the arm converge to the target

---

### Module 8 — Cyclic Coordinate Descent (CCD)

> **Discovery:** What if we skip the Jacobian entirely and just rotate each joint toward the target — one at a time?

**Topics covered:**
- **CCD algorithm** — a heuristic that avoids matrix math entirely
- **Intuition**: "Imagine playing darts — rotate your wrist toward the target, then your elbow, then your shoulder, and repeat"
- **Pseudocode**:
  ```
  for iteration in 1..max_iter:
      for i from tip_joint down to base_joint:
          v_ee  = ee_pos - joint_pos[i]
          v_tgt = target - joint_pos[i]
          angle = acos(dot(v_ee, v_tgt))
          axis  = cross(v_ee, v_tgt)
          joint[i].rotate(axis, angle * damping)
      if ||ee - target|| < tolerance: break
  ```
- **Advantages**: fast, simple, no matrix inversions, GPU-friendly
- **Disadvantages**: may oscillate, can get stuck in local minima
- **Key parameters**: `damping`, `maxDelta`, `tolerance`, `maxIter`

**Hidden steps:**
1. Builds intuition with the darts analogy
2. Shows the algorithm step-by-step with pseudocode
3. Explains each line: vector from joint to EE, vector from joint to target, angle between them, rotation axis
4. Discusses the inner loop direction (tip to base) and why order matters
5. Interactive toggle + target sliders to watch CCD converge in real-time
6. Compares convergence speed with Jacobian Transpose

**Interactive element:**
- Toggle switch: **CCD Solver** ON/OFF
- Target X/Y/Z sliders → watch the arm converge

---

### Module 9 — Full Sandbox 🎮

> **Discovery:** Free play — combine everything you've learned.

**Topics covered (recap):**
- Forward Kinematics & transform chains
- Rotation matrices & DH parameters
- The IK problem & why it's hard
- Analytical IK for simple arms
- Jacobian Transpose iterative method
- CCD — practical, fast, GPU-friendly

**Interactive elements:**
- **Solver selector** dropdown: Manual (FK) / CCD / Jacobian Transpose
- **Target position sliders**: X, Y, Z
- **Joint angle sliders**: J1–J6 (active in manual mode)
- **Restart Course** button

---

## Under the Hood: Code Architecture

| File | Purpose | Key exports |
|---|---|---|
| `index.html` | Page structure, loads Three.js + MathJax + OrbitControls | — |
| `style.css` | NVIDIA-themed dark UI, quiz styles, sliders, sidebar layout | — |
| `arm.js` | 6-DOF arm construction with Three.js meshes | `ARM` module: `setAngles()`, `getEEPosition()`, `getJointPosition()`, `jointLimits` |
| `ik-solvers.js` | CCD + Jacobian Transpose + 2-link analytical FK/IK | `IK` module: `solveCCD()`, `solveJacobianTranspose()`, `fk2D()`, `ik2D()` |
| `course.js` | 10-step course engine with quizzes and discovery flow | `COURSE` module: `init()`, `goTo()`, `getSolverMode()`, `getCurrentAngles()` |
| `main.js` | Three.js scene, camera, lights, render loop, target sphere | — (IIFE) |

---

## Topics Checklist for Comprehensive IK Knowledge

Use this as a self-assessment. Check off what you're confident in:

### Foundations
- [ ] Degrees of Freedom (DOF) — what it means, how to count
- [ ] Joints vs. Links — revolute, prismatic, spherical
- [ ] Workspace — reachable vs. dexterous workspace
- [ ] End-effector — position + orientation (6 values)
- [ ] Coordinate frames — world, base, joint, tool

### Forward Kinematics
- [ ] FK definition: $\theta \to \mathbf{x}$
- [ ] Rotation matrices — $R_x$, $R_y$, $R_z$
- [ ] SO(3) properties — orthogonal, det = 1, inverse = transpose
- [ ] Euler angles — roll / pitch / yaw, gimbal lock
- [ ] Quaternions — singularity-free rotation representation
- [ ] Homogeneous transforms — 4×4 matrices
- [ ] DH parameters — $\theta$, $d$, $a$, $\alpha$
- [ ] Building a DH table for any robot
- [ ] FK chain: $T_0^n = T_1 \cdot T_2 \cdots T_n$

### Inverse Kinematics Theory
- [ ] IK definition: $\mathbf{x} \to \theta$
- [ ] Why IK is hard — nonlinear, multiple solutions, no solution, singularities
- [ ] Workspace limits and reachability
- [ ] Redundancy — more DOF than task-space dimensions
- [ ] Singularities — what they are, how to detect (det(J) ≈ 0)

### Analytical IK
- [ ] 2-link planar arm — law of cosines derivation
- [ ] Elbow-up vs. elbow-down solutions
- [ ] `atan2` for quadrant-correct angle computation
- [ ] Pieper's criterion — when 6-DOF analytical IK is possible
- [ ] Wrist decoupling — separating position and orientation subproblems

### Numerical IK Methods
- [ ] Jacobian matrix — definition, geometric vs. analytical
- [ ] Numerical Jacobian — finite differences
- [ ] Jacobian Transpose ($J^T$) — cheap, always exists
- [ ] Jacobian Pseudoinverse ($J^+$) — least-squares optimal
- [ ] Damped Least Squares (DLS / Levenberg-Marquardt) — singularity-robust
- [ ] Gradient descent on position error
- [ ] Convergence criteria — tolerance, max iterations
- [ ] Step size ($\alpha$) tuning

### Heuristic / Iterative Methods
- [ ] CCD (Cyclic Coordinate Descent) — per-joint rotation toward target
- [ ] FABRIK (Forward And Backward Reaching IK) — position-based, very fast
- [ ] Particle Swarm / Genetic Algorithms for IK — global optimization

### Advanced Topics (beyond this course)
- [ ] Orientation IK — not just position, but also rotation of end-effector
- [ ] Constrained IK — joint limits, obstacle avoidance, self-collision
- [ ] Velocity IK — resolved rate control
- [ ] Trajectory planning — smooth paths between IK solutions
- [ ] Redundancy resolution — null-space projection
- [ ] Machine learning for IK — neural network approximation

---

## Quiz Bank

Test yourself on the core concepts. Answers are hidden — try first!

### Q1: FK vs IK
**Q:** You know the target position and want to find joint angles. Is this FK or IK?

<details>
<summary>Answer</summary>

**IK (Inverse Kinematics).** FK goes the other way: angles → position.
</details>

### Q2: Rotation composition
**Q:** $R_z(30°) \cdot R_z(45°) = ?$

<details>
<summary>Answer</summary>

$R_z(75°)$. Rotations about the same axis add: $30 + 45 = 75$.
</details>

### Q3: DH transforms
**Q:** A 6-DOF robot arm has how many DH transform matrices in its FK chain?

<details>
<summary>Answer</summary>

**6** — one per joint. $T_0^6 = T_1 \cdot T_2 \cdot T_3 \cdot T_4 \cdot T_5 \cdot T_6$.
</details>

### Q4: Reachability
**Q:** A 2-link arm has $L_1 = 3$, $L_2 = 2$. Can it reach a target at distance $d = 6$?

<details>
<summary>Answer</summary>

**No.** Max reach = $L_1 + L_2 = 5$. Since $6 > 5$, the target is unreachable.
</details>

### Q5: Why $J^T$ over $J^{-1}$?
**Q:** Why do we use the Jacobian Transpose instead of the Jacobian Inverse?

<details>
<summary>Answer</summary>

$J^{-1}$ may not exist at **singularities** (when det($J$) = 0, the arm loses a DOF). $J^T$ always exists and still points in a descent direction, making it robust and cheap to compute.
</details>

### Q6: CCD direction
**Q:** In CCD, do we iterate joints from base-to-tip or tip-to-base? Why?

<details>
<summary>Answer</summary>

**Tip to base.** Starting from the joint closest to the end-effector gives the most direct control over the tip position. Base joints affect everything downstream, so adjusting them last prevents undoing the work of earlier joints.
</details>

### Q7: Multiple solutions
**Q:** A 2-link planar arm can have how many IK solutions for a reachable point inside the workspace?

<details>
<summary>Answer</summary>

**Two** — elbow-up and elbow-down ($+\theta_2$ and $-\theta_2$).
</details>

### Q8: Homogeneous transform
**Q:** What's the size of a homogeneous transformation matrix and why can't we use a 3×3?

<details>
<summary>Answer</summary>

**4×4.** A 3×3 matrix can only represent rotation. The 4×4 format encodes both rotation (top-left 3×3) AND translation (right column) in a single multiplication.
</details>

---

## Getting Started

1. Open `index.html` in a modern browser (Chrome, Firefox, Safari)
2. The 3D arm loads automatically with Three.js
3. Follow the modules in order — each one builds on the last
4. Use the resize handle between the 3D viewport and the sidebar
5. Orbit the camera by dragging the 3D view (scroll to zoom)

---

## Dependencies (loaded via CDN)

- [Three.js r128](https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js)
- [Three.js OrbitControls](https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js)
- [MathJax 3](https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js)
- [Inter + JetBrains Mono](https://fonts.googleapis.com) (Google Fonts)

No build step needed. No npm. Just open the HTML file.
