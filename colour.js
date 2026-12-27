// Chooses line colours that stay readable on any background.
// Colours are '#rrggbb' strings.

// Relative luminance and contrast ratio, as defined by WCAG.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((p, q) => p - q);
  return (high + 0.05) / (low + 0.05);
}

const LIGHT_LINES = { ink: '#f4f6ea', soft: '#b3d0c1', arms: ['#ff5560', '#ff9aa0'] };
const DARK_LINES = { ink: '#04231b', soft: '#2f5a4a', arms: ['#d3203a', '#8f1022'] };

// ink: the drawing. soft: circles and the original outline. arm: the moving arm,
// red wherever red shows up well enough, otherwise the same as the ink.
function paletteFor(field) {
  const lines = contrast(field, LIGHT_LINES.ink) >= contrast(field, DARK_LINES.ink)
    ? LIGHT_LINES : DARK_LINES;
  const arm = lines.arms.find(c => contrast(field, c) >= 2.5) ?? lines.ink;
  return { field, ink: lines.ink, soft: lines.soft, arm };
}

if (typeof module !== 'undefined') module.exports = { contrast, paletteFor };
