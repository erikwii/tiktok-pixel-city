// Production bundle of the browser code (the server runs with tsx).
import * as esbuild from 'esbuild';

await esbuild.build({
  entryPoints: { renderer: 'src/client/renderer/main.ts', sim: 'src/client/sim/main.ts', gallery: 'src/client/gallery/main.ts' },
  outdir: 'public/build',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
});
console.log('built public/build');
