# Credits & Third-Party Libraries

SevaConnect's frontend redesign uses the following verified official libraries and UI component registries, installed via `npm` or the `shadcn` CLI with exact pinned versions.

| Library / Registry | Official Repository / Website | License | Pinned Version / Source | Role in SevaConnect |
|---|---|---|---|---|
| **Lenis** (`lenis`, `lenis/react`) | https://github.com/darkroomengineering/lenis | MIT | `1.3.30` (npm exact) | Smooth scrolling on public landing page, synced with GSAP ScrollTrigger |
| **GSAP** (`gsap`) | https://github.com/greensock/GSAP | GSAP Standard "no charge" license | `3.15.1` (npm exact) | Scroll reveals, preloader count-up, ScrollTrigger timelines |
| **@gsap/react** | https://github.com/greensock/react | GSAP Standard "no charge" license | `2.1.2` (npm exact) | Safe React `useGSAP` lifecycle cleanup |
| **Vanta** (`vanta`) | https://github.com/tengbao/vanta | MIT | `0.5.24` (npm exact) | Lazy-loaded animated WebGL background on the landing hero |
| **Three.js** (`three`, `@types/three`) | https://github.com/mrdoob/three.js | MIT | `0.134.0` (npm exact, Vanta-compatible release) | WebGL renderer dependency for Vanta |
| **React Bits** | https://github.com/DavidHDev/react-bits (https://reactbits.dev) | MIT + Commons Clause v1.0 | `@react-bits` shadcn registry | Animated hero & landing typography/interactive cards |
| **Magic UI** | https://github.com/magicuidesign/magicui (https://magicui.design) | MIT | `@magicui` shadcn registry | Partner NGO marquee and subtle landing accents |
| **Origin UI (Coss UI)** | https://github.com/cosscom/ui (https://originui.com / https://coss.com/ui) | MIT | `@originui` / `@coss` shadcn registry (`@base-ui/react@1.9.0`) | Accessible UI badges, buttons, form controls, tables |
| **Aceternity UI** | https://ui.aceternity.com | Aceternity UI site terms (free registry components) | `@aceternity` shadcn registry | Editorial grids and showcase card patterns |
| **shadcn/ui CLI & Utilities** (`shadcn`, `clsx`, `tailwind-merge`, `class-variance-authority`, `tailwindcss-animate`) | https://github.com/shadcn-ui/ui | MIT | `shadcn@4.24.1`, `clsx@2.1.1`, `tailwind-merge@2.6.0`, `class-variance-authority@0.7.1`, `tailwindcss-animate@1.0.7` | Component CLI installation, class variance & merging utilities |
| **Framer Motion** (`framer-motion`) | https://github.com/motiondivision/motion | MIT | `^11.11.17` | Existing dashboard primitives & route transitions |
| **Lucide React** (`lucide-react`) | https://github.com/lucide-icons/lucide | ISC | `^0.460.0` | Line icons across navigation, landing feature grid, and dashboards |

## Design Inspiration (Patterns Only)
- **Humanise Digital** (`https://humanisedigital.com/`) — Session preloader pattern (`000`–`100`), bold display wordmark hero, numbered showcase (`01 / 04`), and editorial counter rhythm.
- **Ankra** (`https://ankrahebergement.ca/`) — Warm earthy off-white & botanical sage/forest palette, serif display + crisp sans typography pairing, organic SVG/CSS photo masks, alternating story blocks, clean bottom-hairline icon list, nearby card grid, and decorative forest footer.
