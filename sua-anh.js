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

  async function mo(o, { url, luu, ghiKichThuoc, xong, bao }) {
    o.innerHTML = "<p>Đang tải ảnh…</p>";
    const res = await fetch(url);
    if (!res.ok) throw new Error("Không tải được ảnh");
    const img = await createImageBitmap(await res.blob());
    let goc = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    goc.getContext("2d").drawImage(img, 0, 0);

    let che = "cat", cat = null, pxcm = null, thuoc = [], keo = null, mau = null;
    o.innerHTML = `<h2>Sửa ảnh</h2>
      <div class="hang"><button data-che="cat">Cắt cúp</button><button data-che="do">Đặt thước</button><button data-xoay>Xoay 90°</button><button data-lamlai>Bỏ vùng chọn / thước</button></div>
      <p class="nho" data-hd></p>
      <div class="hang" data-mau hidden><label>Đoạn vừa kéo dài bao nhiêu cm?<input type="number" min="0.1" step="0.1" data-cm></label><button data-chuan class="chinh">Lấy làm chuẩn</button></div>
      <canvas class="khung"></canvas>
      <div class="hang"><button class="chinh" data-luu="moi">Lưu thành ảnh mới</button><button data-luu="thay">Thay ảnh này</button><button data-ghi>Ghi số đo vào hồ sơ</button><button data-huy>Quay lại</button></div>`;
    const cv = o.querySelector("canvas"), $ = s => o.querySelector(s);

    const ve = () => {
      if (cv.width !== goc.width || cv.height !== goc.height) { cv.width = goc.width; cv.height = goc.height; }
      const g = cv.getContext("2d"), u = cv.width / 900;
      g.drawImage(goc, 0, 0);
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
      $("[data-hd]").textContent = che === "cat" ? "Kéo trên ảnh để khoanh vùng muốn giữ, rồi bấm một trong hai nút lưu."
        : pxcm ? "Đã có chuẩn. Kéo từ mép này đến mép kia của hiện vật để đo (số đo gần đúng)."
        : "Trước hết kéo dọc một đoạn đã biết chiều dài (vạch thước trong ảnh, hoặc cạnh bạn đã đo), rồi nhập số cm.";
      $("[data-mau]").hidden = !(che === "do" && mau && !pxcm);
      $("[data-ghi]").hidden = !thuoc.length;
    };

    const diem = ev => { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * cv.width / r.width, y: (ev.clientY - r.top) * cv.height / r.height }; };
    cv.onpointerdown = ev => { cv.setPointerCapture(ev.pointerId); const p = diem(ev); keo = { a: p, b: p }; };
    cv.onpointermove = ev => { if (!keo) return; keo.b = diem(ev); if (che === "cat") cat = vung(keo.a, keo.b, cv.width, cv.height); ve(); };
    cv.onpointerup = () => {
      if (!keo) return;
      if (che === "cat") { if (cat && (cat.w < 20 || cat.h < 20)) cat = null; }
      else if (dai(keo) > 10) { if (pxcm) thuoc.push(keo); else mau = keo; }
      keo = null; ve();
    };
    o.querySelectorAll("[data-che]").forEach(b => b.onclick = () => { che = b.dataset.che; ve(); });
    $("[data-chuan]").onclick = () => {
      const cm = Number($("[data-cm]").value);
      if (!(cm > 0)) return bao("Nhập số cm lớn hơn 0.");
      pxcm = dai(mau) / cm; thuoc = [mau]; mau = null; ve();
    };
    $("[data-lamlai]").onclick = () => { cat = mau = pxcm = null; thuoc = []; ve(); };
    $("[data-xoay]").onclick = () => {
      const c = Object.assign(document.createElement("canvas"), { width: goc.height, height: goc.width });
      const g = c.getContext("2d"); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(goc, 0, 0);
      goc = c; cat = mau = pxcm = null; thuoc = []; ve();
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
      g.drawImage(goc, -v.x, -v.y);
      g.translate(-v.x, -v.y); thuoc.forEach(d => veThuoc(g, d, pxcm, goc.width));
      o.querySelectorAll("button").forEach(n => n.disabled = true);
      try { await luu(await new Promise(ok => ra.toBlob(ok, "image/jpeg", 0.9)), thay); await xong(); }
      catch (x) { bao("Lỗi: " + x.message); o.querySelectorAll("button").forEach(n => n.disabled = false); }
    });
    ve();
  }

  window.SUA_ANH = { mo, vung };
})();
