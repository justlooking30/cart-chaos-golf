// Where a test gets three.js r128 / GLTFLoader when it has to serve them itself (an old checkout that still loads them from a CDN).
// The repo's own copy, vendor/three, always wins; $CCG_THREE (an unpacked three@0.128.0 package) is only a fallback, and nothing under /opt is assumed.
const fs = require('fs'), path = require('path');
exports.threePath = (root, what) => {
  const vendor = path.join(root, 'vendor/three', what === 'gltf' ? 'GLTFLoader.js' : 'three.min.js');
  if (fs.existsSync(vendor)) return vendor;
  const pkg = process.env.CCG_THREE || process.env.THREE128;
  if (pkg) return path.join(pkg, what === 'gltf' ? 'examples/js/loaders/GLTFLoader.js' : 'build/three.min.js');
  throw new Error('no vendor/three in ' + root + ' and CCG_THREE is not set');
};
