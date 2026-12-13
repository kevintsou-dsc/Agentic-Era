// 隱藏尋寶彩蛋（PBKDF2-HMAC-SHA-256 + AES-256-GCM 真密碼學鎖定）：
// 1. 原始碼與打包產物不含任何觸發暗號明文、長度提示、快速雜湊預檢或彩蛋內文明文。
// 2. 使用者輸入之暗號經正規化後直接作為 PBKDF2（310,000 次迭代）金鑰派生來源，解開 AES-256-GCM 密文後，
//    方能取得「決策智慧 3D 立體微縮劇場」建築銘牌、致敬詩句、有獎徵答「專屬通關密語」與 HMAC 防偽簽章金鑰。
// 3. 如需更換暗號或通關密語，請於本機終端機以環境變數執行 scripts/encrypt-egg.mjs --write（勿將明文提交進 Git）。

import { copyText, download, isBlank, shareCanvas } from './share';

interface VaultPlaques {
  bookSpine: string;
  leftHouse: string;
  leftSub: string;
  centerArch: string;
  centerSub: string;
  rightHouse: string;
  rightSub: string;
  cardTitle: string;
  cardBackTitle: string;
  cardBackPoem: string;
}

interface VaultPayload {
  kicker: string;
  title: string;
  subtitle: string;
  plaques: VaultPlaques;
  claimPhrase: string;
  claimBadge: string;
  verifyKeyHex: string;
  curatorSign: string;
}

const VAULT = {
  iterations: 310000,
  salt: '5CdkC4P31BLaIsHO4hGuww==',
  iv: 'FDxUscE1qH/x2fWZ',
  ct: 'WhYfIk9cvC63VtHfb1y66foV7OraMKykHk8VRdbeYF7WMnGvWLAWI/xcRvow4kN828T+1yJs0+5SWd3wzp0hUnaVRJbEPuvLm/gs/kSczZorwFAwf8sFCZ2tTS/btmRd0+lmgeQF0ajntUMSvfon8lS6+ItviSqUF+AUfXZvahH+SPZYOKf3Ckg7HPCSYp0ylj92nen4ZcrTvui7WfmgHBbq625/jxrJDKVEhFEOwSy1gLk2m4ChQcCJ2LAhkB0qBfr7mQeCJCKCGOq7uLPQcjwwYUOYiGgS7UwrilxbwvxqSheRV/2W8cg+XONraZEhmZnhAWBzJXAr6WPzqmTng+V8jyKMWw0JfaDNRJnKBa+t2gBZ+vEV54NZkT+mfF2C/EcVQhjC+aeb+ZKL9eISv7kJ97vFlnkAEeXMjD2X3fCj6w8k7R5dulUjSD8TihkiwhJor9eucIPGScn9uyIG2ocwF3SPjLBm+FmU78BUA10eSpfpauES2EksNF2nLYE34Yf78qZLk0vBDsy66FD3el/OjE8iVGcFbZ2F4lcAbALQ/Eaf4G7n4L+jj+jsc+GSNzhPIRRch8gUgyHQq4dLG5+yMfUIh1/TthybHf5FXqTecNz58z/7vv8dr2jzWsReVXNU1LrBNJfTeuZywm+NYP9BG/C8Jxk+AW5oqbPBuyQF0JPzEycP4GG5poFCrDHPGIb0Qx0cUyTo19CuEsa3vzr/EPjMaNdk4k7PHFDZmLPGQGH1jkToyURsXy7CR2HR+YE8duUUpkNlWurSkIFVeXMzxgzHrqoIDjXlOqK+7scXH9JlAqZZTMrupiDBK7zCCVUQqdMXAoziM5tnlS8HYk6jGFR+Fyzfi16Yj1mqfkwT6aeNLOAceK/ocw+u6CJUIrqjw8gG5OqCCrdAudFNT1bb+F74ortsAyB8LbFGosNPPjGZ5sUnoJuSFbw6uyQqnlhNtY0snkF0UbzkV4Yw4CRFd+UkGyREOEiXMROkknXFkhigzx5+ZgL06hficSe2J+t/GKufZrOT2TWu9vZW08VumzLKIMFGA+ZjMHGSi93G5I5ajpy0Ylq/LinFHAVJIpc2Jy6dFXphbWQ8QiXp5v6TJ43SU2GfGX0pnD/WHv+D4WU/',
} as const;

const TS_STORAGE_KEY = 'dw-egg-ts-v2';
const DEG = Math.PI / 180;
const CTX_OPTS: CanvasRenderingContext2DSettings = { willReadFrequently: true };

export function normalizePassphrase(raw: string): string {
  return (raw ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_·・,，.。/／|｜+＋:：;；'"`「」『』（）()[\]【】]+/g, '');
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.length % 2 === 0 ? hex : '0' + hex;
  const out = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

async function decryptVault(normalizedInput: string): Promise<VaultPayload | null> {
  if (!normalizedInput || normalizedInput.length < 4) return null;
  if (!window.crypto?.subtle) throw new Error('NO_SUBTLE_CRYPTO');
  try {
    const rawKey = new TextEncoder().encode(normalizedInput);
    const baseKey = await crypto.subtle.importKey('raw', rawKey, 'PBKDF2', false, ['deriveKey']);
    const aesKey = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: b64ToBytes(VAULT.salt),
        iterations: VAULT.iterations,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64ToBytes(VAULT.iv) },
      aesKey,
      b64ToBytes(VAULT.ct),
    );
    const parsed = JSON.parse(new TextDecoder().decode(plainBuf)) as VaultPayload;
    if (!parsed || typeof parsed.claimPhrase !== 'string' || !parsed.plaques) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function signClaimCode(verifyKeyHex: string, unlockTs: string, signerName: string): Promise<string> {
  const who = signerName.trim() || 'READER';
  if (!window.crypto?.subtle) return 'DW26-LOCAL-VERIFIED';
  const key = await crypto.subtle.importKey(
    'raw',
    hexToBytes(verifyKeyHex),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const msg = new TextEncoder().encode(`DW26|${unlockTs}|${who}`);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const hex = Array.from(sig.slice(0, 6))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `DW26-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

function formatTaiwanTimestamp(d = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
    return `${parts} (UTC+8)`;
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
  }
}

function getOrSaveUnlockTimestamp(): string {
  try {
    const saved = localStorage.getItem(TS_STORAGE_KEY);
    if (saved && /^\d{4}-\d{2}-\d{2}/.test(saved)) return saved;
    const now = formatTaiwanTimestamp();
    localStorage.setItem(TS_STORAGE_KEY, now);
    return now;
  } catch {
    return formatTaiwanTimestamp();
  }
}

// ── DOM 建立輔助 ──
function mk(tag: string, cls: string, parent?: Element, cssText = ''): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (cssText) el.style.cssText = cssText;
  if (parent) parent.appendChild(el);
  return el;
}

// ── 建立 3D 立體書彈出街屋與浮空雙臉譜微縮劇場 ──
function buildMiniatureDiorama(world: HTMLElement, p: VaultPlaques) {
  world.replaceChildren();

  // 1. 精裝立體書底座與書頁厚度邊
  mk('div', 'th-cover-bot', world);
  mk('div', 'th-cover-top', world);
  mk('div', 'th-edge f', world);
  mk('div', 'th-edge b', world);
  mk('div', 'th-edge r', world);
  mk('div', 'th-edge l', world);

  const spread = mk('div', 'th-spread', world);
  spread.innerHTML = `
    <svg viewBox="0 0 340 242" aria-hidden="true">
      <rect x="6" y="6" width="328" height="230" rx="2" fill="none" stroke="#c3ae8a" stroke-width="1" stroke-dasharray="4 3"/>
      <!-- 老街石板廣場與街角斑馬線 -->
      <path d="M22 162 H318 M22 192 H318 M126 30 V222 M214 30 V222" stroke="rgba(92,75,50,.22)" stroke-width="1.2"/>
      <g fill="rgba(92,75,50,.24)">
        <rect x="136" y="166" width="8" height="22" rx="1"/><rect x="150" y="166" width="8" height="22" rx="1"/>
        <rect x="166" y="166" width="8" height="22" rx="1"/><rect x="182" y="166" width="8" height="22" rx="1"/>
        <rect x="196" y="166" width="8" height="22" rx="1"/>
      </g>
      <!-- 立體書紙張折線槽 -->
      <path d="M46 150 H134 M112 52 H228 M206 150 H294" stroke="rgba(60,44,24,.35)" stroke-width="1.5" stroke-dasharray="2 2"/>
      <circle cx="170" cy="126" r="34" fill="none" stroke="rgba(140,120,85,.35)" stroke-width="1"/>
      <circle cx="170" cy="126" r="22" fill="none" stroke="rgba(140,120,85,.25)" stroke-width="1" stroke-dasharray="3 3"/>
    </svg>`;
  // 街燈暖光投射光池
  mk('div', 'th-pool', spread, 'width:116px;height:86px;left:32px;top:114px');
  mk('div', 'th-pool', spread, 'width:144px;height:96px;left:98px;top:36px');
  mk('div', 'th-pool', spread, 'width:116px;height:86px;left:192px;top:114px');
  mk('div', 'th-spread-spine', spread);
  const spineTxt = mk('span', 'th-spread-label', spread);
  spineTxt.textContent = p.bookSpine;

  // 通用四面牆立體街屋生成器
  const addBox = (
    opts: {
      bx: number;
      bz: number;
      w: number;
      h: number;
      d: number;
      delay: string;
      frontSvg: string;
      backSvg: string;
      sideBg: string;
      roofColor: string;
      pitched?: boolean;
      sign?: { text: string; sub: string; x: number; y: number; z: number; ry?: number };
    },
  ) => {
    const b = mk('div', 'th-bldg', world, `--bx:${opts.bx}px;--bz:${opts.bz}px;--bd:${opts.delay}`);
    const hw = opts.w / 2;
    const hd = opts.d / 2;

    const wf = mk('div', 'th-wall', b, `width:${opts.w}px;height:${opts.h}px;margin-left:${-hw}px;top:${-opts.h}px;transform:translateZ(${hd}px)`);
    wf.innerHTML = opts.frontSvg;

    const wb = mk('div', 'th-wall', b, `width:${opts.w}px;height:${opts.h}px;margin-left:${-hw}px;top:${-opts.h}px;transform:translateZ(${-hd}px) rotateY(180deg)`);
    wb.innerHTML = opts.backSvg;

    const sideSvg = `
      <svg viewBox="0 0 ${opts.d} ${opts.h}" aria-hidden="true">
        <rect width="${opts.d}" height="${opts.h}" fill="${opts.sideBg}"/>
        <rect x="8" y="18" width="${Math.max(12, opts.d - 16)}" height="22" rx="2" fill="#231c18" stroke="#4b3a2c" stroke-width="1.5"/>
        <rect class="th-win-glow" x="10" y="20" width="${Math.max(8, opts.d - 20)}" height="18" rx="1.5" fill="#ffd275" style="--wd:.45s"/>
        <line x1="0" y1="${Math.round(opts.h * 0.56)}" x2="${opts.d}" y2="${Math.round(opts.h * 0.56)}" stroke="rgba(40,28,20,.45)" stroke-width="2"/>
      </svg>`;
    const wr = mk('div', 'th-wall', b, `width:${opts.d}px;height:${opts.h}px;margin-left:${-hd}px;top:${-opts.h}px;transform:translateX(${hw}px) rotateY(90deg)`);
    wr.innerHTML = sideSvg;
    const wl = mk('div', 'th-wall', b, `width:${opts.d}px;height:${opts.h}px;margin-left:${-hd}px;top:${-opts.h}px;transform:translateX(${-hw}px) rotateY(-90deg)`);
    wl.innerHTML = sideSvg;

    if (opts.pitched) {
      // 雙斜瓦片屋頂
      const rh = 18;
      const slope = Math.hypot(hd + 3, rh);
      const tilt = Math.atan2(hd + 3, rh) / DEG;
      const roofStyle = `background:repeating-linear-gradient(90deg,${opts.roofColor} 0 6px,#6f291f 6px 8px);`;
      mk(
        'div',
        'th-roof',
        b,
        `width:${opts.w + 6}px;height:${slope}px;margin-left:${-(hw + 3)}px;top:${-opts.h - rh}px;transform-origin:50% 0;transform:rotateX(${tilt.toFixed(1)}deg);${roofStyle}`,
      );
      mk(
        'div',
        'th-roof',
        b,
        `width:${opts.w + 6}px;height:${slope}px;margin-left:${-(hw + 3)}px;top:${-opts.h - rh}px;transform-origin:50% 0;transform:rotateY(180deg) rotateX(${tilt.toFixed(1)}deg);${roofStyle}`,
      );
    } else {
      mk(
        'div',
        'th-roof',
        b,
        `width:${opts.w + 4}px;height:${opts.d + 4}px;margin:${-(hd + 2)}px 0 0 ${-(hw + 2)}px;transform:translateY(${-opts.h}px) rotateX(90deg);background:${opts.roofColor};`,
      );
    }

    if (opts.sign) {
      const s = mk(
        'div',
        'th-sign-card',
        b,
        `transform:translate3d(${opts.sign.x}px,${opts.sign.y}px,${opts.sign.z}px) rotateY(${opts.sign.ry ?? 0}deg)`,
      );
      const bEl = document.createElement('b');
      bEl.textContent = opts.sign.text;
      const subEl = document.createElement('span');
      subEl.className = 'th-sign-sub';
      subEl.textContent = opts.sign.sub;
      s.append(bEl, subEl);
    }
  };

  // 2A. 左側彈出街屋：台灣紅磚騎樓街角書屋（致敬〈街角的決策智慧〉立體書）
  addBox({
    bx: -96,
    bz: 28,
    w: 84,
    h: 102,
    d: 62,
    delay: '.12s',
    pitched: true,
    sideBg: '#b65b49',
    roofColor: '#8d3629',
    sign: { text: p.leftHouse, sub: p.leftSub, x: -34, y: -68, z: 34 },
    frontSvg: `
      <svg viewBox="0 0 84 102" aria-hidden="true">
        <rect width="84" height="102" fill="#c76955"/>
        <rect y="0" width="84" height="8" fill="#7d3225"/>
        <!-- 二樓木格窗（點燈發光） -->
        <rect x="11" y="18" width="26" height="28" rx="2" fill="#2a1f1a" stroke="#ead8bd" stroke-width="1.6"/>
        <rect class="th-win-glow" x="13" y="20" width="22" height="24" fill="#ffcf70" style="--wd:.25s"/>
        <path d="M24 18 V46 M11 32 H37" stroke="#3b281e" stroke-width="1.4"/>
        <rect x="47" y="18" width="26" height="28" rx="2" fill="#2a1f1a" stroke="#ead8bd" stroke-width="1.6"/>
        <rect class="th-win-glow" x="49" y="20" width="22" height="24" fill="#ffcf70" style="--wd:.38s"/>
        <path d="M60 18 V46 M47 32 H73" stroke="#3b281e" stroke-width="1.4"/>
        <!-- 騎樓腰線與雙拱門 -->
        <rect y="54" width="84" height="5" fill="#e6d7be"/>
        <path d="M8 102 V72 A14 14 0 0 1 36 72 V102 Z" fill="#221915"/>
        <path class="th-win-glow" d="M12 102 V73 A10 10 0 0 1 32 73 V102 Z" fill="#ffb84d" opacity=".85" style="--wd:.5s"/>
        <path d="M48 102 V72 A14 14 0 0 1 76 72 V102 Z" fill="#221915"/>
        <path class="th-win-glow" d="M52 102 V73 A10 10 0 0 1 72 73 V102 Z" fill="#ffcf75" opacity=".85" style="--wd:.58s"/>
        <rect x="39" y="60" width="6" height="42" fill="#a84e3c"/>
      </svg>`,
    backSvg: `
      <svg viewBox="0 0 84 102" aria-hidden="true">
        <rect width="84" height="102" fill="#9e4d3d"/>
        <rect x="18" y="22" width="20" height="22" rx="2" fill="#261c17"/>
        <rect class="th-win-glow" x="20" y="24" width="16" height="18" fill="#f7be5e"/>
        <rect x="48" y="22" width="18" height="22" rx="2" fill="#261c17"/>
        <rect class="th-win-glow" x="50" y="24" width="14" height="18" fill="#f7be5e"/>
        <path d="M10 96 H74" stroke="#e6d7be" stroke-width="1.5" stroke-dasharray="3 3"/>
      </svg>`,
  });

  // 2B. 中央後排主街屋：老街巴洛克山牆拱廊樓（致敬〈決策之道，老街有燈〉點燈意象）
  addBox({
    bx: 0,
    bz: -66,
    w: 112,
    h: 126,
    d: 54,
    delay: '.26s',
    pitched: false,
    sideBg: '#cbbba0',
    roofColor: '#6f5c46',
    sign: { text: p.centerArch, sub: p.centerSub, x: -38, y: -74, z: 29 },
    frontSvg: `
      <svg viewBox="0 0 112 126" aria-hidden="true">
        <!-- 洗石子巴洛克山牆立面 -->
        <rect y="20" width="112" height="106" fill="#dfd2bc"/>
        <path d="M4 22 Q28 22 36 10 Q56 -4 76 10 Q84 22 108 22 Z" fill="#c9b493" stroke="#5a4733" stroke-width="1.5"/>
        <circle cx="56" cy="14" r="6.5" fill="#2a211b" stroke="#fff1cf" stroke-width="1.3"/>
        <circle class="th-win-glow" cx="56" cy="14" r="5" fill="#ffe18c" style="--wd:.42s"/>
        <!-- 二樓三連拱窗 -->
        <g>
          <path d="M14 68 V42 A10 10 0 0 1 34 42 V68 Z" fill="#27201b"/>
          <path class="th-win-glow" d="M16 66 V43 A8 8 0 0 1 32 43 V66 Z" fill="#ffd275" style="--wd:.48s"/>
          <path d="M46 68 V40 A10 10 0 0 1 66 40 V68 Z" fill="#27201b"/>
          <path class="th-win-glow" d="M48 66 V41 A8 8 0 0 1 64 41 V66 Z" fill="#ffe399" style="--wd:.55s"/>
          <path d="M78 68 V42 A10 10 0 0 1 98 42 V68 Z" fill="#27201b"/>
          <path class="th-win-glow" d="M80 66 V43 A8 8 0 0 1 96 43 V66 Z" fill="#ffd275" style="--wd:.62s"/>
        </g>
        <rect y="72" width="112" height="5" fill="#8c7253"/>
        <!-- 一樓老街三拱騎樓 -->
        <path d="M10 126 V94 A13 13 0 0 1 36 94 V126 Z" fill="#221a15"/>
        <path class="th-win-glow" d="M14 126 V95 A9 9 0 0 1 32 95 V126 Z" fill="#ffb84d" style="--wd:.7s"/>
        <path d="M43 126 V92 A13 13 0 0 1 69 92 V126 Z" fill="#221a15"/>
        <path class="th-win-glow" d="M47 126 V93 A9 9 0 0 1 65 93 V126 Z" fill="#ffd984" style="--wd:.76s"/>
        <path d="M76 126 V94 A13 13 0 0 1 102 94 V126 Z" fill="#221a15"/>
        <path class="th-win-glow" d="M80 126 V95 A9 9 0 0 1 98 95 V126 Z" fill="#ffb84d" style="--wd:.82s"/>
      </svg>`,
    backSvg: `
      <svg viewBox="0 0 112 126" aria-hidden="true">
        <rect y="20" width="112" height="106" fill="#bfb097"/>
        <rect x="20" y="38" width="24" height="26" rx="2" fill="#27201b"/>
        <rect class="th-win-glow" x="22" y="40" width="20" height="22" fill="#f7c568"/>
        <rect x="68" y="38" width="24" height="26" rx="2" fill="#27201b"/>
        <rect class="th-win-glow" x="70" y="40" width="20" height="22" fill="#f7c568"/>
        <text x="56" y="98" text-anchor="middle" fill="#5a4733" font-size="9" font-family="monospace" font-weight="700">POP-UP EDITION · 2026</text>
      </svg>`,
  });

  // 2C. 右側彈出街屋：深潛霓虹觀測茶屋（致敬〈DIVE〉深海光流 × 台灣街角）
  addBox({
    bx: 96,
    bz: 28,
    w: 82,
    h: 96,
    d: 60,
    delay: '.4s',
    pitched: false,
    sideBg: '#273a4f',
    roofColor: '#1d2d3f',
    sign: { text: p.rightHouse, sub: p.rightSub, x: -36, y: -64, z: 32 },
    frontSvg: `
      <svg viewBox="0 0 82 96" aria-hidden="true">
        <rect width="82" height="96" fill="#2e445c"/>
        <rect width="82" height="7" fill="#182636"/>
        <!-- 觀測窗：青藍霓虹與暖燈交會 -->
        <rect x="10" y="17" width="62" height="27" rx="3" fill="#121e2b" stroke="#8ccfdd" stroke-width="1.4"/>
        <rect class="th-win-glow" x="12" y="19" width="58" height="23" rx="2" fill="url(#dive-win)" style="--wd:.52s"/>
        <line x1="41" y1="17" x2="41" y2="44" stroke="#182636" stroke-width="2"/>
        <rect y="51" width="82" height="4" fill="#8ccfdd" opacity=".55"/>
        <!-- 一樓街角玻璃門 -->
        <rect x="14" y="62" width="54" height="34" rx="2" fill="#121c27" stroke="#d5b26e" stroke-width="1.3"/>
        <rect class="th-win-glow" x="17" y="65" width="48" height="29" fill="url(#dive-door)" style="--wd:.68s"/>
        <line x1="41" y1="62" x2="41" y2="96" stroke="#182636" stroke-width="2"/>
        <defs>
          <linearGradient id="dive-win" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#7ef7e8"/><stop offset="100%" stop-color="#ffd07b"/>
          </linearGradient>
          <linearGradient id="dive-door" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffe09e"/><stop offset="100%" stop-color="#62e0d9"/>
          </linearGradient>
        </defs>
      </svg>`,
    backSvg: `
      <svg viewBox="0 0 82 96" aria-hidden="true">
        <rect width="82" height="96" fill="#223346"/>
        <circle cx="41" cy="36" r="14" fill="#101a26" stroke="#8ccfdd" stroke-width="1.5"/>
        <circle class="th-win-glow" cx="41" cy="36" r="11" fill="#5ce8dc"/>
      </svg>`,
  });

  // 3. 四盞跨街立體雙十字面老街燈籠（360 度任何角度皆具飽滿體積感）
  const lanternCoords: [number, number, number, string][] = [
    [-52, -16, -20, '0s'],
    [52, -16, -20, '.6s'],
    [-48, -6, 36, '1.1s'],
    [48, -6, 36, '1.7s'],
  ];
  for (const [lx, ly, lz, delay] of lanternCoords) {
    const lan = mk('div', 'th-lantern', world, `--lx:${lx}px;--ly:${ly}px;--lz:${lz}px;animation-delay:${delay}`);
    mk('div', 'th-l-body p1', lan);
    mk('div', 'th-l-body p2', lan);
    mk('div', 'th-l-cap t', lan);
    mk('div', 'th-l-cap b', lan);
    mk('div', 'th-l-tassel', lan);
  }

  // 4. 中央上升光束與本站招牌「雙臉譜」360° 浮空立體紀念卡
  mk('div', 'th-beam p1', world);
  mk('div', 'th-beam p2', world);

  const mono = mk('div', 'th-mono-float', world);
  mk('div', 'th-card-rim r', mono);
  mk('div', 'th-card-rim l', mono);
  mk('div', 'th-card-rim t', mono);
  mk('div', 'th-card-rim b', mono);

  const front = mk('div', 'th-card-face th-card-front', mono);
  const cfTop = mk('div', 'th-cf-top', front);
  const cfL = document.createElement('span');
  cfL.textContent = 'DW · 2026';
  const cfR = document.createElement('span');
  cfR.textContent = 'NO. ★';
  cfTop.append(cfL, cfR);

  const cfFaces = mk('div', 'th-cf-faces', front);
  const imgHuman = document.createElement('img');
  imgHuman.src = '/art/cover/david-profile.webp';
  imgHuman.alt = '古典素描人臉';
  const imgAi = document.createElement('img');
  imgAi.src = '/art/cover/ai-face.webp';
  imgAi.alt = '像素 AI 人臉';
  cfFaces.append(imgHuman, imgAi);

  const cfTitle = mk('div', 'th-cf-title', front);
  cfTitle.textContent = p.cardTitle;
  mk('i', 'th-cf-sheen', front);

  const back = mk('div', 'th-card-face th-card-back', mono);
  const cbKick = mk('span', 'th-cb-kicker', back);
  cbKick.textContent = '10TH ANNIVERSARY SECRET';
  const cbTitle = mk('strong', 'th-cb-title', back);
  cbTitle.textContent = p.cardBackTitle;
  const cbPoem = mk('p', 'th-cb-poem', back);
  cbPoem.textContent = p.cardBackPoem;
  const cbSeal = mk('span', 'th-cb-seal', back);
  cbSeal.setAttribute('data-mono-seal', '');
}

// ── 〈DIVE〉深海霓虹光粒子流引擎 ──
function createDiveParticleEngine(canvas: HTMLCanvasElement, reduceMotion: boolean) {
  type Particle = {
    x: number;
    y: number;
    z: number;
    r: number;
    vy: number;
    phase: number;
    freq: number;
    hueKind: number;
  };
  let particles: Particle[] = [];
  let rafId = 0;
  let mode: 'both' | 'warm' | 'dive' = 'both';
  let spinBoost = 0;

  const PALETTES = {
    both: ['#66f2e8', '#8ccfdd', '#ffcf70', '#cbdd7a', '#f2b1b1'],
    warm: ['#ffe59e', '#ffbe55', '#ff944d', '#e3cfa9', '#cbdd7a'],
    dive: ['#4ef7e2', '#64d8ff', '#8ccfdd', '#7aa2ff', '#a8f9ff'],
  };

  const seed = (W: number, H: number) => {
    particles = Array.from({ length: 72 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      z: 0.3 + Math.random() * 0.7,
      r: 1.4 + Math.random() * 3.1,
      vy: -(0.28 + Math.random() * 0.72),
      phase: Math.random() * Math.PI * 2,
      freq: 0.008 + Math.random() * 0.014,
      hueKind: i % 5,
    }));
  };

  const renderOnce = (t: number) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      if (!particles.length) seed(W, H);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pal = PALETTES[mode];
    spinBoost *= 0.92;

    for (const pt of particles) {
      if (!reduceMotion) {
        pt.phase += pt.freq;
        pt.y += pt.vy * pt.z;
        pt.x += (Math.sin(pt.phase + t * 0.0007) * 0.55 + spinBoost * 1.4) * pt.z;
        if (pt.y < -20) {
          pt.y = H + 18;
          pt.x = Math.random() * W;
        }
        if (pt.x < -20) pt.x = W + 18;
        else if (pt.x > W + 20) pt.x = -18;
      }

      const col = pal[pt.hueKind % pal.length];
      const alpha = (0.32 + 0.48 * pt.z) * (0.75 + 0.25 * Math.sin(pt.phase * 2));
      const rad = pt.r * (0.7 + 0.6 * pt.z);

      ctx.save();
      ctx.globalAlpha = Math.max(0.1, Math.min(0.95, alpha));
      const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, rad * 3.6);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.28, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad * 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  const tick = (t: number) => {
    renderOnce(t);
    if (!reduceMotion) rafId = requestAnimationFrame(tick);
  };

  return {
    start() {
      cancelAnimationFrame(rafId);
      seed(window.innerWidth, window.innerHeight);
      renderOnce(performance.now());
      if (!reduceMotion) rafId = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(rafId);
      rafId = 0;
    },
    setMode(m: 'both' | 'warm' | 'dive') {
      mode = m;
      if (reduceMotion) renderOnce(performance.now());
    },
    nudge(vx: number) {
      spinBoost = Math.max(-4, Math.min(4, spinBoost + vx * 0.08));
    },
  };
}

// ── 載入封面雙臉譜圖片（快取供 Canvas 合成領獎卡） ──
let cachedFacesPromise: Promise<[HTMLImageElement | null, HTMLImageElement | null]> | null = null;
function loadCoverFaces(): Promise<[HTMLImageElement | null, HTMLImageElement | null]> {
  if (!cachedFacesPromise) {
    const loadOne = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = src;
      });
    cachedFacesPromise = Promise.all([
      loadOne('/art/cover/david-profile.webp'),
      loadOne('/art/cover/ai-face.webp'),
    ]);
  }
  return cachedFacesPromise;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}

// ── 本地 Canvas 2D 合成 1080×1350「專屬通關密語／時間戳領獎卡」 ──
async function drawWinnerClaimCard(opts: {
  payload: VaultPayload;
  unlockTs: string;
  sigCode: string;
  winnerName: string;
}): Promise<HTMLCanvasElement | null> {
  const W = 1080;
  const H = 1350;
  const css = getComputedStyle(document.documentElement);
  const sans = css.getPropertyValue('--font-sans').trim() || 'sans-serif';
  const serif = (css.getPropertyValue('--font-serif').trim() || 'serif').replace('var(--font-sans)', sans);
  const mono = css.getPropertyValue('--font-mono').trim() || 'monospace';

  try {
    await Promise.race([
      Promise.allSettled([
        document.fonts.load(`900 72px ${serif}`, opts.payload.claimPhrase),
        document.fonts.load(`700 36px ${sans}`, opts.payload.claimBadge + opts.winnerName),
      ]),
      new Promise((r) => setTimeout(r, 900)),
    ]);
  } catch { /* fallback 系統字 */ }

  const [humanImg, aiImg] = await loadCoverFaces();
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', CTX_OPTS) as CanvasRenderingContext2D | null;
  if (!ctx) return null;
  ctx.textBaseline = 'top';

  // 1. 深海夜色與老街暖燈雙重漸層背景
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#09111e');
  bg.addColorStop(0.52, '#101d30');
  bg.addColorStop(1, '#181512');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const gDive = ctx.createRadialGradient(W * 0.22, H * 0.2, 20, W * 0.22, H * 0.2, 560);
  gDive.addColorStop(0, 'rgba(102, 242, 232, 0.26)');
  gDive.addColorStop(1, 'rgba(102, 242, 232, 0)');
  ctx.fillStyle = gDive;
  ctx.fillRect(0, 0, W, H);

  const gWarm = ctx.createRadialGradient(W * 0.8, H * 0.72, 20, W * 0.8, H * 0.72, 600);
  gWarm.addColorStop(0, 'rgba(255, 198, 92, 0.26)');
  gWarm.addColorStop(1, 'rgba(255, 198, 92, 0)');
  ctx.fillStyle = gWarm;
  ctx.fillRect(0, 0, W, H);

  // 星塵光點
  let seed = 202612;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 65; i++) {
    const px = rnd() * W;
    const py = rnd() * H;
    const pr = 1.5 + rnd() * 3.5;
    ctx.fillStyle = i % 2 === 0 ? `rgba(140, 207, 221, ${0.15 + rnd() * 0.35})` : `rgba(255, 210, 120, ${0.15 + rnd() * 0.35})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 金色雙線精裝畫框
  ctx.strokeStyle = 'rgba(230, 194, 122, 0.72)';
  ctx.lineWidth = 3;
  rr(ctx, 44, 44, W - 88, H - 88, 28);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(140, 207, 221, 0.32)';
  ctx.lineWidth = 1.5;
  rr(ctx, 58, 58, W - 116, H - 116, 20);
  ctx.stroke();

  // 3. 頂部眉標與獎章膠囊
  ctx.font = `700 23px ${mono}`;
  ctx.fillStyle = '#8ccfdd';
  const topKick = 'DECISION WISDOM 2026 · CRYPTOGRAPHIC WINNER PASS';
  ctx.fillText(topKick, (W - ctx.measureText(topKick).width) / 2, 92);

  ctx.font = `700 27px ${sans}`;
  const badgeTxt = `🏆 ${opts.payload.claimBadge}`;
  const badgeW = ctx.measureText(badgeTxt).width + 56;
  ctx.fillStyle = 'rgba(203, 221, 122, 0.16)';
  rr(ctx, (W - badgeW) / 2, 138, badgeW, 54, 27);
  ctx.fill();
  ctx.strokeStyle = 'rgba(203, 221, 122, 0.62)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#d9ea93';
  ctx.fillText(badgeTxt, (W - badgeW) / 2 + 28, 150);

  // 4. 中央紙本質感「雙臉譜」浮空紀念徽章窗
  const cardX = 114;
  const cardY = 224;
  const cardW = W - cardX * 2;
  const cardH = 340;
  ctx.save();
  rr(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.clip();
  ctx.fillStyle = '#f3eee4';
  ctx.fillRect(cardX, cardY, cardW, cardH);

  const cg1 = ctx.createRadialGradient(cardX + 120, cardY + 60, 10, cardX + 120, cardY + 60, 360);
  cg1.addColorStop(0, 'rgba(203, 221, 122, 0.45)');
  cg1.addColorStop(1, 'rgba(203, 221, 122, 0)');
  ctx.fillStyle = cg1;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  const cg2 = ctx.createRadialGradient(cardX + cardW - 120, cardY + cardH - 40, 10, cardX + cardW - 120, cardY + cardH - 40, 360);
  cg2.addColorStop(0, 'rgba(140, 207, 221, 0.5)');
  cg2.addColorStop(1, 'rgba(140, 207, 221, 0)');
  ctx.fillStyle = cg2;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  if (humanImg) {
    const hH = 268;
    const hW = Math.round(hH * (humanImg.width / humanImg.height));
    ctx.save();
    ctx.translate(cardX + cardW * 0.34, cardY + 36);
    ctx.scale(-1, 1);
    ctx.drawImage(humanImg, -hW / 2, 0, hW, hH);
    ctx.restore();
  }
  if (aiImg) {
    const aH = 276;
    const aW = Math.round(aH * (aiImg.width / aiImg.height));
    ctx.save();
    ctx.translate(cardX + cardW * 0.66, cardY + 32);
    ctx.scale(-1, 1);
    ctx.drawImage(aiImg, -aW / 2, 0, aW, aH);
    ctx.restore();
  }

  // 中央老街暖燈徽記
  ctx.fillStyle = 'rgba(31, 29, 26, 0.86)';
  rr(ctx, W / 2 - 130, cardY + cardH - 54, 260, 38, 19);
  ctx.fill();
  ctx.font = `700 20px ${sans}`;
  ctx.fillStyle = '#ffe3a8';
  const subTag = '3D 立體微縮劇場 · 尋寶通關';
  ctx.fillText(subTag, (W - ctx.measureText(subTag).width) / 2, cardY + cardH - 46);
  ctx.restore();

  ctx.strokeStyle = '#d8b26e';
  ctx.lineWidth = 3;
  rr(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.stroke();

  // 5. 專屬通關密語大字印鑑框
  const pBoxY = 602;
  const pBoxH = 206;
  ctx.fillStyle = 'rgba(230, 194, 122, 0.11)';
  rr(ctx, cardX, pBoxY, cardW, pBoxH, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 194, 122, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = `700 24px ${sans}`;
  ctx.fillStyle = '#e6c27a';
  const lblPhrase = '✦ 有獎徵答專屬通關密語（AES-256-GCM 解密還原） ✦';
  ctx.fillText(lblPhrase, (W - ctx.measureText(lblPhrase).width) / 2, pBoxY + 28);

  let pSize = 62;
  ctx.font = `900 ${pSize}px ${serif}`;
  while (pSize > 36 && ctx.measureText(opts.payload.claimPhrase).width > cardW - 64) {
    pSize -= 4;
    ctx.font = `900 ${pSize}px ${serif}`;
  }
  ctx.fillStyle = '#fff3d1';
  ctx.fillText(
    opts.payload.claimPhrase,
    (W - ctx.measureText(opts.payload.claimPhrase).width) / 2,
    pBoxY + 96 + (62 - pSize) * 0.4,
  );

  // 6. 時間戳、領獎人與 HMAC 防偽核對碼資訊欄
  const metaY = 842;
  const metaH = 286;
  ctx.fillStyle = 'rgba(7, 12, 20, 0.68)';
  rr(ctx, cardX, metaY, cardW, metaH, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 207, 221, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const drawRow = (label: string, val: string, y: number, isMono = false, highlight = '#f3eee4') => {
    ctx.font = `600 24px ${sans}`;
    ctx.fillStyle = 'rgba(243, 238, 228, 0.62)';
    ctx.fillText(label, cardX + 38, y);
    ctx.font = isMono ? `700 28px ${mono}` : `700 28px ${sans}`;
    ctx.fillStyle = highlight;
    ctx.fillText(val, cardX + 278, y - 2);
  };

  const displayWho = opts.winnerName.trim() || '現場尋寶解鎖讀者';
  drawRow('領獎人署名', displayWho, metaY + 38, false, '#cbdd7a');
  ctx.fillStyle = 'rgba(243, 238, 228, 0.1)';
  ctx.fillRect(cardX + 38, metaY + 94, cardW - 76, 1.5);

  drawRow('首次解鎖時間', opts.unlockTs, metaY + 118, true, '#f3eee4');
  ctx.fillStyle = 'rgba(243, 238, 228, 0.1)';
  ctx.fillRect(cardX + 38, metaY + 174, cardW - 76, 1.5);

  drawRow('防偽核對簽章', opts.sigCode, metaY + 198, true, '#8ccfdd');

  // 7. 頁尾微縮街屋剪影與簽名
  const fy = 1178;
  ctx.strokeStyle = 'rgba(230, 194, 122, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX, fy);
  ctx.lineTo(W - cardX, fy);
  ctx.stroke();

  ctx.font = `700 26px ${sans}`;
  ctx.fillStyle = '#f3eee4';
  ctx.fillText('《決策智慧 2026》互動閱讀版｜《決策智慧》10 週年紀念', cardX, fy + 26);

  ctx.font = `600 21px ${mono}`;
  ctx.fillStyle = 'rgba(230, 194, 122, 0.78)';
  ctx.fillText('PBKDF2-SHA256 (310,000 ITER) · AES-256-GCM · HMAC VERIFIED', cardX, fy + 68);

  return c;
}

// ── 主初始化入口 ──
export function initEgg() {
  console.log(
    '%c決策智慧 2026 · 尋寶謎題%c\n\n給評審與原文作者群：謝謝你們的時間與精彩觀點！\n給每一位讀者與現場同事：本站藏有一座以 PBKDF2 + AES-256-GCM 真密碼學鎖定的「360° 3D 立體微縮劇場」（AI 直接讀原始碼也無法解開）。\n\n【尋寶三鑰線索】\n① People 章第一篇紙本 p.22 樂高世界盃 IG 截圖裡，留言區連喊三次卻沒在桌邊的球星英文名（6 字母）\n② 全書壓軸最後一篇紙本 p.190 購物助理對話圖裡，它開口稱呼顧客的英文名字（3 字母）\n③ 同一張 p.190 對話圖裡，顧客想替「幾口之家」挑氣炸鍋的阿拉伯數字（1 碼）\n\n將 ①＋②＋③ 連成一串（不分大小寫），於頁面直接鍵盤輸入，或點頁尾「尋寶密語」即可解鎖並下載有獎徵答領獎卡！\n\n—— Kevin Tsou | DSC',
    'font: 800 18px "Noto Sans TC Variable", "Noto Sans TC", sans-serif; color: #181510; background: #e6c27a; padding: 4px 10px; border-radius: 6px;',
    'font: 13.5px/1.7 "Noto Sans TC Variable", "Noto Sans TC", sans-serif; color: #5a544b;',
  );

  const cipherDlg = document.getElementById('egg-cipher') as HTMLDialogElement | null;
  const theaterDlg = document.getElementById('egg-theater') as HTMLDialogElement | null;
  if (!cipherDlg || !theaterDlg) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cipherInput = cipherDlg.querySelector<HTMLInputElement>('[data-cipher-input]')!;
  const cipherSubmit = cipherDlg.querySelector<HTMLButtonElement>('[data-cipher-submit]')!;
  const cipherMsg = cipherDlg.querySelector<HTMLElement>('[data-cipher-msg]')!;
  const cipherBox = cipherDlg.querySelector<HTMLElement>('.ec-box')!;

  const diveCanvas = theaterDlg.querySelector<HTMLCanvasElement>('[data-th-dive]')!;
  const scene = theaterDlg.querySelector<HTMLElement>('[data-th-scene]')!;
  const world = theaterDlg.querySelector<HTMLElement>('[data-th-world]')!;
  const claimImg = theaterDlg.querySelector<HTMLImageElement>('[data-claim-img]')!;
  const claimNameInput = theaterDlg.querySelector<HTMLInputElement>('[data-claim-name]')!;
  const claimMsg = theaterDlg.querySelector<HTMLElement>('[data-claim-msg]')!;

  const dive = createDiveParticleEngine(diveCanvas, reduce);

  let unlockedPayload: VaultPayload | null = null;
  let unlockTs = '';
  let currentSig = '';
  let latestCardCanvas: HTMLCanvasElement | null = null;
  let mountedOnce = false;

  // ── 360° 阻尼彈簧旋轉迴圈 ──
  let rx = -16, ry = -22, tx = -16, ty = -22;
  let dragging = false, startX = 0, startY = 0, baseTx = -16, baseTy = -22;
  let lastInteract = 0;
  let orbitRaf = 0;

  const orbitLoop = (now: number) => {
    if (!theaterDlg.open) return;
    const idle = now - lastInteract > 2200;
    if (!dragging && idle && !reduce) {
      ty += 0.16;
      tx = -16 + Math.sin(now / 2600) * 4;
    }
    const prevRy = ry;
    rx += (tx - rx) * 0.12;
    ry += (ty - ry) * 0.12;
    world.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    const holoPct = 50 + Math.sin(ry * DEG) * 42;
    world.style.setProperty('--holo', `${holoPct.toFixed(1)}%`);
    if (Math.abs(ry - prevRy) > 0.05) dive.nudge(ry - prevRy);
    orbitRaf = requestAnimationFrame(orbitLoop);
  };

  // 拖曳與鍵盤旋轉互動
  scene.addEventListener('pointerdown', (e) => {
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    baseTx = tx;
    baseTy = ty;
    lastInteract = performance.now();
    scene.setPointerCapture(e.pointerId);
  });
  scene.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    lastInteract = performance.now();
    ty = baseTy + (e.clientX - startX) * 0.65;
    tx = Math.max(-44, Math.min(14, baseTx - (e.clientY - startY) * 0.42));
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    lastInteract = performance.now();
  };
  scene.addEventListener('pointerup', endDrag);
  scene.addEventListener('pointercancel', endDrag);
  scene.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 24 : 12;
    if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); ty -= step; lastInteract = performance.now(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); ty += step; lastInteract = performance.now(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); tx = Math.max(-44, tx - 8); lastInteract = performance.now(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); tx = Math.min(14, tx + 8); lastInteract = performance.now(); }
  });

  // 燈光與視角切換按鈕
  const modeBtns = Array.from(theaterDlg.querySelectorAll<HTMLButtonElement>('[data-th-mode]'));
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = (btn.dataset.thMode ?? 'both') as 'both' | 'warm' | 'dive';
      theaterDlg.dataset.mode = m;
      modeBtns.forEach((b) => b.classList.toggle('is-on', b === btn));
      dive.setMode(m);
    });
  });
  theaterDlg.querySelector('[data-th-spin]')?.addEventListener('click', () => {
    ty += 180;
    lastInteract = performance.now();
  });

  // ── 領獎卡即時重繪與下載 ──
  let cardTicket = 0;
  const refreshClaimCard = async () => {
    if (!unlockedPayload) return;
    const myTicket = ++cardTicket;
    const who = claimNameInput.value;
    const sig = await signClaimCode(unlockedPayload.verifyKeyHex, unlockTs, who);
    if (myTicket !== cardTicket) return;
    currentSig = sig;
    theaterDlg.querySelector('[data-claim-sig]')!.textContent = sig;
    theaterDlg.querySelector('[data-claim-code]')!.textContent = sig.slice(0, 9);

    const c = await drawWinnerClaimCard({
      payload: unlockedPayload,
      unlockTs,
      sigCode: sig,
      winnerName: who,
    });
    if (myTicket !== cardTicket || !c || isBlank(c)) return;
    latestCardCanvas = c;
    claimImg.src = c.toDataURL('image/png');
  };

  let nameTimer = 0;
  claimNameInput.addEventListener('input', () => {
    claimMsg.textContent = '';
    window.clearTimeout(nameTimer);
    nameTimer = window.setTimeout(() => { void refreshClaimCard(); }, 220);
  });

  theaterDlg.querySelector('[data-claim-dl]')?.addEventListener('click', async () => {
    if (!unlockedPayload) return;
    claimMsg.textContent = '正在輸出高解析領獎卡…';
    if (!latestCardCanvas) await refreshClaimCard();
    const c = latestCardCanvas;
    const blob = c ? await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png')) : null;
    if (blob) {
      download(blob, `decision-wisdom-2026-claim-${currentSig.slice(5, 9).toLowerCase()}.png`);
      claimMsg.textContent = '✓ 已下載領獎卡 PNG，請於有獎徵答出示此卡！';
    } else {
      claimMsg.textContent = '此瀏覽器無法輸出圖片，請直接截圖或複製密語。';
    }
  });

  theaterDlg.querySelector('[data-claim-share]')?.addEventListener('click', async () => {
    if (!unlockedPayload) return;
    claimMsg.textContent = '準備分享憑證…';
    if (!latestCardCanvas) await refreshClaimCard();
    if (!latestCardCanvas) {
      claimMsg.textContent = '無法產生圖片，請改按複製密語。';
      return;
    }
    const summary = `【決策智慧 2026｜尋寶通關憑證】\n通關密語：${unlockedPayload.claimPhrase}\n首次解鎖時間：${unlockTs}\n防偽核對碼：${currentSig}`;
    claimMsg.textContent = await shareCanvas(
      latestCardCanvas,
      `decision-wisdom-2026-claim-${currentSig.slice(5, 9).toLowerCase()}.png`,
      '決策智慧 2026｜尋寶有獎徵答領獎卡',
      summary,
      location.origin + '/',
    );
  });

  theaterDlg.querySelector('[data-claim-copy]')?.addEventListener('click', async () => {
    if (!unlockedPayload) return;
    const who = claimNameInput.value.trim();
    const txt = `【決策智慧 2026｜尋寶通關憑證】\n通關密語：${unlockedPayload.claimPhrase}${who ? `\n領獎署名：${who}` : ''}\n首次解鎖時間：${unlockTs}\n防偽核對碼：${currentSig}`;
    claimMsg.textContent = (await copyText(txt))
      ? '✓ 已複製通關密語、首次解鎖時間與防偽核對碼！'
      : `請手動複製：${unlockedPayload.claimPhrase}（${currentSig}）`;
  });

  // ── 開啟微縮劇場並執行立體書展開＋逐棟點燈演出 ──
  let lightingTimers: number[] = [];
  const openTheater = async (payload: VaultPayload) => {
    unlockedPayload = payload;
    unlockTs = getOrSaveUnlockTimestamp();

    if (cipherDlg.open) cipherDlg.close();

    theaterDlg.querySelector('[data-th-kicker]')!.textContent = payload.kicker;
    theaterDlg.querySelector('[data-th-title]')!.textContent = payload.title;
    theaterDlg.querySelector('[data-th-sub]')!.textContent = payload.subtitle;
    theaterDlg.querySelector('[data-claim-badge]')!.textContent = payload.claimBadge;
    theaterDlg.querySelector('[data-claim-phrase]')!.textContent = payload.claimPhrase;
    // 日期與時刻之間不斷行，空間不足時只在「(UTC+8)」前換行
    theaterDlg.querySelector('[data-claim-ts]')!.textContent = unlockTs.replace(/^(\S+) (\S+)/, '$1\u00a0$2');
    theaterDlg.querySelector('[data-th-sign]')!.textContent = payload.curatorSign;

    if (!mountedOnce) {
      buildMiniatureDiorama(world, payload.plaques);
      const monoSeal = world.querySelector('[data-mono-seal]');
      if (monoSeal) monoSeal.textContent = payload.claimPhrase;
      mountedOnce = true;
    }

    // 重置立體書展開與依序點燈狀態
    lightingTimers.forEach((id) => clearTimeout(id));
    lightingTimers = [];
    theaterDlg.classList.remove('is-unfolded');
    world.style.setProperty('--lit', reduce ? '1' : '0');

    rx = -17;
    ry = -26;
    tx = -16;
    ty = -18;
    lastInteract = 0;

    if (!theaterDlg.open) theaterDlg.showModal();
    dive.start();
    cancelAnimationFrame(orbitRaf);
    orbitRaf = requestAnimationFrame(orbitLoop);

    if (reduce) {
      theaterDlg.classList.add('is-unfolded');
      world.style.setProperty('--lit', '1');
    } else {
      lightingTimers.push(
        window.setTimeout(() => theaterDlg.classList.add('is-unfolded'), 90),
        window.setTimeout(() => world.style.setProperty('--lit', '1'), 620),
      );
    }

    await refreshClaimCard();
    scene.focus({ preventScroll: true });
  };

  const closeTheater = () => {
    if (theaterDlg.open) theaterDlg.close();
  };
  theaterDlg.addEventListener('click', (e) => {
    if (e.target === theaterDlg || (e.target as HTMLElement).closest('[data-th-close]')) closeTheater();
  });
  theaterDlg.addEventListener('close', () => {
    dive.stop();
    cancelAnimationFrame(orbitRaf);
    lightingTimers.forEach((id) => clearTimeout(id));
  });

  // ── 尋寶密語匣互動 ──
  const openCipherOrTheater = () => {
    if (unlockedPayload) {
      void openTheater(unlockedPayload);
      return;
    }
    cipherMsg.textContent = '';
    cipherMsg.classList.remove('is-busy');
    if (!cipherDlg.open) cipherDlg.showModal();
    cipherInput.focus({ preventScroll: true });
  };

  document.querySelectorAll('[data-egg-open]').forEach((btn) => {
    btn.addEventListener('click', openCipherOrTheater);
  });

  // 隱藏彩蛋手勢：連續點擊頁首或頁尾「決策智慧 2026」5 下亦可開啟尋寶密語匣
  let tapCount = 0;
  let tapTimer = 0;
  document.querySelectorAll('.brand .mono, .foot-brand span').forEach((el) => {
    el.addEventListener('click', (e) => {
      tapCount++;
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(() => { tapCount = 0; }, 2200);
      if (tapCount >= 5) {
        e.preventDefault();
        tapCount = 0;
        openCipherOrTheater();
      }
    });
  });

  cipherDlg.addEventListener('click', (e) => {
    if (e.target === cipherDlg || (e.target as HTMLElement).closest('[data-cipher-close]')) cipherDlg.close();
  });

  let submitting = false;
  const submitCipherInput = async () => {
    if (submitting) return;
    const norm = normalizePassphrase(cipherInput.value);
    if (norm.length < 4) {
      cipherMsg.classList.remove('is-busy');
      cipherMsg.textContent = '請輸入三把書頁鑰匙連成的暗號（不分大小寫）。';
      return;
    }
    submitting = true;
    cipherSubmit.disabled = true;
    cipherBox.classList.remove('is-err');
    cipherMsg.classList.add('is-busy');
    cipherMsg.textContent = '正在以 PBKDF2 派生金鑰並驗證密文…';
    try {
      const payload = await decryptVault(norm);
      if (payload) {
        cipherInput.value = '';
        cipherMsg.textContent = '';
        await openTheater(payload);
      } else {
        cipherMsg.classList.remove('is-busy');
        cipherMsg.textContent = '密語尚未對上——請再核對三把書頁鑰匙（① 6 字母 ＋ ② 3 字母 ＋ ③ 1 數字）。';
        cipherBox.classList.add('is-err');
      }
    } catch (err) {
      cipherMsg.classList.remove('is-busy');
      cipherMsg.textContent = (err as Error)?.message === 'NO_SUBTLE_CRYPTO'
        ? '請使用 HTTPS 安全連線（或本機 localhost）開啟網站，以啟用瀏覽器 Web Crypto 解密引擎。'
        : '驗證時發生未預期錯誤，請稍後再試。';
    } finally {
      submitting = false;
      cipherSubmit.disabled = false;
    }
  };

  cipherSubmit.addEventListener('click', () => { void submitCipherInput(); });
  cipherInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submitCipherInput();
    }
  });

  // ── 全頁鍵盤盲打觸發（無長度洩漏、防按鍵卡頓） ──
  let blindBuf = '';
  let resetTimer = 0;
  let debounceTimer = 0;
  let evalTicket = 0;

  const evaluateBlindBuffer = async (snapshot: string, ticket: number) => {
    const clean = normalizePassphrase(snapshot);
    if (clean.length < 4 || theaterDlg.open) return;
    try {
      const direct = await decryptVault(clean);
      if (ticket !== evalTicket) return;
      if (direct) {
        blindBuf = '';
        await openTheater(direct);
        return;
      }
      // 容許使用者在輸入暗號前曾誤觸其他按鍵：測試尾端區段（不洩漏固定長度）
      for (let len = 6; len <= Math.min(18, clean.length - 1); len++) {
        if (ticket !== evalTicket) return;
        const hit = await decryptVault(clean.slice(-len));
        if (ticket !== evalTicket) return;
        if (hit) {
          blindBuf = '';
          await openTheater(hit);
          return;
        }
      }
    } catch { /* 背景盲打靜默忽略 */ }
  };

  addEventListener('keydown', (e) => {
    if (theaterDlg.open || cipherDlg.open) return;
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (t?.closest('input, textarea, select, [contenteditable]')) return;

    if (e.key === 'Escape') {
      blindBuf = '';
      evalTicket++;
      return;
    }
    if (e.key === 'Backspace') {
      blindBuf = blindBuf.slice(0, -1);
      evalTicket++;
      return;
    }
    if (e.key === 'Enter' && blindBuf.length >= 4) {
      window.clearTimeout(debounceTimer);
      const tk = ++evalTicket;
      void evaluateBlindBuffer(blindBuf, tk);
      return;
    }
    if (e.key.length !== 1 || !/^[a-zA-Z0-9 \-_.]$/.test(e.key)) return;
    if (e.key === ' ' && !blindBuf) return; // 未開始盲打時不記錄空白鍵，保留原生空白鍵捲頁

    blindBuf = (blindBuf + e.key).slice(-28);
    const tk = ++evalTicket;
    window.clearTimeout(resetTimer);
    window.clearTimeout(debounceTimer);
    resetTimer = window.setTimeout(() => { blindBuf = ''; }, 8000);
    debounceTimer = window.setTimeout(() => {
      void evaluateBlindBuffer(blindBuf, tk);
    }, 320);
  });
}
