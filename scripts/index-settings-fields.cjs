// Collect field labels from the Settings forms without opening panels or requesting tenant data.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const components = path.resolve(__dirname, '../src/components');
const files = new Map(), visited = new Set(), fields = {}, routes = {};
function source(file) {
  if (!files.has(file)) files.set(file, ts.createSourceFile(file, fs.readFileSync(file,'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return files.get(file);
}
function scanComponent(file, name, route) {
  const key = [file,name,route].join('|');
  if (visited.has(key)) return;
  visited.add(key);
  const ast = source(file);
  const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  if (declaration?.body) walk(declaration.body, file, route);
}
function childComponent(file, name, route) {
  if (!/^[A-Z]/.test(name)) return;
  const ast = source(file);
  for (const statement of ast.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const found = statement.importClause?.namedBindings?.elements?.find(el => el.name.text === name);
    if (!found || !statement.moduleSpecifier.text.startsWith('.')) continue;
    const imported = path.resolve(path.dirname(file),statement.moduleSpecifier.text+'.tsx');
    if (fs.existsSync(imported)) scanComponent(imported,found.propertyName?.text || name,route);
    return;
  }
  scanComponent(file,name,route);
}
function walk(node,file,route) {
  if (ts.isObjectLiteralExpression(node)) {
    const prop = name => node.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText() === name)?.initializer;
    const id = prop('id'), content = prop('content');
    if (id && ts.isStringLiteral(id) && content && prop('label')) {
      const branch=[...route,id.text];
      if(ts.isStringLiteral(prop('label')))routes[branch.join('/')]=prop('label').text;
      walk(content,file,branch);
      return;
    }
  }
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
    const opening = node.openingElement || node, tag = opening.tagName.getText();
    const attr = name => opening.attributes.properties.find(p => p.name?.getText() === name)?.initializer;
    let label = attr('aria-label');
    let text = ['input','select','textarea'].includes(tag) && label && ts.isStringLiteral(label) ? label.text : '';
    if (tag === 'CampaignWording' || tag === 'ColorSwatch') {
      label = attr('label');
      if (label && ts.isStringLiteral(label)) text = label.text;
      else if (tag === 'ColorSwatch' && label && ts.isJsxExpression(label)) {
        const words=[];
        function collect(n){if(ts.isStringLiteral(n))words.push(n.text.trim());else ts.forEachChild(n,collect)}
        if(label.expression)collect(label.expression);
        text=words.filter(Boolean).join(' ');
      }
    }
    if (['label','h3','h4','legend'].includes(tag) && node.children) text = node.children.filter(ts.isJsxText).map(n=>n.text.trim()).filter(Boolean).join(' ');
    if (text.length >= 2 && text.length <= 100 && route.length) (fields[route.join('/')] ||= new Set()).add(text);
    childComponent(file,tag,route);
  }
  ts.forEachChild(node,child=>walk(child,file,route));
}
const entry = path.join(components,'settings.tsx');
walk(source(entry),entry,[]);
const catalog = Object.fromEntries(Object.entries(fields).sort().map(([key,values])=>[key,[...values].sort()]));
// Older hosted checkouts may have local edits in the two legacy index files.
// Keep those paths untouched so Git can update an existing deployment in place.
const destination=path.resolve(components,'../lib/settings-search-labels.json');
const output=JSON.stringify({fields:catalog,sections:Object.fromEntries(Object.entries(routes).sort())},null,2)+'\n';
if(process.argv.includes('--check')){
  if(fs.readFileSync(destination,'utf8').replace(/\r\n/g,'\n')!==output)throw Error('Refresh Settings search labels with node scripts/index-settings-fields.cjs');
}else fs.writeFileSync(destination,output);
