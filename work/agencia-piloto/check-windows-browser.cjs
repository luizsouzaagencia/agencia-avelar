'use strict';
const path=require('node:path'),fs=require('node:fs');
const {chromium}=require('../../.runtime/node_modules/playwright');
const chrome=[process.env.ProgramFiles,process.env.LOCALAPPDATA,process.env['ProgramFiles(x86)']]
  .filter(Boolean).map(p=>path.join(p,'Google','Chrome','Application','chrome.exe')).find(p=>fs.existsSync(p))||chromium.executablePath();
module.exports={chromium,chrome};
