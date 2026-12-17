// Trình sửa ảnh: xoay, cắt cúp, đặt thước đo. Vẽ mọi thứ trên canvas, không cần thư viện.
(() => {
  const so = v => v.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  const dai = d => Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);

  // Vùng cắt từ hai góc kéo tay, giới hạn trong ảnh
  function vung(a, b, w, h) {
    const x = Math.max(0, Math.round(Math.min(a.x, b.x))), y = Math.max(0, Math.round(Math.min(a.y, b.y)));
    return { x, y, w: Math.min(w, Math.round(Math.max(a.x, b.x))) - x, h: Math.min(h, Math.round(Math.max(a.y, b.y))) - y };
  }

  // Cây thước dọc theo đoạn a→b, pxcm = số điểm ảnh của 1 cm
  function veThuoc(g, d, pxcm, rong) {
    const L = dai(d), cm = L / pxcm, u = rong / 900;
    g.save();
    g.translate(d.a.x, d.a.y);
    g.rotate(Math.atan2(d.b.y - d.a.y, d.b.x - d.a.x));
    g.fillStyle = "rgba(255,214,90,.9)"; g.fillRect(0, 0, L, 34 * u);
    g.strokeStyle = g.fillStyle = "#1b1008"; g.lineWidth = Math.max(1, 1.2 * u);
    g.font = `${13 * u}px system-ui, sans-serif`; g.textAlign = "center";
    const buoc = pxcm / 10 >= 4 * u ? 1 : 10;          // ảnh nhỏ thì bỏ vạch mm
    const cach = pxcm >= 22 * u ? 1 : pxcm >= 9 * u ? 5 : 10;
    for (let i = 0; i <= cm * 10 + 1e-6; i += buoc) {
      const x = i * pxcm / 10, cao = i % 10 === 0 ? 15 : i % 5 === 0 ? 10 : 6;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, cao * u); g.stroke();
      if (i % (10 * cach) === 0) g.fillText(i / 10, Math.min(Math.max(x, 8 * u), L - 8 * u), 28 * u);
    }
    const nhan = `${so(cm)} cm`;
    g.font = `bold ${20 * u}px system-ui, sans-serif`;
    const w = g.measureText(nhan).width + 14 * u;
    g.fillStyle = "#1b1008"; g.fillRect((L - w) / 2, -30 * u, w, 26 * u);
    g.fillStyle = "#fff"; g.fillText(nhan, L / 2, -11 * u);
    g.restore();
  }

  // Tách nền chạy ngay trong trình duyệt (@imgly/background-removal, AGPL-3.0); chỉ tải bộ nhận dạng về, ảnh không gửi đi đâu.
  const THU_VIEN = "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";
  const khung = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const MAU_SAN = [
    ["Trắng", "mot", "#ffffff", "#ffffff"], ["Đen", "mot", "#000000", "#000000"], ["Be", "mot", "#e9dfcc", "#e9dfcc"],
    ["Studio sáng", "toa", "#ffffff", "#b9b4ac"], ["Studio tối", "toa", "#5a524a", "#0d0b0a"],
    ["Xám chuyển", "doc", "#f2f2f2", "#8c8c8c"], ["Đỏ nhung", "toa", "#8a2a2a", "#1f0708"], ["Xanh ngọc", "doc", "#dcebe4", "#4f7d69"]
  ];

  function veNen(g, w, h, { kieu, m1, m2 }) {
    let to = m1;
    if (kieu !== "mot") {
      to = kieu === "toa" ? g.createRadialGradient(w / 2, h * .45, 0, w / 2, h * .45, Math.hypot(w, h) * .6)
        : kieu === "ngang" ? g.createLinearGradient(0, 0, w, 0) : g.createLinearGradient(0, 0, 0, h);
      to.addColorStop(0, m1); to.addColorStop(1, m2);
    }
    g.fillStyle = to; g.fillRect(0, 0, w, h);
  }

  // mat: canvas cùng cỡ ảnh, độ đục = phần hiện vật được giữ
  function ghepNen(goc, mat, nen) {
    const vat = khung(goc.width, goc.height), gv = vat.getContext("2d");
    gv.drawImage(mat, 0, 0);
    gv.globalCompositeOperation = "source-in"; gv.drawImage(goc, 0, 0);
    const ra = khung(goc.width, goc.height), g = ra.getContext("2d");
    veNen(g, ra.width, ra.height, nen); g.drawImage(vat, 0, 0);
    return ra;
  }

  async function tachNen(goc, tienDo) {
    const { removeBackground } = await import(THU_VIEN);
    const vao = await new Promise(ok => goc.toBlob(ok, "image/png"));
    const png = await removeBackground(vao, { progress: (k, xong, tong) => {
      if (k.startsWith("fetch") && tong) tienDo(`Đang tải bộ nhận dạng ${Math.round(xong / tong * 100)}% (chỉ lâu lần đầu)…`);
      else tienDo("Đang tách nền…");
    } });
    const mat = khung(goc.width, goc.height);
    mat.getContext("2d").drawImage(await createImageBitmap(png), 0, 0, goc.width, goc.height);
    return mat;
  }

  async function mo(o, { url, luu, ghiKichThuoc, xong, bao }) {
    o.innerHTML = "<p>Đang tải ảnh…</p>";
    const res = await fetch(url);
    if (!res.ok) throw new Error("Không tải được ảnh");
    const img = await createImageBitmap(await res.blob());
    let goc = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    goc.getContext("2d").drawImage(img, 0, 0);

    let che = "cat", cat = null, pxcm = null, thuoc = [], keo = null, mau = null;
    let mat = null, anh = null, co = "giu";          // mat: vùng giữ lại; anh: ảnh đã ghép nền
    const nen = { kieu: "mot", m1: "#ffffff", m2: "#b9b4ac" };
    o.innerHTML = `<h2>Sửa ảnh</h2>
      <div class="hang"><button data-che="cat">Cắt cúp</button><button data-che="do">Đặt thước</button><button data-che="nen">Tách nền</button><button data-xoay>Xoay 90°</button><button data-lamlai>Bỏ vùng chọn / thước</button></div>
      <p class="nho" data-hd></p>
      <div class="hang" data-mau hidden><label>Đoạn vừa kéo dài bao nhiêu cm?<input type="number" min="0.1" step="0.1" data-cm></label><button data-chuan class="chinh">Lấy làm chuẩn</button></div>
      <div data-nen hidden>
        <div class="hang">${MAU_SAN.map((m, i) => `<button class="mau" data-san="${i}"><i style="background:${m[1] === "mot" ? m[2] : `${m[1] === "toa" ? "radial-gradient(circle," : "linear-gradient("}${m[2]},${m[3]})`}"></i>${m[0]}</button>`).join("")}</div>
        <div class="hang"><select data-kieu aria-label="Kiểu nền"><option value="mot">Một màu</option><option value="doc">Chuyển màu trên → dưới</option><option value="ngang">Chuyển màu trái → phải</option><option value="toa">Chuyển màu toả tròn</option></select>
          <input type="color" data-m1 aria-label="Màu 1"><input type="color" data-m2 aria-label="Màu 2"></div>
        <div class="hang"><span class="nho">Sửa bằng cọ:</span><button data-co="giu">Giữ lại</button><button data-co="xoa">Xoá bớt</button><label class="ngang">Cỡ cọ <input type="range" data-cocoat min="5" max="80" value="25"></label><button data-bonen>Bỏ tách nền</button></div>
      </div>
      <div class="hang phong"><button data-nho aria-label="Thu nhỏ">−</button><span data-muc class="nho">100%</span><button data-to aria-label="Phóng to">+</button><button data-vua>Vừa khung</button><button data-keo>✋ Kéo ảnh</button><span class="nho">hoặc chụm hai ngón trên bàn di chuột</span></div>
      <div class="cuon"><canvas class="khung"></canvas></div>
      <div class="hang"><button class="chinh" data-luu="moi">Lưu thành ảnh mới</button><button data-luu="thay">Thay ảnh này</button><button data-ghi>Ghi số đo vào hồ sơ</button><button data-huy>Quay lại</button></div>`;
    const cv = o.querySelector("canvas"), $ = s => o.querySelector(s);

    const ve = () => {
      if (cv.width !== goc.width || cv.height !== goc.height) { cv.width = goc.width; cv.height = goc.height; }
      const g = cv.getContext("2d"), u = cv.width / 900;
      g.drawImage(anh || goc, 0, 0);
      if (cat) {
        g.fillStyle = "rgba(0,0,0,.55)";
        g.beginPath(); g.rect(0, 0, cv.width, cv.height); g.rect(cat.x, cat.y, cat.w, cat.h); g.fill("evenodd");
        g.strokeStyle = "#fff"; g.lineWidth = 2 * u; g.strokeRect(cat.x, cat.y, cat.w, cat.h);
      }
      thuoc.forEach(d => veThuoc(g, d, pxcm, cv.width));
      const d = keo && che === "do" ? keo : mau;
      if (d && !pxcm) { g.strokeStyle = "#ffd65a"; g.lineWidth = 4 * u; g.beginPath(); g.moveTo(d.a.x, d.a.y); g.lineTo(d.b.x, d.b.y); g.stroke(); }
      else if (d) veThuoc(g, d, pxcm, cv.width);

      o.querySelectorAll("[data-che]").forEach(b => b.classList.toggle("chon", b.dataset.che === che));
      $("[data-nen]").hidden = !(che === "nen" && mat);
      $("[data-kieu]").value = nen.kieu; $("[data-m1]").value = nen.m1; $("[data-m2]").value = nen.m2; $("[data-m2]").hidden = nen.kieu === "mot";
      o.querySelectorAll("[data-co]").forEach(b => b.classList.toggle("chon", b.dataset.co === co));
      $("[data-hd]").textContent = che === "nen" ? (mat ? "Chọn màu nền. Chỗ bị lẹm thì chọn “Giữ lại”, chỗ còn dính nền thì chọn “Xoá bớt”, rồi tô lên ảnh." : "")
        : che === "cat" ? "Kéo trên ảnh để khoanh vùng muốn giữ, rồi bấm một trong hai nút lưu."
        : pxcm ? "Đã có chuẩn. Kéo từ mép này đến mép kia của hiện vật để đo (số đo gần đúng)."
        : "Trước hết kéo dọc một đoạn đã biết chiều dài (vạch thước trong ảnh, hoặc cạnh bạn đã đo), rồi nhập số cm.";
      $("[data-mau]").hidden = !(che === "do" && mau && !pxcm);
      $("[data-ghi]").hidden = !thuoc.length;
    };

    // phóng to: đổi cỡ hiển thị của canvas, khung ngoài cuộn được; ảnh gốc giữ nguyên
    let phong = 1, coSo = 0, diChuyen = false;
    const cuon = o.querySelector(".cuon");
    const datPhong = (moi, x, y) => {
      moi = Math.min(8, Math.max(1, moi));
      if (phong === 1) coSo = cv.getBoundingClientRect().width;
      const r = cuon.getBoundingClientRect(), tx = x == null ? r.width / 2 : x - r.left, ty = y == null ? r.height / 2 : y - r.top;
      const k = moi / phong, trai = (cuon.scrollLeft + tx) * k - tx, tren = (cuon.scrollTop + ty) * k - ty;
      phong = moi;
      cv.style.maxWidth = cv.style.maxHeight = phong === 1 ? "" : "none";
      cv.style.width = phong === 1 ? "" : `${coSo * phong}px`;
      cuon.scrollLeft = trai; cuon.scrollTop = tren;
      $("[data-muc]").textContent = `${Math.round(phong * 100)}%`;
    };
    $("[data-to]").onclick = () => datPhong(phong * 1.5);
    $("[data-nho]").onclick = () => datPhong(phong / 1.5);
    $("[data-vua]").onclick = () => datPhong(1);
    $("[data-keo]").onclick = () => { diChuyen = !diChuyen; $("[data-keo]").classList.toggle("chon", diChuyen); cv.style.cursor = diChuyen ? "grab" : ""; };
    cuon.addEventListener("wheel", ev => { if (!ev.ctrlKey) return; ev.preventDefault(); datPhong(phong * Math.exp(-ev.deltaY / 100), ev.clientX, ev.clientY); }, { passive: false });
    let tay = null;

    const diem = ev => { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * cv.width / r.width, y: (ev.clientY - r.top) * cv.height / r.height }; };
    const ghep = () => { anh = mat ? ghepNen(goc, mat, nen) : null; ve(); };
    const toCo = (a, b) => {
      const g = mat.getContext("2d");
      g.save();
      g.globalCompositeOperation = co === "xoa" ? "destination-out" : "source-over";
      g.strokeStyle = "#fff"; g.lineCap = "round"; g.lineWidth = $("[data-cocoat]").value * cv.width / 900 * 2 / phong;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x + .01, b.y); g.stroke(); g.restore();
    };
    cv.onpointerdown = ev => {
      if (diChuyen) { cv.setPointerCapture(ev.pointerId); tay = { x: ev.clientX, y: ev.clientY }; return; }
      if (che === "nen" && !mat) return;
      cv.setPointerCapture(ev.pointerId); const p = diem(ev); keo = { a: p, b: p };
      if (che === "nen") { toCo(p, p); ghep(); }
    };
    cv.onpointermove = ev => {
      if (tay) { cuon.scrollLeft -= ev.clientX - tay.x; cuon.scrollTop -= ev.clientY - tay.y; tay = { x: ev.clientX, y: ev.clientY }; return; }
      if (!keo) return; const truoc = keo.b; keo.b = diem(ev);
      if (che === "nen") { toCo(truoc, keo.b); return ghep(); } if (che === "cat") cat = vung(keo.a, keo.b, cv.width, cv.height); ve(); };
    cv.onpointerup = () => {
      tay = null;
      if (!keo) return;
      if (che === "nen") {}
      else if (che === "cat") { if (cat && (cat.w < 20 || cat.h < 20)) cat = null; }
      else if (dai(keo) > 10) { if (pxcm) thuoc.push(keo); else mau = keo; }
      keo = null; ve();
    };
    o.querySelectorAll("[data-che]").forEach(b => b.onclick = async () => {
      che = b.dataset.che; ve();
      if (che !== "nen" || mat) return;
      const nut = o.querySelectorAll("button"); nut.forEach(n => n.disabled = true);
      const tien = t => $("[data-hd]").textContent = t;
      tien("Đang chuẩn bị tách nền…");
      try { mat = await tachNen(goc, tien); ghep(); }
      catch (x) { console.error(x); che = "cat"; ve(); bao("Không tách được nền: " + x.message); }
      finally { nut.forEach(n => n.disabled = false); }
    });
    o.querySelectorAll("[data-san]").forEach(b => b.onclick = () => { const [, kieu, m1, m2] = MAU_SAN[b.dataset.san]; Object.assign(nen, { kieu, m1, m2 }); ghep(); });
    $("[data-kieu]").onchange = ev => { nen.kieu = ev.target.value; ghep(); };
    $("[data-m1]").oninput = ev => { nen.m1 = ev.target.value; ghep(); };
    $("[data-m2]").oninput = ev => { nen.m2 = ev.target.value; ghep(); };
    o.querySelectorAll("[data-co]").forEach(b => b.onclick = () => { co = b.dataset.co; ve(); });
    $("[data-bonen]").onclick = () => { mat = anh = null; che = "cat"; ve(); };
    $("[data-chuan]").onclick = () => {
      const cm = Number($("[data-cm]").value);
      if (!(cm > 0)) return bao("Nhập số cm lớn hơn 0.");
      pxcm = dai(mau) / cm; thuoc = [mau]; mau = null; ve();
    };
    $("[data-lamlai]").onclick = () => { cat = mau = pxcm = null; thuoc = []; ve(); };
    $("[data-xoay]").onclick = () => {
      const c = Object.assign(document.createElement("canvas"), { width: goc.height, height: goc.width });
      const g = c.getContext("2d"); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(goc, 0, 0);
      datPhong(1); goc = c; mat = anh = cat = mau = pxcm = null; thuoc = []; ve();
    };
    $("[data-ghi]").onclick = async () => {
      try { await ghiKichThuoc(thuoc.map(d => `${so(dai(d) / pxcm)} cm`).join(" × ")); bao("Đã ghi vào Kích thước."); }
      catch (x) { bao("Lỗi: " + x.message); }
    };
    $("[data-huy]").onclick = xong;
    o.querySelectorAll("[data-luu]").forEach(b => b.onclick = async () => {
      const thay = b.dataset.luu === "thay";
      if (thay && !confirm("Thay ảnh này? Ảnh cũ sẽ bị xóa, không khôi phục được.")) return;
      const v = cat || { x: 0, y: 0, w: goc.width, h: goc.height };
      const ra = Object.assign(document.createElement("canvas"), { width: v.w, height: v.h });
      const g = ra.getContext("2d");
      g.drawImage(anh || goc, -v.x, -v.y);
      g.translate(-v.x, -v.y); thuoc.forEach(d => veThuoc(g, d, pxcm, goc.width));
      o.querySelectorAll("button").forEach(n => n.disabled = true);
      try { await luu(await new Promise(ok => ra.toBlob(ok, "image/jpeg", 0.9)), thay); await xong(); }
      catch (x) { bao("Lỗi: " + x.message); o.querySelectorAll("button").forEach(n => n.disabled = false); }
    });
    ve();
  }

  window.SUA_ANH = { mo, vung, ghepNen };
})();
