import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {load} from 'cheerio';
import JSON5 from 'json5';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import forms from '@tailwindcss/forms';
import containers from '@tailwindcss/container-queries';
const original=resolve('design/stitch-original'),out=resolve('public/stitch-generated');
await mkdir(out,{recursive:true});
const manifest=JSON.parse(await readFile(join(original,'manifest.json'),'utf8'));
const templates={},raw=[],extend={};
for(const entry of manifest.files){
 const bytes=await readFile(join(original,entry.path));
 if(bytes.length!==entry.size||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('Stitch source mismatch: '+entry.path);
 if(!entry.path.endsWith('/code.html'))continue;
 const $=load(bytes.toString('utf8'));
 const config=$('#tailwind-config').text().trim().match(/^tailwind\.config\s*=\s*([\s\S]*?)\s*;?$/);
 if(!config)throw Error('Missing Tailwind configuration: '+entry.path);
 const theme=JSON5.parse(config[1].replace(/;\s*$/,'')).theme.extend;
 for(const [key,value] of Object.entries(theme))extend[key]={...extend[key],...value};
 $('script,style,link,iframe,object,embed').remove();
 $('*').each((_i,node)=>{for(const key of Object.keys(node.attribs||{}))if(/^on/i.test(key)||['style','srcset','action','formaction'].includes(key))$(node).removeAttr(key);});
 $('img').attr('src','/icon.svg');$('a').attr('href','#');
 const body=$('body');
 templates[entry.path.split('/')[0]]={classes:body.attr('class')||'',html:body.html()};
 raw.push({raw:body.toString(),extension:'html'});
}
if(Object.keys(templates).length!==18)throw Error('Expected 18 original screens');
const config={darkMode:'class',important:':is(#stitch-view,#stitch-nav,.stitch-state-scope)',content:[...raw,'./public/stitch-ui.js'],theme:{extend},corePlugins:{preflight:false},plugins:[forms({strategy:'class'}),containers]};
const css=await postcss([tailwind(config)]).process('@tailwind components;\n@tailwind utilities;',{from:undefined});
const fonts=[];
for(const [pkg,family,weights] of [['inter','Inter',[400,500,600]],['plus-jakarta-sans','Plus Jakarta Sans',[500,600,700]]]){
 for(const weight of weights){
  const file=pkg+'-latin-'+weight+'-normal.woff2';
  await copyFile(join('node_modules','@fontsource',pkg,'files',file),join(out,file));
  fonts.push('@font-face{font-family:"'+family+'";font-weight:'+weight+';font-style:normal;font-display:swap;src:url("./'+file+'") format("woff2")}');
 }
}
const iconFile='material-symbols-outlined.woff2';
await copyFile(join('node_modules','material-symbols',iconFile),join(out,iconFile));
fonts.push('@font-face{font-family:"Material Symbols Outlined";font-style:normal;font-weight:100 700;font-display:block;src:url("./'+iconFile+'") format("woff2")}');
await writeFile(join(out,'stitch.css'),fonts.join('\n')+'\n'+css.css);
await writeFile(join(out,'templates.js'),'// Generated from hash-verified Stitch HTML; do not edit.\nexport const templates='+JSON.stringify(templates)+';\n');
console.log('Compiled '+Object.keys(templates).length+' original Stitch screens with local CSS and fonts.');
