// Generate PREPARE statements for application, maintenance and native acceptance queries.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const ts=createRequire(import.meta.url)('typescript');
let checked=0;
const unchecked=new Set();

function evaluate(node,scope){
 if(!node)return undefined;
 if(ts.isStringLiteralLike(node))return node.text;
 if(ts.isIdentifier(node))return scope.get(node.text);
 if(ts.isAsExpression(node)||ts.isParenthesizedExpression(node))return evaluate(node.expression,scope);
 if(ts.isArrayLiteralExpression(node))return node.elements.map(value=>evaluate(value,scope));
 if(ts.isCallExpression(node)&&node.expression.getText()==='Object.entries'&&ts.isObjectLiteralExpression(node.arguments[0])){
  return node.arguments[0].properties.map(p=>[p.name.text,evaluate(p.initializer,scope)]);
 }
 if(ts.isConditionalExpression(node)){
  const test=evaluate(node.condition,scope);
  return typeof test==='boolean'?evaluate(test?node.whenTrue:node.whenFalse,scope):undefined;
 }
 if(ts.isBinaryExpression(node)){
  const lhs=evaluate(node.left,scope),rhs=evaluate(node.right,scope);
  if(lhs===undefined||rhs===undefined)return undefined;
  if(node.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken)return lhs===rhs;
  if(node.operatorToken.kind===ts.SyntaxKind.PlusToken&&typeof lhs==='string'&&typeof rhs==='string')return lhs+rhs;
 }
}
function parseChoices(expr,scope){
 if(!expr||!ts.isCallExpression(expr)||!ts.isPropertyAccessExpression(expr.expression)||expr.expression.name.text!=='parse')return;
 const schema=expr.expression.expression;
 if(ts.isCallExpression(schema)&&schema.expression.getText()==='z.enum')return evaluate(schema.arguments[0],scope);
}
for(const dir of ['apps/api/src','scripts','tests/integration']){
 for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.ts'))){
  const file=path.join(dir,name),tree=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true),seen=new Set();
  function visit(node,scope){
   if(ts.isSourceFile(node)||ts.isBlock(node)){
    let branches=[new Map(scope)];
    for(const statement of node.statements){
     if(ts.isVariableStatement(statement)){
      for(const d of statement.declarationList.declarations){
       for(const env of branches)visit(d,env); // inspect nested queries before binding the result
       if(ts.isIdentifier(d.name))branches=branches.flatMap(env=>{
        const choices=parseChoices(d.initializer,env);
        const values=Array.isArray(choices)?choices:[evaluate(d.initializer,env)];
        return values.map(v=>new Map(env).set(d.name.text,v));
       });
      }
     }else for(const env of branches)visit(statement,env);
    }
    return;
   }
   if(ts.isForOfStatement(node)&&ts.isVariableDeclarationList(node.initializer)){
    const values=evaluate(node.expression,scope),binding=node.initializer.declarations[0].name;
    if(Array.isArray(values)){
     for(const value of values){
      const env=new Map(scope);
      if(ts.isIdentifier(binding))env.set(binding.text,value);
      else if(ts.isArrayBindingPattern(binding)&&Array.isArray(value))binding.elements.forEach((e,i)=>env.set(e.name.text,value[i]));
      visit(node.statement,env);
     }
     return;
    }
   }
   if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==='query'){
    const sql=evaluate(node.arguments[0],scope),line=tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1,where=file+':'+line;
    if(typeof sql!=='string')unchecked.add(where);
    else if(/^\s*(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(sql)&&!seen.has(where+' '+sql)){
     seen.add(where+' '+sql);
     console.log('-- '+where+'\nPREPARE statement_'+(++checked)+' AS '+sql+';');
    }
   }
   ts.forEachChild(node,child=>visit(child,scope));
  }
  visit(tree,new Map());
 }
}
if(!checked)throw Error('No SQL statements collected.');
console.error(checked+' PREPARE statements generated; '+unchecked.size+' dynamic call sites outside analysis: '+[...unchecked].join(', '));
