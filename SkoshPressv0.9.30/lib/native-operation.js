'use strict';
// Operation Boundary
function exclusiveOperation(message){
  let busy=false;
  return handler=>async(...args)=>{
    if(busy)throw Error(message);
    busy=true;
    try{return await handler(...args);}finally{busy=false;}
  };
}
module.exports={exclusiveOperation};
