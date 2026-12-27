import {deflateSync} from 'node:zlib';
import {writeFile,mkdir} from 'node:fs/promises';
function crc32(data){let c=0xffffffff;for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function chunk(name,data){const type=Buffer.from(name),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([type,data])));return Buffer.concat([size,type,data,crc]);}
function png(size){
 const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;
 const raw=Buffer.alloc(size*(size*3+1));
 const bg=[23,29,36],mint=[123,227,179],dark=[32,59,50];
 const ellipse=(x,y,cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
 const rounded=(x,y,x0,y0,w,h,r)=>{const dx=Math.max(x0+r-x,0,x-(x0+w-r)),dy=Math.max(y0+r-y,0,y-(y0+h-r));return x>=x0&&x<=x0+w&&y>=y0&&y<=y0+h&&dx*dx+dy*dy<=r*r;};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x*192/size,v=y*192/size;let c=bg;
  if(rounded(u,v,36,51,120,91,24)&&!rounded(u,v,44,59,104,75,16))c=mint;
  if(ellipse(u,v,96,96,32,32))c=dark;
  if(ellipse(u,v,80,86,7,10)||ellipse(u,v,96,79,7,10)||ellipse(u,v,112,86,7,10)||ellipse(u,v,96,109,20,13)||ellipse(u,v,140,66,4,4))c=mint;
  const p=y*(size*3+1)+1+x*3;raw.set(c,p);
 }
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
await mkdir(new URL('../public/icons/',import.meta.url),{recursive:true});
for(const size of [180,192,512])await writeFile(new URL('../public/icons/icon-'+size+'.png',import.meta.url),png(size));

// Windows ICO wraps the original generated PNG; no new artwork or downloaded assets.
const icoPng=png(192),icoHeader=Buffer.alloc(22);icoHeader.writeUInt16LE(1,2);icoHeader.writeUInt16LE(1,4);icoHeader[6]=192;icoHeader[7]=192;icoHeader.writeUInt16LE(1,10);icoHeader.writeUInt16LE(32,12);icoHeader.writeUInt32LE(icoPng.length,14);icoHeader.writeUInt32LE(22,18);await writeFile(new URL('../public/icons/canela.ico',import.meta.url),Buffer.concat([icoHeader,icoPng]));
