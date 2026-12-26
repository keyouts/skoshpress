'use strict';
const {deflateSync,crc32}=require('node:zlib');
// Grayscale encoding
function chunk(type,data){
  const bytes=Buffer.alloc(data.length+12);
  bytes.writeUInt32BE(data.length);bytes.write(type,4,'ascii');data.copy(bytes,8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4,-4)),bytes.length-4);
  return bytes;
}
function platePng(width,height,pixels){
  if(![width,height].every(v=>Number.isInteger(v)&&v>=1&&v<=4096)||width*height>8000000||
    !(pixels instanceof Uint8Array)||pixels.length!==width*height)throw Error('Invalid ink plate.');
  const header=Buffer.alloc(13),rows=Buffer.alloc((width+1)*height);
  header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;
  for(let y=0;y<height;y++)rows.set(pixels.subarray(y*width,(y+1)*width),y*(width+1)+1);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(rows,{level:3})),chunk('IEND',Buffer.alloc(0))]);
}
module.exports={platePng};
