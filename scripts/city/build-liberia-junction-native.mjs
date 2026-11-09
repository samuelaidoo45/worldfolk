import{execFileSync}from'node:child_process';
execFileSync('.cache/city-map-tools/bin/python',['scripts/city/inspect-liberia-junction-native.py'],{stdio:'inherit',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
