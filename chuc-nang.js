// Công cụ của chủ bộ sưu tập: gộp món trùng, sao lưu kèm ảnh, thống kê, phiếu in có mã QR.
(() => {
  const khongDau = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

  // ---------- Giá ----------
  // Đọc được "1,8 triệu", "1tr2", "380k", "15.500.000"; mã giá riêng (vd 1A2B) trả về "ma", không đoán.
  function docGia(s) {
    s = String(s || "").trim();
    if (!s) return null;
    let tong = 0, thay = false;
    let con = s.replace(/(\d+(?:[.,]\d+)?)\.?\s*(?:triệu|tr(?![a-zà-ỹ]))\s*(\d(?!\d|[.,]\d|\s*(?:triệu|tr|k)))?/gi, (_, a, b) => {
      tong += (parseFloat(a.replace(",", ".")) + (b ? b / 10 : 0)) * 1e6; thay = true; return " "; });
    con = con.replace(/(\d[\d.]*)\s*k(?![a-zà-ỹ])/gi, (_, a) => { tong += Number(a.replace(/\./g, "")) * 1e3; thay = true; return " "; });
    con = con.replace(/\d{1,3}(?:\.\d{3}){2,}/g, a => { tong += Number(a.replace(/\./g, "")); thay = true; return " "; });
    if (thay) return tong;
    return /\d\s*[A-F](?![a-zà-ỹ])/.test(s) ? "ma" : "khac";
  }

  // ---------- Món trùng ----------
  const BO = new Set(["cai", "va", "mon", "cua", "thoi", "doi", "nha", "gom", "men", "co", "bo"]);
  const tu = s => new Set(khongDau(s).split(/[^a-z0-9]+/).filter(x => x && !BO.has(x)));
  function capTrung(D) {
    const rieng = new Map(D.co_vat_rieng.map(r => [r.co_vat_id, String(r.ghi_chu || "")]));
    const theoMa = new Map(D.co_vat.map(c => [c.ma, c]));
    const khong = (a, b) => (rieng.get(a.id) || "").includes(`Không trùng: ${b.ma}.`) || (rieng.get(b.id) || "").includes(`Không trùng: ${a.ma}.`);
    const ra = new Map();
    const them = (a, b, diem) => {
      if (!a || !b || a === b || khong(a, b)) return;
      const k = [a.id, b.id].sort().join();
      if (!ra.has(k) || ra.get(k).diem < diem) ra.set(k, { a, b, diem });
    };
    // gợi ý ghi sẵn lúc nhập
    for (const c of D.co_vat) {
      const m = (rieng.get(c.id) || "").match(/Có thể trùng với ([^(\n]*)/);
      if (m) for (const ma of m[1].match(/[A-Z]{2}-\d+/g) || []) them(theoMa.get(ma), c, 2);
    }
    // tên gần giống nhau
    const ds = D.co_vat.map(c => [c, tu(c.ten)]);
    for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
      const [a, x] = ds[i], [b, y] = ds[j];
      let chung = 0; for (const t of x) if (y.has(t)) chung++;
      const diem = chung / (x.size + y.size - chung || 1);
      if (chung >= 2 && diem >= .6) them(a, b, diem);
    }
    return [...ra.values()].sort((p, q) => q.diem - p.diem || String(p.a.ma).localeCompare(String(q.a.ma)));
  }

  // Gộp món "bo" vào món "giu": chuyển ảnh, góp ý, điền chỗ trống rồi mới xóa "bo".
  async function gop(KHO, D, giu, bo) {
    if (D.binh_luan.some(x => x.co_vat_id === bo.id)) throw new Error(`${bo.ma} đang có trao đổi của đối tác, không gộp được. Hãy giữ món đó và gộp món kia vào.`);
    const m = {};
    for (const k of ["loai_hinh", "chat_lieu", "toc_nguoi", "xuat_xu", "kich_thuoc", "tinh_trang", "dac_diem", "nam_tu", "nam_den"])
      if ((giu[k] == null || giu[k] === "") && bo[k] != null && bo[k] !== "") m[k] = bo[k];
    if (giu.thoi_ky === "chua-ro" && bo.thoi_ky !== "chua-ro") m.thoi_ky = bo.thoi_ky;
    if (bo.mo_ta && !String(giu.mo_ta || "").includes(bo.mo_ta)) m.mo_ta = [giu.mo_ta, bo.mo_ta].filter(Boolean).join("\n\n");
    if (Object.keys(m).length) await KHO.sua("co_vat", giu.id, m);

    const r1 = D.co_vat_rieng.find(x => x.co_vat_id === giu.id) || {}, r2 = D.co_vat_rieng.find(x => x.co_vat_id === bo.id) || {};
    const r = { co_vat_id: giu.id }, khac = [];
    for (const [k, t] of [["gia_mua", "Giá"], ["mua_tu", "Mua từ"], ["ngay_mua", "Ngày"], ["noi_cat", "Nơi cất"], ["dang_ky", "Đăng ký"]]) {
      r[k] = r1[k] || r2[k] || "";
      if (r1[k] && r2[k] && r1[k] !== r2[k]) khac.push(`${t} theo ${bo.ma}: ${r2[k]}`);
    }
    r.ghi_chu = [r1.ghi_chu, r2.ghi_chu, ...khac, `Đã gộp: ${bo.ma}.`].filter(Boolean).join("\n");
    await KHO.ghiRieng(r);

    for (const a of D.anh.filter(x => x.co_vat_id === bo.id)) await KHO.sua("anh", a.id, { co_vat_id: giu.id });
    for (const x of D.de_xuat.filter(x => x.co_vat_id === bo.id)) await KHO.sua("de_xuat", x.id, { co_vat_id: giu.id });
    await KHO.xoa("co_vat", bo.id);
  }

  function moGop(c) {
    const { e, mo, hop, bao, chay, anhCua } = c;
    let boQua = new Set();
    const ve = () => {
      const D = c.D, link = c.link;
      const ds = capTrung(D).filter(p => !boQua.has(p.a.id + p.b.id));
      const p = ds[0];
      const cot = (m, ben) => {
        const r = D.co_vat_rieng.find(x => x.co_vat_id === m.id) || {}, anh = anhCua(m.id);
        return `<div><div class="nho">${e(m.ma)} · ${anh.length} ảnh</div><b>${e(m.ten)}</b>
          <div class="anh-nho">${anh.slice(0, 6).map(a => `<img loading="lazy" alt="" src="${e(link[a.path])}">`).join("") || "<span class='nho'>Chưa có ảnh</span>"}</div>
          <p class="nho">Giá: ${e(r.gia_mua || "—")} · Ngày: ${e(r.ngay_mua || "—")}</p><p class="nho ndung doan">${e(String(m.mo_ta || "").slice(0, 300))}</p>
          <button class="chinh" data-giu="${ben}">Giữ ${e(m.ma)}, gộp món kia vào</button></div>`;
      };
      mo(`<h2>Gộp món trùng</h2><p class="nho">${p ? `Còn ${ds.length} cặp nghi trùng. Xem ảnh rồi mới gộp: gộp xong không tách lại được.` : "Không còn cặp nào nghi trùng theo tên."}</p>
        ${p ? `<div class="doi">${cot(p.a, "a")}${cot(p.b, "b")}</div><div class="hang"><button data-khong>Hai món khác nhau</button><button data-sau>Để sau</button></div>` : ""}
        <div class="muc"><h3>Gộp theo mã</h3><form class="hang" id="ftay"><input name="giu" placeholder="Mã giữ lại" required><input name="bo" placeholder="Mã gộp vào" required><button>Gộp</button></form></div>`);
      const lam = async (giu, boDi) => {
        if (!confirm(`Gộp ${boDi.ma} vào ${giu.ma}? ${boDi.ma} sẽ bị xóa sau khi ảnh và thông tin đã chuyển sang.`)) return;
        hop.querySelectorAll("button").forEach(n => n.disabled = true);
        try { await gop(c.KHO, c.D, giu, boDi); bao("Đã gộp."); }
        finally { await c.napLai(); c.ve(); ve(); }
      };
      if (p) {
        hop.querySelectorAll("[data-giu]").forEach(n => n.onclick = chay(() => n.dataset.giu === "a" ? lam(p.a, p.b) : lam(p.b, p.a)));
        hop.querySelector("[data-sau]").onclick = () => { boQua.add(p.a.id + p.b.id); ve(); };
        hop.querySelector("[data-khong]").onclick = chay(async () => {
          const r = c.D.co_vat_rieng.find(x => x.co_vat_id === p.a.id) || { co_vat_id: p.a.id };
          await c.KHO.ghiRieng({ ...r, ghi_chu: [r.ghi_chu, `Không trùng: ${p.b.ma}.`].filter(Boolean).join("\n") });
          await c.napLai(); ve();
        });
      }
      const f = hop.querySelector("#ftay");
      f.onsubmit = chay(async ev => {
        ev.preventDefault();
        const tim = v => c.D.co_vat.find(m => String(m.ma).toUpperCase() === v.trim().toUpperCase());
        const giu = tim(f.elements.giu.value), boDi = tim(f.elements.bo.value);
        if (!giu || !boDi || giu === boDi) return bao("Không tìm thấy hai mã khác nhau.");
        await lam(giu, boDi);
      });
    };
    ve();
  }

  // ---------- Sao lưu kèm ảnh: file .zip không nén (ảnh JPEG nén nữa cũng không nhỏ hơn) ----------
  const BANG_CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = BANG_CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  async function zip(ds) {          // ds: [{ten, blob}]
    const phan = [], muc = []; let vt = 0;
    const dau = (dai, cac) => { const d = new DataView(new ArrayBuffer(dai)); let p = 0; for (const [co, v] of cac) { co === 4 ? d.setUint32(p, v, true) : d.setUint16(p, v, true); p += co; } return new Uint8Array(d.buffer); };
    for (const { ten, blob } of ds) {
      const t = new TextEncoder().encode(ten), crc = crc32(new Uint8Array(await blob.arrayBuffer()));
      const chung = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, blob.size], [4, blob.size], [2, t.length], [2, 0]];
      phan.push(dau(30, [[4, 0x04034b50], ...chung]), t, blob);
      muc.push(dau(46, [[4, 0x02014b50], [2, 20], ...chung, [2, 0], [2, 0], [2, 0], [4, 0], [4, vt]]), t);
      vt += 30 + t.length + blob.size;
    }
    const cd = muc.reduce((s, x) => s + x.length, 0);
    return new Blob([...phan, ...muc, dau(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, ds.length], [2, ds.length], [4, cd], [4, vt], [2, 0]])], { type: "application/zip" });
  }

  function taiVe(blob, ten) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = ten; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  function moSaoLuu(c) {
    const { mo, hop, chay } = c;
    const ngay = new Date().toISOString().slice(0, 10);
    mo(`<h2>Sao lưu</h2><p class="nho">File sao lưu có cả giá mua và ghi chú riêng. Cất ở nơi chỉ mình bạn mở được.</p>
      <div class="hang"><button class="chinh" data-zip>Tải cả chữ và ảnh (.zip)</button><button data-chu>Chỉ chữ (.json)</button></div>
      <p class="nho">${c.D.co_vat.length} món, ${c.D.anh.length} ảnh. Kèm ảnh có thể mất nhiều phút; giữ trang mở.</p><p data-tien></p>`);
    hop.querySelector("[data-chu]").onclick = () => taiVe(new Blob([JSON.stringify(c.D, null, 1)], { type: "application/json" }), `co-vat-sao-luu-${ngay}.json`);
    const nut = hop.querySelector("[data-zip]"), tien = hop.querySelector("[data-tien]");
    nut.onclick = chay(async () => {
      nut.disabled = true;
      try {
        await c.napLai();                                  // link ảnh chỉ sống 1 giờ
        const D = c.D, link = c.link, ma = new Map(D.co_vat.map(m => [m.id, m.ma || m.id]));
        const so = {}, viec = D.anh.map(a => { const k = String(ma.get(a.co_vat_id)).replace(/[^\w-]/g, "_"); so[k] = (so[k] || 0) + 1; return { a, ten: `anh/${k}/${so[k]}.jpg` }; });
        const ds = [], loi = []; let i = 0, xong = 0;
        await Promise.all(Array.from({ length: 6 }, async () => {
          while (i < viec.length) {
            const n = i++, v = viec[n];
            try { const r = await fetch(link[v.a.path]); if (!r.ok) throw 0; ds[n] = { ten: v.ten, blob: await r.blob() }; }
            catch { loi.push(v.ten); }
            tien.textContent = `Đang tải ảnh ${++xong}/${viec.length}…`;
          }
        }));
        const du = { ...D, anh: D.anh.map((a, n) => ({ ...a, file: viec[n].ten })) };
        tien.textContent = "Đang đóng gói…";
        taiVe(await zip([{ ten: "du-lieu.json", blob: new Blob([JSON.stringify(du, null, 1)]) }, ...ds.filter(Boolean)]), `co-vat-sao-luu-${ngay}.zip`);
        tien.textContent = loi.length ? `Đã tạo file nhưng THIẾU ${loi.length} ảnh không tải được. Hãy sao lưu lại.` : `Xong: ${D.co_vat.length} món, ${ds.length} ảnh. Xem trong thư mục Tải về.`;
      } finally { nut.disabled = false; }
    });
  }

  // ---------- Thống kê ----------
  function thongKe(D, THOI_KY) {
    const dem = f => { const o = {}; D.co_vat.forEach(c => { const k = f(c) || "Chưa ghi"; o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const ten = Object.fromEntries(THOI_KY.map(t => [t.id, t.ten]));
    const coAnh = new Set(D.anh.map(a => a.co_vat_id));
    const nam = {}; let tong = 0, doc = 0, ma = 0, khac = 0, trong = 0;
    for (const c of D.co_vat) {
      const r = D.co_vat_rieng.find(x => x.co_vat_id === c.id) || {}, g = docGia(r.gia_mua);
      if (g === null) { trong++; continue; }
      if (g === "ma") { ma++; continue; }
      if (g === "khac") { khac++; continue; }
      const n = (String(r.ngay_mua || "").match(/(19|20)\d\d/) || ["Không rõ năm"])[0];
      nam[n] ||= [0, 0]; nam[n][0] += g; nam[n][1]++; tong += g; doc++;
    }
    return { thoiKy: dem(c => ten[c.thoi_ky]), chatLieu: dem(c => c.chat_lieu), loaiHinh: dem(c => c.loai_hinh),
      thieuAnh: D.co_vat.filter(c => !coAnh.has(c.id)).length, chuaRo: D.co_vat.filter(c => c.thoi_ky === "chua-ro").length,
      nam: Object.entries(nam).sort(), tong, doc, ma, khac, trong };
  }

  function moThongKe(c) {
    const { e, mo } = c, t = thongKe(c.D, window.THOI_KY);
    const tien = v => `${(v / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} triệu`;
    const cot = (ds, chu = v => v, gt = x => x[1]) => { const max = Math.max(1, ...ds.map(gt));
      return `<div class="bang">${ds.map(x => `<span>${e(x[0])}</span><i style="width:${gt(x) / max * 100}%"></i><b>${e(chu(x[1]))}</b>`).join("")}</div>`; };
    mo(`<h2>Thống kê</h2><p>${c.D.co_vat.length} món · ${c.D.anh.length} ảnh · ${t.thieuAnh} món chưa có ảnh · ${t.chuaRo} món chưa rõ thời kỳ</p>
      <div class="muc"><h3>Chi tiêu (chỉ bạn thấy)</h3><p><b>${tien(t.tong)}</b> từ ${t.doc} món đọc được giá.</p>
        <p class="nho">Chưa tính: ${t.ma} món ghi bằng mã giá, ${t.khac} món ghi giá không rõ đơn vị, ${t.trong} món không ghi giá. Món trùng chưa gộp có thể bị tính hai lần; ghi chú một giá cho cả lô chỉ tính một lần. Năm lấy theo ngày ghi.</p>
        ${cot(t.nam, v => `${tien(v[0])} (${v[1]})`, x => x[1][0])}</div>
      <div class="muc"><h3>Theo thời kỳ</h3>${cot(t.thoiKy)}</div>
      <div class="muc"><h3>Theo chất liệu</h3>${cot(t.chatLieu)}</div>
      <div class="muc"><h3>Theo loại hình</h3>${cot(t.loaiHinh)}</div>`);
  }

  // ---------- Phiếu hiện vật có mã QR (không in giá, nơi mua, nơi cất) ----------
  const QR = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm";
  async function inPhieu(c, m) {
    const { e, anhCua } = c;
    const url = `${location.origin}${location.pathname}#${m.id}`;
    let ma = "";
    try { const tai = await Promise.race([import(QR), new Promise((_, loi) => setTimeout(() => loi(new Error("quá lâu")), 6000))]); const q = tai.default(0, "M"); q.addData(url); q.make(); ma = q.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); }
    catch (x) { console.error(x); c.bao("Không tạo được mã QR, phiếu in không có mã."); }
    let o = document.querySelector("#phieu");
    if (!o) { o = Object.assign(document.createElement("div"), { id: "phieu" }); document.body.append(o); }
    const a = anhCua(m.id).find(a => a.duyet);
    const dong = (t, v) => v ? `<dt>${t}</dt><dd>${e(v)}</dd>` : "";
    o.innerHTML = `<div class="dau"><div><h1>${e(m.ten)}</h1><p>${e(m.ma)} · ${e(window.THOI_KY.find(t => t.id === m.thoi_ky)?.ten)}</p></div><div class="qr">${ma}</div></div>
      ${a ? `<img alt="" src="${e(c.link[a.path])}">` : ""}
      <dl>${dong("Loại hình", m.loai_hinh)}${dong("Chất liệu", m.chat_lieu)}${dong("Đặc điểm", m.dac_diem)}${dong("Xuất xứ", m.xuat_xu)}${dong("Kích thước", m.kich_thuoc)}${dong("Tình trạng", m.tinh_trang)}</dl>
      <p class="mt">${e(String(m.mo_ta || "").slice(0, 900))}${String(m.mo_ta || "").length > 900 ? "…" : ""}</p>`;
    await Promise.all([...o.querySelectorAll("img")].map(i => i.decode().catch(() => {})));
    c.hop.close();
    window.print();
  }

  window.CHUC_NANG = { docGia, capTrung, gop, zip, thongKe, moGop, moSaoLuu, moThongKe, inPhieu };
})();
