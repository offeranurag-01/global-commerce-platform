/** BuySense Tailwind preset. Usage: tailwind.config.ts -> presets: [require('./brand/tokens/tailwind.preset.js')] */
module.exports = {
  theme: {
    extend: {
      colors: {
      "ink": {
            "50": "#F4F7F8",
            "100": "#E6ECF0",
            "200": "#CBD6DE",
            "300": "#B6C6D3",
            "400": "#8396A6",
            "500": "#5B6B7A",
            "600": "#3D5163",
            "700": "#1E3A52",
            "800": "#13293D",
            "900": "#0B2033",
            "950": "#061421"
      },
      "teal": {
            "50": "#EAFAF7",
            "100": "#CCF3ED",
            "200": "#9BE7DC",
            "300": "#62D6C8",
            "400": "#2DD4BF",
            "500": "#12B3A3",
            "600": "#0E9C8E",
            "700": "#0B7D72",
            "800": "#0A635B",
            "900": "#084B45"
      },
      "amber": {
            "100": "#FEF1D6",
            "400": "#FBBF4A",
            "500": "#F5A524",
            "600": "#D98A0B"
      },
      "brand": {
            "DEFAULT": "#12B3A3",
            "text": "#0B7D72",
            "bright": "#2DD4BF"
      },
      "success": "#1F9D55",
      "warning": "#F5A524",
      "danger": "#E5484D",
      "info": "#3B82F6"
},
      fontFamily: {
        display: ['var(--font-sora)', 'Sora', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['var(--font-inter)', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains)', 'JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      borderRadius: { brand: '16px' },
    },
  },
};
