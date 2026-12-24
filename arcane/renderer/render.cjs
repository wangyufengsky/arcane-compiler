'use strict';
const path = require('node:path');
const directory = process.argv[2];
if (!directory || !path.isAbsolute(directory)) {
  console.error('用法：node arcane/renderer/render.cjs <绝对路径比赛目录>');
  process.exitCode = 1;
} else {
  require('./studio.cjs').render(directory).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
