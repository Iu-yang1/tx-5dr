import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const FORK_RUNTIME_FILES = [
  'packages/mfsk-native/mfsk-native.node',
];

// Legacy contest helpers remain available when present, but are not prerequisites
// for building or operating the normal desktop radio application.
const OPTIONAL_CONTEST_FILES = [
  'packages/client-tools/src/n1mm-entry-agent.py',
  'packages/client-tools/src/n1mm-winkey-proxy.py',
];

export function verifyForkRuntimeFiles(appRoot) {
  for (const relative of FORK_RUNTIME_FILES) {
    const file = path.join(appRoot, relative);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile() || fs.statSync(file).size === 0) {
      throw new Error('Missing or empty fork runtime file: ' + relative);
    }
  }
}

export function stageForkRuntime(projectRoot, appRoot) {
  verifyForkRuntimeFiles(projectRoot);
  const optional = OPTIONAL_CONTEST_FILES.filter(relative => {
    const file = path.join(projectRoot, relative);
    return fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 0;
  });
  for (const relative of [...FORK_RUNTIME_FILES, ...optional]) {
    const destination = path.join(appRoot, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(projectRoot, relative), destination);
  }
}

export function verifyPackagedMfsk(appRoot, nodeBin, env = process.env) {
  verifyForkRuntimeFiles(appRoot);
  const addon = path.resolve(appRoot, FORK_RUNTIME_FILES[0]);
  const script = "const a=require(process.argv[1]); const modes=a.supportedModes();"
    + "for(const m of ['FT8','FT4','WSPR','Q65-60B','MSK144','JTTY']){if(!modes.includes(m))throw Error('Missing mode '+m);}"
    + "if(a.codecVersion()!=='mfsk-core/0.17.0; tx5dr-fork/8ce588da3c77; tx5dr-napi/0.1.0')throw Error('Unexpected codec ABI '+a.codecVersion());"
    + "process.stdout.write(a.codecVersion());";
  return execFileSync(nodeBin, ['-e', script, addon], { env, encoding: 'utf8', timeout: 30000 });
}

/** Verify the optional receiver is actually loadable on the packaged target,
 * rather than merely present in the npm manifest. */
export function verifyPackagedFt8rs(appRoot, nodeBin, env = process.env) {
  const script = "const {createRequire}=require('node:module');"
    + "const requireApp=createRequire(process.argv[1]);"
    + "const {DecoderPool}=requireApp('@boybook/ft8rs-node');"
    + "const pool=new DecoderPool({threads:1});pool.close();"
    + "console.log('Packaged FT8RS receiver verified');";
  return execFileSync(nodeBin, ['-e', script, path.resolve(appRoot, 'package.json')], {
    cwd: appRoot, env, encoding: 'utf8', timeout: 30000,
  });
}

/** esbuild must not follow the development-only codec imports into a product
 * bundle. Keep the named API so the explicit legacy branch fails clearly, but
 * never include the WSJT-X binary or its comparison implementation. */
export function productionCodecIsolation() {
  const namespace = 'tx5dr-disabled-comparison-codec';
  return {
    name: 'tx5dr-production-codec-isolation',
    setup(build) {
      build.onResolve({ filter: /^\.\/(WSJTXDecodeWorkerCore|WSJTXEncodeComparisonBackend)\.js$/ }, args => ({
        path: args.path, namespace,
      }));
      build.onLoad({ filter: /.*/, namespace }, args => {
        const disabled = "throw new Error('WSJT-X comparison backend is not included in production');";
        const contents = args.path.includes('DecodeWorkerCore')
          ? "export class WSJTXDecodeWorkerCore { constructor() { " + disabled + " } }"
          : "export function createLegacyEncodeBackend() { " + disabled + " }";
        return { contents, loader: 'js' };
      });
      build.onResolve({ filter: /^wsjtx-lib(?:\/|$)/ }, args => ({
        errors: [{ text: 'Unexpected production WSJT-X dependency: ' + args.path }],
      }));
    },
  };
}

export function verifyNoComparisonCodec(appRoot) {
  function scan(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === 'wsjtx-lib' || /^(WSJTXDecodeWorkerCore|WSJTXEncodeComparisonBackend)\.(js|node)$/.test(entry.name)) {
        throw new Error('Comparison-only codec leaked into production: ' + path.join(directory, entry.name));
      }
      if (entry.isDirectory()) scan(path.join(directory, entry.name));
    }
  }
  scan(appRoot);
}
