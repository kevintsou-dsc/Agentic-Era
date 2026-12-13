// 尋寶領獎卡核對工具：重算卡上的「密碼學防偽核對碼」，確認卡片確實出自解開彩蛋的人，而不是 P 圖。
// 注意：本腳本不存放任何暗號或彩蛋明文；暗號一律於執行時由環境變數帶入，勿寫入檔案或提交 Git。
//
// 用法（PowerShell，於專案根目錄）：
//   $env:EGG_PASS="觸發暗號"; node scripts/verify-egg-claim.mjs --ts "2026-12-14 00:22:24 (UTC+8)" --name "Kevin / DSC" --code DW26-XXXX-XXXX-XXXX
//   省略 --code 則只印出應有的核對碼；署名留空時與網站相同，以 READER 計算。
//
// 限制：防偽金鑰藏在密文裡，真正解開彩蛋的人也拿得到，因此本工具擋得住偽造的卡，
//       擋不住解開者自行竄改瀏覽器裡的首次解鎖時間。

import { readFileSync } from 'node:fs';
import { createHmac, webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const subtle = webcrypto.subtle;

// 與 src/scripts/egg.ts、scripts/encrypt-egg.mjs 相同的正規化規則
function normalizePassphrase(raw) {
  return String(raw ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_·・,，.。/／|｜+＋:：;；'"`「」『』（）()[\]【】]+/g, '');
}

function argVal(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

function readVault() {
  const src = readFileSync(fileURLToPath(new URL('../src/scripts/egg.ts', import.meta.url)), 'utf8');
  const block = src.match(/const VAULT = \{([\s\S]*?)\} as const;/);
  if (!block) throw new Error('在 src/scripts/egg.ts 找不到 VAULT 區塊。');
  const field = (k) => {
    const m = block[1].match(new RegExp(`${k}: '([^']+)'`));
    if (!m) throw new Error(`VAULT 缺少 ${k}。`);
    return Buffer.from(m[1], 'base64');
  };
  const iter = Number(block[1].match(/iterations: (\d+)/)?.[1] ?? 310000);
  return { iterations: iter, salt: field('salt'), iv: field('iv'), ct: field('ct') };
}

async function main() {
  const pass = normalizePassphrase(process.env.EGG_PASS ?? '');
  const ts = argVal('--ts');
  if (pass.length < 4 || !ts) {
    console.error('用法：$env:EGG_PASS="觸發暗號"; node scripts/verify-egg-claim.mjs --ts "<首次解鎖時間>" [--name "<署名>"] [--code DW26-XXXX-XXXX-XXXX]');
    process.exit(2);
  }

  const vault = readVault();
  const baseKey = await subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await subtle.deriveKey(
    { name: 'PBKDF2', salt: vault.salt, iterations: vault.iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv: vault.iv }, aesKey, vault.ct)));
  } catch {
    console.error('暗號不正確，無法解開密文。');
    process.exit(2);
  }

  // 與網站 signClaimCode 相同：HMAC-SHA-256(verifyKey, "DW26|時間|署名") 取前 6 位元組
  const who = (argVal('--name') ?? '').trim() || 'READER';
  const hex = createHmac('sha256', Buffer.from(payload.verifyKeyHex, 'hex'))
    .update(`DW26|${ts}|${who}`)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  const expected = `DW26-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;

  const given = argVal('--code');
  console.log(`首次解鎖時間：${ts}`);
  console.log(`領獎署名　　：${who}`);
  console.log(`應有核對碼　：${expected}`);
  if (given) {
    const ok = given.trim().toUpperCase() === expected;
    console.log(ok ? '✓ 相符：卡片出自解開彩蛋的瀏覽器。' : `✗ 不符：卡上為 ${given.trim().toUpperCase()}（請確認時間與署名是否逐字照抄）。`);
    process.exit(ok ? 0 : 1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
