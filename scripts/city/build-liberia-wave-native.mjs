import {execFileSync} from 'node:child_process';
const args=process.argv.slice(2);if(args.length&&!(args.length===1&&args[0]==='--verify'))throw Error('Expected --verify or no arguments');
execFileSync('.cache/city-map-tools/bin/python',['scripts/city/inspect-liberia-wave-native.py',...args],{stdio:'inherit',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
