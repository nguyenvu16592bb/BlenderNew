// 31-drivers.js — RIGA 2.1 (nhom C)
// Lam gi: DRIVER THUAN + CUSTOM ATTRIBUTE + CONTROL SHAPE (du lieu):
//   - Driver editor du lieu: create/delete driver, variables (transform /
//     location / rotation / distance / single-property), bieu thuc AN TOAN
//     (parser nho cho + - * / % ( ) va min/max/clamp/sin/cos/abs/sqrt/
//     floor/ceil/pow — KHONG eval, tu choi token la), evaluation, dependencies,
//     debugging, validation.
//   - Driver chuyen dung: property->bone, bone->bone, rotation->scale,
//     distance->property, location->property, IK/FK, visibility, finger curl,
//     foot roll, facial, automatic pose, corrective shape, transform mapping,
//     expression-based rig logic, rig logic graph.
//   - Custom attributes: integer/float/boolean/enum/slider/dropdown/toggle/
//     visibility + IK/FK, stretch, twist, footRoll, fingerCurl, fingerSpread,
//     handPose, facialExpression, eyeLook, mouthOpen, jawControl, spineBend,
//     spineTwist, bodyLean, rootMotion, characterScale, animationSpeed,
//     motionIntensity + rig configuration presets.
//   - Control shapes DU LIEU (1126-1160): circle/square/sphere/arrow/cross/
//     hand/foot/IK-target/pole-target + root/global/local/master/secondary
//     controller + color/scale/visibility/lock/selection/grouping/parenting/
//     mirroring/duplication/reset/snap/offset/spaceSwitching/transformLimits/
//     animation/keyframe/presets/library/naming/validation.
// Gioi han that:
//   - KHONG DOM, KHONG three, KHONG import, KHONG eval/Function. Driver chi
//     tinh tren pose map + bien so cho san (context.vars); khong doc scene,
//     khong co audio, khong co mesh/shape key that — corrective shape chi la
//     du lieu {shape, weight}.
//   - Bieu thuc chi dung bien [a-zA-Z_][a-zA-Z0-9_]*, so, toan tu + - * / %
//     va ham trong danh sach cho phep; bat ky token nao khac (dau ; , . ,
//     chuoi, goi ham la, truy cap thuoc tinh) deu bi tu choi.
//   - Control shape la DU LIEU mo ta hinh (khong ve gizmo); viec ve thuoc UI.
//   - Don vi met, do. Khong mutate input (driver evaluation tra gia tri moi).

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }

// ================= BIEU THUC AN TOAN (parser nho) =================
const ALLOWED_FUNCTIONS = {
  min: (...a) => Math.min(...a),
  max: (...a) => Math.max(...a),
  clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  abs: (x) => Math.abs(x),
  sqrt: (x) => Math.sqrt(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  pow: (x, y) => Math.pow(x, y),
};
export function listDriverFunctions() { return Object.keys(ALLOWED_FUNCTIONS); }

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ' || ch === '\t' || ch === '\n') { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[0-9.eE+-]/.test(expr[j])) {
        // Dau + - chi la phan cua so mu khi dung sau e/E.
        if ((expr[j] === '+' || expr[j] === '-') && !/[eE]/.test(expr.slice(i, j))) break;
        j++;
      }
      const raw = expr.slice(i, j);
      const num = Number(raw);
      if (!isFiniteNum(num)) throw new Error(`driverExpression: so khong hop le '${raw}'`);
      tokens.push({ kind: 'num', value: num });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[a-zA-Z0-9_]/.test(expr[j])) j++;
      tokens.push({ kind: 'ident', value: expr.slice(i, j) });
      i = j;
      continue;
    }
    if ('+-*/%(),'.includes(ch)) { tokens.push({ kind: 'op', value: ch }); i++; continue; }
    throw new Error(`driverExpression: token la '${ch}' tai vi tri ${i} — bi tu choi`);
  }
  return tokens;
}
// Recursive descent: expr := term (('+'|'-') term)*
// term := factor (('*'|'/'|'%') factor)* ; factor := num | ident | ident(args) | '(' expr ')' | '-' factor
function parseExpression(expr) {
  if (typeof expr !== 'string' || expr.trim() === '') throw new Error('driverExpression: bieu thuc phai la chuoi khong rong');
  const tokens = tokenize(expr);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  function parseExpr() {
    let node = parseTerm();
    while (peek() && peek().kind === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = next().value;
      node = { kind: 'bin', op, left: node, right: parseTerm() };
    }
    return node;
  }
  function parseTerm() {
    let node = parseFactor();
    while (peek() && peek().kind === 'op' && ['*', '/', '%'].includes(peek().value)) {
      const op = next().value;
      node = { kind: 'bin', op, left: node, right: parseFactor() };
    }
    return node;
  }
  function parseFactor() {
    const t = next();
    if (!t) throw new Error('driverExpression: bieu thuc ket thuc dot ngot');
    if (t.kind === 'num') return { kind: 'num', value: t.value };
    if (t.kind === 'op' && t.value === '-') return { kind: 'neg', value: parseFactor() };
    if (t.kind === 'op' && t.value === '(') {
      const node = parseExpr();
      const close = next();
      if (!close || close.kind !== 'op' || close.value !== ')') throw new Error('driverExpression: thieu dau dong ngoac )');
      return node;
    }
    if (t.kind === 'ident') {
      const name = t.value;
      if (peek() && peek().kind === 'op' && peek().value === '(') {
        if (!ALLOWED_FUNCTIONS[name]) throw new Error(`driverExpression: ham '${name}' khong duoc phep (chi ${Object.keys(ALLOWED_FUNCTIONS).join(', ')})`);
        next(); // '('
        const args = [];
        if (!(peek() && peek().kind === 'op' && peek().value === ')')) {
          args.push(parseExpr());
          while (peek() && peek().kind === 'op' && peek().value === ',') { next(); args.push(parseExpr()); }
        }
        const close = next();
        if (!close || close.kind !== 'op' || close.value !== ')') throw new Error(`driverExpression: ham '${name}' thieu dau )`);
        return { kind: 'call', name, args };
      }
      return { kind: 'var', name };
    }
    throw new Error(`driverExpression: token khong hop le '${t.value}'`);
  }
  const ast = parseExpr();
  if (pos !== tokens.length) throw new Error(`driverExpression: thua token '${tokens[pos].value}'`);
  return ast;
}
function evalAst(node, vars) {
  switch (node.kind) {
    case 'num': return node.value;
    case 'var': {
      if (!Object.prototype.hasOwnProperty.call(vars, node.name)) throw new Error(`driverEvaluation: bien '${node.name}' chua co gia tri`);
      const v = vars[node.name];
      if (!isFiniteNum(v)) throw new Error(`driverEvaluation: bien '${node.name}' khong phai so`);
      return v;
    }
    case 'neg': return -evalAst(node.value, vars);
    case 'bin': {
      const a = evalAst(node.left, vars);
      const b = evalAst(node.right, vars);
      if (node.op === '+') return a + b;
      if (node.op === '-') return a - b;
      if (node.op === '*') return a * b;
      if (node.op === '/') { if (b === 0) throw new Error('driverEvaluation: chia cho 0'); return a / b; }
      if (node.op === '%') return a % b;
      throw new Error(`driverEvaluation: toan tu la '${node.op}'`);
    }
    case 'call': {
      const fn = ALLOWED_FUNCTIONS[node.name];
      const args = node.args.map((a) => evalAst(a, vars));
      const r = fn(...args);
      if (!isFiniteNum(r)) throw new Error(`driverEvaluation: ham '${node.name}' tra gia tri khong huu han`);
      return r;
    }
    default: throw new Error(`driverEvaluation: node la '${node.kind}'`);
  }
}
export function evaluateExpression(expr, vars = {}) {
  return evalAst(parseExpression(expr), vars);
}
export function validateExpression(expr) {
  try {
    const ast = parseExpression(expr);
    const vars = new Set();
    const walk = (n) => {
      if (n.kind === 'var') vars.add(n.name);
      if (n.left) walk(n.left);
      if (n.right) walk(n.right);
      if (n.value && typeof n.value === 'object') walk(n.value);
      if (n.args) n.args.forEach(walk);
    };
    walk(ast);
    return { ok: true, errors: [], variables: [...vars] };
  } catch (e) {
    return { ok: false, errors: [e.message], variables: [] };
  }
}

// ================= DRIVER =================
export const DRIVER_VARIABLE_TYPES = ['transform', 'location', 'rotation', 'distance', 'single-property'];
export function createDriverVariable(name, type, source) {
  if (typeof name !== 'string' || !name) throw new Error('createDriverVariable: name phai la chuoi khong rong');
  if (!DRIVER_VARIABLE_TYPES.includes(type)) throw new Error(`createDriverVariable: type khong ho tro '${type}'`);
  if (!source || typeof source !== 'object') throw new Error('createDriverVariable: can source {bone?, axis?, property?, ...}');
  return { name, type, source: deepCopy(source) };
}
export function createDriver(opts = {}) {
  if (!opts.target || typeof opts.target !== 'object') throw new Error('createDriver: can opts.target {bone, property, axis?}');
  if (!opts.expression || typeof opts.expression !== 'string') throw new Error('createDriver: can opts.expression (chuoi)');
  const check = validateExpression(opts.expression);
  if (!check.ok) throw new Error(`createDriver: bieu thuc khong hop le: ${check.errors.join('; ')}`);
  const variables = Array.isArray(opts.variables) ? opts.variables.map((v) => createDriverVariable(v.name, v.type, v.source)) : [];
  const declared = new Set(variables.map((v) => v.name));
  for (const v of check.variables) {
    if (!declared.has(v)) throw new Error(`createDriver: bien '${v}' dung trong bieu thuc nhung chua khai bao trong variables`);
  }
  return {
    id: opts.id || `driver_${opts.target.bone || 'rig'}_${Date.now().toString(36)}`,
    name: opts.name || opts.id || 'driver',
    target: deepCopy(opts.target),
    expression: opts.expression,
    variables,
    enabled: opts.enabled !== false,
    muted: !!opts.muted,
    description: opts.description || '',
  };
}
export function deleteDriver(drivers, id) {
  if (!Array.isArray(drivers)) throw new Error('deleteDriver: drivers phai la mang');
  const out = drivers.filter((d) => d.id !== id);
  if (out.length === drivers.length) throw new Error(`deleteDriver: khong co driver '${id}'`);
  return out;
}
export function driverVariables(driver) {
  if (!driver || !Array.isArray(driver.variables)) throw new Error('driverVariables: driver khong hop le');
  return deepCopy(driver.variables);
}
// Tinh gia tri 1 bien tu pose hien tai.
export function resolveDriverVariable(variable, pose, context = {}) {
  const s = variable.source || {};
  const boneEntry = (name) => {
    if (!pose || !pose[name]) throw new Error(`resolveDriverVariable: pose khong co xuong '${name}'`);
    return pose[name];
  };
  switch (variable.type) {
    case 'location': {
      const e = boneEntry(s.bone);
      const idx = { x: 0, y: 1, z: 2 }[s.axis || 'y'];
      return (e.pos || [0, 0, 0])[idx];
    }
    case 'rotation': {
      const e = boneEntry(s.bone);
      const idx = { x: 0, y: 1, z: 2 }[s.axis || 'x'];
      return (e.rotDeg || [0, 0, 0])[idx];
    }
    case 'transform': {
      const e = boneEntry(s.bone);
      if (s.component === 'rotation') return (e.rotDeg || [0, 0, 0])[{ x: 0, y: 1, z: 2 }[s.axis || 'x']];
      if (s.component === 'scale') return (e.scale || [1, 1, 1])[{ x: 0, y: 1, z: 2 }[s.axis || 'x']];
      return (e.pos || [0, 0, 0])[{ x: 0, y: 1, z: 2 }[s.axis || 'y']];
    }
    case 'distance': {
      const a = s.boneA ? boneEntry(s.boneA).pos : s.pointA;
      const b = s.boneB ? boneEntry(s.boneB).pos : s.pointB;
      if (!isVec3(a) || !isVec3(b)) throw new Error('distance variable: can boneA/boneB hoac pointA/pointB la [x,y,z]');
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }
    case 'single-property': {
      if (context.properties && Object.prototype.hasOwnProperty.call(context.properties, s.property)) {
        const v = context.properties[s.property];
        if (!isFiniteNum(v)) throw new Error(`single-property: thuoc tinh '${s.property}' khong phai so`);
        return v;
      }
      if (isFiniteNum(s.value)) return s.value;
      throw new Error(`single-property: khong tim thay thuoc tinh '${s.property}' trong context.properties`);
    }
    default: throw new Error(`resolveDriverVariable: type la '${variable.type}'`);
  }
}
export function evaluateDriver(driver, pose, context = {}) {
  if (!driver || typeof driver !== 'object') throw new Error('evaluateDriver: driver khong hop le');
  if (driver.muted || driver.enabled === false) return { value: null, skipped: true, reason: 'driver bi mute/disable' };
  const vars = {};
  for (const v of driver.variables || []) vars[v.name] = resolveDriverVariable(v, pose, context);
  const value = evaluateExpression(driver.expression, vars);
  return { value, skipped: false, variables: vars };
}
export function applyDriver(driver, pose, context = {}) {
  const out = deepCopy(pose);
  const { value, skipped } = evaluateDriver(driver, pose, context);
  if (skipped || value === null) return out;
  const t = driver.target;
  if (!out[t.bone]) throw new Error(`applyDriver: pose khong co xuong dich '${t.bone}'`);
  const idx = { x: 0, y: 1, z: 2 }[t.axis || 'x'];
  if (t.property === 'rotation' || t.property === 'rotDeg') {
    const cur = isVec3(out[t.bone].rotDeg) ? [...out[t.bone].rotDeg] : [0, 0, 0];
    cur[idx] = value;
    out[t.bone].rotDeg = cur;
  } else if (t.property === 'location' || t.property === 'pos') {
    const cur = isVec3(out[t.bone].pos) ? [...out[t.bone].pos] : [0, 0, 0];
    cur[idx] = value;
    out[t.bone].pos = cur;
  } else if (t.property === 'scale') {
    const cur = Array.isArray(out[t.bone].scale) ? [...out[t.bone].scale] : [1, 1, 1];
    cur[idx] = value;
    out[t.bone].scale = cur;
  } else if (t.property === 'visibility' || t.property === 'visible') {
    out[t.bone].visible = value > 0.5;
  } else {
    out[t.bone].custom = out[t.bone].custom || {};
    out[t.bone].custom[t.property] = value;
  }
  return out;
}
export function driverDependencies(driver) {
  if (!driver) throw new Error('driverDependencies: driver khong hop le');
  const bones = new Set();
  const properties = new Set();
  for (const v of driver.variables || []) {
    if (v.source?.bone) bones.add(v.source.bone);
    if (v.source?.boneA) bones.add(v.source.boneA);
    if (v.source?.boneB) bones.add(v.source.boneB);
    if (v.source?.property) properties.add(v.source.property);
  }
  return { bones: [...bones], properties: [...properties], target: driver.target };
}
export function validateDriver(driver, pose = null) {
  const errors = [];
  if (!driver || typeof driver !== 'object') return { ok: false, errors: ['driver phai la object'] };
  if (!driver.target?.bone) errors.push('thieu target.bone');
  if (!driver.expression) errors.push('thieu expression');
  else {
    const check = validateExpression(driver.expression);
    if (!check.ok) errors.push(...check.errors);
  }
  const declared = new Set((driver.variables || []).map((v) => v.name));
  const check = driver.expression ? validateExpression(driver.expression) : { variables: [] };
  for (const v of check.variables) if (!declared.has(v)) errors.push(`bien '${v}' chua khai bao`);
  if (pose && driver.target?.bone && !pose[driver.target.bone]) errors.push(`target bone '${driver.target.bone}' khong co trong pose`);
  return { ok: errors.length === 0, errors };
}
export function debugDriver(driver, pose, context = {}) {
  const deps = driverDependencies(driver);
  let result;
  try { result = evaluateDriver(driver, pose, context); } catch (e) { result = { value: null, error: e.message }; }
  return { id: driver.id, name: driver.name, expression: driver.expression, dependencies: deps, result, validation: validateDriver(driver, pose) };
}
export function rigLogicGraph(drivers) {
  if (!Array.isArray(drivers)) throw new Error('rigLogicGraph: drivers phai la mang');
  const nodes = drivers.map((d) => d.target?.bone || d.id);
  const edges = [];
  for (const d of drivers) {
    const deps = driverDependencies(d);
    for (const b of deps.bones) edges.push({ from: b, to: d.target?.bone, via: d.id });
  }
  return { nodes: [...new Set(nodes)], edges };
}

// ---- Driver chuyen dung (builder) ----
function baseDriver(id, target, expression, variables) {
  return createDriver({ id, target, expression, variables });
}
export function propertyToBoneDriver(property, bone, propertyName = 'rotation', axis = 'x', scale = 1) {
  return baseDriver(`prop2bone_${bone}`, { bone, property: propertyName, axis },
    `${property} * ${scale}`, [createDriverVariable(property, 'single-property', { property })]);
}
export function boneToBoneDriver(sourceBone, targetBone, sourceAxis = 'x', targetProperty = 'rotation', targetAxis = 'x', scale = 1) {
  return baseDriver(`bone2bone_${sourceBone}_${targetBone}`, { bone: targetBone, property: targetProperty, axis: targetAxis },
    `src * ${scale}`, [createDriverVariable('src', 'rotation', { bone: sourceBone, axis: sourceAxis })]);
}
export function rotationToScaleDriver(bone, axis = 'x', minDeg = 0, maxDeg = 90, minScale = 1, maxScale = 1.2) {
  // Xoay 0..90 do -> scale 1..1.2 (tuyen tinh, clamp).
  return baseDriver(`rot2scale_${bone}`, { bone, property: 'scale', axis },
    `clamp(${minScale} + (rot - ${minDeg}) / ${maxDeg - minDeg} * ${maxScale - minScale}, ${minScale}, ${maxScale})`,
    [createDriverVariable('rot', 'rotation', { bone, axis })]);
}
export function distanceToPropertyDriver(boneA, boneB, targetBone, propertyName = 'scale', axis = 'x', restDistance = 0.3, factor = 1) {
  return baseDriver(`dist2prop_${boneA}_${boneB}`, { bone: targetBone, property: propertyName, axis },
    `1 + (d - ${restDistance}) * ${factor}`,
    [createDriverVariable('d', 'distance', { boneA, boneB })]);
}
export function locationToPropertyDriver(sourceBone, targetBone, sourceAxis = 'y', propertyName = 'rotation', targetAxis = 'x', factor = 1) {
  return baseDriver(`loc2prop_${sourceBone}_${targetBone}`, { bone: targetBone, property: propertyName, axis: targetAxis },
    `loc * ${factor}`, [createDriverVariable('loc', 'location', { bone: sourceBone, axis: sourceAxis })]);
}
export function ikfkDriver(chainRoot, ikfkAttribute = 0.5) {
  // Blend IK/FK theo thuoc tinh: gia tri 0 = FK, 1 = IK. Driver tra t (0..1);
  // viec blend pose thuc hien bang blendIkFk (module 10) o ngoai.
  return baseDriver(`ikfk_${chainRoot}`, { bone: chainRoot, property: 'ikfkBlend', axis: 'x' },
    `clamp(ikfk, 0, 1)`, [createDriverVariable('ikfk', 'single-property', { property: 'ikfk', value: ikfkAttribute })]);
}
export function visibilityDriver(bone, property, threshold = 0.5) {
  return baseDriver(`vis_${bone}`, { bone, property: 'visibility', axis: 'x' },
    `v > ${threshold} ? 1 : 0`, [createDriverVariable('v', 'single-property', { property })]);
}
export function fingerCurlDriver(side, curl = 0) {
  return baseDriver(`fingerCurl_${side}`, { bone: `hand_${side}`, property: 'fingerCurl', axis: 'x' },
    `clamp(curl, 0, 100)`, [createDriverVariable('curl', 'single-property', { property: 'fingerCurl', value: curl })]);
}
export function footRollDriver(side, roll = 0) {
  return baseDriver(`footRoll_${side}`, { bone: `foot_${side}`, property: 'footRoll', axis: 'x' },
    `clamp(roll, 0, 1)`, [createDriverVariable('roll', 'single-property', { property: 'footRoll', value: roll })]);
}
export function facialDriver(expression, weight = 1) {
  return baseDriver(`facial_${expression}`, { bone: 'head', property: 'facialExpression', axis: 'x' },
    `clamp(w, 0, 1)`, [createDriverVariable('w', 'single-property', { property: `expr_${expression}`, value: weight })]);
}
export function automaticPoseDriver(triggerBone, targetBone, triggerAxis = 'y', threshold = 0.5) {
  return baseDriver(`autoPose_${triggerBone}_${targetBone}`, { bone: targetBone, property: 'rotation', axis: 'x' },
    `t > ${threshold} ? 45 : 0`, [createDriverVariable('t', 'location', { bone: triggerBone, axis: triggerAxis })]);
}
export function correctiveShapeDriver(bone, axis = 'x', minDeg = 0, maxDeg = 90) {
  // Shape key sua bien dang: weight 0..1 theo goc xoay; chi la DU LIEU
  // {shape, weight} — khong co mesh that de ap shape key.
  return {
    driver: baseDriver(`corrective_${bone}`, { bone, property: 'correctiveWeight', axis: 'x' },
      `clamp((rot - ${minDeg}) / ${maxDeg - minDeg}, 0, 1)`,
      [createDriverVariable('rot', 'rotation', { bone, axis })]),
    shape: { bone, name: `corrective_${bone}`, weightProperty: 'correctiveWeight', note: 'du lieu shape key — can mesh + weight de ap that' },
  };
}
export function transformMappingDriver(sourceBone, targetBone, fromMin, fromMax, toMin, toMax, sourceAxis = 'x', targetAxis = 'x') {
  return baseDriver(`map_${sourceBone}_${targetBone}`, { bone: targetBone, property: 'rotation', axis: targetAxis },
    `${toMin} + clamp((v - ${fromMin}) / ${fromMax - fromMin}, 0, 1) * ${toMax - toMin}`,
    [createDriverVariable('v', 'rotation', { bone: sourceBone, axis: sourceAxis })]);
}
export function expressionBasedRigLogic(drivers, pose, context = {}) {
  // Chay lan luot cac driver theo thu tu, tra pose moi + bang gia tri.
  let out = deepCopy(pose);
  const values = {};
  for (const d of drivers) {
    const r = evaluateDriver(d, out, context);
    values[d.id] = r.value;
    out = applyDriver(d, out, context);
  }
  return { pose: out, values };
}

// ================= CUSTOM ATTRIBUTES =================
export const ATTRIBUTE_TYPES = ['integer', 'float', 'boolean', 'enum', 'slider', 'dropdown', 'toggle', 'visibility'];
export function createCustomAttribute(name, type, opts = {}) {
  if (typeof name !== 'string' || !name) throw new Error('createCustomAttribute: name phai la chuoi khong rong');
  if (!ATTRIBUTE_TYPES.includes(type)) throw new Error(`createCustomAttribute: type khong ho tro '${type}'`);
  const attr = {
    name, type,
    value: opts.default !== undefined ? opts.default : (type === 'boolean' || type === 'toggle' || type === 'visibility' ? false : 0),
    min: isFiniteNum(opts.min) ? opts.min : (type === 'slider' ? 0 : undefined),
    max: isFiniteNum(opts.max) ? opts.max : (type === 'slider' ? 1 : undefined),
    options: Array.isArray(opts.options) ? [...opts.options] : undefined,
    description: opts.description || '',
  };
  const v = validateCustomAttribute(attr);
  if (!v.ok) throw new Error(`createCustomAttribute: ${v.errors.join('; ')}`);
  return attr;
}
export function validateCustomAttribute(attr) {
  const errors = [];
  if (!attr || typeof attr !== 'object') return { ok: false, errors: ['attribute phai la object'] };
  if (!ATTRIBUTE_TYPES.includes(attr.type)) errors.push(`type la '${attr.type}'`);
  if (attr.type === 'integer' && !Number.isInteger(attr.value)) errors.push('integer: value phai la so nguyen');
  if ((attr.type === 'float' || attr.type === 'slider') && !isFiniteNum(attr.value)) errors.push(`${attr.type}: value phai la so`);
  if (attr.type === 'boolean' && typeof attr.value !== 'boolean') errors.push('boolean: value phai la true/false');
  if ((attr.type === 'enum' || attr.type === 'dropdown') && (!Array.isArray(attr.options) || !attr.options.includes(attr.value))) {
    errors.push('enum/dropdown: value phai nam trong options');
  }
  if (attr.min !== undefined && attr.max !== undefined && attr.min > attr.max) errors.push('min > max');
  if (isFiniteNum(attr.min) && isFiniteNum(attr.value) && attr.value < attr.min) errors.push('value < min');
  if (isFiniteNum(attr.max) && isFiniteNum(attr.value) && attr.value > attr.max) errors.push('value > max');
  return { ok: errors.length === 0, errors };
}
export function setCustomAttribute(attr, value) {
  const next = deepCopy(attr);
  next.value = value;
  const v = validateCustomAttribute(next);
  if (!v.ok) throw new Error(`setCustomAttribute: ${v.errors.join('; ')}`);
  return next;
}
// Cac attribute chuan cua rig (1846-1875): tra ve object {name: attribute}.
export function customRigProperties() {
  const defs = [
    ['ikfkBlend', 'slider', { default: 0, min: 0, max: 1 }],
    ['stretch', 'slider', { default: 0, min: 0, max: 1 }],
    ['twist', 'float', { default: 0 }],
    ['footRoll', 'slider', { default: 0, min: 0, max: 1 }],
    ['fingerCurl', 'slider', { default: 0, min: 0, max: 100 }],
    ['fingerSpread', 'slider', { default: 0, min: 0, max: 45 }],
    ['handPose', 'enum', { default: 'RelaxedHand', options: ['OpenPalm', 'ClosedFist', 'RelaxedHand', 'PointingHand', 'VictorySign', 'PeaceSign', 'ThumbsUp', 'ThumbsDown', 'WeaponGrip', 'SwordGrip', 'BowGrip', 'StaffGrip', 'MagicCast', 'MartialArtsHand', 'ClawHand', 'GrabbingPose', 'PinchingPose', 'FingerSpreadPose', 'HandShakePose', 'CustomHandPose'] }],
    ['facialExpression', 'enum', { default: 'NeutralFace', options: ['Smile', 'Frown', 'Angry', 'Sad', 'Happy', 'Surprised', 'Fear', 'Confused', 'Excited', 'Relaxed', 'Laugh', 'Cry', 'Scared', 'Disgust', 'NeutralFace'] }],
    ['eyeLook', 'slider', { default: 0, min: -1, max: 1 }],
    ['mouthOpen', 'slider', { default: 0, min: 0, max: 1 }],
    ['jawControl', 'slider', { default: 0, min: 0, max: 1 }],
    ['spineBend', 'slider', { default: 0, min: -30, max: 30 }],
    ['spineTwist', 'slider', { default: 0, min: -45, max: 45 }],
    ['bodyLean', 'slider', { default: 0, min: -20, max: 20 }],
    ['rootMotion', 'toggle', { default: true }],
    ['characterScale', 'float', { default: 1, min: 0.1 }],
    ['animationSpeed', 'slider', { default: 1, min: 0.1, max: 3 }],
    ['motionIntensity', 'slider', { default: 1, min: 0, max: 2 }],
  ];
  const out = {};
  for (const [name, type, opts] of defs) out[name] = createCustomAttribute(name, type, opts);
  return out;
}
export function customBoneProperties(bone) {
  return { bone, attributes: customRigProperties() };
}
export function customControllerProperties(controller) {
  return { controller, attributes: customRigProperties(), visible: true, locked: false };
}
export function rigConfigurationPresets(kind) {
  const base = customRigProperties();
  if (kind === 'humanoid') return base;
  if (kind === 'quadruped') {
    base.fingerCurl.value = 0; base.handPose.value = 'RelaxedHand';
    return base;
  }
  if (kind === 'monster') {
    base.motionIntensity.value = 1.5; base.characterScale.value = 1.3;
    return base;
  }
  throw new Error(`rigConfigurationPresets: kind khong ho tro '${kind}' (humanoid/quadruped/monster)`);
}
export function listRigConfigurationPresets() { return ['humanoid', 'quadruped', 'monster']; }

// ================= CONTROL SHAPES (du lieu) =================
export const CONTROLLER_SHAPES = ['circle', 'square', 'sphere', 'arrow', 'cross', 'hand', 'foot', 'ikTarget', 'poleTarget'];
export const CONTROLLER_KINDS = ['root', 'global', 'local', 'master', 'secondary'];
export function createControllerShape(shape, opts = {}) {
  if (!CONTROLLER_SHAPES.includes(shape)) throw new Error(`createControllerShape: shape khong ho tro '${shape}'`);
  return {
    shape,
    kind: CONTROLLER_KINDS.includes(opts.kind) ? opts.kind : 'local',
    bone: opts.bone || null,
    color: opts.color || '#ffcc00',
    scale: isFiniteNum(opts.scale) ? opts.scale : 1,
    visible: opts.visible !== false,
    locked: !!opts.locked,
    position: isVec3(opts.position) ? [...opts.position] : [0, 0, 0],
    rotationDeg: isVec3(opts.rotationDeg) ? [...opts.rotationDeg] : [0, 0, 0],
    group: opts.group || null,
    parent: opts.parent || null,
  };
}
export function createControllerSet(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('createControllerSet: can profile');
  const controllers = {};
  controllers.root = createControllerShape('circle', { kind: 'root', bone: 'hips', color: '#ff0000', scale: 1.5 });
  controllers.global = createControllerShape('circle', { kind: 'global', bone: 'hips', color: '#00ff00', scale: 1.2 });
  controllers.master = createControllerShape('square', { kind: 'master', bone: 'chest', color: '#0000ff', scale: 1.0 });
  for (const b of profile.bones) {
    if (/hand/.test(b.name)) controllers[`ctrl_${b.name}`] = createControllerShape('hand', { kind: 'secondary', bone: b.name });
    if (/foot/.test(b.name)) controllers[`ctrl_${b.name}`] = createControllerShape('foot', { kind: 'secondary', bone: b.name });
  }
  return controllers;
}
export function setControllerColor(controller, color) {
  if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error('setControllerColor: color phai dang #rrggbb');
  const out = deepCopy(controller); out.color = color; return out;
}
export function setControllerScale(controller, scale) {
  if (!isFiniteNum(scale) || scale <= 0) throw new Error('setControllerScale: scale phai > 0');
  const out = deepCopy(controller); out.scale = scale; return out;
}
export function setControllerVisibility(controller, visible) { const out = deepCopy(controller); out.visible = !!visible; return out; }
export function lockController(controller, locked = true) { const out = deepCopy(controller); out.locked = !!locked; return out; }
export function mirrorController(controller) {
  const out = deepCopy(controller);
  if (typeof out.bone === 'string') {
    out.bone = out.bone.endsWith('_L') ? out.bone.slice(0, -2) + '_R' : out.bone.endsWith('_R') ? out.bone.slice(0, -2) + '_L' : out.bone;
  }
  out.position = [-out.position[0], out.position[1], out.position[2]];
  return out;
}
export function duplicateController(controller, newBone = null) {
  const out = deepCopy(controller);
  if (newBone) out.bone = newBone;
  return out;
}
export function resetController(controller) {
  const out = deepCopy(controller);
  out.position = [0, 0, 0]; out.rotationDeg = [0, 0, 0]; out.scale = 1;
  return out;
}
export function snapController(controller, targetPosition) {
  if (!isVec3(targetPosition)) throw new Error('snapController: targetPosition phai la [x,y,z]');
  const out = deepCopy(controller); out.position = [...targetPosition]; return out;
}
export function validateController(controller) {
  const errors = [];
  if (!controller || typeof controller !== 'object') return { ok: false, errors: ['controller phai la object'] };
  if (!CONTROLLER_SHAPES.includes(controller.shape)) errors.push(`shape la '${controller.shape}'`);
  if (!CONTROLLER_KINDS.includes(controller.kind)) errors.push(`kind la '${controller.kind}'`);
  if (!isFiniteNum(controller.scale) || controller.scale <= 0) errors.push('scale phai > 0');
  if (!isVec3(controller.position)) errors.push('position phai la [x,y,z]');
  return { ok: errors.length === 0, errors };
}
export function listControllerShapes() { return [...CONTROLLER_SHAPES]; }
export function listControllerKinds() { return [...CONTROLLER_KINDS]; }
