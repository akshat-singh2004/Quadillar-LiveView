import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      ".unlighthouse/**",
      "test-results/**",
      "playwright-report/**",
      "public/**",
      "scripts/**",
      "bim-scan-worker/**",
      "**/.venv/**",
      "tests/**",
      ".lostpixel/**",
      "dist-ingress/**",
      "generate_sprint_manifest.js",
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "react/no-unescaped-entities": "off",
      "@next/next/no-img-element": "warn",
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/purity": "warn",
      "prefer-const": "error",
    },
  },
];

export default eslintConfig;
