'use strict';
// Style Storage
const model=require('./composition-styles');
const {readBoundedRegularFile,writeAtomically}=require('./file-guards');
const MAX_BYTES=250000;
function canonical(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>MAX_BYTES)throw Error('Style library exceeds the 250 KB limit.');
  let data;try{data=JSON.parse(raw);}catch{throw Error('Invalid style library file.');}
  if(data?.format!=='skosh-style-library-1'||!Array.isArray(data.styles))throw Error('Unrecognized style library.');
  model.validate({compositionStyles:data.styles});
  const clean=data.styles.map(({id,kind,name,values,basedOn,nextStyle})=>({id,kind,name,values,...(basedOn?{basedOn}:{}),...(nextStyle?{nextStyle}:{})}));
  const result=model.encodeLibrary(clean);if(Buffer.byteLength(result,'utf8')>MAX_BYTES)throw Error('Style library exceeds the 250 KB limit.');return result;
}
async function load(filename){return canonical(new TextDecoder('utf-8',{fatal:true}).decode(await readBoundedRegularFile(filename,MAX_BYTES)));}
async function save(filename,raw){await writeAtomically(filename,canonical(raw));}
function register({ipcMain,dialog,getWindow,assertSender}){
  const filters=[{name:'Skosh style libraries',extensions:['skoshstyles']}];
  ipcMain.handle('styles:open',async event=>{assertSender(event);const choice=await dialog.showOpenDialog(getWindow(),{title:'Open style library',properties:['openFile'],filters});if(choice.canceled||!choice.filePaths.length)return null;return load(choice.filePaths[0]);});
  ipcMain.handle('styles:save',async(event,raw)=>{assertSender(event);const data=canonical(raw);const choice=await dialog.showSaveDialog(getWindow(),{title:'Save style library',defaultPath:'Publication.skoshstyles',filters});if(choice.canceled||!choice.filePath)return null;await save(choice.filePath,data);return {saved:true};});
}
module.exports={canonical,load,save,register};
