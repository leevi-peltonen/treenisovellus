import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

// Lint on osa `npm run build` -tarkistusta. Vaiennuskommentit on estetty, jotta
// hook-riippuvuuksia ei voi ohittaa huomaamatta.
export default tseslint.config(
  { ignores: ["dist", "dist-mobile", "src-tauri"] },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
  },
);
