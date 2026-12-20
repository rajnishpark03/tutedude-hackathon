/* TuteDude Buildathon: participation certificates, made in the browser.
   The blank certificate (assets/certificate/template.pdf) gets the person's name, a certificate id and a QR code
   that opens their team's work (GitHub repo, else reel, else explainer video). The QR never opens the event page. Used by the team page (board.js) and the organiser panel (admin.js).
   The libraries (vendor/pdf-lib, fontkit, qrcode) load only when a certificate is asked for. */
(function (root) {
  "use strict";
  const CFG = ((root.BUILDATHON || {}).certificate) || {};
  const PAGE_H = 1223, CENTER_X = 882, NAME_MAX_W = 1150;
  const QR = { x: 134, y: PAGE_H - 1129, size: 116 };

  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const cleanName = (s) => String(s || "").replace(/\s+/g, " ").trim();

  // how alike two team names are (0 to 1), so "Builders Shack" still matches "Builder's Shack"
  function alike(a, b) {
    if (!a || !b) return 0;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
  }
  // the winning teams get a different certificate: returns the winner's name it matched, or ""
  function winner(team) {
    const n = norm(team);
    return (CFG.winners || []).find((w) => alike(n, norm(w)) >= 0.8) || "";
  }

  // The name on the certificate: the person's own, unless certificate.names in config.js gives another for their
  // email's key (see emailKey below), e.g. a correction the person asked for.
  const nameOf = (name, email) => cleanName((CFG.names || {})[emailKey(email)] || name);

  // the same person always gets the same id, on the team page and in the organiser panel: it comes from their email
  function certId(name, email, team) {
    const key = String(email || "").trim().toLowerCase() || norm(name) + "|" + norm(team);
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    const letters = nameOf(name, email).replace(/[^A-Za-z]/g, "").toUpperCase();
    return `TD-${(letters + "XXXX").slice(0, 4)}-BLD-${100000 + (h % 900000)}`;
  }

  // Teams that get certificates though no submission of theirs is on record (certificate.extraTeams in config.js).
  // Returns the name it matched (loosely, like the winners), or "".
  function extraTeam(team) {
    const n = norm(team);
    return Object.keys(CFG.extraTeams || {}).find((w) => alike(n, norm(w)) >= 0.8) || "";
  }

  // a github.com link ("" if it isn't one); one typed without https:// still counts
  function githubUrl(u) {
    let s = String(u || "").trim();
    if (/^(www\.)?github\.com\//i.test(s)) s = "https://" + s;
    return /^https?:\/\/(www\.)?github\.com\/\S+$/i.test(s) ? s : "";
  }
  const webUrl = (u) => (/^https?:\/\/\S+$/i.test(String(u || "").trim()) ? String(u).trim() : "");
  // What the QR opens: always the team's own work, never the event page.
  // The GitHub repo (a github.com link in another box counts when the GitHub box was left empty); no GitHub link →
  // their reel (the Instagram link, or an Instagram link among their posts); no reel → the explainer video. The live
  // product comes only after those (many product links stopped working after the event), then the landing page,
  // Drive folder, a post or X. null when the team gave no link at all.
  function qrTarget(p) {
    const own = ownLink(p);
    if (own) return own;
    // a team in certificate.extraTeams (config.js) with no submission on record: the link given there, else tutedude.com
    const ex = extraTeam(p.team);
    if (!ex) return null;
    const u = CFG.extraTeams[ex];
    return githubUrl(u) ? { url: githubUrl(u), kind: "github" } : webUrl(u) ? { url: webUrl(u), kind: "project" } : { url: "https://tutedude.com", kind: "site" };
  }
  function ownLink(p) {
    const others = String(p.others || "").split(/\s+/);
    const gh = githubUrl(p.github) || [p.product, p.site, ...others].map(githubUrl).find(Boolean);
    if (gh) return { url: gh, kind: "github" };
    const reel = webUrl(p.instagram) || others.map(webUrl).find((u) => /^https?:\/\/(www\.)?instagram\.com\//i.test(u));
    if (reel) return { url: reel, kind: "reel" };
    if (webUrl(p.video)) return { url: webUrl(p.video), kind: "video" };
    const rest = webUrl(p.product) || webUrl(p.site) || others.map(webUrl).find(Boolean) || webUrl(p.x);
    return rest ? { url: rest, kind: "project" } : null;
  }
  // Leadership certificates: config.js lists a key made from the person's email (not the email itself: this file is public).
  // Two FNV-1a passes over the lowercased email, 16 hex letters.
  function emailKey(email) {
    const s = String(email || "").trim().toLowerCase();
    let a = 0x811c9dc5, b = 0x01000193;
    for (let i = 0; i < s.length; i++) { a ^= s.charCodeAt(i); a = Math.imul(a, 0x01000193) >>> 0; b ^= s.charCodeAt(s.length - 1 - i); b = Math.imul(b, 0x811c9dc5) >>> 0; }
    return s ? (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0")) : "";
  }
  const leader = (email) => !!emailKey(email) && (CFG.leaders || []).includes(emailKey(email));
  // 1, 2 or 3 for a winning team (the order of certificate.winners in config.js), else 0
  const place = (team) => (CFG.winners || []).indexOf(winner(team)) + 1;
  // Which certificate: "winner" for a winning team, else "leader" for a listed leader, else "participation".
  // A listed leader in a winning team can get both: p.kind = "leader" asks for the leadership one.
  const kindOf = (p) => (p.kind === "leader" && leader(p.email) ? "leader" : place(p.team) ? "winner" : leader(p.email) ? "leader" : "participation");
  const TEMPLATE = { participation: "template.pdf", leader: "template-leadership.pdf", winner: "template-winner.pdf" };
  const fileName = (p) => `${certId(p.name, p.email, p.team)}_${nameOf(p.name, p.email).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")}${kindOf(p) === "leader" && place(p.team) ? "_Leadership" : ""}.pdf`;

  /* ---------- the PDF ---------- */
  // lib = { PDFLib, fontkit, qrcode }, files = { template, nameFont, textFont } as ArrayBuffers; returns the PDF's bytes
  async function build(lib, files, p) {
    const { PDFDocument, rgb } = lib.PDFLib;
    const shown = nameOf(p.name, p.email), name = shown.toUpperCase();
    if (!name) throw new Error("This person has no name.");
    const id = certId(p.name, p.email, p.team), qrTo = qrTarget(p), kind = kindOf(p);
    if (!qrTo) throw new Error(`${cleanName(p.team) || "This team"} gave no project link, so there is nothing for the certificate's QR code to open.`);
    const target = qrTo.url;

    const tpl = kind === "participation" ? files.template : (files.templates || {})[kind];
    if (!tpl) throw new Error("The certificate couldn't load. Check your connection and try again.");
    const doc = await PDFDocument.load(tpl);
    doc.registerFontkit(lib.fontkit);
    const nameFont = await doc.embedFont(files.nameFont, { subset: true });
    const textFont = await doc.embedFont(files.textFont, { subset: true });
    const page = doc.getPage(0);

    const have = new Set(nameFont.getCharacterSet());
    const missing = [...new Set([...name].filter((ch) => ch !== " " && !have.has(ch.codePointAt(0))))];
    if (missing.length) throw new Error(`The certificate's font has no letter for “${missing.join("")}” in ${shown}. Write the name in English letters.`);

    let size = 68;
    while (nameFont.widthOfTextAtSize(name, size) > NAME_MAX_W && size > 30) size--;
    page.drawText(name, { x: CENTER_X - nameFont.widthOfTextAtSize(name, size) / 2, y: PAGE_H - 608, size, font: nameFont, color: rgb(0, 0, 0) });

    if (kind === "winner") {   // the winner's blank has no "For their…" line: it names the place and the team
      // "For winning 1st place with team Marketing Maestros in the": the place and the team name in heavy black, like the event's name below it
      const bold = files.boldFont ? await doc.embedFont(files.boldFont, { subset: true }) : textFont;
      const grey = rgb(0x43 / 255, 0x43 / 255, 0x40 / 255), black = rgb(0, 0, 0);
      const parts = [["For winning ", textFont, grey], [(["1st", "2nd", "3rd"][place(p.team) - 1] || place(p.team) + "th") + " place", bold, black], [" with team ", textFont, grey], [winner(p.team), bold, black], [" in the", textFont, grey]];
      let ls = 30;
      const width = () => parts.reduce((n, t) => n + t[1].widthOfTextAtSize(t[0], ls), 0);
      while (width() > NAME_MAX_W && ls > 18) ls--;
      let x = CENTER_X - width() / 2;
      parts.forEach((t) => { page.drawText(t[0], { x, y: PAGE_H - 669, size: ls, font: t[1], color: t[2] }); x += t[1].widthOfTextAtSize(t[0], ls); });
    }

    const idText = "Certificate id: " + id;
    page.drawText(idText, { x: 1624 - textFont.widthOfTextAtSize(idText, 28), y: PAGE_H - 1103, size: 28, font: textFont, color: rgb(0, 0, 0) });

    const qr = lib.qrcode(0, "M");
    qr.addData(target);
    qr.make();
    const n = qr.getModuleCount(), cell = QR.size / n, ink = rgb(0.1686, 0.0706, 0.2078);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!qr.isDark(r, c)) continue;
        let e = c;
        while (e < n && qr.isDark(r, e)) e++;      // one rectangle per run of dark cells
        page.drawRectangle({ x: QR.x + c * cell, y: QR.y + QR.size - (r + 1) * cell, width: (e - c) * cell, height: cell, color: ink });
        c = e;
      }
    }
    page.drawText({ github: "Scan to see the project on GitHub", project: "Scan to see the project", reel: "Scan to see the project reel", video: "Scan to see the project video", site: "Scan to visit TuteDude" }[qrTo.kind], { x: 264, y: PAGE_H - 1065, size: 19, font: textFont, color: rgb(0, 0, 0) });
    page.drawText("tutedude.com", { x: 264, y: PAGE_H - 1091, size: 17, font: textFont, color: rgb(0x6b / 255, 0x0f / 255, 0x78 / 255) });

    doc.setTitle(`Certificate of ${{ leader: "Leadership", winner: "Achievement", participation: "Participation" }[kind]} - ${shown}`);
    doc.setSubject(`TuteDude Buildathon 2026 · ${id}`);
    doc.setAuthor("TuteDude");
    return doc.save();
  }

  /* ---------- in the browser: load what's needed once, then download ---------- */
  let loading = null;
  function script(src) {
    return new Promise((ok, bad) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => bad(new Error("The certificate couldn't load. Check your connection and try again."));
      document.head.appendChild(s);
    });
  }
  async function file(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("The certificate couldn't load. Check your connection and try again.");
    return r.arrayBuffer();
  }
  function ready() {
    if (!loading) {
      loading = (async () => {
        await Promise.all([script("vendor/pdf-lib.min.js"), script("vendor/fontkit.umd.min.js"), script("vendor/qrcode.js")]);
        const [template, nameFont, textFont] = await Promise.all([file("assets/certificate/template.pdf"), file("assets/certificate/Unna-Bold.ttf"), file("assets/certificate/Inter-Medium.ttf")]);
        return { lib: { PDFLib: root.PDFLib, fontkit: root.fontkit, qrcode: root.qrcode }, files: { template, nameFont, textFont } };
      })().catch((e) => { loading = null; throw e; });
    }
    return loading;
  }
  async function bytes(p) {
    const r = await ready();
    const kind = kindOf(p), t = r.files.templates || (r.files.templates = {});
    if (kind !== "participation" && !t[kind]) t[kind] = await file("assets/certificate/" + TEMPLATE[kind]);
    if (kind === "winner" && !r.files.boldFont) r.files.boldFont = await file("assets/certificate/Lato-Black.ttf");
    return build(r.lib, r.files, p);
  }
  function save(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  async function download(p) {
    save(new Blob([await bytes(p)], { type: "application/pdf" }), fileName(p));
  }

  /* ---------- many certificates in one .zip (files stored as they are: PDFs are already compressed) ---------- */
  let crcTable = null;
  function crc32(u8) {
    if (!crcTable) crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(entries) {   // entries: [{ name, data: Uint8Array }]
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    entries.forEach((f) => {
      const nm = enc.encode(f.name), crc = crc32(f.data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
      head.setUint32(14, crc, true); head.setUint32(18, f.data.length, true); head.setUint32(22, f.data.length, true); head.setUint16(26, nm.length, true);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, f.data.length, true); cen.setUint32(24, f.data.length, true); cen.setUint16(28, nm.length, true); cen.setUint32(42, offset, true);
      parts.push(head, nm, f.data);
      central.push(cen, nm);
      offset += 30 + nm.length + f.data.length;
    });
    const size = central.reduce((n, x) => n + x.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: "application/zip" });
  }
  // people: [{ name, email, team, github }]; onStep(done, total) after each one. Returns { made, failed: [{ name, error }] }
  async function downloadAll(people, zipName, onStep) {
    const entries = [], failed = [], used = new Set();
    for (let i = 0; i < people.length; i++) {
      try {
        let name = fileName(people[i]);
        if (used.has(name)) name = name.replace(/\.pdf$/, `_${i + 1}.pdf`);
        used.add(name);
        entries.push({ name, data: await bytes(people[i]) });
      } catch (e) { failed.push({ name: people[i].name, error: e.message }); }
      if (onStep) onStep(i + 1, people.length);
    }
    if (entries.length) save(zip(entries), zipName);
    return { made: entries.length, failed };
  }

  const api = { certId, nameOf, winner, place, kindOf, leader, emailKey, extraTeam, githubUrl, qrTarget, fileName, build, download, downloadAll, zip };
  root.BuildathonCert = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
