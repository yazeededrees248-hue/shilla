const CH = " ابتثجحخدذرزسشصضطظعغفقكلمنهويىةأإآءئؤ0123456789؟،!.:-()\"'/%+*\n";
const ESC = CH.length;
const END = CH.length + 1;

function pack(str) {
  const bytes = [];
  let acc = 0, n = 0;
  const put = (v, w) => {
    for (let b = w - 1; b >= 0; b--) {
      acc = (acc << 1) | ((v >> b) & 1);
      n++;
      if (n === 8) { bytes.push(acc & 255); acc = 0; n = 0; }
    }
  };
  for (const ch of str) {
    const i = CH.indexOf(ch);
    if (i >= 0) put(i, 6);
    else { put(ESC, 6); put(ch.codePointAt(0), 24); }
  }
  put(END, 6);
  if (n) bytes.push((acc << (8 - n)) & 255);
  return b64e(bytes);
}

function unpack(str) {
  const buf = b64d(str);
  let acc = 0, n = 0, i = 0;
  const get = (w) => {
    let v = 0;
    for (let k = 0; k < w; k++) {
      if (n === 0) { acc = buf[i++]; n = 8; }
      v = (v << 1) | ((acc >> (n - 1)) & 1);
      n--;
    }
    return v;
  };
  let out = "";
  for (;;) {
    const c = get(6);
    if (c === END) break;
    if (c === ESC) out += String.fromCodePoint(get(24));
    else out += CH[c];
  }
  return out;
}

function b64e(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64d(str) {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deflate(str) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const cs = new CompressionStream("deflate-raw");
    const w = cs.writable.getWriter();
    w.write(new TextEncoder().encode(str));
    w.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return b64e(new Uint8Array(buf));
  } catch (e) {
    return null;
  }
}

async function inflate(str) {
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  w.write(b64d(str));
  w.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new TextDecoder().decode(buf);
}

async function enc(str) {
  const p = pack(str);
  const d = await deflate(p);
  if (d && d.length < p.length) return "1" + d;
  return "0" + p;
}

async function dec(str) {
  if (!str) return "";
  const k = str.charAt(0);
  const body = str.slice(1);
  if (k === "1") return unpack(await inflate(body));
  if (k === "0") return unpack(body);
  return unpack(str);
}

function parseQuiz(text) {
  const parts = text.split("\n");
  const name = parts[0] || "";
  const rest = parts.slice(1);
  let answers = "";
  if (rest.length && /^[012]+$/.test(rest[rest.length - 1]) && (rest.length - 1) % 4 === 0) {
    answers = rest.pop();
  }
  if (rest.length % 4 !== 0 || rest.length === 0) return null;
  const qs = [];
  for (let i = 0; i < rest.length; i += 4) {
    qs.push({ q: rest[i], a: [rest[i + 1], rest[i + 2], rest[i + 3]] });
  }
  return { name: name, qs: qs, answers: answers };
}

function buildQuiz(name, qs) {
  const rows = [name];
  qs.forEach(function (item) { rows.push(item.q, item.a[0], item.a[1], item.a[2]); });
  return rows.join("\n");
}
