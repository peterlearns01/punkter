export class Calculator{
  constructor(){this.clear();}
  clear(){this.values=[];this.operators=[];this.current="";this.hasInput=false;this.finished=false;this.selectedIndex=null;this.editingIndex=null;this.editingBuffer="";this.justTransferred=false;}
  getValues(){const vals=[...this.values];if(this.hasInput || (!this.finished && this.current!=="")) vals.push(Number(this.current||0));return vals;}
  isPureAddition(){return this.operators.every(x=>x==="+");}
  getExpressionTokens(){
    const vals=this.getValues(),tokens=[];
    vals.forEach((v,i)=>{if(i>0)tokens.push({type:"op",value:this.operators[i-1]||"+"});tokens.push({type:"value",value:v,index:i,display:(this.editingIndex===i?this.editingBuffer:(this.hasInput&&i===vals.length-1?this.current:null))});});
    if(this.operators.length>=vals.length&&this.operators.length>0)tokens.push({type:"op",value:this.operators[this.operators.length-1]});
    return tokens;
  }
  calculate(){
    const vals=this.getValues();if(!vals.length)return 0;
    const ops=this.operators.slice(0,Math.max(0,vals.length-1)),v=vals.slice();
    for(let i=0;i<ops.length;){if(ops[i]==="*"||ops[i]==="/"){const result=ops[i]==="*"?v[i]*v[i+1]:v[i]/v[i+1];if(!Number.isFinite(result))return NaN;v.splice(i,2,result);ops.splice(i,1);}else i++;}
    let total=v[0];for(let i=0;i<ops.length;i++)total=ops[i]==="+"?total+v[i+1]:total-v[i+1];return total;
  }
  inputDigit(d){
    if(this.finished||this.justTransferred)this.clear();
    if(this.selectedIndex!==null){
      const i=this.selectedIndex;this.selectedIndex=null;
      if(i<this.values.length){this.values[i]=Number(d);this.editingIndex=i;this.editingBuffer=String(d);}
      else{this.current=String(d);this.hasInput=true;}
      this.finished=false;return;
    }
    if(this.editingIndex!==null){this.editingBuffer+=String(d);this.values[this.editingIndex]=Number(this.editingBuffer);return;}
    if(!this.hasInput){this.current=String(d);this.hasInput=true;}
    else this.current=(this.current==="0"?"":this.current)+String(d);
    this.finished=false;
  }
  inputDecimal(){
    if(this.finished||this.justTransferred)this.clear();
    if(this.selectedIndex!==null){
      const i=this.selectedIndex;this.selectedIndex=null;
      if(i<this.values.length){this.values[i]=0;this.editingIndex=i;this.editingBuffer="0.";}
      else{this.current="0.";this.hasInput=true;}
      return;
    }
    if(this.editingIndex!==null){if(!this.editingBuffer.includes("."))this.editingBuffer+=".";this.values[this.editingIndex]=Number(this.editingBuffer);return;}
    if(!this.hasInput){this.current="0.";this.hasInput=true;}
    else if(!this.current.includes("."))this.current+=".";
  }
  selectOperand(index){this.selectedIndex=index;this.editingIndex=null;this.finished=false;}
  chooseOperator(op){
    this.selectedIndex=null;this.editingIndex=null;
    if(this.finished||this.justTransferred){const result=this.calculate();this.values=[result];this.operators=[];this.current="";this.hasInput=false;this.finished=false;this.justTransferred=false;}
    else if(this.hasInput){this.values.push(Number(this.current||0));this.current="";this.hasInput=false;}
    else if(this.values.length===0){this.values.push(0);}
    if(this.operators.length>=this.values.length&&this.operators.length>0)this.operators[this.operators.length-1]=op;
    else if(this.values.length>0)this.operators.push(op);
  }
  backspace(){
    if(this.selectedIndex!==null){this.selectedIndex=null;return;}
    if(this.editingIndex!==null){this.editingBuffer=this.editingBuffer.slice(0,-1);this.values[this.editingIndex]=Number(this.editingBuffer||0);return;}
    if(this.finished||this.justTransferred){this.clear();return;}
    if(this.hasInput){this.current=this.current.slice(0,-1);if(!this.current){this.current="";this.hasInput=false;}}
    else if(this.operators.length&&this.operators.length===this.values.length)this.operators.pop();
    else if(this.values.length){this.values.pop();this.operators.pop();}
  }
  equals(){if(this.hasInput){this.values.push(Number(this.current||0));this.current="";this.hasInput=false;}if(this.operators.length>=this.values.length)this.operators.pop();this.finished=true;this.selectedIndex=null;this.editingIndex=null;this.editingBuffer="";this.justTransferred=false;}
  markTransferred(){if(this.hasInput){this.values.push(Number(this.current||0));this.current="";this.hasInput=false;}this.justTransferred=true;this.finished=true;this.selectedIndex=null;this.editingIndex=null;this.editingBuffer="";}
  canTransfer(list){
    if(!list||this.justTransferred||(!this.hasInput&&this.values.length===0))return false;
    const count=this.getValues().length,regular=list.tasks.length,total=regular+list.extras.length;
    return this.operators.every(op=>op==="+")&&(count===regular||count===total);
  }
  get result(){return this.calculate();}
  get operandCount(){return this.getValues().length;}
}
