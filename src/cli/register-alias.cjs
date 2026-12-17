const Module = require("module");
const path = require("path");

const originalResolve = Module._resolveFilename;
const srcRoot = path.resolve(__dirname, "..", "..", ".cli-dist", "src");

Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const mapped = path.join(srcRoot, request.slice(2));
    return originalResolve.call(this, mapped, parent, isMain, options);
  }
  return originalResolve.call(this, request, parent, isMain, options);
};
