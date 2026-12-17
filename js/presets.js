/**
 * Curated AP Calculus AB presets & interactive check-your-understanding problems.
 */

export const PRESETS = [
  {
    id: 'parabolic-disc',
    badge: 'Disc · x-axis',
    title: 'Parabolic Bowl',
    subtitle: 'y = √x, y = 0 on [0, 4] about y = 0',
    orientation: 'horizontal',
    exprF: 'sqrt(x)',
    exprG: '0',
    a: 0,
    b: 4,
    axisOffset: 0,
    exactNote: '8π',
    explanation:
      'Every cross-section perpendicular to the x-axis is a solid circular disc of radius R(x) = √x, so A(x) = π(√x)² = πx. Integrating from 0 to 4 yields 8π.'
  },
  {
    id: 'lens-washer',
    badge: 'Washer · x-axis',
    title: 'Lens Washer',
    subtitle: 'y = √x and y = x² on [0, 1] about y = 0',
    orientation: 'horizontal',
    exprF: 'sqrt(x)',
    exprG: 'x^2',
    a: 0,
    b: 1,
    axisOffset: 0,
    exactNote: '3π/10',
    explanation:
      'Between x = 0 and x = 1, √x ≥ x². Revolving about y = 0 creates a hollow ring (washer) with outer radius R(x) = √x and inner radius r(x) = x².'
  },
  {
    id: 'shifted-below',
    badge: 'Washer · y = -1',
    title: 'Shifted Axis Below',
    subtitle: 'y = √x and y = x on [0, 1] about y = -1',
    orientation: 'horizontal',
    exprF: 'sqrt(x)',
    exprG: 'x',
    a: 0,
    b: 1,
    axisOffset: -1,
    exactNote: 'π/2',
    explanation:
      'Because the axis of revolution y = -1 lies below the region, add 1 to each y-value: R(x) = √x - (-1) = √x + 1 and r(x) = x - (-1) = x + 1.'
  },
  {
    id: 'shifted-above',
    badge: 'Washer · y = 4',
    title: 'Shifted Axis Above',
    subtitle: 'y = x² and y = 2x on [0, 2] about y = 4',
    orientation: 'horizontal',
    exprF: '2x',
    exprG: 'x^2',
    a: 0,
    b: 2,
    axisOffset: 4,
    exactNote: '32π/5',
    explanation:
      'When revolving around a line above the region (y = 4), the lower curve y = x² is FARTHER from the axis! Thus R(x) = 4 - x² and r(x) = 4 - 2x.'
  },
  {
    id: 'vertical-disc',
    badge: 'Disc · y-axis (dy)',
    title: 'Paraboloid Horn',
    subtitle: 'x = y²/2, x = 0 on [0, 2] about x = 0',
    orientation: 'vertical',
    exprF: 'y^2 / 2',
    exprG: '0',
    a: 0,
    b: 2,
    axisOffset: 0,
    exactNote: '8π/5',
    explanation:
      'Horizontal cross-sections perpendicular to the y-axis give discs of thickness dy and radius R(y) = y²/2. Volume = π ∫₀² (y²/2)² dy = 8π/5.'
  },
  {
    id: 'vertical-shifted',
    badge: 'Washer · x = 2 (dy)',
    title: 'Shifted Vertical Axis',
    subtitle: 'x = y and x = y² on [0, 1] about x = 2',
    orientation: 'vertical',
    exprF: 'y',
    exprG: 'y^2',
    a: 0,
    b: 1,
    axisOffset: 2,
    exactNote: '8π/15',
    explanation:
      'Revolving around x = 2 (to the right of the region): x = y² is farther left, so R(y) = 2 - y², and x = y is closer, so r(y) = 2 - y.'
  },
  {
    id: 'sine-arch',
    badge: 'Disc · x-axis',
    title: 'Sine Spindle',
    subtitle: 'y = sin(x), y = 0 on [0, π] about y = 0',
    orientation: 'horizontal',
    exprF: 'sin(x)',
    exprG: '0',
    a: 0,
    b: 3.14159265,
    axisOffset: 0,
    exactNote: 'π²/2',
    explanation:
      'Revolving one arch of sin(x) around the x-axis gives V = π ∫₀^π sin²(x) dx. Using sin²(x) = ½(1 - cos 2x), the exact volume is π²/2.'
  },
  {
    id: 'hemisphere',
    badge: 'Disc · x-axis',
    title: 'Hemisphere (r = 2)',
    subtitle: 'y = √(4 - x²), y = 0 on [0, 2] about y = 0',
    orientation: 'horizontal',
    exprF: 'sqrt(4 - x^2)',
    exprG: '0',
    a: 0,
    b: 2,
    axisOffset: 0,
    exactNote: '16π/3',
    explanation:
      'Quarter-circle of radius 2 revolved around the x-axis forms a hemisphere: V = π ∫₀² (4 - x²) dx = 16π/3, matching ½ · (4/3)π(2³).'
  }
];

export const QUIZ_QUESTIONS = [
  {
    presetId: 'shifted-above',
    prompt:
      'The region bounded by y = x² and y = 2x on [0, 2] is revolved around y = 4. Which expression gives the outer radius R(x)?',
    options: [
      'R(x) = 4 - x²',
      'R(x) = 4 - 2x',
      'R(x) = 2x - 4',
      'R(x) = x² + 4'
    ],
    correctIndex: 0,
    explanation:
      'On [0, 2], x² ≤ 2x ≤ 4. Since y = 4 is above the region, the curve farther from y = 4 is the lower curve y = x², giving outer radius R(x) = 4 - x².'
  },
  {
    presetId: 'shifted-below',
    prompt:
      'When the region between y = √x and y = x on [0, 1] is revolved around y = -1, what is the washer integrand (R² - r²)?',
    options: [
      '(√x - 1)² - (x - 1)²',
      '(√x + 1)² - (x + 1)²',
      '(√x - x)²',
      '((√x)² - x²) + 1'
    ],
    correctIndex: 1,
    explanation:
      'Distance from y = -1 to a curve y = f(x) above it is f(x) - (-1) = f(x) + 1. Always square R and r separately: R² - r², never (R - r)²!'
  },
  {
    presetId: 'vertical-shifted',
    prompt:
      'The region bounded by x = y and x = y² on [0, 1] is revolved around the vertical line x = 2. Which differential and radii apply?',
    options: [
      'dx; R = 2 - √x, r = 2 - x',
      'dy; R = 2 - y, r = 2 - y²',
      'dy; R = 2 - y², r = 2 - y',
      'dy; R = y - y², r = 0'
    ],
    correctIndex: 2,
    explanation:
      'Slices perpendicular to a vertical axis x = 2 have thickness dy. On [0, 1], y² ≤ y ≤ 2, so x = y² is farther from x = 2: R(y) = 2 - y² and r(y) = 2 - y.'
  },
  {
    presetId: 'lens-washer',
    prompt:
      'For the region between y = √x and y = x² revolved about the x-axis, why is π ∫₀¹ (√x - x²)² dx incorrect?',
    options: [
      'The limits should be 0 to 2',
      'Cross-sectional area is π(R² - r²), not π(R - r)²',
      'x² is greater than √x on [0, 1]',
      'It requires the dy method instead of dx'
    ],
    correctIndex: 1,
    explanation:
      'A washer area is the outer circle area minus the inner hole area: πR² - πr² = π(R² - r²). Squaring the difference (R - r)² is a classic AP Calc AB trap!'
  },
  {
    presetId: 'parabolic-disc',
    prompt:
      'In the Riemann sum approximation with N discs of width Δx, what happens as N → ∞?',
    options: [
      'Each disc gets thicker and the volume increases without bound',
      'The sum Σ π[R(xᵢ)]² Δx converges to the definite integral π ∫ [R(x)]² dx',
      'The washer hole becomes larger',
      'Only the midpoint rule converges'
    ],
    correctIndex: 1,
    explanation:
      'Just like 2D area Riemann sums, summing cylindrical disc volumes πR²Δx as Δx → 0 defines the volume integral π ∫ₐᵇ [R(x)]² dx.'
  }
];
