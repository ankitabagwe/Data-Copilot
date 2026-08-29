---
name: Nexus Intelligence
colors:
  surface: '#081425'
  surface-dim: '#081425'
  surface-bright: '#2f3a4c'
  surface-container-lowest: '#040e1f'
  surface-container-low: '#111c2d'
  surface-container: '#152031'
  surface-container-high: '#1f2a3c'
  surface-container-highest: '#2a3548'
  on-surface: '#d8e3fb'
  on-surface-variant: '#c6c6cd'
  inverse-surface: '#d8e3fb'
  inverse-on-surface: '#263143'
  outline: '#909097'
  outline-variant: '#45464d'
  surface-tint: '#bec6e0'
  primary: '#bec6e0'
  on-primary: '#283044'
  primary-container: '#0f172a'
  on-primary-container: '#798098'
  inverse-primary: '#565e74'
  secondary: '#c0c1ff'
  on-secondary: '#1000a9'
  secondary-container: '#3131c0'
  on-secondary-container: '#b0b2ff'
  tertiary: '#4edea3'
  on-tertiary: '#003824'
  tertiary-container: '#001c10'
  on-tertiary-container: '#009365'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#dae2fd'
  primary-fixed-dim: '#bec6e0'
  on-primary-fixed: '#131b2e'
  on-primary-fixed-variant: '#3f465c'
  secondary-fixed: '#e1e0ff'
  secondary-fixed-dim: '#c0c1ff'
  on-secondary-fixed: '#07006c'
  on-secondary-fixed-variant: '#2f2ebe'
  tertiary-fixed: '#6ffbbe'
  tertiary-fixed-dim: '#4edea3'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#081425'
  on-background: '#d8e3fb'
  surface-variant: '#2a3548'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  code-md:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  gutter: 16px
  sidebar-width: 240px
---

## Brand & Style
The design system is engineered for high-performance data environments where precision and clarity are paramount. It targets data engineers, analysts, and AI researchers who require an interface that recedes to prioritize complex information.

The style is **Modern Corporate Minimalism** with a **Technical Edge**. It leverages a high-density information architecture, heavy use of whitespace for grouping, and intentional color application to highlight machine-learning insights. The emotional response is one of reliability, technical sophistication, and calm under the pressure of "big data."

## Colors
The palette is rooted in a "Deep Space" dark mode to reduce eye strain during prolonged technical sessions. 

- **Primary & Neutral:** A foundation of deep navy (`#0F172A`) and slate grays creates a stable, professional environment.
- **AI Accents:** Indigo (`#6366F1`) and Violet (`#8B5CF6`) are reserved exclusively for AI-generated content, suggestions, and automated workflows.
- **Validation:** Emerald (`#10B981`) signifies successful data queries and valid syntax.
- **Contrast:** High-contrast text (Slate 50) ensures legibility against the dark backgrounds.

## Typography
This design system utilizes **Inter** for its neutral, highly legible character at small sizes, making it ideal for dense data grids. 

**JetBrains Mono** is introduced for code blocks, SQL editors, and technical metadata to ensure character distinction (e.g., distinguishing `0` from `O`). 

Typography is scaled tightly; font sizes rarely exceed 16px in functional areas to maximize the visible data surface. Mobile overrides are minimal as the platform prioritizes desktop-first data manipulation.

## Layout & Spacing
The system follows a **4px baseline grid** to achieve a high-density layout. 

- **Grid Model:** A 12-column fluid grid is used for dashboard views, while data-heavy pages (like Query Editors) use a 2-column "Master-Detail" split with a collapsible sidebar.
- **Density:** Components use "Compact" spacing by default. Gutters are kept at 16px to maintain a tight visual relationship between data points.
- **Breakpoints:** 
  - Desktop: 1280px+ (Full 12 columns)
  - Tablet: 768px - 1279px (Sidebar collapses to icons)
  - Mobile: Below 768px (Single column, horizontal scrolling for tables).

## Elevation & Depth
Depth is communicated through **Tonal Layering** rather than traditional shadows, mimicking the "Linear" aesthetic.

- **Level 0 (Background):** `#020617` — The lowest layer.
- **Level 1 (App Frame/Sidebar):** `#0F172A` — Slightly elevated or distinct container.
- **Level 2 (Cards/Modules):** `#1E293B` — Used for the primary workspace elements.
- **Outlines:** Instead of shadows, use 1px borders of `#334155` (Slate 700) to define element boundaries.
- **Active State:** Elements that are "focused" or "floating" (like dropdowns) receive a subtle glow using the secondary color: `box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2)`.

## Shapes
The shape language is "Soft-Technical." A consistent 4px (`0.25rem`) corner radius is applied to almost all elements—buttons, input fields, and cards—to maintain a professional, structured feel without appearing overly aggressive or "blocky." 

Tags and status badges utilize a slightly higher roundedness (8px) to distinguish them as interactive or status-indicating tokens within a sea of rectangular data cells.

## Components
- **Buttons:** Primary buttons are solid Slate 50 with Navy text. AI-action buttons use a linear gradient from Indigo to Violet. Ghost buttons are preferred for secondary actions to reduce visual noise.
- **Data Tables:** Zebra striping is omitted. Instead, use 1px horizontal dividers. Cell padding is fixed at 8px vertical/12px horizontal. Hover states on rows use a subtle background shift to `#1E293B`.
- **Status Badges:** Small, pill-shaped indicators. "Running" states utilize a subtle pulse animation on a 6px dot inside the badge.
- **Code Editor:** Integrated monospaced editor with syntax highlighting tailored to the system palette (e.g., Indigo for keywords, Emerald for strings).
- **Input Fields:** Dark background (`#020617`) with a Slate 700 border. On focus, the border transitions to Indigo.
- **AI Tooltips:** Popovers with a semi-transparent Indigo border and a very subtle backdrop blur (4px) to indicate AI-assisted insights.