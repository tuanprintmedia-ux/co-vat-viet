(() => {
  const $ = s => document.querySelector(s);
  const than = $("#than"), dau = $("#dau"), hop = $("#hop");
  const e = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TK = Object.fromEntries(window.THOI_KY.map(t => [t.id, t]));
  const TRAO = { khong: "", trao_doi: "Có thể trao đổi", ban: "Đang bán" };
  let chonNhieu = false; const daChon = new Set();
  let toi = null, D = {}, link = {}, cach = "dong", loc = { q: "", thoi_ky: "", loai_hinh: "", chat_lieu: "", toc_nguoi: "", trao_doi: "", tu: "", den: "" };

  const nam = n => n == null || n === "" ? "?" : n < 0 ? `${(-n).toLocaleString("vi-VN")} TCN` : String(n);
  const khoang = c => c.nam_tu == null && c.nam_den == null ? "chưa định niên đại" : `${nam(c.nam_tu)} – ${nam(c.nam_den)}`;
  const moc = c => c.nam_tu ?? c.nam_den ?? TK[c.thoi_ky]?.tu ?? 0;
  const laChu = () => toi?.vai_tro === "chu";
  const bao = m => { const b = $("#bao"); (hop.open ? hop : document.body).append(b); b.textContent = m; b.style.display = "block"; clearTimeout(b.t); b.t = setTimeout(() => b.style.display = "none", 4000); };
  const chay = f => async ev => { try { await f(ev); } catch (x) { bao("Lỗi: " + x.message); console.error(x); } };

  async function napLai() {
    const bang = window.CAC_BANG.filter(b => b !== "co_vat_rieng" || laChu());
    const ds = await Promise.all(bang.map(b => KHO.doc(b)));
    D = { co_vat_rieng: [], ...Object.fromEntries(bang.map((b, i) => [b, ds[i]])) };
    D.co_vat.sort((a, b) => moc(a) - moc(b));
    link = await KHO.linkAnh(D.anh.map(a => a.path));
  }

  async function khoiDong() {
    toi = await KHO.phien();
    if (!toi) return manVao();
    if (toi.vai_tro === "cho") {
      dau.innerHTML = `<h1>Cổ vật Việt</h1><button id="ra">Thoát</button>`;
      than.innerHTML = `<p>Tài khoản <b>${e(toi.email)}</b> đang chờ chủ bộ sưu tập kích hoạt.</p>`;
      $("#ra").onclick = thoat; return;
    }
    await napLai(); ve();
    const id = location.hash.slice(1);
    if (id && D.co_vat.some(c => c.id === id)) moHoSo(id);
  }
  const thoat = chay(async () => { await KHO.ra(); hop.close(); D = {}; link = {}; hop.innerHTML = ""; khoiDong(); });

  function manVao() {
    dau.innerHTML = `<h1>Cổ vật Việt</h1>`;
    than.innerHTML = KHO.thu
      ? `<div id="vao"><h2>Chế độ chạy thử</h2><p class="nho">Chưa nối máy chủ. Dữ liệu chỉ lưu trong trình duyệt này và chưa có bảo mật thật.</p>
         <div class="hang"><button class="chinh" data-thu="chu">Vào vai chủ</button><button data-thu="dt">Vào vai đối tác</button></div></div>`
      : `<form id="vao"><h2>Đăng nhập</h2><label>Email<input name="email" type="email" required autocomplete="username"></label>
         <label>Mật khẩu<input name="mk" type="password" required autocomplete="current-password"></label>
         <div class="hang"><button class="chinh">Vào</button></div><p class="nho">Tài khoản do chủ bộ sưu tập cấp.</p></form>`;
    than.querySelectorAll("[data-thu]").forEach(b => b.onclick = chay(async () => { await KHO.vao(b.dataset.thu); khoiDong(); }));
    const f = $("form#vao");
    if (f) f.onsubmit = chay(async ev => { ev.preventDefault(); await KHO.vao(f.email.value, f.mk.value); await khoiDong(); });
  }

  const khongDau = s => String(s).normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
  function danhSach() {
    const q = khongDau(loc.q);
    return D.co_vat.filter(c =>
      (!q || khongDau([c.ma, c.ten, c.mo_ta, c.dac_diem, c.xuat_xu, c.toc_nguoi].join(" ")).includes(q)) &&
      ["thoi_ky", "loai_hinh", "chat_lieu", "toc_nguoi", "trao_doi"].every(k => !loc[k] || c[k] === loc[k]) &&
      // lọc theo năm: khoảng niên đại của món giao với khoảng đang chọn
      (loc.tu === "" || (c.nam_den ?? c.nam_tu ?? TK[c.thoi_ky]?.den) >= +loc.tu) &&
      (loc.den === "" || (c.nam_tu ?? c.nam_den ?? TK[c.thoi_ky]?.tu) <= +loc.den));
  }

  // ảnh đại diện là ảnh đứng đầu theo thời điểm (luc); "Làm ảnh đại diện" kéo ảnh lên đầu
  const anhCua = id => D.anh.filter(a => a.co_vat_id === id).sort((a, b) => Date.parse(a.luc || 0) - Date.parse(b.luc || 0) || String(a.id).localeCompare(String(b.id)));

  function the(c) {
    const a = anhCua(c.id).find(a => a.duyet);
    const dong = [c.loai_hinh, c.chat_lieu].filter(Boolean).join(" · ");
    return `<div class="the ${chonNhieu && daChon.has(c.id) ? "da-chon" : ""}" data-id="${e(c.id)}" role="button" tabindex="0"><div class="hinh">${a ? `<img loading="lazy" alt="" src="${e(link[a.path])}">` : "Chưa có ảnh"}</div>
      <div class="chu"><b class="ten">${e(c.ten)}</b><div class="nho mot-dong">${e(khoang(c))}</div><div class="nho mot-dong">${e(dong) || "&nbsp;"}</div>
      <div class="nho mota">${e(c.mo_ta)}</div><button type="button" class="them" hidden>… xem thêm</button>
      <div class="nhan-ds">${TRAO[c.trao_doi] ? `<span class="nhan">${TRAO[c.trao_doi]}</span>` : ""}${laChu() && c.hien ? `<span class="nhan">Đối tác thấy</span>` : ""}</div></div></div>`;
  }

  function veKetQua() {
    const ds = danhSach(), o = $("#kq");
    let h = "";
    if (cach === "dong") {
      const dangLoc = Object.values(loc).some(v => v !== "");
      h = window.THOI_KY.map(t => {
        const m = ds.filter(c => c.thoi_ky === t.id);
        if (!m.length && dangLoc) return "";
        return `<section class="moc ${m.length ? "" : "trong"}"><h2>${e(t.ten)}</h2><div class="nho">${e(t.nhom)}${t.tu == null ? "" : ` · ${nam(t.tu)} – ${nam(t.den)}`} · ${m.length} món</div>
          ${m.length ? `<div class="luoi">${m.map(the).join("")}</div>` : ""}</section>`;
      }).join("");
    } else if (cach === "luoi") h = `<div class="luoi">${ds.map(the).join("")}</div>`;
    else {
      const nhom = {};
      // đặc điểm ghi cách nhau bằng dấu phẩy: món nhiều đặc điểm hiện ở nhiều nhóm
      ds.forEach(c => (cach === "dac_diem" ? String(c.dac_diem || "").split(/[,;]/).map(x => x.trim().toLowerCase()).filter(Boolean) : [c[cach]].filter(Boolean))
        .concat(c[cach] ? [] : ["Chưa ghi"]).forEach(k => (nhom[k] ||= []).push(c)));
      h = Object.keys(nhom).sort((a, b) => a.localeCompare(b, "vi")).map(k => `<h2>${e(k)} <span class="nho">${nhom[k].length} món</span></h2><div class="luoi">${nhom[k].map(the).join("")}</div>`).join("");
    }
    o.innerHTML = `<p class="nho">${ds.length} / ${D.co_vat.length} món</p>` + (ds.length || cach === "dong" ? h : "<p>Không có món nào khớp.</p>");
    // chỉ hiện "xem thêm" khi chữ thật sự bị cắt bớt
    const cat = [...o.querySelectorAll(".the")].filter(t => [...t.querySelectorAll(".ten, .mota, .mot-dong")].some(x => x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1));
    cat.forEach(t => t.querySelector(".them").hidden = false);
    o.querySelectorAll(".them").forEach(n => n.onclick = ev => {
      ev.stopPropagation();
      n.textContent = n.closest(".the").classList.toggle("mo-chu") ? "Thu gọn" : "… xem thêm";
    });
    o.querySelectorAll("[data-id]").forEach(b => b.onkeydown = ev => { if (ev.target === b && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); b.click(); } });
    o.querySelectorAll("[data-id]").forEach(b => b.onclick = () => {
      if (!chonNhieu) return moHoSo(b.dataset.id);
      const id = b.dataset.id;
      daChon.has(id) ? daChon.delete(id) : daChon.add(id);
      o.querySelectorAll(`[data-id="${CSS.escape(id)}"]`).forEach(n => n.classList.toggle("da-chon", daChon.has(id)));
      veThanhChon();
    });
  }

  function veThanhChon() {
    const o = $("#chon");
    if (!chonNhieu) { o.innerHTML = ""; return; }
    const goiY = k => giaTri(k).map(([v]) => `<option value="${e(v)}">`).join("");
    o.innerHTML = `<div class="hang thanh-chon"><b>Đã chọn ${daChon.size}</b><button id="chon-het">Chọn hết đang lọc</button><button id="bo-chon">Bỏ chọn</button>
      <select id="g-tk" aria-label="Gán thời kỳ"><option value="">Thời kỳ: giữ nguyên</option>${window.THOI_KY.map(t => `<option value="${t.id}">${e(t.ten)}</option>`).join("")}</select>
      <input id="g-lh" list="ds-lh" placeholder="Loại hình: giữ nguyên"><datalist id="ds-lh">${goiY("loai_hinh")}</datalist>
      <input id="g-cl" list="ds-cl" placeholder="Chất liệu: giữ nguyên"><datalist id="ds-cl">${goiY("chat_lieu")}</datalist>
      <button class="chinh" id="gan">Áp dụng</button></div>`;
    $("#chon-het").onclick = () => { danhSach().forEach(c => daChon.add(c.id)); veKetQua(); veThanhChon(); };
    $("#bo-chon").onclick = () => { daChon.clear(); veKetQua(); veThanhChon(); };
    $("#gan").onclick = chay(async () => {
      const m = Object.fromEntries([["thoi_ky", "#g-tk"], ["loai_hinh", "#g-lh"], ["chat_lieu", "#g-cl"]].map(([k, s]) => [k, $(s).value.trim()]).filter(x => x[1]));
      if (!daChon.size || !Object.keys(m).length) return bao("Chọn món và ít nhất một giá trị cần gán.");
      if (!confirm(`Đổi ${daChon.size} món?`)) return;
      $("#gan").disabled = true;
      let n = 0;
      try { for (const id of daChon) { await KHO.sua("co_vat", id, m); n++; } daChon.clear(); bao(`Đã đổi ${n} món.`); }
      finally { await napLai(); ve(); }
    });
  }

  const chon = (k, nhan, ds) => `<select data-loc="${k}" aria-label="${nhan}"><option value="">${nhan}: tất cả</option>${ds.map(([v, t]) => `<option value="${e(v)}" ${loc[k] === v ? "selected" : ""}>${e(t)}</option>`).join("")}</select>`;
  const giaTri = k => [...new Set(D.co_vat.map(c => c[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi")).map(v => [v, v]);

  function ve() {
    dau.innerHTML = `<h1>Cổ vật Việt</h1><span class="nho">${e(toi.ten || toi.email)}${KHO.thu ? " · chạy thử" : ""}</span>
      ${laChu() ? `<button class="chinh" id="moi">+ Thêm cổ vật</button><button id="dt">Đối tác</button><button id="xuat">Sao lưu</button><button id="gop">Gộp trùng</button><button id="tk">Thống kê</button><button id="nhap">Nhập hàng loạt</button><button id="nhieu" class="${chonNhieu ? "chon" : ""}">${chonNhieu ? "Xong chọn" : "Sửa nhiều món"}</button>` : ""}
      ${KHO.thu ? "" : `<button id="mk">Đổi mật khẩu</button>`}<button id="ra">Thoát</button>`;
    than.innerHTML = `<div class="hang">${[["dong", "Dòng thời gian"], ["luoi", "Theo năm"], ["loai_hinh", "Theo loại hình"], ["chat_lieu", "Theo chất liệu"], ["dac_diem", "Theo đặc điểm"]]
        .map(([v, t]) => `<button data-cach="${v}" class="${cach === v ? "chon" : ""}">${t}</button>`).join("")}</div>
      <div class="hang"><input data-loc="q" type="search" placeholder="Tìm tên, mã, đặc điểm…" value="${e(loc.q)}">
        ${chon("thoi_ky", "Thời kỳ", window.THOI_KY.map(t => [t.id, t.ten]))}${chon("loai_hinh", "Loại hình", giaTri("loai_hinh"))}
        ${chon("chat_lieu", "Chất liệu", giaTri("chat_lieu"))}${chon("toc_nguoi", "Tộc người", giaTri("toc_nguoi"))}
        ${chon("trao_doi", "Trao đổi", [["trao_doi", TRAO.trao_doi], ["ban", TRAO.ban]])}
        <input data-loc="tu" type="number" placeholder="Từ năm (âm = TCN)" value="${e(loc.tu)}"><input data-loc="den" type="number" placeholder="Đến năm" value="${e(loc.den)}"></div>
      <div id="chon"></div><div id="kq"></div>`;
    than.querySelectorAll("[data-cach]").forEach(b => b.onclick = () => { cach = b.dataset.cach; ve(); });
    than.querySelectorAll("[data-loc]").forEach(i => i.oninput = () => { loc[i.dataset.loc] = i.value; veKetQua(); });
    $("#ra").onclick = thoat;
    if ($("#mk")) $("#mk").onclick = doiMK;
    if (laChu()) { $("#moi").onclick = () => moForm(); $("#dt").onclick = moDoiTac; $("#xuat").onclick = () => CHUC_NANG.moSaoLuu(nguCanh()); $("#gop").onclick = () => CHUC_NANG.moGop(nguCanh()); $("#tk").onclick = () => CHUC_NANG.moThongKe(nguCanh()); $("#nhap").onclick = moNhap; $("#nhieu").onclick = () => { chonNhieu = !chonNhieu; daChon.clear(); ve(); }; }
    veKetQua(); veThanhChon();
  }

  function mo(html) {
    hop.innerHTML = `<div class="hang" style="justify-content:flex-end"><button data-dong>Đóng</button></div>${html}`;
    hop.querySelector("[data-dong]").onclick = () => hop.close();
    if (!hop.open) hop.showModal();
  }

  async function thuNho(file) {
    const img = await createImageBitmap(file);
    const k = Math.min(1, (KHO.thu ? 900 : 1800) / Math.max(img.width, img.height));
    const cv = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    return new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.85));
  }

  function moHoSo(id) {
    const c = D.co_vat.find(x => x.id === id);
    if (!c) return hop.close();
    const cua = b => D[b].filter(x => x.co_vat_id === id).sort((a, b) => String(a.luc).localeCompare(String(b.luc)));
    const rieng = D.co_vat_rieng.find(x => x.co_vat_id === id);
    const dong = (t, v) => v ? `<dt>${t}</dt><dd class="ndung">${e(v)}</dd>` : "";
    const ngay = s => new Date(s).toLocaleString("vi-VN");
    const duyet = (b, x) => laChu() ? `${x.duyet ? "" : `<button data-duyet="${b}:${e(x.id)}">Duyệt</button>`} <button data-xoa="${b}:${e(x.id)}">Xóa</button>` : "";
    mo(`<h2>${e(c.ten)}</h2><div class="nho">${e(c.ma)} · ${e(TK[c.thoi_ky]?.ten)} · ${e(khoang(c))}</div>
      ${laChu() ? `<div class="hang"><button id="sua">Sửa hồ sơ</button><button id="in">In phiếu + mã QR</button><button id="xoacv">Xóa món này</button></div>` : ""}
      <div class="anh-ds">${anhCua(id).map((a, i) => `<figure style="margin:0"><a href="${e(link[a.path])}" target="_blank" rel="noopener"><img alt="${e(a.chu_thich)}" src="${e(link[a.path])}"></a>
        <figcaption class="nho"><div class="mot-dong ct" title="${e(a.chu_thich)}">${e(a.chu_thich) || "&nbsp;"}</div>${a.duyet ? "" : "<b>(chờ duyệt)</b>"} – ${e(a.ten_nguoi)} ${duyet("anh", a)}</figcaption>
          ${laChu() ? `<div class="nut-anh">${i === 0 ? `<span class="nhan">Ảnh đại diện</span>` : a.duyet ? `<button data-dai="${e(a.id)}">Làm đại diện</button>` : ""}<button data-suaanh="${e(a.id)}">Cắt / đo</button><button data-thay="${e(a.id)}">Thay ảnh</button></div>` : ""}</figure>`).join("")}</div>
      <input type="file" accept="image/*" id="fthay" hidden>
      <form id="fanh" class="hang"><input type="file" name="f" accept="image/*" multiple required><input name="ct" placeholder="Chú thích ảnh"><button>Thêm ảnh</button></form>
      <dl>${dong("Loại hình", c.loai_hinh)}${dong("Chất liệu", c.chat_lieu)}${dong("Đặc điểm", c.dac_diem)}${dong("Tộc người", c.toc_nguoi)}${dong("Xuất xứ", c.xuat_xu)}
        ${dong("Kích thước", c.kich_thuoc)}${dong("Tình trạng", c.tinh_trang)}${dong("Trao đổi", TRAO[c.trao_doi])}${dong("Ghi chú", c.mo_ta)}</dl>
      ${rieng ? `<div class="muc"><h3>Riêng của chủ</h3><dl>${dong("Giá mua", rieng.gia_mua)}${dong("Mua từ", rieng.mua_tu)}${dong("Ngày mua", rieng.ngay_mua)}${dong("Nơi cất", rieng.noi_cat)}${dong("Đăng ký", rieng.dang_ky)}${dong("Ghi chú riêng", rieng.ghi_chu)}</dl></div>` : ""}
      <div class="muc"><h3>Thông tin đóng góp</h3>${cua("de_xuat").map(x => `<p><span class="nho">${e(x.ten_nguoi)} · ${ngay(x.luc)} ${x.duyet ? "" : "· chờ duyệt"}</span><br><span class="ndung">${e(x.noi_dung)}</span><br>${duyet("de_xuat", x)}</p>`).join("")}
        <form id="fdx"><textarea name="t" required maxlength="8000" placeholder="Bổ sung niên đại, xuất xứ, tài liệu so sánh…"></textarea><button>Gửi thông tin</button></form></div>
      <div class="muc"><h3>Trao đổi</h3><p class="nho">Mọi đối tác xem được món này đều đọc được. Không ghi điều cần giữ kín.</p>
        ${cua("binh_luan").map(x => `<p><span class="nho">${e(x.ten_nguoi)} · ${ngay(x.luc)}</span><br><span class="ndung">${e(x.noi_dung)}</span> ${laChu() || x.nguoi === toi.id ? `<button data-xoa="binh_luan:${e(x.id)}">Xóa</button>` : ""}</p>`).join("")}
        <form id="fbl"><textarea name="t" required maxlength="4000" placeholder="Viết trao đổi, hỏi giá, đề nghị…"></textarea><button>Gửi</button></form></div>`);

    hop.querySelectorAll(".ct").forEach(n => n.onclick = () => n.classList.toggle("mot-dong"));
    const lai = async () => { await napLai(); ve(); moHoSo(id); };
    const gui = (f, xl) => { const fm = hop.querySelector(f); fm.onsubmit = chay(async ev => {
      ev.preventDefault(); const nut = fm.querySelector("button"); nut.disabled = true;
      try { await xl(fm); await lai(); } finally { nut.disabled = false; } }); };
    gui("#fanh", async fm => {
      for (const file of fm.f.files) {
        const path = await KHO.taiAnh(id, await thuNho(file));
        await KHO.them("anh", { co_vat_id: id, path, chu_thich: fm.ct.value, duyet: laChu() });
      }
    });
    gui("#fdx", fm => KHO.them("de_xuat", { co_vat_id: id, noi_dung: fm.t.value, duyet: laChu() }));
    gui("#fbl", fm => KHO.them("binh_luan", { co_vat_id: id, noi_dung: fm.t.value }));
    hop.querySelectorAll("[data-duyet]").forEach(n => n.onclick = chay(async () => { const [b, i] = n.dataset.duyet.split(":"); await KHO.sua(b, i, { duyet: true }); await lai(); }));
    hop.querySelectorAll("[data-xoa]").forEach(n => n.onclick = chay(async () => {
      if (!confirm("Xóa mục này? Không khôi phục được.")) return;
      const [b, i] = n.dataset.xoa.split(":");
      if (b === "anh") await KHO.xoaAnh(D.anh.find(a => a.id === i).path);
      await KHO.xoa(b, i); await lai(); }));
    if (laChu()) {
      // ảnh mới giữ nguyên chỗ (chú thích, thứ tự) của ảnh bị thay; ảnh cũ xóa sau cùng
      const thayFile = async (a, blob) => {
        const path = await KHO.taiAnh(id, blob);
        await KHO.sua("anh", a.id, { path });
        await KHO.xoaAnh(a.path);
      };
      const timAnh = i => D.anh.find(a => a.id === i);
      hop.querySelectorAll("[data-dai]").forEach(n => n.onclick = chay(async () => {
        const dau = Date.parse(anhCua(id)[0].luc || 0) || Date.now();
        await KHO.sua("anh", n.dataset.dai, { luc: new Date(dau - 1000).toISOString() }); await lai();
      }));
      const ft = hop.querySelector("#fthay");
      hop.querySelectorAll("[data-thay]").forEach(n => n.onclick = () => {
        ft.onchange = chay(async () => {
          const file = ft.files[0]; if (!file) return;
          if (!confirm("Thay ảnh này bằng ảnh mới? Ảnh cũ sẽ bị xóa.")) { ft.value = ""; return; }
          n.disabled = true;
          try { await thayFile(timAnh(n.dataset.thay), await thuNho(file)); await lai(); } finally { n.disabled = false; ft.value = ""; }
        });
        ft.click();
      });
      hop.querySelectorAll("[data-suaanh]").forEach(n => n.onclick = chay(async () => {
        const a = timAnh(n.dataset.suaanh);
        mo(`<div id="sa"></div>`);
        await window.SUA_ANH.mo(hop.querySelector("#sa"), {
          url: link[a.path], bao,
          xong: async () => { await napLai(); ve(); moHoSo(id); },
          ghiKichThuoc: t => KHO.sua("co_vat", id, { kich_thuoc: t }),
          luu: async (blob, thay) => {
            if (thay) return thayFile(a, blob);
            const path = await KHO.taiAnh(id, blob);
            await KHO.them("anh", { co_vat_id: id, path, chu_thich: a.chu_thich, duyet: true });
          }
        });
      }));
      hop.querySelector("#in").onclick = chay(() => CHUC_NANG.inPhieu(nguCanh(), c));
      hop.querySelector("#sua").onclick = () => moForm(c);
      hop.querySelector("#xoacv").onclick = chay(async () => {
        if (!confirm(`Xóa hẳn "${c.ten}" cùng ảnh và trao đổi? Không khôi phục được.`)) return;
        await KHO.xoa("co_vat", id); await napLai(); hop.close(); ve(); });
    }
  }

  const O = [["ma", "Mã số"], ["ten", "Tên cổ vật *"], ["loai_hinh", "Loại hình"], ["chat_lieu", "Chất liệu"], ["dac_diem", "Đặc điểm (men, hoa văn, kỹ thuật)"], ["toc_nguoi", "Tộc người"], ["xuat_xu", "Xuất xứ"], ["kich_thuoc", "Kích thước"], ["tinh_trang", "Tình trạng"]];
  const R = [["gia_mua", "Giá mua"], ["mua_tu", "Mua từ / được tặng từ"], ["ngay_mua", "Ngày có được"], ["noi_cat", "Nơi cất"], ["dang_ky", "Đăng ký cổ vật (số, cơ quan)"], ["ghi_chu", "Ghi chú riêng"]];
  function moForm(c = {}) {
    const r = D.co_vat_rieng.find(x => x.co_vat_id === c.id) || {};
    const o = (v, [k, t]) => `<label>${t}<input name="${k}" value="${e(v[k])}" ${k === "ten" ? "required" : ""}></label>`;
    mo(`<h2>${c.id ? "Sửa hồ sơ" : "Thêm cổ vật"}</h2><form id="fcv">
      <div class="o2">${O.map(x => o(c, x)).join("")}
        <label>Thời kỳ *<select name="thoi_ky" required><option value="">Chọn…</option>${window.THOI_KY.map(t => `<option value="${t.id}" ${c.thoi_ky === t.id ? "selected" : ""}>${e(t.ten)}</option>`).join("")}</select></label>
        <label>Niên đại từ năm (âm = TCN)<input type="number" name="nam_tu" value="${e(c.nam_tu)}"></label>
        <label>Đến năm<input type="number" name="nam_den" value="${e(c.nam_den)}"></label>
        <label>Trao đổi<select name="trao_doi">${Object.entries({ khong: "Không", trao_doi: TRAO.trao_doi, ban: TRAO.ban }).map(([v, t]) => `<option value="${v}" ${c.trao_doi === v ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <label>Ghi chú (đối tác thấy)<textarea name="mo_ta">${e(c.mo_ta)}</textarea></label>
      <label class="ngang"><input type="checkbox" name="hien" ${c.hien ? "checked" : ""}> Cho đối tác xem món này</label>
      <h3>Riêng của bạn</h3><div class="o2">${R.map(x => o(r, x)).join("")}</div>
      <div class="hang"><button class="chinh">Lưu</button></div></form>`);
    const f = hop.querySelector("#fcv");
    f.onsubmit = chay(async ev => {
      ev.preventDefault();
      const v = k => f.elements[k].value.trim();
      const so = k => v(k) === "" ? null : Number(v(k));
      const m = Object.fromEntries([...O.map(x => x[0]), "thoi_ky", "trao_doi", "mo_ta"].map(k => [k, v(k)]));
      Object.assign(m, { nam_tu: so("nam_tu"), nam_den: so("nam_den"), hien: f.elements.hien.checked });
      if (m.nam_tu != null && m.nam_den != null && m.nam_tu > m.nam_den) return bao("Năm bắt đầu đang lớn hơn năm kết thúc.");
      if ((m.nam_tu ?? 0) > 1976 || (m.nam_den ?? 0) > 1976) return bao("Trang chỉ nhận niên đại đến năm 1976.");
      const nut = f.querySelector(".chinh"); nut.disabled = true;
      try {
        let id = c.id;
        if (id) await KHO.sua("co_vat", id, m); else id = (await KHO.them("co_vat", m)).id;
        c.id = id; // lưu lại lần nữa thì sửa, không tạo trùng
        await KHO.ghiRieng({ co_vat_id: id, ...Object.fromEntries(R.map(([k]) => [k, v(k)])) });
        await napLai(); ve(); moHoSo(id);
      } finally { nut.disabled = false; }
    });
  }

  function moDoiTac() {
    mo(`<h2>Đối tác</h2><p class="nho">${KHO.thu ? "Chế độ thử có sẵn một đối tác giả." : "Tạo tài khoản trong Supabase (Authentication → Users → Add user), rồi kích hoạt ở đây."}</p>
      ${D.thanh_vien.filter(t => t.vai_tro !== "chu").map(t => `<div class="hang"><b>${e(t.email)}</b><input data-ten="${e(t.id)}" value="${e(t.ten)}" aria-label="Tên hiển thị">
        <select data-vt="${e(t.id)}" aria-label="Quyền"><option value="cho" ${t.vai_tro === "cho" ? "selected" : ""}>Chờ / khóa</option><option value="doi_tac" ${t.vai_tro === "doi_tac" ? "selected" : ""}>Đối tác</option></select></div>`).join("") || "<p>Chưa có đối tác.</p>"}`);
    const doi = (s, cot, k) => hop.querySelectorAll(s).forEach(n => n.onchange = chay(async () => { await KHO.sua("thanh_vien", n.dataset[k], { [cot]: n.value }); await napLai(); bao("Đã lưu."); }));
    doi("[data-vt]", "vai_tro", "vt"); doi("[data-ten]", "ten", "ten");
  }

  function doiMK() {
    mo(`<h2>Đổi mật khẩu</h2><form id="fmk"><label>Mật khẩu mới (ít nhất 8 ký tự)<input type="password" name="mk" minlength="8" required autocomplete="new-password"></label><div class="hang"><button class="chinh">Lưu</button></div></form>`);
    const f = hop.querySelector("#fmk");
    f.onsubmit = chay(async ev => { ev.preventDefault(); await KHO.doiMatKhau(f.mk.value); hop.close(); bao("Đã đổi mật khẩu."); });
  }

  function moNhap() {
    mo(`<h2>Nhập hàng loạt</h2><p class="nho">Chọn một hoặc nhiều file gói nhập (.json). Món nhập vào đều ẩn với đối tác. Giữ trang mở đến khi báo xong.</p>
      <input type="file" accept=".json,application/json" id="fnhap" multiple><p id="tien" class="nho"></p>`);
    const o = hop.querySelector("#fnhap"), tien = hop.querySelector("#tien");
    o.onchange = chay(async () => {
      o.disabled = true;
      try {
        const ds = [...o.files].sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
        const k = { moi: 0, coSan: 0, anh: 0 };
        for (const [i, f] of ds.entries()) {
          const goi = JSON.parse(await f.text());
          await napLai();
          const r = await window.nhapGoi(goi, KHO, D, s => tien.textContent = `File ${i + 1}/${ds.length} – ${s}`);
          for (const x in k) k[x] += r[x];
        }
        tien.textContent = `Xong: ${k.moi} món mới, ${k.coSan} món đã có, ${k.anh} ảnh.`;
      } catch (x) { tien.textContent = "Dừng vì lỗi: " + x.message + " – chọn lại file để nhập tiếp."; }
      finally { await napLai(); ve(); o.disabled = false; o.value = ""; }
    });
  }

  // những thứ chuc-nang.js cần; D và link đổi sau mỗi lần nạp nên lấy qua getter
  const nguCanh = () => ({ get D() { return D; }, get link() { return link; }, KHO, e, mo, hop, bao, chay, napLai, ve, anhCua });

  chay(khoiDong)();
})();
