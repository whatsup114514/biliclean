import fs from 'node:fs';
let p='docs/QA-REPORT.md'; let t=fs.readFileSync(p,'utf8');
const reps=[
 ['- 同理 `e2e/layout-regression.test.mjs` 的 v1.0.0 baseline proof 仍在 v1.0.4 上必须失败（1280 第 2 行差 22px、1440 差 40px）并已通过该 proof；v1.0.1 的 11 条布局回归在 v1.0.4 上全部通过。','- 同理 `e2e/layout-regression.test.mjs` 的 v1.0.0 baseline proof 仍在 v1.0.5 上必须失败（1280 第 2 行差 22px、1440 差 40px）并已通过该 proof；v1.0.1 的 11 条布局回归在 v1.0.5 上全部通过。'],
 ['全量 105/105 通过；旧 96 条全保留通过 |','v1.0.4 全量 105/105 通过；v1.0.5 回归仍通过（旧 96 条全保留通过） |'],
 ['v1.0.4 回归仍通过（v1.0.2 的 QA-D05/88 条及更早回归全部保留通过）','v1.0.4/v1.0.5 回归仍通过（v1.0.2 的 QA-D05/88 条及更早回归全部保留通过）'],
 ['v1.0.2 全量 88/88 通过；v1.0.4 回归仍通过','v1.0.2 全量 88/88 通过；v1.0.4/v1.0.5 回归仍通过'],
 ['已修复；v1.0.4 上 11 条布局回归 + v1.0.0 known-bad proof 仍通过','已修复；v1.0.5 上 11 条布局回归 + v1.0.0 known-bad proof 仍通过'],
 ['已修复；v1.0.4 回归通过','已修复；v1.0.5 回归通过'],
 ['已修复；v1.0.4 回归/静态检查通过','已修复；v1.0.5 回归/静态检查通过'],
 ['已修复；v1.0.4 popup 截图与断言通过','已修复；v1.0.5 popup 截图与断言通过']
];
for(const [a,b] of reps){ if(!t.includes(a)) console.log('MISSING:',a.slice(0,80)); t=t.split(a).join(b); }
fs.writeFileSync(p,t); console.log('done size',t.length);
