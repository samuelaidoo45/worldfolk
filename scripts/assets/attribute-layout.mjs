// Build-time only. Reorder complete attribute blocks; never quantize, drop or
// reorder mesh triangles. Existing runtime decoders use the updated offsets.
export function groupedAttributeBlocks(header,bin,{order=['normal','index','color','position'],sort='length-ascending'}={}) {
 if(!header?.meshes?.length||header.meshes.length>2048||!Buffer.isBuffer(bin)||bin.length>64*1024*1024||!['original','length-ascending'].includes(sort)||new Set(order).size!==4||!['index','position','color','normal'].every(n=>order.includes(n))) throw Error('Bounded attribute layout required');
 const widths={Uint16Array:2,Uint32Array:4,Float32Array:4},h=structuredClone(header),parts=[];let offset=0;
 if(header.meshes.some(m=>Object.keys(m.geometry.attributes).some(n=>!order.includes(n)))) return null;
 for(const name of order){const rows=h.meshes.map((m,i)=>({target:name==='index'?m.geometry.index:m.geometry.attributes[name],source:name==='index'?header.meshes[i].geometry.index:header.meshes[i].geometry.attributes[name]}));
  if(sort==='length-ascending')rows.sort((a,b)=>(a.source?.length??0)-(b.source?.length??0));
  for(const {target,source}of rows){if(!source)continue;const width=widths[source.type];if(!width||!Number.isSafeInteger(source.offset)||source.offset<0||!Number.isSafeInteger(source.length)||source.length<0||source.offset+source.length*width>bin.length)throw Error('Invalid attribute block');parts.push(bin.subarray(source.offset,source.offset+source.length*width));target.offset=offset;offset+=source.length*width;const padding=(4-offset%4)%4;if(padding){parts.push(Buffer.alloc(padding));offset+=padding;}}
 }
 if(offset!==bin.length)return null;
 return {header:h,bin:Buffer.concat(parts)};
}
