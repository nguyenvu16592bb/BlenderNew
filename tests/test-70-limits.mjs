// tests/test-70-limits.mjs — RIGA 2.3 (3 gioi han con lai cua 2.2)
// Node, khong browser, khong three that. Chay: node tests/test-70-limits.mjs
// Kiem (do duoc, co so that):
//   53 MediaPipe: bug presence=0 (landmark that tra presence 0 cho ca 33
//     diem -> meanConfidence 0,476 du visibility 0,951); HandLandmarker
//     21 diem (curl that tay R: index 27,6° / thumb 81,9°); FaceLandmarker
//     478 diem (mieng 0,0403 / mat 0,0871, don vi chuan hoa).
//   48 brush CPU-skinned: bind-pose raycast (kieu three r187) TRUOT tren
//     canh tay da gap 90°; CPU-skinned raycast TRUNG + ve dung doan xa
//     (4/4 dinh xa); matrixWorld dich chuyen van dung.
//   47+70 fingertip IK: shell 10,2 mm -> 2,4 mm (reached=true, san vat ly
//     oracle 2,1 mm — muc tieu nam ngoai tam toi da 2,1 mm); in-plane
//     khong tut; muc tieu xa that su ngoai tam bao that.
// Du lieu that trong file: REAL_FRAME0 (33 landmark frame dau video mua
// quyen, Chromium headless + PoseLandmarker that), REAL_HAND_R (21 diem
// HandLandmarker that), REAL_FACE_478 (478 diem FaceLandmarker that).

import {
  POSE_LANDMARKS, HAND_LANDMARKER_CDN, FACE_LANDMARKER_CDN,
  analyzeLandmarkConfidence, landmarksToJoints, recoverMissingJoints,
  loadHandLandmarker, loadFaceLandmarker,
  analyzeHandLandmarks, analyzeFaceLandmarks,
} from '../js/riga2/53-mocap-mediapipe.js';
import {
  computeSkinnedPositions, raycastSkinnedMesh, raycastSkinnedTriangles,
  paintWeightsAtRaySkinned, paintWeightsAtPoint, paintWeightsAtPointer,
} from '../js/riga2/48-weight-brush.js';
import { solveFingertipChainIk } from '../js/riga2/47-ik-special.js';
import { solveFingertipIK, fingertipEndPos, fingerChain } from '../js/riga2/57-hand-finger.js';
import { solveFingertipIk2Axis } from '../js/riga2/70-limits-23.js';
import { extendHumanProfile } from '../js/riga2/32-facial-hand.js';
import { getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';

let pass = 0; let fail = 0;
const failures = [];
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else { fail++; failures.push(name); }
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// --- Du lieu that (Chromium headless, MediaPipe that, video mua quyen) -------
const REAL_FRAME0 = [[0.4868, 0.1856, -0.2984, 1, 0], [0.4924, 0.1663, -0.2818, 1, 0], [0.4961, 0.1663, -0.2819, 0.999, 0], [0.4997, 0.1665, -0.2819, 1, 0], [0.481, 0.1672, -0.2828, 1, 0], [0.4769, 0.1678, -0.2829, 0.999, 0], [0.4729, 0.1686, -0.2829, 1, 0], [0.5045, 0.1766, -0.175, 0.999, 0], [0.468, 0.1786, -0.1778, 0.999, 0], [0.4947, 0.2025, -0.2573, 0.999, 0], [0.4795, 0.2041, -0.2582, 0.999, 0], [0.5394, 0.2858, -0.1029, 0.999, 0], [0.4359, 0.2879, -0.1199, 0.999, 0], [0.6089, 0.3104, -0.1155, 0.985, 0], [0.3647, 0.3234, -0.1216, 0.991, 0], [0.6762, 0.3177, -0.2238, 0.976, 0], [0.2961, 0.3216, -0.2107, 0.984, 0], [0.7005, 0.3141, -0.2496, 0.945, 0], [0.2757, 0.3152, -0.2303, 0.962, 0], [0.7005, 0.314, -0.2808, 0.949, 0], [0.2753, 0.3126, -0.2649, 0.966, 0], [0.6901, 0.3179, -0.2434, 0.952, 0], [0.2836, 0.3162, -0.2301, 0.968, 0], [0.5191, 0.5505, 0.0008, 0.999, 0], [0.4709, 0.5543, -0.0007, 0.998, 0], [0.5071, 0.7358, 0.058, 0.88, 0], [0.4761, 0.731, 0.0491, 0.869, 0], [0.4971, 0.9002, 0.193, 0.925, 0], [0.4889, 0.8842, 0.1995, 0.881, 0], [0.4883, 0.929, 0.1986, 0.742, 0], [0.4859, 0.9018, 0.2075, 0.633, 0], [0.5007, 0.95, 0.0745, 0.919, 0], [0.4868, 0.9428, 0.0882, 0.881, 0]];
const REAL_HAND_R = [[0.4839, 0.4729, 0], [0.4686, 0.4607, -0.0318], [0.4383, 0.4595, -0.0433], [0.4101, 0.468, -0.0487], [0.3911, 0.4799, -0.0523], [0.4014, 0.4501, -0.0228], [0.361, 0.452, -0.0311], [0.335, 0.4545, -0.0395], [0.3141, 0.4557, -0.0455], [0.397, 0.4604, -0.0097], [0.3592, 0.4595, -0.0156], [0.3344, 0.4589, -0.0225], [0.3145, 0.4571, -0.0277], [0.3968, 0.4691, 0.0006], [0.3645, 0.4671, -0.0038], [0.3429, 0.4661, -0.0086], [0.3261, 0.4638, -0.0119], [0.4003, 0.4768, 0.008], [0.3743, 0.4761, 0.0054], [0.3581, 0.4764, 0.0039], [0.346, 0.4766, 0.0028]];
const REAL_FACE_478 = [[0.497, 0.5229, -0.0164], [0.496, 0.4969, -0.029], [0.4963, 0.5052, -0.0156], [0.4912, 0.4737, -0.0211], [0.4958, 0.4894, -0.0308], [0.4957, 0.4802, -0.0283], [0.4959, 0.4578, -0.013], [0.4554, 0.4544, 0.0092], [0.4957, 0.437, -0.0089], [0.4957, 0.4269, -0.0095], [0.4956, 0.396, -0.0019], [0.497, 0.5258, -0.0157], [0.497, 0.5288, -0.0138], [0.4969, 0.5312, -0.0107], [0.497, 0.5319, -0.0107], [0.4969, 0.5349, -0.011], [0.4969, 0.5386, -0.0123], [0.4968, 0.5425, -0.0118], [0.497, 0.5511, -0.0071], [0.4961, 0.5011, -0.0263], [0.4915, 0.5016, -0.0189], [0.4358, 0.4266, 0.0372], [0.4727, 0.4594, 0.0031], [0.4671, 0.4603, 0.0037], [0.4614, 0.4605, 0.0053], [0.453, 0.457, 0.01], [0.4772, 0.4576, 0.0038], [0.463, 0.4386, 0.0014], [0.4697, 0.4398, 0.0014], [0.4568, 0.4397, 0.0033], [0.4529, 0.4428, 0.0057], [0.4493, 0.4617, 0.0127], [0.4764, 0.5622, -0.0013], [0.4532, 0.4535, 0.011], [0.4337, 0.4583, 0.0379], [0.4428, 0.456, 0.0185], [0.47, 0.4918, -0.0028], [0.4909, 0.5214, -0.0156], [0.4917, 0.5289, -0.013], [0.4851, 0.5247, -0.0124], [0.4811, 0.5282, -0.0088], [0.4872, 0.5298, -0.011], [0.4835, 0.5312, -0.0077], [0.473, 0.5399, -0.0013], [0.4915, 0.4968, -0.0285], [0.4907, 0.4895, -0.03], [0.4455, 0.4349, 0.0079], [0.4805, 0.4729, -0.0033], [0.4812, 0.4958, -0.0148], [0.4808, 0.4919, -0.013], [0.4533, 0.4912, 0.0043], [0.4909, 0.4809, -0.0264], [0.4579, 0.4269, -0.0019], [0.4505, 0.4294, 0.0027], [0.4421, 0.4139, 0.0265], [0.4835, 0.4339, -0.007], [0.4755, 0.4432, 0.0029], [0.469, 0.5333, 0.0006], [0.439, 0.5319, 0.0496], [0.4853, 0.5001, -0.0129], [0.4888, 0.5023, -0.0137], [0.4768, 0.5344, -0.0005], [0.4779, 0.534, -0.0022], [0.4476, 0.4243, 0.0057], [0.4813, 0.4994, -0.0118], [0.4684, 0.4278, -0.0052], [0.4673, 0.4211, -0.006], [0.4646, 0.3986, 0.0053], [0.4448, 0.4197, 0.0145], [0.4662, 0.4103, -0.0008], [0.4422, 0.4316, 0.0125], [0.439, 0.4298, 0.0241], [0.4912, 0.5253, -0.015], [0.4862, 0.5274, -0.0121], [0.4823, 0.5296, -0.0088], [0.4865, 0.5017, -0.0118], [0.4774, 0.5342, -0.0015], [0.4795, 0.535, -0.0049], [0.4787, 0.5338, -0.0024], [0.4866, 0.4971, -0.0204], [0.4844, 0.5322, -0.0065], [0.4881, 0.5313, -0.0084], [0.4923, 0.5311, -0.0101], [0.4902, 0.551, -0.0069], [0.491, 0.5421, -0.0115], [0.4912, 0.5381, -0.0119], [0.4916, 0.5347, -0.0105], [0.4923, 0.5317, -0.0102], [0.4843, 0.5326, -0.0067], [0.4833, 0.5341, -0.0074], [0.4823, 0.5361, -0.0084], [0.4815, 0.5383, -0.0076], [0.4752, 0.5196, -0.0069], [0.433, 0.4927, 0.0597], [0.4962, 0.5035, -0.0193], [0.4816, 0.5332, -0.0044], [0.4806, 0.5342, -0.0048], [0.4898, 0.5051, -0.0141], [0.4832, 0.504, -0.0081], [0.4893, 0.5038, -0.014], [0.475, 0.4774, -0.0014], [0.4659, 0.4824, 0.0003], [0.4801, 0.4956, -0.01], [0.4514, 0.4043, 0.0151], [0.4535, 0.4129, 0.0064], [0.4557, 0.4206, -0.0006], [0.4775, 0.5441, -0.004], [0.4816, 0.4239, -0.0089], [0.4802, 0.4109, -0.005], [0.479, 0.3963, -0.0006], [0.4563, 0.4595, 0.0078], [0.444, 0.4666, 0.0157], [0.4799, 0.4556, 0.0045], [0.4478, 0.4461, 0.0105], [0.4841, 0.4682, -0.0052], [0.4833, 0.4926, -0.0201], [0.4388, 0.4727, 0.0213], [0.4478, 0.472, 0.0104], [0.4549, 0.4748, 0.0051], [0.4657, 0.4736, 0.0026], [0.4738, 0.4703, 0.0013], [0.4796, 0.4669, -0.0001], [0.4908, 0.4593, -0.0106], [0.4405, 0.4887, 0.0198], [0.4436, 0.4448, 0.0133], [0.4934, 0.5009, -0.026], [0.4816, 0.4803, -0.0058], [0.4313, 0.4584, 0.057], [0.484, 0.4631, -0.0007], [0.4797, 0.4963, -0.0045], [0.4504, 0.4526, 0.0121], [0.4833, 0.4879, -0.0179], [0.4351, 0.5116, 0.0562], [0.4795, 0.4534, 0.006], [0.4867, 0.4835, -0.0232], [0.4513, 0.5485, 0.0195], [0.4506, 0.5583, 0.0288], [0.4347, 0.491, 0.0397], [0.4449, 0.5389, 0.0269], [0.436, 0.443, 0.0326], [0.4742, 0.5699, 0.0019], [0.4943, 0.5033, -0.0189], [0.477, 0.4861, -0.0038], [0.4385, 0.4571, 0.0238], [0.4617, 0.4557, 0.0058], [0.4667, 0.4557, 0.0044], [0.4787, 0.5365, -0.004], [0.4421, 0.5043, 0.021], [0.4841, 0.5797, 0.003], [0.4665, 0.5722, 0.0138], [0.4589, 0.5669, 0.0204], [0.4956, 0.4116, -0.0064], [0.4963, 0.5806, 0.0013], [0.4712, 0.4551, 0.004], [0.4754, 0.454, 0.0047], [0.4781, 0.4536, 0.0059], [0.4399, 0.4433, 0.0191], [0.4757, 0.4535, 0.0039], [0.4714, 0.4544, 0.003], [0.4669, 0.4548, 0.0034], [0.462, 0.4548, 0.0048], [0.4582, 0.4544, 0.0066], [0.4326, 0.4409, 0.0485], [0.4581, 0.4551, 0.0076], [0.4965, 0.5116, -0.0147], [0.4804, 0.5151, -0.0094], [0.4851, 0.4986, -0.0148], [0.4898, 0.5119, -0.0141], [0.4959, 0.4483, -0.0088], [0.4584, 0.5575, 0.0136], [0.4659, 0.564, 0.0079], [0.4844, 0.574, -0.0035], [0.4444, 0.5476, 0.0397], [0.4782, 0.4532, 0.0052], [0.4875, 0.4704, -0.0128], [0.4963, 0.5748, -0.005], [0.4746, 0.5766, 0.0074], [0.4367, 0.5082, 0.0382], [0.488, 0.532, -0.0086], [0.487, 0.5342, -0.0092], [0.4863, 0.5371, -0.0105], [0.4856, 0.5406, -0.0101], [0.4831, 0.5483, -0.0063], [0.4806, 0.5325, -0.0048], [0.4794, 0.5321, -0.0048], [0.4784, 0.5314, -0.0047], [0.4714, 0.5259, -0.0033], [0.4497, 0.5078, 0.0097], [0.4875, 0.4633, -0.0076], [0.4839, 0.4479, 0.002], [0.4804, 0.4489, 0.0042], [0.4817, 0.533, -0.0042], [0.4484, 0.5269, 0.0171], [0.4897, 0.4487, -0.0051], [0.4796, 0.5551, -0.0036], [0.4957, 0.4726, -0.0229], [0.4909, 0.4669, -0.0165], [0.4957, 0.4656, -0.0178], [0.4846, 0.4818, -0.0131], [0.4964, 0.5672, -0.0078], [0.4967, 0.5586, -0.0073], [0.4882, 0.5582, -0.0062], [0.4668, 0.543, 0.0022], [0.4747, 0.5022, -0.0034], [0.4725, 0.5502, -0.0007], [0.4615, 0.5008, -0.0008], [0.4694, 0.5097, -0.003], [0.457, 0.5134, 0.0031], [0.4859, 0.5666, -0.0061], [0.4821, 0.4861, -0.0091], [0.461, 0.5486, 0.0075], [0.4685, 0.5561, 0.0036], [0.4624, 0.5341, 0.0035], [0.4433, 0.5177, 0.0223], [0.455, 0.535, 0.0092], [0.4395, 0.5245, 0.035], [0.4651, 0.52, -0.0007], [0.4847, 0.4752, -0.0091], [0.485, 0.4958, -0.0214], [0.4828, 0.4981, -0.0155], [0.4866, 0.4905, -0.0252], [0.479, 0.4402, 0.0004], [0.4692, 0.4349, -0.0004], [0.4609, 0.4338, 0.0001], [0.4542, 0.4355, 0.0025], [0.4497, 0.4394, 0.0061], [0.4472, 0.454, 0.0143], [0.4334, 0.4745, 0.0391], [0.4524, 0.4648, 0.0097], [0.4585, 0.4669, 0.0062], [0.4662, 0.4665, 0.0039], [0.4733, 0.4646, 0.0027], [0.4787, 0.4619, 0.0026], [0.4823, 0.4597, 0.0023], [0.432, 0.4753, 0.0603], [0.4833, 0.5004, -0.0128], [0.4876, 0.4769, -0.0173], [0.488, 0.4958, -0.0257], [0.4908, 0.4999, -0.0238], [0.4882, 0.4973, -0.0231], [0.4847, 0.5029, -0.0111], [0.4916, 0.5005, -0.0252], [0.4926, 0.5026, -0.0189], [0.4816, 0.4533, 0.0051], [0.485, 0.4557, 0.0017], [0.4872, 0.4577, -0.0022], [0.4555, 0.454, 0.0085], [0.4505, 0.447, 0.0089], [0.5003, 0.4737, -0.0213], [0.5381, 0.4548, 0.008], [0.5009, 0.5017, -0.019], [0.5601, 0.4273, 0.0353], [0.5203, 0.4597, 0.0023], [0.526, 0.4607, 0.0027], [0.5319, 0.4608, 0.0042], [0.5405, 0.4573, 0.0087], [0.5156, 0.4578, 0.0031], [0.53, 0.4387, 0.0003], [0.5232, 0.44, 0.0006], [0.5364, 0.4399, 0.0021], [0.5406, 0.4431, 0.0044], [0.5446, 0.4618, 0.0112], [0.5167, 0.5621, -0.0018], [0.5403, 0.4537, 0.0097], [0.5609, 0.4584, 0.0361], [0.5513, 0.4561, 0.017], [0.523, 0.492, -0.0038], [0.5033, 0.5212, -0.0158], [0.5024, 0.5287, -0.0132], [0.5092, 0.5243, -0.0129], [0.5134, 0.5277, -0.0095], [0.507, 0.5296, -0.0114], [0.5108, 0.5308, -0.0082], [0.521, 0.5397, -0.0022], [0.5004, 0.4968, -0.0286], [0.501, 0.4897, -0.0301], [0.5483, 0.4353, 0.0064], [0.5118, 0.4731, -0.0039], [0.5113, 0.496, -0.0152], [0.5115, 0.4922, -0.0135], [0.5402, 0.4913, 0.0028], [0.5004, 0.4808, -0.0266], [0.5349, 0.4268, -0.0031], [0.5429, 0.4297, 0.0013], [0.5533, 0.4145, 0.0248], [0.5085, 0.4338, -0.0075], [0.5174, 0.4433, 0.0023], [0.525, 0.5328, -0.0006], [0.5535, 0.5304, 0.0479], [0.5071, 0.5004, -0.0133], [0.5037, 0.5023, -0.0138], [0.5171, 0.534, -0.0015], [0.5158, 0.5336, -0.0031], [0.5459, 0.4246, 0.0042], [0.5113, 0.4996, -0.0123], [0.5239, 0.4276, -0.006], [0.525, 0.421, -0.0068], [0.5283, 0.3991, 0.0043], [0.5494, 0.4201, 0.013], [0.5261, 0.4106, -0.0016], [0.5517, 0.4321, 0.0115], [0.5556, 0.4305, 0.0225], [0.503, 0.5253, -0.0152], [0.5081, 0.5271, -0.0125], [0.5121, 0.5293, -0.0094], [0.5061, 0.5017, -0.0121], [0.5166, 0.5338, -0.0024], [0.5143, 0.5346, -0.0056], [0.5153, 0.5335, -0.0032], [0.5057, 0.4972, -0.0207], [0.5097, 0.5318, -0.007], [0.5062, 0.5312, -0.0088], [0.5018, 0.5311, -0.0103], [0.5036, 0.5507, -0.0071], [0.5028, 0.5418, -0.0117], [0.5027, 0.538, -0.0121], [0.5024, 0.5344, -0.0106], [0.5018, 0.5317, -0.0103], [0.5098, 0.5322, -0.0071], [0.5107, 0.5336, -0.0078], [0.5116, 0.5356, -0.0089], [0.5125, 0.5378, -0.0082], [0.5185, 0.5194, -0.0077], [0.561, 0.4923, 0.0577], [0.5125, 0.5329, -0.0051], [0.5132, 0.5338, -0.0055], [0.5028, 0.5049, -0.0143], [0.5095, 0.5041, -0.0085], [0.5032, 0.5038, -0.0141], [0.5177, 0.4775, -0.0022], [0.5273, 0.4825, -0.0008], [0.5125, 0.4958, -0.0105], [0.543, 0.4049, 0.0137], [0.5399, 0.4133, 0.0051], [0.5371, 0.4206, -0.0017], [0.5163, 0.5439, -0.0047], [0.5102, 0.4238, -0.0093], [0.5115, 0.4111, -0.0054], [0.5129, 0.3965, -0.0011], [0.5372, 0.4596, 0.0066], [0.55, 0.4667, 0.0142], [0.513, 0.4559, 0.0039], [0.5461, 0.4465, 0.0091], [0.5079, 0.4684, -0.0057], [0.5087, 0.4927, -0.0205], [0.5555, 0.4727, 0.0199], [0.546, 0.472, 0.0089], [0.5387, 0.4749, 0.0037], [0.5278, 0.4737, 0.0015], [0.5193, 0.4705, 0.0005], [0.5131, 0.4671, -0.0007], [0.5008, 0.4593, -0.0109], [0.5534, 0.4888, 0.018], [0.5502, 0.4452, 0.0118], [0.4987, 0.5008, -0.0261], [0.5109, 0.4805, -0.0064], [0.5638, 0.4584, 0.0548], [0.5086, 0.4633, -0.0012], [0.5131, 0.4966, -0.0051], [0.5431, 0.4528, 0.0107], [0.5087, 0.488, -0.0183], [0.5582, 0.5109, 0.0544], [0.5134, 0.4538, 0.0054], [0.5049, 0.4836, -0.0235], [0.5414, 0.5477, 0.0181], [0.5414, 0.5567, 0.0274], [0.5591, 0.4907, 0.0379], [0.5475, 0.5377, 0.0254], [0.5587, 0.4434, 0.031], [0.5187, 0.5698, 0.0012], [0.4981, 0.5032, -0.019], [0.5158, 0.4863, -0.0045], [0.5556, 0.4572, 0.0225], [0.5313, 0.4559, 0.0047], [0.5263, 0.456, 0.0034], [0.5153, 0.5358, -0.0048], [0.5517, 0.5041, 0.0191], [0.5085, 0.5797, 0.0026], [0.526, 0.5719, 0.0129], [0.5334, 0.5659, 0.0192], [0.5215, 0.4554, 0.0032], [0.5174, 0.4544, 0.004], [0.5148, 0.4538, 0.0053], [0.5544, 0.4438, 0.0174], [0.5174, 0.4539, 0.0032], [0.5219, 0.4549, 0.0021], [0.5268, 0.4555, 0.0024], [0.5315, 0.4554, 0.0037], [0.5354, 0.455, 0.0054], [0.5632, 0.4412, 0.0465], [0.5351, 0.4555, 0.0064], [0.5129, 0.515, -0.0099], [0.5073, 0.4989, -0.0152], [0.5034, 0.5118, -0.0144], [0.5342, 0.5567, 0.0124], [0.5267, 0.5636, 0.0071], [0.5083, 0.5741, -0.0039], [0.5477, 0.5459, 0.038], [0.5148, 0.4535, 0.0045], [0.5041, 0.4706, -0.0132], [0.518, 0.5765, 0.0067], [0.5564, 0.5078, 0.0364], [0.5063, 0.5317, -0.0088], [0.5071, 0.5339, -0.0094], [0.5079, 0.5369, -0.0108], [0.5083, 0.5401, -0.0104], [0.5108, 0.548, -0.0068], [0.5136, 0.5324, -0.0055], [0.5147, 0.5317, -0.0056], [0.5159, 0.5311, -0.0056], [0.5227, 0.5258, -0.0043], [0.544, 0.5078, 0.0081], [0.5043, 0.4634, -0.0079], [0.5087, 0.448, 0.0016], [0.5125, 0.449, 0.0036], [0.5122, 0.5327, -0.0049], [0.5447, 0.5265, 0.0155], [0.5024, 0.4489, -0.0054], [0.5138, 0.5549, -0.0041], [0.5006, 0.4669, -0.0167], [0.5075, 0.4818, -0.0134], [0.5052, 0.5583, -0.0065], [0.527, 0.5426, 0.0011], [0.5183, 0.5024, -0.0041], [0.521, 0.5498, -0.0015], [0.532, 0.501, -0.0021], [0.5242, 0.5098, -0.004], [0.5367, 0.5134, 0.0016], [0.5072, 0.5667, -0.0065], [0.5103, 0.4863, -0.0096], [0.5321, 0.5482, 0.0063], [0.5246, 0.5557, 0.0028], [0.5313, 0.5336, 0.0022], [0.5499, 0.5172, 0.0206], [0.5384, 0.5346, 0.0077], [0.5531, 0.5235, 0.0333], [0.5287, 0.5199, -0.0019], [0.5073, 0.4753, -0.0095], [0.507, 0.4958, -0.0217], [0.5095, 0.4984, -0.0159], [0.5052, 0.4906, -0.0255], [0.5138, 0.4402, -0.0001], [0.5236, 0.4348, -0.0012], [0.5321, 0.4339, -0.001], [0.5391, 0.4357, 0.0012], [0.5438, 0.4397, 0.0047], [0.5465, 0.4542, 0.0129], [0.5608, 0.4745, 0.0372], [0.5414, 0.465, 0.0083], [0.535, 0.467, 0.005], [0.5272, 0.4668, 0.0029], [0.5197, 0.4648, 0.0019], [0.5141, 0.4621, 0.002], [0.5103, 0.4599, 0.0018], [0.5627, 0.4751, 0.0582], [0.5092, 0.5006, -0.0133], [0.5041, 0.4769, -0.0176], [0.504, 0.4958, -0.026], [0.5014, 0.4998, -0.0239], [0.5039, 0.4974, -0.0234], [0.5079, 0.503, -0.0115], [0.5004, 0.5004, -0.0253], [0.4998, 0.5028, -0.019], [0.5111, 0.4536, 0.0046], [0.5075, 0.4559, 0.0013], [0.5053, 0.4579, -0.0026], [0.5381, 0.4545, 0.0073], [0.5433, 0.4473, 0.0076], [0.4683, 0.4546, 0.005], [0.4729, 0.4545, 0.005], [0.4683, 0.4495, 0.005], [0.4637, 0.4545, 0.005], [0.4683, 0.4596, 0.005], [0.5253, 0.4553, 0.0049], [0.5298, 0.4555, 0.0048], [0.5256, 0.4501, 0.0048], [0.5207, 0.4548, 0.0048], [0.5248, 0.4603, 0.0048]];

// ------------------------------------------------------------ 53: MediaPipe --
{
  const toLm = (rows) => rows.map(([x, y, z, visibility, presence]) => ({ x, y, z, visibility, presence }));
  // 1. Bug presence=0: visibility 0,95 + presence 0 -> confidence phai = 0,95
  //    (truoc fix: (0,95+0)/2 = 0,475).
  const synth = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95, presence: 0 }));
  const a = analyzeLandmarkConfidence(synth);
  check('53 presence=0: meanConfidence = visibility (0,95), khong bi chia doi', a.available && Math.abs(a.meanConfidence - 0.95) < 0.001,
    `mean=${a.meanConfidence} (truoc fix 0,475)`);
  // 2. Landmark THAT frame 0: meanVis 0,951, presence 0 het -> mean 0,951.
  const real = analyzeLandmarkConfidence(toLm(REAL_FRAME0));
  check('53 landmark that: meanConfidence 0,951 = meanVis, lowJoints 0', real.available && Math.abs(real.meanConfidence - 0.951) < 0.002 && real.lowJoints.length === 0,
    `mean=${real.meanConfidence} low=${real.lowJoints.length} (truoc fix 0,476 / 28)`);
  // 3. recoverMissingJoints tren joint frame that: khong con "thieu" gia.
  const jf = [{ time: 0.2, joints: landmarksToJoints(toLm(REAL_FRAME0), { heightM: 1.7, imageWidth: 1280, imageHeight: 720 }).joints,
    confidences: landmarksToJoints(toLm(REAL_FRAME0), { heightM: 1.7, imageWidth: 1280, imageHeight: 720 }).confidences }];
  const rec = recoverMissingJoints(jf, { minConfidence: 0.5, maxGap: 5 });
  check('53 recover tren du lieu that: unrecoverable 0 (truoc fix 19)', rec.unrecoverable.length === 0,
    `unrecoverable=${rec.unrecoverable.length} recovered=${rec.recoveredJoints}`);
  // 4. Presence that su duoc dien (> 0) van average nhu cu.
  const both = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9, presence: 0.7 }));
  const ab = analyzeLandmarkConfidence(both);
  check('53 presence>0: van average (0,9+0,7)/2 = 0,8', ab.available && Math.abs(ab.meanConfidence - 0.8) < 0.001,
    `mean=${ab.meanConfidence}`);
  // 5. Loader tay/mat: node -> available:false; CDN dung host + .task.
  const hl = await loadHandLandmarker();
  check('53 loadHandLandmarker node: available:false', hl.available === false, hl.reason ?? '');
  const fl = await loadFaceLandmarker();
  check('53 loadFaceLandmarker node: available:false', fl.available === false, fl.reason ?? '');
  check('53 CDN tay/mat: storage.googleapis + .task',
    HAND_LANDMARKER_CDN.modelAssetPath.endsWith('hand_landmarker.task')
    && HAND_LANDMARKER_CDN.modelAssetPath.includes('storage.googleapis.com')
    && FACE_LANDMARKER_CDN.modelAssetPath.endsWith('face_landmarker.task')
    && FACE_LANDMARKER_CDN.modelAssetPath.includes('storage.googleapis.com'));
  // 6. Tay THAT (HandLandmarker 21 diem): curl khop module 57.
  const h = analyzeHandLandmarks(REAL_HAND_R, { handedness: { categoryName: 'Right', score: 0.698 } });
  check('53 tay that: index curl 27,6° / thumb 81,9° / spread 9,8°', h.available
    && Math.abs(h.fingers.index.curlDeg - 27.6) < 0.2 && Math.abs(h.fingers.thumb.curlDeg - 81.9) < 0.2
    && Math.abs(h.spreadDeg - 9.8) < 0.2,
    `index=${h.fingers?.index?.curlDeg}° thumb=${h.fingers?.thumb?.curlDeg}° spread=${h.spreadDeg}°`);
  // 7. Tay gia: ngon thang -> curl ~0; ngon gap 90° -> curl lon.
  const straight = Array.from({ length: 21 }, (_, i) => [0.02 * i, 0, 0]);
  const hs = analyzeHandLandmarks(straight);
  check('53 tay gia thang: moi ngon curl ~0°', hs.available && Object.values(hs.fingers).every((f) => Math.abs(f.curlDeg) < 0.5),
    `index=${hs.fingers.index.curlDeg}°`);
  const curled = JSON.parse(JSON.stringify(straight));
  // Gap index 90° o pip: pip->dip len doc -Y thay vi +X.
  curled[7] = [0.12, -0.02, 0]; curled[8] = [0.12, -0.04, 0];
  const hc = analyzeHandLandmarks(curled);
  check('53 tay gia gap: index curl > 60°', hc.available && hc.fingers.index.curlDeg > 60,
    `index=${hc.fingers.index.curlDeg}°`);
  check('53 tay thieu diem -> available:false', analyzeHandLandmarks([[0, 0, 0]]).available === false);
  // 8. Mat THAT (FaceLandmarker 478 diem, don vi chuan hoa).
  const f = analyzeFaceLandmarks(REAL_FACE_478);
  check('53 mat that: 478 diem, mieng 0,0403 / mat 0,0871 / aperture < 0,005 (nham)', f.available
    && f.landmarkCount === 478 && Math.abs(f.mouthWidth - 0.0403) < 0.001
    && Math.abs(f.eyeDistance - 0.0871) < 0.001 && f.eyeApertureLeft < 0.005 && f.eyeApertureRight < 0.005,
    `mieng=${f.mouthWidth} mat=${f.eyeDistance} aperture L/R=${f.eyeApertureLeft}/${f.eyeApertureRight}`);
  check('53 mat thieu diem -> available:false', analyzeFaceLandmarks([[0, 0, 0]]).available === false);
}

// ------------------------------------------------------- 48: CPU-skinned ----
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function matT(tx, ty, tz) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1]; }
function matRz(deg) { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
function matMul(a, b) { const o = new Array(16).fill(0); for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + row] * b[col * 4 + k]; o[col * 4 + row] = s; } return o; }
// Hop 2 xuong: x 0..0,2 (12 dinh), xuong 1 gap +90° quanh Z tai x=0,1.
function makeArmMesh(matrixWorld = I4) {
  const pos = new Float32Array([
    0, -0.01, -0.01, 0.1, -0.01, -0.01, 0.2, -0.01, -0.01,
    0, 0.01, -0.01, 0.1, 0.01, -0.01, 0.2, 0.01, -0.01,
    0, -0.01, 0.01, 0.1, -0.01, 0.01, 0.2, -0.01, 0.01,
    0, 0.01, 0.01, 0.1, 0.01, 0.01, 0.2, 0.01, 0.01,
  ]);
  const idx = new Uint16Array([0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 6, 5, 3, 4, 5, 3, 5, 7, 4, 5, 8, 5, 9, 8, 5, 6, 9, 6, 10, 9, 7, 5, 9, 7, 9, 11, 8, 9, 10, 8, 10, 11, 0, 3, 1, 3, 7, 1, 2, 1, 7, 2, 7, 11]);
  const si = new Uint16Array(12 * 4), sw = new Float32Array(12 * 4);
  for (let vi = 0; vi < 12; vi++) { const b = pos[vi * 3] > 0.1 ? 1 : 0; si[vi * 4] = b; sw[vi * 4] = 1; }
  return {
    geometry: {
      attributes: {
        position: { array: pos, itemSize: 3, count: 12 },
        skinIndex: { array: si, itemSize: 4, count: 12 },
        skinWeight: { array: sw, itemSize: 4, count: 12 },
      },
      index: { array: idx },
    },
    matrixWorld: { elements: [...matrixWorld] },
    skeleton: {
      bones: [
        { name: 'bone0', matrixWorld: { elements: [...I4] } },
        { name: 'bone1', matrixWorld: { elements: matMul(matT(0.1, 0, 0), matMul(matRz(90), matT(-0.1, 0, 0))) } },
      ],
      boneInverses: [{ elements: [...I4] }, { elements: [...I4] }],
    },
  };
}
{
  const mesh = makeArmMesh();
  const rayO = [0.1, 0.05, 0.05], rayD = [0, 0, -1];
  // 1. Bind-pose raycast (cach three r187 lam): TRUOT doan xa da gap.
  const bindHit = raycastSkinnedTriangles(mesh.geometry.attributes.position.array, mesh.geometry.index.array, rayO, rayD);
  check('48 bind-pose raycast: TRUOT doan xa da gap 90° (hit=false)', bindHit.hit === false);
  // 2. Vi tri da skin: dinh xa (x=0,2) len y~0,1, x~0,09-0,11.
  const sk = computeSkinnedPositions(mesh);
  const distalOk = [2, 5, 8, 11].every((vi) => Math.abs(sk[vi * 3 + 1] - 0.1) < 0.001 && Math.abs(sk[vi * 3] - 0.1) <= 0.011);
  check('48 computeSkinnedPositions: 4 dinh xa ve [~0,1, 0,1, ±0,01]', distalOk,
    `v2=[${sk[6].toFixed(2)}, ${sk[7].toFixed(2)}, ${sk[8].toFixed(2)}] v11=[${sk[33].toFixed(2)}, ${sk[34].toFixed(2)}, ${sk[35].toFixed(2)}]`);
  check('48 computeSkinnedPositions: dinh gan giu nguyen bind', approx(sk[0], 0) && approx(sk[1], -0.01) && approx(sk[2], -0.01));
  // 3. CPU-skinned raycast: TRUNG tai [0,1, 0,05, 0,01].
  const cpuHit = raycastSkinnedMesh(mesh, rayO, rayD);
  check('48 CPU-skinned raycast: TRUNG doan xa da gap', cpuHit.hit === true
    && Math.abs(cpuHit.point[0] - 0.1) < 0.001 && Math.abs(cpuHit.point[1] - 0.05) < 0.001 && Math.abs(cpuHit.point[2] - 0.01) < 0.001,
    `point=[${cpuHit.point?.map((v) => +v.toFixed(3))}] face=${cpuHit.faceIndex}`);
  // 4. Ve bang tia CPU-skinned: ve DUNG 4/4 dinh xa; bind-pose ve cung diem
  //    khong trung dinh xa nao (ve nham doan giua).
  const r1 = paintWeightsAtRaySkinned(mesh, rayO, rayD, 'bone0', { radius: 0.08, strength: 1, boneNames: ['bone0', 'bone1'] });
  const paintedIdx = r1.painted.map((p) => p.vertexIndex);
  check('48 paint CPU-skinned: trung 4/4 dinh xa (2,5,8,11)', r1.hit === true && [2, 5, 8, 11].every((v) => paintedIdx.includes(v)),
    `painted=[${paintedIdx}] affected=${r1.affected}`);
  const mesh2 = makeArmMesh();
  const r0 = paintWeightsAtPoint(mesh2, [0.1, 0.05, 0.01], 'bone0', { radius: 0.08, strength: 1, boneNames: ['bone0', 'bone1'] });
  const bindPainted = r0.painted.map((p) => p.vertexIndex);
  check('48 paint bind-pose cung diem: 0 dinh xa (ve nham doan giua)', [2, 5, 8, 11].every((v) => !bindPainted.includes(v)),
    `bind painted=[${bindPainted}]`);
  // 5. matrixWorld dich +1 X: tia dich theo, hit x~1,1.
  const meshT = makeArmMesh(matT(1, 0, 0));
  const hitT = raycastSkinnedMesh(meshT, [1.1, 0.05, 0.05], [0, 0, -1]);
  check('48 matrixWorld dich +1X: hit x~1,1', hitT.hit === true && Math.abs(hitT.point[0] - 1.1) < 0.001,
    `point=[${hitT.point?.map((v) => +v.toFixed(3))}]`);
  // 6. Loi ro: khong skeleton -> throw; index null van raycast duoc.
  const noSkel = makeArmMesh(); delete noSkel.skeleton;
  let threw = false;
  try { computeSkinnedPositions(noSkel); } catch { threw = true; }
  check('48 khong skeleton: throw ro rang', threw);
  const noIdx = raycastSkinnedTriangles(mesh.geometry.attributes.position.array, null, [0.05, 0, 0.05], [0, 0, -1]);
  check('48 raycast khong index: van tinh duoc (hit/miss ro)', typeof noIdx.hit === 'boolean');
  // 7. paintWeightsAtPointer + cpuSkinning:true qua raycaster gia: three
  //    intersectObject TRUOT (bind) nhung CPU-skinned van TRUNG + ve dung.
  const mesh3 = makeArmMesh();
  const fakeRaycaster = {
    ray: null,
    setFromCamera() { this.ray = { origin: { x: 0.1, y: 0.05, z: 0.05 }, direction: { x: 0, y: 0, z: -1 } }; },
    intersectObject() { return []; }, // three r187: bind pose -> truot
  };
  const rp = paintWeightsAtPointer(mesh3, fakeRaycaster, { x: 0, y: 0 }, null, 'bone0',
    { radius: 0.08, strength: 1, boneNames: ['bone0', 'bone1'], cpuSkinning: true });
  check('48 pointer cpuSkinning: hit=true, ve trung dinh xa du raycaster truot', rp.hit === true && rp.cpuSkinned === true
    && [2, 5, 8, 11].every((v) => rp.painted.map((p) => p.vertexIndex).includes(v)),
    `hit=${rp.hit} painted=[${rp.painted.map((p) => p.vertexIndex)}]`);
  const mesh4 = makeArmMesh();
  const rp0 = paintWeightsAtPointer(mesh4, fakeRaycaster, { x: 0, y: 0 }, null, 'bone0',
    { radius: 0.08, strength: 1, boneNames: ['bone0', 'bone1'] });
  check('48 pointer khong cpuSkinning: hit=false (giu hanh vi cu)', rp0.hit === false);
}

// ------------------------------------------------------- 47 + 70: fingertip --
{
  const profile = extendHumanProfile(getHumanProfile());
  const basePose = () => {
    const pose = {};
    for (const b of profile.bones) pose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
    return pose;
  };
  const tipR = fingertipEndPos(profile, basePose(), 'R', 'index');
  const shellTarget = [tipR[0], tipR[1] + 0.02, tipR[2] + 0.01];
  // 1. Baseline cu (module 57, khoa lai): shell 10,2 mm, reached=false.
  const old = solveFingertipIK(profile, basePose(), 'R', 'index', shellTarget);
  check('70 baseline cu: shell residual 10,2 mm, reached=false', old.reached === false && Math.abs(old.residualM * 1000 - 10.2) < 0.2,
    `old=${(old.residualM * 1000).toFixed(1)} mm`);
  // 2. Moi (module 70): shell < 5 mm, reached=true, gan san oracle.
  const nw = solveFingertipIk2Axis(profile, basePose(), 'R', 'index', shellTarget);
  check('70 shell: residual 2,4 mm (< 5 mm), reached=true', nw.reached === true && nw.residualM < 0.005,
    `new=${(nw.residualM * 1000).toFixed(1)} mm iter=${nw.iterations} curl=[${nw.curlDeg}] spread=[${nw.spreadDeg}]`);
  check('70 shell: cach san vat ly oracle ≤ 1,5 mm', (nw.residualM - nw.oracleResidualM) * 1000 <= 1.5,
    `new=${(nw.residualM * 1000).toFixed(1)} oracle=${(nw.oracleResidualM * 1000).toFixed(1)} mm`);
  // 3. Oracle (module 47): muc tieu shell nam NGOAI tam toi da 2,1 mm.
  check('47 oracle shell: reachable=false, san 2,1 mm (muc tieu ngoai tam)', nw.oracleReachable === false && Math.abs(nw.oracleResidualM * 1000 - 2.1) < 0.3,
    `oracle=${(nw.oracleResidualM * 1000).toFixed(1)} mm`);
  // 4. In-plane: moi khong te hon cu qua 0,5 mm.
  const inPlane = [tipR[0], tipR[1] + 0.02, tipR[2]];
  const oldIp = solveFingertipIK(profile, basePose(), 'R', 'index', inPlane);
  const newIp = solveFingertipIk2Axis(profile, basePose(), 'R', 'index', inPlane);
  check('70 in-plane: khong tut (moi ≤ cu + 0,5 mm)', newIp.residualM <= oldIp.residualM + 0.0005 && newIp.reached === true,
    `cu=${(oldIp.residualM * 1000).toFixed(1)} moi=${(newIp.residualM * 1000).toFixed(1)} mm`);
  // 5. Muc tieu xa (+Y 0,05 m): ca 2 deu reached=false, moi gan san oracle.
  const far = [tipR[0], tipR[1] + 0.05, tipR[2]];
  const newFar = solveFingertipIk2Axis(profile, basePose(), 'R', 'index', far);
  check('70 muc tieu xa: reached=false that, residual gan san oracle (≤ +1 mm)', newFar.reached === false
    && (newFar.residualM - newFar.oracleResidualM) * 1000 <= 1.0,
    `moi=${(newFar.residualM * 1000).toFixed(1)} oracle=${(newFar.oracleResidualM * 1000).toFixed(1)} mm`);
  // 6. Ngoai tam han (+Y 0,30 m): residual ~206 mm, oracle dong y.
  const oob = [tipR[0], tipR[1] + 0.30, tipR[2]];
  const newOob = solveFingertipIk2Axis(profile, basePose(), 'R', 'index', oob);
  check('70 ngoai tam han: residual ~206 mm, oracle dong y', newOob.reached === false
    && Math.abs(newOob.residualM * 1000 - 206.3) < 1 && Math.abs(newOob.oracleResidualM * 1000 - 206.3) < 1,
    `moi=${(newOob.residualM * 1000).toFixed(1)} oracle=${(newOob.oracleResidualM * 1000).toFixed(1)} mm`);
  // 7. Tay L (guong): muc tieu -Y +Z cung toi duoc.
  const tipL = fingertipEndPos(profile, basePose(), 'L', 'index');
  const newL = solveFingertipIk2Axis(profile, basePose(), 'L', 'index', [tipL[0], tipL[1] - 0.02, tipL[2] + 0.01]);
  check('70 tay L guong: residual < 5 mm, reached=true', newL.reached === true && newL.residualM < 0.005,
    `L=${(newL.residualM * 1000).toFixed(1)} mm spread=[${newL.spreadDeg}]`);
  // 8. Solver 47 truc tiep: chain toi duoc -> converged; chain khong toi -> that.
  const chain = fingerChain(profile, 'R', 'index');
  const w = fingertipEndPos(profile, basePose(), 'R', 'index');
  void w; void chain;
  const pts = [[1.01, 1.41, 0.04], [1.05, 1.41, 0.04], [1.08, 1.41, 0.04], [1.105, 1.41, 0.04], [1.125, 1.41, 0.04]];
  const lens = [0.04, 0.03, 0.025, 0.02];
  const c1 = solveFingertipChainIk(pts, [1.105, 1.43, 0.04], lens);
  check('47 chain toi duoc: converged, error < 1 mm', c1.converged === true && c1.error < 0.001,
    `error=${(c1.error * 1000).toFixed(2)} mm`);
  const c2 = solveFingertipChainIk(pts, [1.125, 1.43, 0.05], lens);
  check('47 chain shell: reachable=false, error ~2,1 mm', c2.reachable === false && Math.abs(c2.error * 1000 - 2.1) < 0.3,
    `error=${(c2.error * 1000).toFixed(1)} mm`);
}

console.log('');
console.log(`${pass} passed, ${fail} failed`);
if (fail > 0) { console.log(`FAILURES: ${failures.join(' | ')}`); process.exit(1); }
