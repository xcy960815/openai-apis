import typescript from 'rollup-plugin-typescript2';
import sourceMaps from 'rollup-plugin-sourcemaps';
import terser from '@rollup/plugin-terser';
import nodeResolve from '@rollup/plugin-node-resolve'; //将外部引入的js打包进来
import babel from '@rollup/plugin-babel';
import del from 'rollup-plugin-delete'; //
import commonjs from '@rollup/plugin-commonjs'; //将CommonJS模块转换为ES6, 方便rollup直接调用
import livereload from 'rollup-plugin-livereload';
import json from '@rollup/plugin-json';
import { dts } from 'rollup-plugin-dts';

const isProduction = process.env.NODE_ENV === 'production';
const baseExternal = [
  'crypto',
  'eventsource-parser',
  'isomorphic-fetch',
  'js-tiktoken',
  'js-tiktoken/lite',
  'js-tiktoken/ranks/cl100k_base',
  'js-tiktoken/ranks/o200k_base',
  'uuid',
];
// marked v17 is ESM-only: keep external for ESM bundlers, inline into CJS for Node require().
const esmExternal = [...baseExternal, 'marked'];

function createJsPlugins({ clean = false } = {}) {
  return [
    clean &&
      del({
        targets: ['dist', 'types'],
      }),
    nodeResolve({ preferBuiltins: true }),
    json(),
    commonjs({
      include: 'node_modules/**',
    }),
    isProduction && terser(),
    babel({
      exclude: 'node_modules/**',
      babelHelpers: 'bundled',
    }),
    clean && !isProduction && livereload(),
    typescript({
      exclude: 'node_modules/**',
      useTsconfigDeclarationDir: true,
      extensions: ['.js', '.ts', '.tsx'],
    }),
    sourceMaps(),
  ].filter(Boolean);
}

const esmConfig = {
  input: './src/index.ts',
  output: {
    format: 'es',
    file: 'dist/index.mjs',
  },
  plugins: createJsPlugins({ clean: true }),
  external: esmExternal,
};

const cjsConfig = {
  input: './src/index.ts',
  output: {
    format: 'cjs',
    file: 'dist/index.cjs',
  },
  plugins: createJsPlugins({ clean: false }),
  external: baseExternal,
};

const dtsConfig = {
  input: './temp/index.d.ts',
  output: [
    {
      format: 'es',
      file: 'types/index.d.ts',
    },
  ],
  plugins: [dts()],
  external: esmExternal,
};

export default [esmConfig, cjsConfig, dtsConfig];
