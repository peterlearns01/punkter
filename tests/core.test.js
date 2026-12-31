import assert from "node:assert/strict";
import {Calculator} from "../js/calculator.js";
import {gradeForPercent,percentFor,normalizeGradeTable,TENDENCY_GRADES} from "../js/grading.js";
import {reconcilePointsByTaskId,removedScoredValues,studentNavigationAction} from "../js/list-data.js";
import {encryptBackup,decryptBackup} from "../js/backup.js";

const c=new Calculator();
c.inputDigit("2");c.chooseOperator("+");c.inputDigit("3");c.chooseOperator("*");c.inputDigit("4");
assert.equal(c.result,14,"Punkt-vor-Strich");
assert.equal(c.isPureAddition(),false,"Nummerierung muss nach anderem Operator aus bleiben");
c.clear();c.inputDigit("8");c.chooseOperator("+");c.inputDigit("7");
assert.equal(c.result,15);
assert.equal(c.isPureAddition(),true);
c.selectOperand(0);c.inputDigit("6");c.inputDigit("2");
assert.equal(c.getValues()[0],62,"Summand muss antippbar und mehrstellig überschreibbar sein");
c.selectOperand(0);c.inputDecimal();c.inputDigit("5");
assert.equal(c.getValues()[0],0.5,"Dezimalwert eines gespeicherten Summanden bearbeiten");
const list={tasks:[{max:10},{max:10},{max:10}],extras:[{max:5}]};
assert.equal(c.canTransfer(list),false,"Anzahl 2 ist unzulässig");
c.clear();["1","2","3"].forEach((x,i)=>{if(i){c.chooseOperator("+");}c.inputDigit(x);});
assert.equal(c.canTransfer(list),true,"Genau reguläre Aufgaben müssen übertragbar sein");
c.markTransferred();
assert.equal(c.canTransfer(list),false,"Doppelübernahme verhindern");
c.inputDigit("9");
assert.equal(c.getValues().length,1,"Neue Ziffer startet neue Rechnung");
const all={tasks:[{max:10},{max:10}],extras:[{max:5}]};
c.clear();c.inputDigit("1");c.chooseOperator("+");c.inputDigit("2");c.chooseOperator("+");c.inputDigit("3");
assert.equal(c.canTransfer(all),true,"Alle Aufgaben inklusive Zusatzaufgabe zulässig");
c.chooseOperator("-");
assert.equal(c.canTransfer(all),false,"Gemischte Rechenarten nicht als Aufgabenpunkte übertragen");
assert.ok(Math.abs(percentFor(22,20)-110)<1e-9);
const gt=normalizeGradeTable({name:"x",scale:"whole",rows:[{percent:"90",grade:"1"},{percent:"0",grade:"6"},{percent:"70",grade:"3"}]});
assert.equal(gt.rows[0].percent,"90");
assert.equal(gradeForPercent(75,gt),"3");
assert.equal(gradeForPercent(95,gt),"1");

// Nummerierung muss nach dem Entfernen eines Operators wieder erscheinen.
const numbering=new Calculator();
numbering.inputDigit("5");numbering.chooseOperator("+");numbering.inputDigit("3");numbering.chooseOperator("-");
assert.equal(numbering.isPureAddition(),false);
numbering.backspace();
assert.equal(numbering.isPureAddition(),true,"Nach Löschen des Minusoperators ist die reine Summe wieder nummeriert");

// Ein Dezimaltrennzeichen bleibt als sichtbare Eingabe erhalten, bevor eine Ziffer folgt.
const decimal=new Calculator();decimal.inputDigit("2");decimal.inputDecimal();
assert.equal(decimal.getExpressionTokens().find(t=>t.type==="value").display,"2.");
assert.equal(decimal.getValues()[0],2);

assert.equal(TENDENCY_GRADES.length,17,"Alle Tendenznoten einschließlich 1+ und 6+ sind verfügbar");
const tendencyTemplate=[
  [100,"1+"],[96,"1"],[92,"1−"],[87,"2+"],[82,"2"],[77,"2−"],
  [72,"3+"],[67,"3"],[62,"3−"],[57,"4+"],[52,"4"],[47,"4−"],
  [38,"5+"],[29,"5"],[20,"5−"],[10,"6+"],[0,"6"]
];
assert.deepEqual(TENDENCY_GRADES,[...tendencyTemplate.map(x=>x[1])]);

// Aufgabenpunkte bleiben bei neuen Aufgaben und verschobenen Zusatzaufgaben erhalten.
const oldTasks=[{id:"a"},{id:"b"},{id:"x"}];
const newTasks=[{id:"a"},{id:"b"},{id:"c"},{id:"x"}];
const oldEntries=[{id:"student",name:"Anna",points:[4,7,2]}];
assert.deepEqual(reconcilePointsByTaskId(oldEntries,oldTasks,newTasks)[0].points,[4,7,null,2]);
assert.equal(removedScoredValues(oldEntries,oldTasks,newTasks).length,0);

// Ohne Namensliste: Entfernen einer Aufgabe warnt mit eindeutigen entryIds und loescht nur diese Spalte.
const noRosterTasks=[{id:"t1"},{id:"t2"},{id:"t3"},{id:"t4"}];
const noRosterAfter=[{id:"t1"},{id:"t3"},{id:"t4"}];
const noRosterEntries=[{id:"e1",name:"",points:[5,6,7,8]},{id:"e2",name:"",points:[1,2,3,4]}];
const lost=removedScoredValues(noRosterEntries,noRosterTasks,noRosterAfter);
assert.equal(lost.length,2,"Zwei gespeicherte Punktewerte in der geloeschten Spalte");
assert.equal(new Set(lost.map(x=>x.entryId)).size,2,"Beide unbenannten Eintraege muessen getrennt gezaehlt werden");
assert.deepEqual(reconcilePointsByTaskId(noRosterEntries,noRosterTasks,noRosterAfter),[
  {id:"e1",name:"",points:[5,7,8]},
  {id:"e2",name:"",points:[1,3,4]}
],"Nur die entfernte Spalte darf verschwinden, alle Eintraege bleiben erhalten");

assert.equal(studentNavigationAction({targetHasPoints:false,hasFreshInput:true,canTransfer:true}),"carry");
assert.equal(studentNavigationAction({targetHasPoints:false,hasFreshInput:false,canTransfer:true}),"clear");
assert.equal(studentNavigationAction({targetHasPoints:true,hasFreshInput:true,canTransfer:true}),"load");

// Exportierte Backups sind verschlüsselt; falsches Passwort darf nicht entschlüsseln.
const sample={format:"punkter-backup",version:3,lists:[],grades:[],rosters:[]};
const encrypted=await encryptBackup(sample,"mein-sicheres-passwort");
assert.equal(encrypted.format,"punkter-encrypted-backup");
assert.deepEqual(await decryptBackup(encrypted,"mein-sicheres-passwort"),sample);
await assert.rejects(()=>decryptBackup(encrypted,"falsches-passwort"),/Passwort falsch/);

console.log("Punkter Core-Tests: alle bestanden.");
