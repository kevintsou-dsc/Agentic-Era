// 隱藏彩蛋密碼學封裝工具（PBKDF2-HMAC-SHA-256 + AES-256-GCM）
// 注意：本腳本不存放任何預設暗號或彩蛋明文，避免公開 Repo 外洩答案。
// 本機更換暗號用法（請於終端機帶入環境變數或參數，勿將明文寫入檔案並提交 Git）：
//   $env:EGG_PASS="你的新暗號"; $env:EGG_CLAIM="你的新通關密語"; node scripts/encrypt-egg.mjs --write
// 或自訂完整 JSON 載荷檔（置於 Repo 外）：
//   $env:EGG_PASS="你的新暗號"; node scripts/encrypt-egg.mjs --payload C:\temp\egg-payload.json --write

import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes, webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const subtle = webcrypto.subtle;
const ITERATIONS = 310000;

export function normalizePassphrase(raw) {
  return String(raw ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_·・,，.。/／|｜+＋:：;；'"`「」『』（）()[\]【】]+/g, '');
}

function argVal(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

async function deriveAesKey(normalizedPass, salt, usages) {
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey('raw', enc.encode(normalizedPass), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

async function main() {
  const rawPass = argVal('--pass') ?? process.env.EGG_PASS ?? '';
  const normPass = normalizePassphrase(rawPass);
  if (normPass.length < 4) {
    console.error('用法錯誤：請透過環境變數 EGG_PASS 或 --pass 提供至少 4 碼的觸發暗號（切勿寫死於程式碼中）。');
    process.exit(1);
  }

  const payloadPath = argVal('--payload') ?? process.env.EGG_PAYLOAD_FILE;
  const payloadInline = process.env.EGG_PAYLOAD_JSON;
  let payload;

  if (payloadPath) {
    payload = JSON.parse(readFileSync(payloadPath, 'utf8'));
  } else if (payloadInline) {
    payload = JSON.parse(payloadInline);
  } else {
    const claimPhrase = argVal('--claim') ?? process.env.EGG_CLAIM;
    if (!claimPhrase) {
      console.error('用法錯誤：請透過 EGG_CLAIM / --claim 指定通關密語，或以 --payload 指定 Repo 外的 JSON 載荷檔。');
      process.exit(1);
    }
    payload = {
      kicker: argVal('--kicker') ?? 'SECRET DIORAMA UNLOCKED · DECISION WISDOM 2026',
      title: argVal('--title') ?? '決策智慧 3D 立體微縮劇場',
      subtitle: argVal('--subtitle') ?? '恭喜解開尋寶謎題！可拖曳 360° 欣賞微縮劇場，並於右側下載專屬通關領獎卡。',
      plaques: {
        bookSpine: 'DECISION WISDOM 2026 · POP-UP EDITION',
        leftHouse: 'People 街屋',
        leftSub: 'People Chapter',
        centerArch: 'Model 拱樓',
        centerSub: 'Model Chapter',
        rightHouse: 'A.I 觀測站',
        rightSub: 'A.I Chapter',
        cardTitle: '人機雙臉譜',
        cardBackTitle: '尋寶通關紀念銘牌',
        cardBackPoem: '以真實理解為燈，照見品牌與人的距離。',
      },
      claimPhrase,
      claimBadge: argVal('--badge') ?? '內部分享會有獎徵答｜尋寶通關憑證',
      verifyKeyHex: randomBytes(32).toString('hex'),
      curatorSign: argVal('--sign') ?? '—— Kevin Tsou | DSC',
    };
  }

  if (!payload.verifyKeyHex) {
    payload.verifyKeyHex = randomBytes(32).toString('hex');
  }

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const encKey = await deriveAesKey(normPass, salt, ['encrypt']);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const ctBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, encKey, plainBytes);

  // 立即以獨立派生金鑰做解密往返驗證，確保密文 100% 可由瀏覽器 Web Crypto 還原
  const decKey = await deriveAesKey(normPass, salt, ['decrypt']);
  const checkBuf = await subtle.decrypt({ name: 'AES-GCM', iv }, decKey, ctBuf);
  const checkObj = JSON.parse(new TextDecoder().decode(checkBuf));
  if (checkObj.claimPhrase !== payload.claimPhrase) {
    throw new Error('解密往返驗證不一致');
  }

  const vault = {
    iterations: ITERATIONS,
    salt: Buffer.from(salt).toString('base64'),
    iv: Buffer.from(iv).toString('base64'),
    ct: Buffer.from(ctBuf).toString('base64'),
  };

  if (process.argv.includes('--write')) {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const target = join(root, 'src', 'scripts', 'egg.ts');
    const src = readFileSync(target, 'utf8');
    const block = `const VAULT = {\n  iterations: ${vault.iterations},\n  salt: '${vault.salt}',\n  iv: '${vault.iv}',\n  ct: '${vault.ct}',\n} as const;`;
    if (!/const VAULT = \{[\s\S]*?\} as const;/.test(src)) {
      console.error('在 src/scripts/egg.ts 找不到 VAULT 區塊，請確認檔案格式。');
      process.exit(1);
    }
    writeFileSync(target, src.replace(/const VAULT = \{[\s\S]*?\} as const;/, block), 'utf8');
    console.log('✓ 已更新 src/scripts/egg.ts 中的加密 VAULT（未寫入任何明文暗號）。');
  } else {
    console.log(JSON.stringify(vault, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
