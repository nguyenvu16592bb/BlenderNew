// 24-demo-rigs.js — RIGA 2.0 (nhóm D)
// Demo rig rigid-segment (như riga1 buildDemoRig): capsule nối các xương +
// sphere ở khớp, parented vào THREE.Bone. KHÔNG phải skinned mesh, KHÔNG có
// weight — chỉ để xem tư thế / test IK / test export, ghi rõ trong header này.
// THREE được nhận qua tham số buildDemoRig(THREE, profileId) — không import
// tĩnh 'three' để test được trong node với stub.
// Làm gì: buildDemoRigData(profileId) (dữ liệu thuần), buildDemoRig(THREE,
// profileId) (dựng THREE.Group), DEMO_PROFILES.
// Giới hạn thật: rig demo cứng theo từng đốt (rigid-segment); xương quadruped
// dùng tên chân trước/sau của profile thật 04/06 (frontUpperLeg_*,
// hindUpperLeg_*, không có shoulder); spider dùng tên profile thật 06
// (leg_FL/ML/BL + _mid/_tip, 6 chân, parent chest), chân FL là chân chính
// khi retarget (alias ở 19-retarget.js).

const PALETTE = {
  body: 0x7b83a2,
  armor: 0x9e72d7,
  accent: 0x4cbed0,
  dark: 0x303848,
};

const CLIPS = ['Idle', 'Walk', 'Run', 'Attack', 'Jump', 'Hurt', 'Death'];

function mirrorSide(bones) {
  // Đổi _L <-> _R và đảo dấu x của pos.
  return bones.map((b) => ({
    ...b,
    name: b.name.replace(/_L$/, '_R'),
    pos: [-b.pos[0], b.pos[1], b.pos[2]],
  }));
}

function mirrorSegments(segments) {
  return segments.map((s) => ({
    parent: s.parent.replace(/_L$/, '_R'),
    child: s.child.replace(/_L$/, '_R'),
    radius: s.radius,
    material: s.material,
  }));
}

function humanoidBones(o) {
  const leftArm = [
    { name: 'shoulder_L', parent: 'chest', pos: [-o.shoulderX, o.shoulderY, 0] },
    { name: 'upperArm_L', parent: 'shoulder_L', pos: [-o.upperArmX, o.upperArmY, 0] },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-o.lowerArmX, o.lowerArmY, 0] },
    { name: 'hand_L', parent: 'lowerArm_L', pos: [-o.handX, o.handY, 0] },
  ];
  const leftLeg = [
    { name: 'upperLeg_L', parent: 'hips', pos: [-o.legX, o.upperLegY, 0] },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [0, o.lowerLegY, o.lowerLegZ] },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [0, o.footY, o.footZ] },
    ...(o.toes === false ? [] : [{ name: 'toe_L', parent: 'foot_L', pos: [0, o.toeY, o.toeZ] }]),
  ];
  const leftSegs = [
    { parent: 'shoulder_L', child: 'upperArm_L', radius: o.armR, material: 'armor' },
    { parent: 'upperArm_L', child: 'lowerArm_L', radius: o.armR * 0.8, material: 'body' },
    { parent: 'lowerArm_L', child: 'hand_L', radius: o.armR * 0.85, material: 'accent' },
    { parent: 'hips', child: 'upperLeg_L', radius: o.legR, material: 'armor' },
    { parent: 'upperLeg_L', child: 'lowerLeg_L', radius: o.legR * 0.7, material: 'body' },
    { parent: 'lowerLeg_L', child: 'foot_L', radius: o.legR * 0.65, material: 'accent' },
    ...(o.toes === false ? [] : [{ parent: 'foot_L', child: 'toe_L', radius: o.legR * 0.5, material: 'accent' }]),
  ];
  return {
    bones: [
      { name: 'hips', parent: null, pos: [0, o.hipsY, 0] },
      { name: 'spine', parent: 'hips', pos: [0, o.spineY, 0] },
      { name: 'chest', parent: 'spine', pos: [0, o.chestY, 0] },
      { name: 'neck', parent: 'chest', pos: [0, o.neckY, 0] },
      { name: 'head', parent: 'neck', pos: [0, o.headY, 0] },
      ...leftArm, ...mirrorSide(leftArm),
      ...leftLeg, ...mirrorSide(leftLeg),
    ],
    segments: [
      { parent: 'hips', child: 'spine', radius: o.torsoR * 0.8, material: 'dark' },
      { parent: 'spine', child: 'chest', radius: o.torsoR, material: 'body' },
      { parent: 'chest', child: 'neck', radius: o.torsoR * 0.42, material: 'accent' },
      { parent: 'neck', child: 'head', radius: o.torsoR * 0.45, material: 'body' },
      ...leftSegs, ...mirrorSegments(leftSegs),
    ],
  };
}

function quadrupedBones(o) {
  // Tên xương khớp profile thật 04/06: frontUpperLeg_*/frontLowerLeg_*/
  // frontFoot_* (chân trước, parent chest), hindUpperLeg_*/hindLowerLeg_*/
  // hindFoot_* (chân sau, parent hips). KHÔNG có shoulder (quadruped thật
  // không có xương vai).
  const frontL = [
    { name: 'frontUpperLeg_L', parent: 'chest', pos: o.frontUpperPosL },
    { name: 'frontLowerLeg_L', parent: 'frontUpperLeg_L', pos: o.frontLowerPos },
    { name: 'frontFoot_L', parent: 'frontLowerLeg_L', pos: o.frontFootPos },
  ];
  const hindL = [
    { name: 'hindUpperLeg_L', parent: 'hips', pos: o.hindUpperPosL },
    { name: 'hindLowerLeg_L', parent: 'hindUpperLeg_L', pos: o.hindLowerPos },
    { name: 'hindFoot_L', parent: 'hindLowerLeg_L', pos: o.hindFootPos },
  ];
  const frontSegs = [
    { parent: 'chest', child: 'frontUpperLeg_L', radius: o.legR, material: 'armor' },
    { parent: 'frontUpperLeg_L', child: 'frontLowerLeg_L', radius: o.legR * 0.75, material: 'body' },
    { parent: 'frontLowerLeg_L', child: 'frontFoot_L', radius: o.legR * 0.6, material: 'accent' },
  ];
  const hindSegs = [
    { parent: 'hips', child: 'hindUpperLeg_L', radius: o.legR * 1.1, material: 'armor' },
    { parent: 'hindUpperLeg_L', child: 'hindLowerLeg_L', radius: o.legR * 0.75, material: 'body' },
    { parent: 'hindLowerLeg_L', child: 'hindFoot_L', radius: o.legR * 0.6, material: 'accent' },
  ];
  const tailBones = o.tail.map((step, i) => ({
    name: `tail_${i + 1}`,
    parent: i === 0 ? 'hips' : `tail_${i}`,
    pos: step,
  }));
  const tailSegs = o.tail.map((_, i) => ({
    parent: i === 0 ? 'hips' : `tail_${i}`,
    child: `tail_${i + 1}`,
    radius: Math.max(0.02, o.legR * (0.7 - i * 0.15)),
    material: 'body',
  }));
  const extra = o.extra ?? [];
  const extraSegs = o.extraSegments ?? [];
  return {
    bones: [
      { name: 'hips', parent: null, pos: [0, o.hipsY, o.hipsZ] },
      { name: 'spine', parent: 'hips', pos: [0, o.spineY, o.spineZ] },
      { name: 'chest', parent: 'spine', pos: [0, o.chestY, o.chestZ] },
      { name: 'neck', parent: 'chest', pos: [0, o.neckY, o.neckZ] },
      { name: 'head', parent: 'neck', pos: [0, o.headY, o.headZ] },
      ...frontL, ...mirrorSide(frontL),
      ...hindL, ...mirrorSide(hindL),
      ...tailBones,
      ...extra,
    ],
    segments: [
      { parent: 'hips', child: 'spine', radius: o.torsoR * 0.8, material: 'dark' },
      { parent: 'spine', child: 'chest', radius: o.torsoR, material: 'body' },
      { parent: 'chest', child: 'neck', radius: o.torsoR * 0.5, material: 'accent' },
      { parent: 'neck', child: 'head', radius: o.torsoR * 0.5, material: 'body' },
      ...frontSegs, ...mirrorSegments(frontSegs),
      ...hindSegs, ...mirrorSegments(hindSegs),
      ...tailSegs,
      ...extraSegs,
    ],
  };
}

const BUILDERS = {
  human() {
    return {
      id: 'human', label: 'Human', kind: 'human', heightM: 1.8,
      ...humanoidBones({
        hipsY: 1.05, spineY: 0.35, chestY: 0.38, neckY: 0.28, headY: 0.22,
        shoulderX: 0.23, shoulderY: 0.13, upperArmX: 0.3, upperArmY: -0.12,
        lowerArmX: 0.28, lowerArmY: -0.26, handX: 0.08, handY: -0.22,
        legX: 0.12, upperLegY: -0.38, lowerLegY: -0.36, lowerLegZ: 0.015,
        footY: -0.31, footZ: 0.1, toeY: -0.02, toeZ: 0.12,
        torsoR: 0.2, armR: 0.075, legR: 0.105,
      }),
    };
  },
  quadruped() {
    return {
      id: 'quadruped', label: 'Quadruped', kind: 'quadruped', heightM: 0.9,
      ...quadrupedBones({
        hipsY: 0.85, hipsZ: -0.45, spineY: 0.05, spineZ: 0.35,
        chestY: 0.03, chestZ: 0.35,
        neckY: 0.10, neckZ: 0.25, headY: 0.12, headZ: 0.20,
        frontUpperPosL: [-0.16, -0.05, 0.12], frontLowerPos: [0, -0.45, 0],
        frontFootPos: [0, -0.40, 0.06],
        hindUpperPosL: [-0.16, -0.05, -0.08], hindLowerPos: [0, -0.45, 0],
        hindFootPos: [0, -0.40, 0.06],
        torsoR: 0.16, legR: 0.07,
        tail: [[0, 0.05, -0.30], [0, 0.02, -0.28], [0, 0, -0.26]],
        extra: [
          { name: 'jaw', parent: 'head', pos: [0, -0.06, 0.18] },
          { name: 'ear_L', parent: 'head', pos: [-0.08, 0.14, -0.02] },
          { name: 'ear_R', parent: 'head', pos: [0.08, 0.14, -0.02] },
        ],
      }),
    };
  },
  monster() {
    const base = humanoidBones({
      hipsY: 1.35, spineY: 0.45, chestY: 0.5, neckY: 0.35, headY: 0.3,
      shoulderX: 0.3, shoulderY: 0.16, upperArmX: 0.38, upperArmY: -0.15,
      lowerArmX: 0.35, lowerArmY: -0.32, handX: 0.1, handY: -0.28,
      legX: 0.16, upperLegY: -0.5, lowerLegY: -0.48, lowerLegZ: 0.02,
      footY: -0.4, footZ: 0.12, toeY: -0.02, toeZ: 0.15,
      torsoR: 0.26, armR: 0.1, legR: 0.14,
    });
    const extra = [
      { name: 'jaw', parent: 'head', pos: [0, -0.08, 0.12] },
      { name: 'horn_L', parent: 'head', pos: [-0.14, 0.18, 0] },
      { name: 'horn_R', parent: 'head', pos: [0.14, 0.18, 0] },
      { name: 'wing_L', parent: 'chest', pos: [-0.28, 0.25, -0.18] },
      { name: 'wing_R', parent: 'chest', pos: [0.28, 0.25, -0.18] },
      { name: 'tail_1', parent: 'hips', pos: [0, 0.05, -0.2] },
      { name: 'tail_2', parent: 'tail_1', pos: [0, 0, -0.28] },
      { name: 'tail_3', parent: 'tail_2', pos: [0, -0.02, -0.28] },
      { name: 'tail_4', parent: 'tail_3', pos: [0, -0.02, -0.26] },
      // Cặp tay thứ 2 của profile monster thật (05).
      { name: 'shoulder2_L', parent: 'chest', pos: [-0.26, 0.02, 0] },
      { name: 'upperArm2_L', parent: 'shoulder2_L', pos: [-0.3, -0.12, 0] },
      { name: 'lowerArm2_L', parent: 'upperArm2_L', pos: [-0.26, -0.24, 0] },
      { name: 'hand2_L', parent: 'lowerArm2_L', pos: [-0.07, -0.18, 0] },
      { name: 'shoulder2_R', parent: 'chest', pos: [0.26, 0.02, 0] },
      { name: 'upperArm2_R', parent: 'shoulder2_R', pos: [0.3, -0.12, 0] },
      { name: 'lowerArm2_R', parent: 'upperArm2_R', pos: [0.26, -0.24, 0] },
      { name: 'hand2_R', parent: 'lowerArm2_R', pos: [0.07, -0.18, 0] },
    ];
    const extraSegs = [
      { parent: 'head', child: 'jaw', radius: 0.05, material: 'dark' },
      { parent: 'head', child: 'horn_L', radius: 0.05, material: 'armor' },
      { parent: 'head', child: 'horn_R', radius: 0.05, material: 'armor' },
      { parent: 'chest', child: 'wing_L', radius: 0.06, material: 'dark' },
      { parent: 'chest', child: 'wing_R', radius: 0.06, material: 'dark' },
      { parent: 'hips', child: 'tail_1', radius: 0.09, material: 'body' },
      { parent: 'tail_1', child: 'tail_2', radius: 0.07, material: 'body' },
      { parent: 'tail_2', child: 'tail_3', radius: 0.05, material: 'body' },
      { parent: 'tail_3', child: 'tail_4', radius: 0.04, material: 'body' },
      { parent: 'shoulder2_L', child: 'upperArm2_L', radius: 0.08, material: 'armor' },
      { parent: 'upperArm2_L', child: 'lowerArm2_L', radius: 0.06, material: 'body' },
      { parent: 'lowerArm2_L', child: 'hand2_L', radius: 0.06, material: 'accent' },
      { parent: 'shoulder2_R', child: 'upperArm2_R', radius: 0.08, material: 'armor' },
      { parent: 'upperArm2_R', child: 'lowerArm2_R', radius: 0.06, material: 'body' },
      { parent: 'lowerArm2_R', child: 'hand2_R', radius: 0.06, material: 'accent' },
    ];
    return {
      id: 'monster', label: 'Monster', kind: 'monster', heightM: 2.4,
      bones: [...base.bones, ...extra],
      segments: [...base.segments, ...extraSegs],
    };
  },
  chibi() {
    return {
      id: 'chibi', label: 'Chibi', kind: 'human', heightM: 1.0,
      ...humanoidBones({
        hipsY: 0.55, spineY: 0.16, chestY: 0.16, neckY: 0.12, headY: 0.16,
        shoulderX: 0.14, shoulderY: 0.06, upperArmX: 0.16, upperArmY: -0.08,
        lowerArmX: 0.14, lowerArmY: -0.14, handX: 0.05, handY: -0.12,
        legX: 0.07, upperLegY: -0.2, lowerLegY: -0.18, lowerLegZ: 0.01,
        footY: -0.15, footZ: 0.06, toeY: -0.01, toeZ: 0.07,
        torsoR: 0.13, armR: 0.05, legR: 0.065, toes: false,
      }),
    };
  },
  reptile() {
    return {
      id: 'reptile', label: 'Reptile', kind: 'quadruped', heightM: 0.45,
      ...quadrupedBones({
        hipsY: 0.40, hipsZ: -0.35, spineY: 0.03, spineZ: 0.30,
        chestY: 0.02, chestZ: 0.28,
        neckY: 0.08, neckZ: 0.20, headY: 0.10, headZ: 0.16,
        frontUpperPosL: [-0.14, -0.04, 0.10], frontLowerPos: [-0.06, -0.20, 0],
        frontFootPos: [0, -0.18, 0.05],
        hindUpperPosL: [-0.14, -0.04, -0.06], hindLowerPos: [-0.06, -0.20, 0],
        hindFootPos: [0, -0.18, 0.05],
        torsoR: 0.13, legR: 0.055,
        tail: [[0, 0.02, -0.28], [0, 0.01, -0.32], [0, 0, -0.32], [0, -0.01, -0.30], [0, -0.01, -0.26]],
        extra: [{ name: 'jaw', parent: 'head', pos: [0, -0.05, 0.14] }],
        extraSegments: [{ parent: 'head', child: 'jaw', radius: 0.04, material: 'dark' }],
      }),
    };
  },
  spider() {
    // Khớp profile thật 06 (SPIDER_PROFILE): 6 chân leg_FL/ML/BL (+_mid/_tip),
    // parent chest, không có jaw. Chân trước FL là chân chính khi retarget.
    const bones = [
      { name: 'hips', parent: null, pos: [0, 0.35, -0.12] },
      { name: 'chest', parent: 'hips', pos: [0, 0.02, 0.22] },
      { name: 'head', parent: 'chest', pos: [0, 0.02, 0.18] },
    ];
    const segments = [
      { parent: 'hips', child: 'chest', radius: 0.12, material: 'body' },
      { parent: 'chest', child: 'head', radius: 0.07, material: 'accent' },
    ];
    const legs = [
      { prefix: 'FL', sx: 1, z: 0.15, upper: [-0.20, -0.05], mid: [-0.22, -0.12], tip: [-0.12, -0.14] },
      { prefix: 'FR', sx: -1, z: 0.15, upper: [-0.20, -0.05], mid: [-0.22, -0.12], tip: [-0.12, -0.14] },
      { prefix: 'ML', sx: 1, z: 0.0, upper: [-0.22, -0.05], mid: [-0.24, -0.12], tip: [-0.12, -0.14] },
      { prefix: 'MR', sx: -1, z: 0.0, upper: [-0.22, -0.05], mid: [-0.24, -0.12], tip: [-0.12, -0.14] },
      { prefix: 'BL', sx: 1, z: -0.15, upper: [-0.20, -0.05], mid: [-0.22, -0.12], tip: [-0.12, -0.14] },
      { prefix: 'BR', sx: -1, z: -0.15, upper: [-0.20, -0.05], mid: [-0.22, -0.12], tip: [-0.12, -0.14] },
    ];
    for (const leg of legs) {
      const base = `leg_${leg.prefix}`;
      bones.push(
        { name: base, parent: 'chest', pos: [leg.sx * leg.upper[0], leg.upper[1], leg.z] },
        { name: `${base}_mid`, parent: base, pos: [leg.sx * leg.mid[0], leg.mid[1], 0] },
        { name: `${base}_tip`, parent: `${base}_mid`, pos: [leg.sx * leg.tip[0], leg.tip[1], 0] },
      );
      segments.push(
        { parent: 'chest', child: base, radius: 0.045, material: 'armor' },
        { parent: base, child: `${base}_mid`, radius: 0.035, material: 'body' },
        { parent: `${base}_mid`, child: `${base}_tip`, radius: 0.03, material: 'accent' },
      );
    }
    return { id: 'spider', label: 'Spider', kind: 'nonhuman', heightM: 0.45, bones, segments };
  },
};

// buildDemoRigData(profileId) => dữ liệu thuần
// {id, label, kind, heightM, bones: [{name, parent, pos}], segments:
//  [{parent, child, radius, material}], clips} hoặc null nếu id lạ.
// Clip theo từng plan — KHÔNG dùng một danh sách chung cho mọi plan:
// clip đặc trưng (Slam/Roar/TailSwipe, Gallop/Pounce, Waddle,
// ReptileSlither, SpiderWalk) phải chọn được từ shell, nếu không builder
// 13–17 có cũng như không. Tên nào cũng phải có trong CLIPS của module
// clip tương ứng (13 Idle/Walk/Run, 14 Attack/Thrust/Slash/Jump/Hurt/Death,
// 15 Slam/Roar/TailSwipe, 16 Gallop/Pounce/WalkQuadruped,
// 17 Waddle/ReptileSlither/SpiderWalk).
const CLIPS_BY_PLAN = {
  human: ['Idle', 'Walk', 'Run', 'Attack', 'Thrust', 'Slash', 'Jump', 'Hurt', 'Death'],
  monster: ['Idle', 'Walk', 'Run', 'Attack', 'Slam', 'Roar', 'TailSwipe', 'Hurt', 'Death'],
  quadruped: ['Idle', 'Gallop', 'Pounce', 'WalkQuadruped', 'Hurt', 'Death'],
  chibi: ['Idle', 'Walk', 'Waddle', 'Run', 'Jump', 'Hurt', 'Death'],
  reptile: ['Idle', 'ReptileSlither', 'Hurt', 'Death'],
  spider: ['Idle', 'SpiderWalk', 'Hurt', 'Death'],
};

export function buildDemoRigData(profileId) {
  const build = BUILDERS[profileId];
  if (!build) return null;
  const data = build();
  return { ...data, clips: [...(CLIPS_BY_PLAN[profileId] ?? CLIPS)] };
}

export const DEMO_PROFILES = Object.keys(BUILDERS).map((id) => {
  const d = buildDemoRigData(id);
  return { id: d.id, label: d.label, kind: d.kind, heightM: d.heightM, boneCount: d.bones.length, clips: d.clips };
});

// buildDemoRig(THREE, profileId) => THREE.Group (root) hoặc null nếu id lạ.
// Dựng Bone + capsule segment + sphere joint như riga1 buildDemoRig.
// root.userData = {profileId, bones: {name: Bone}, boneCount, segmentCount}.
export function buildDemoRig(THREE, profileId) {
  const data = buildDemoRigData(profileId);
  if (!data) return null;
  if (!THREE?.Group || !THREE?.Bone || !THREE?.Mesh
    || !THREE?.CapsuleGeometry || !THREE?.SphereGeometry
    || !THREE?.MeshStandardMaterial || !THREE?.Vector3) {
    throw new Error('buildDemoRig: THREE thiếu Group/Bone/Mesh/Geometry/Material.');
  }
  const root = new THREE.Group();
  root.name = `RIGA_Demo_${data.label}`;
  const materials = {};
  for (const [key, color] of Object.entries(PALETTE)) {
    materials[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.18 });
  }
  const bones = {};
  const makeBone = (name, parent, position) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...position);
    (parent || root).add(b);
    bones[name] = b;
    return b;
  };
  for (const bone of data.bones) {
    makeBone(bone.name, bone.parent ? bones[bone.parent] : null, bone.pos);
  }
  const addSegment = (parent, child, radius, material) => {
    const v = child.position.clone();
    const len = v.length();
    const geom = new THREE.CapsuleGeometry(radius, Math.max(0.02, len - radius * 2), 5, 10);
    const mesh = new THREE.Mesh(geom, material);
    mesh.name = `${parent.name}_segment`;
    mesh.position.copy(v).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.08, 12, 10), material);
    joint.name = `${child.name}_joint`;
    joint.position.copy(v);
    joint.castShadow = true;
    parent.add(joint);
  };
  const boneByName = (name) => bones[name];
  for (const seg of data.segments) {
    const parent = boneByName(seg.parent);
    const child = boneByName(seg.child);
    if (!parent || !child) continue;
    addSegment(parent, child, seg.radius, materials[seg.material] ?? materials.body);
  }
  // Đầu: sphere như riga1 (headMesh) cho các plan có đầu.
  const head = bones.head;
  if (head) {
    const r = data.id === 'chibi' ? 0.2 : data.id === 'monster' ? 0.3 : 0.22;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), materials.body);
    headMesh.name = 'Head_Mesh';
    headMesh.scale.set(0.82, 1.08, 0.82);
    headMesh.position.y = 0.08;
    headMesh.castShadow = true;
    head.add(headMesh);
  }
  root.userData = {
    profileId: data.id,
    bones,
    boneCount: data.bones.length,
    segmentCount: data.segments.length,
  };
  return root;
}
