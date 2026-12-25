import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

// npm records the installed tree separately, without optional packages for other platforms.
export function dependenciesReady(directory) {
  const read = file => JSON.parse(readFileSync(path.join(directory, file), 'utf8'));
  try {
    const manifest = read('package.json');
    const locked = read('package-lock.json').packages;
    const installed = read('node_modules/.package-lock.json').packages;
    for (const field of ['dependencies', 'devDependencies']) {
      if (!isDeepStrictEqual(manifest[field], locked[''][field])) return false;
    }
    for (const [name, pkg] of Object.entries(locked)) {
      if (name && !pkg.optional && !installed[name]) return false;
    }
    return Object.entries(installed).every(([name, pkg]) =>
      locked[name]?.version === pkg.version && locked[name]?.integrity === pkg.integrity &&
      existsSync(path.join(directory, name, 'package.json')),
    );
  } catch {
    return false;
  }
}
