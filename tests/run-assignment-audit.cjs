'use strict';
const {spawnSync}=require('node:child_process');
const {join}=require('node:path');
const test=spawnSync(process.execPath,[join(__dirname,'automation-audit.cjs')],{timeout:25000,stdio:'inherit'});
if(test.error)throw test.error;
process.exitCode=test.status??1;
