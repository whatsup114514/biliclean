import crypto from 'node:crypto'; import fs from 'node:fs';
for (const f of ['artifacts/live-home.css','artifacts/live-home.html','fixtures/baselines/BiliClean-v1.0.0.zip']) console.log(f, crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), fs.statSync(f).size);
