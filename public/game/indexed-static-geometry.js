import * as T from './three.module.js';

// Exact attribute-bit deduplication for bounded authored static meshes. Triangle
// order, UV seams, flat normals and colour boundaries are retained. No epsilon
// weld or simplification; run once while constructing this small package.
export function indexStaticGeometry(geometry){
 const attributes=Object.entries(geometry.attributes);
 if(attributes.some(([,a])=>a.isInterleavedBufferAttribute||!(a.array instanceof Float32Array)))throw Error('Expected plain static Float32 attributes');
 const bits=attributes.map(([,a])=>new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length));
 const values=attributes.map(()=>[]),seen=new Map(),indices=[];
 const order=geometry.index?.array||Array.from({length:geometry.attributes.position.count},(_,i)=>i);
 for(const original of order){
  const key=attributes.map(([,a],k)=>Array.from(bits[k].subarray(original*a.itemSize,(original+1)*a.itemSize)).join(',')).join(';');
  let index=seen.get(key);
  if(index===undefined){index=seen.size;seen.set(key,index);for(let k=0;k<attributes.length;k++){const a=attributes[k][1];for(let j=0;j<a.itemSize;j++)values[k].push(a.array[original*a.itemSize+j]);}}
  indices.push(index);
 }
 attributes.forEach(([name,a],k)=>geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(values[k]),a.itemSize,a.normalized)));
 geometry.setIndex(indices);return geometry;
}
