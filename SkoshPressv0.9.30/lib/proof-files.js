'use strict';
const {writeAtomically}=require('./file-guards');
const {exclusiveOperation}=require('./native-operation');
const {platePng}=require('./plate-png');
// Proof exports
function register({ipcMain,dialog,getWindow,assertSender}){
  const exclusive=exclusiveOperation('A proof export is already running.');
  async function save(event,name,bytes){
    const choice=await dialog.showSaveDialog(getWindow(),{title:'Export '+name,defaultPath:name+'.png',filters:[{name:'PNG image',extensions:['png']}]});
    if(choice.canceled||!choice.filePath)return null;
    assertSender(event);
    if(!/\.png$/i.test(choice.filePath))throw Error('Choose a PNG filename.');
    await writeAtomically(choice.filePath,bytes);
    return {saved:true};
  }
  ipcMain.handle('proof:plate',exclusive(async(event,payload)=>{
    assertSender(event);
    const {width,height,pixels,index}=payload||{};
    if(!Number.isInteger(index)||index<1||index>4)throw Error('Invalid plate number.');
    return save(event,'Ink plate '+index,platePng(width,height,pixels));
  }));
  ipcMain.handle('proof:view',exclusive(async(event,rect)=>{
    assertSender(event);
    const {x,y,width,height}=rect||{},bounds=getWindow().getContentBounds();
    if(![x,y,width,height].every(Number.isInteger)||x<0||y<0||width<1||height<1||
      width*height>8000000||x+width>bounds.width||y+height>bounds.height)throw Error('Preview must be fully visible.');
    const shot=await event.sender.capturePage({x,y,width,height});
    if(shot.isEmpty())throw Error('No preview available.');
    assertSender(event);
    return save(event,'Publication preview',shot.toPNG());
  }));
}
module.exports={register};
