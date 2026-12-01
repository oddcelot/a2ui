/*
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import solid from '@solidjs/vite-plugin';
import {defineConfig} from 'vitest/config';

/** Packages the compiled bundle must import, never inline. */
const EXTERNAL = [/^solid-js(\/|$)/, /^@solidjs\//, /^@a2ui\/web_core(\/|$)/, /^zod(\/|$)/];

export default defineConfig(({mode}) => ({
  plugins: [solid()],
  resolve: {
    // Tests run on Solid's development build, which reports its diagnostics.
    conditions: mode === 'test' ? ['browser', 'development'] : ['browser'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    sourcemap: true,
    lib: {
      entry: {
        'index': 'src/index.ts',
        'v0_9/index': 'src/v0_9/index.ts',
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: id => EXTERNAL.some(pattern => pattern.test(id)),
      output: {
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    server: {
      deps: {
        // Compile Solid's own packages with the browser build, not the server build Node picks.
        inline: [/solid-js/, /@solidjs\//],
      },
    },
  },
}));
