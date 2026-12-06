# Credits & Third-Party Libraries

SevaConnect uses the following verified official open-source/free libraries and component registries. Unclear or proprietary-restricted registries (such as Aceternity UI's custom `/licence`) were excluded per project policy.

| Library / Registry | Official Repository / Website | License | Pinned Version / Source | Role in SevaConnect |
|---|---|---|---|---|
| **Lenis** (`lenis`, `lenis/react`) | https://github.com/darkroomengineering/lenis | MIT | `1.3.30` (exact npm) | Smooth scrolling on landing page, synced with GSAP ScrollTrigger |
| **GSAP** (`gsap`) | https://github.com/greensock/GSAP | GSAP Standard "no charge" license | `3.15.1` (exact npm) | Preloader `0-100`, ScrollTrigger reveals, counters, keep-scrolling gate, and page transitions |
| **@gsap/react** | https://github.com/greensock/react | GSAP Standard "no charge" license | `2.1.2` (exact npm) | Lifecycle-safe `useGSAP` animations & automatic ScrollTrigger cleanup |
| **Vanta** (`vanta`) | https://github.com/tengbao/vanta | MIT | `0.5.24` (exact npm) | Lazy-loaded `DOTS` WebGL background in the dark landing showcase section |
| **Three.js** (`three`, `@types/three`) | https://github.com/mrdoob/three.js | MIT | `0.134.0` (exact npm, Vanta-compatible release) | WebGL engine loaded dynamically for Vanta Dots only |
| **React Bits** | https://github.com/DavidHDev/react-bits (https://reactbits.dev) | MIT + Commons Clause v1.0 (free in websites/apps) | `SplitText-TS-TW`, `TiltedCard-TS-TW`, `SpotlightCard-TS-TW` via `@react-bits` | Headline reveal, interactive 3D tilt cards, and pointer spotlight highlights |
| **Magic UI** | https://github.com/magicuidesign/magicui (https://magicui.design) | MIT | `marquee`, `shimmer-button` via `@magicui` | Partner NGO marquee & hero shimmer CTA |
| **Origin UI / Coss UI** | https://github.com/cosscom/ui (https://originui.com / https://coss.com/ui) | MIT | `@coss/button`, `@coss/badge` (`@base-ui/react@1.9.0`) | Accessible button & badge primitives with tap/hover states |
| **shadcn CLI & Utilities** (`shadcn`, `clsx`, `tailwind-merge`, `class-variance-authority`, `tailwindcss-animate`) | https://github.com/shadcn-ui/ui | MIT | `shadcn@4.24.1`, `clsx@2.1.1`, `tailwind-merge@2.6.0`, `class-variance-authority@0.7.1`, `tailwindcss-animate@1.0.7` | Registry CLI tooling & style utility helpers |
| **Framer Motion** (`framer-motion`) | https://github.com/motiondivision/motion | MIT | `^11.11.17` (pre-installed) | Dashboard card entrances & metric counter animations |
| **Lucide React** (`lucide-react`) | https://github.com/lucide-icons/lucide | ISC | `^0.460.0` (pre-installed) | Line icons across navigation, landing cards, and dashboards |
| **Fontsource Self-Hosted Fonts** (`@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/fraunces`, `@fontsource-variable/jetbrains-mono`) | https://github.com/fontsource/font-source | OFL-1.1 | `5.3.0` (exact npm) | Self-hosted Latin variable fonts (UI sans, editorial serif, tabular mono) |

## Design Inspiration (Feel Only — Original Code & Content)
- **Humanise Digital** (`https://humanisedigital.com/`) — `0-100` preloader rhythm, bold kinetic wordmark hero, `01 / 04` numbered showcase, floating pill nav, and bottom keep-scrolling transition into the next page.

## Agent Skills (Workspace-Local `.agent/skills`)

| Skill / Catalog | Official Repository | License | Pinned Version / Source | Installed Skills & Role |
|---|---|---|---|---|
| **rmyndharis/antigravity-skills** (`@rmyndharis/antigravity-skills`) | https://github.com/rmyndharis/antigravity-skills | MIT | `2.0.0` (exact npm) | `ui-ux-designer`, `frontend-developer`, `ui-visual-validator`, `accessibility-compliance-accessibility-audit`, `fastapi-pro`, `test-automator` |
| **sickn33/agentic-awesome-skills** (`agentic-awesome-skills`) | https://github.com/sickn33/agentic-awesome-skills | MIT | `18.8.0` (`v18.8.0`, commit `2642ad94794e46a60f83074047bf3aaf38b282a3`) | `ui-ux-pro-max`, `react-best-practices`, `systematic-debugging` |
