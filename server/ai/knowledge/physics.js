export const PHYSICS_ENTRIES = [
  {
    id: "physics-kinematics",
    subject: "physics",
    topic: "kinematics",
    title: "Motion with constant acceleration",
    summary: "Kinematics describes motion without asking what causes it. When acceleration is constant, three equations connect displacement, velocity, acceleration and time.",
    definitions: [
      "Displacement is change in position with direction; distance is the path length travelled.",
      "Velocity is the rate of change of displacement; speed is the magnitude of velocity.",
      "Acceleration is the rate of change of velocity.",
    ],
    formulas: [
      { latex: "v = u + at", note: "velocity after time t" },
      { latex: "s = ut + \\tfrac{1}{2}at^{2}", note: "displacement" },
      { latex: "v^{2} = u^{2} + 2as", note: "velocity after displacement s" },
    ],
    steps: [
      "Write down u, v, a, s and t, filling in the knowns with units and signs.",
      "Choose the equation that contains the unknown and none of the missing quantities.",
      "Substitute with a consistent sign convention, taking one direction as positive.",
      "Solve, then check that the magnitude and sign are physically sensible.",
    ],
    worked: {
      problem: "A body starts from rest and accelerates at 2 m/s² over 9 m. Find its final velocity and the time taken.",
      working: [
        "u = 0, a = 2 m/s², s = 9 m.",
        "Using v² = u² + 2as: v² = 0 + 2 × 2 × 9 = 36.",
        "v = 6 m/s.",
        "Using v = u + at: 6 = 0 + 2t, so t = 3 s.",
      ],
      answer: "v = 6 m/s, t = 3 s",
    },
    pitfalls: [
      "Mixing signs when the body slows down or reverses; deceleration must be negative.",
      "Using the constant-acceleration equations when acceleration changes.",
      "Confusing distance with displacement when the motion reverses.",
    ],
    checks: [
      "A car at 20 m/s brakes at 4 m/s². How far does it travel before stopping? (Answer: 50 m.)",
      "Which equation links v, u, a and s without t? (Answer: v² = u² + 2as.)",
    ],
    sources: [
      { title: "NCERT Science, Class 9, Motion", kind: "textbook" },
      { title: "OpenStax College Physics, Chapter 2 (Kinematics)", kind: "open-textbook" },
    ],
  },
  {
    id: "physics-work-energy",
    subject: "physics",
    topic: "work-energy",
    title: "Work, energy and power",
    summary: "Work is energy transferred by a force acting through a displacement. The work-energy theorem says the net work on a body equals its change in kinetic energy.",
    definitions: [
      "Work done by a constant force: W = F s cos θ, where θ is the angle between force and displacement.",
      "Kinetic energy: the energy a body has because of its motion.",
      "Gravitational potential energy near the Earth's surface: mgh.",
      "Power: the rate of doing work or transferring energy.",
    ],
    formulas: [
      { latex: "W = Fs\\cos\\theta", note: "work by a constant force" },
      { latex: "K = \\tfrac{1}{2}mv^{2}", note: "kinetic energy" },
      { latex: "U = mgh", note: "gravitational potential energy" },
      { latex: "P = \\frac{W}{t} = Fv", note: "power" },
    ],
    steps: [
      "Identify the forces doing work and the displacement of the body.",
      "Compute work for each force, remembering that a force perpendicular to motion does no work.",
      "Use the work-energy theorem or conservation of energy to relate work to the change in energy.",
      "For power, divide by the time taken, or multiply force by velocity for constant speed.",
    ],
    worked: {
      problem: "A 10 kg box is lifted 2 m at constant speed. How much work is done against gravity, and what power is needed to lift it in 4 s? (g = 9.8 m/s²)",
      working: [
        "The lifting force equals the weight, mg = 10 × 9.8 = 98 N.",
        "Work = F × s = 98 × 2 = 196 J.",
        "Power = W / t = 196 / 4 = 49 W.",
      ],
      answer: "work = 196 J, power = 49 W",
    },
    pitfalls: [
      "Counting the normal force or centripetal force as doing work; both are perpendicular to motion.",
      "Forgetting that work is negative when the force opposes the displacement, as with friction.",
      "Using g = 10 m/s² in one line and 9.8 m/s² in the next.",
    ],
    checks: [
      "A 2 kg ball moves at 3 m/s. What is its kinetic energy? (Answer: 9 J.)",
      "Why does carrying a bag horizontally do no work against gravity? (Answer: the force is vertical while the displacement is horizontal, so cos 90° = 0.)",
    ],
    sources: [
      { title: "NCERT Science, Class 9, Work and Energy", kind: "textbook" },
      { title: "OpenStax College Physics, Chapter 7 (Work and Energy)", kind: "open-textbook" },
    ],
  },
  {
    id: "physics-optics",
    subject: "physics",
    topic: "optics",
    title: "Ray optics: mirrors and lenses",
    summary: "Ray optics treats light as straight lines and predicts images from three rules: reflection at a surface, refraction at a boundary, and the thin-lens or mirror equation.",
    definitions: [
      "Refraction: the bending of light when it crosses between media of different optical density.",
      "Refractive index: n = c/v, the ratio of light speed in vacuum to its speed in the medium.",
      "Focal length: the distance from a lens or mirror to the point where parallel rays converge (or appear to diverge).",
      "Magnification: image height divided by object height, equal to v/u for a thin lens.",
    ],
    formulas: [
      { latex: "n_1\\sin\\theta_1 = n_2\\sin\\theta_2", note: "Snell's law" },
      { latex: "\\frac{1}{f} = \\frac{1}{v} - \\frac{1}{u}", note: "thin lens, Cartesian sign convention" },
      { latex: "m = \\frac{v}{u}", note: "magnification" },
    ],
    steps: [
      "Draw the principal axis and mark the optical centre, focus and object position.",
      "Fix a sign convention and keep it for every quantity.",
      "Substitute into the lens or mirror equation to find the image distance.",
      "Use magnification to find the image size, then interpret the signs.",
    ],
    worked: {
      problem: "An object is 15 cm from a converging lens of focal length 10 cm. Find the image distance and magnification.",
      working: [
        "Sign convention: object distance u = −15 cm, f = +10 cm.",
        "1/v = 1/f + 1/u = 1/10 − 1/15 = 1/30.",
        "v = +30 cm, so the image is real and on the far side.",
        "m = v/u = 30/(−15) = −2, so the image is inverted and twice as tall.",
      ],
      answer: "v = 30 cm, m = −2",
    },
    pitfalls: [
      "Dropping the sign convention halfway through, which flips real and virtual images.",
      "Using the lens equation for a mirror without changing the sign convention.",
      "Assuming total internal reflection can happen at any angle; it needs travel from denser to rarer medium and an angle above the critical angle.",
    ],
    checks: [
      "Light passes from air into glass (n = 1.5) at 30° to the normal. Does it bend towards or away from the normal? (Answer: towards, because it slows down.)",
      "What kind of image does a plane mirror form? (Answer: virtual, upright, same size, as far behind the mirror as the object is in front.)",
    ],
    sources: [
      { title: "NCERT Science, Class 10, Light: Reflection and Refraction", kind: "textbook" },
      { title: "OpenStax College Physics, Chapter 25 (Geometric Optics)", kind: "open-textbook" },
    ],
  },
];
