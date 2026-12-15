import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    react: 'src/react.tsx',
    vue: 'src/vue.ts',
  },
  format: ['cjs', 'esm'],
  dts: true,
  sourcemap: true,
  clean: true,
  // One shared core chunk: importing from `.` and `./react` (or `./vue`) in
  // the same app no longer bundles the editor core twice.
  splitting: true,
  treeshake: true,
  external: ['react', 'vue'],
});
