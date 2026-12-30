# Accessibility standard v2.0
Target WCAG 2.2 AA (https://www.w3.org/TR/WCAG22/); this is not a legal compliance certification.
- Normal text contrast >=4.5:1; large text >=3:1; required non-text contrast >=3:1. Test actual states and backgrounds. Underline inline links; never rely solely on color.
- Body and input text 16 CSS px minimum as brand standard; preferred line height 1.5. Support 200% text resize, text spacing overrides and reflow at 320 CSS px except essential two-dimensional content.
- Prefer 44x44 CSS px targets; meet WCAG 2.5.8 minimum 24x24 or applicable exceptions. Provide visible unobscured focus, keyboard operation, semantic landmarks/headings, labels, alt text, reduced motion and descriptive errors.
- All geometry tools must provide keyboard and single-pointer alternatives to dragging, numeric controls, add/remove actions and accessible measurement summaries. Provide text alternatives for diagrams, canvas and 3D previews. Announce important results and errors. Preserve accessible cart/checkout and downloadable readable documents.
- Before merging run existing build and axe/Playwright checks (tests/accessibility.cjs and .github/workflows/accessibility.yml). Target Lighthouse accessibility 100 where applicable. Manually test keyboard, VoiceOver, NVDA, zoom/reflow, focus, contrast and touch/drag alternatives. Record results; resolve regressions before release. Automated tests alone do not prove conformance.
- Maintain the public accessibility statement and known limitations; do not claim full compliance without evidence.
