// Nhập hàng loạt từ gói JSON (chỉ chủ). Chạy lại được: món đã có mã thì không tạo trùng.
window.nhapGoi = async (goi, KHO, D, baoTienDo) => {
  if (goi?.goi !== "co-vat-cv" || !Array.isArray(goi.mon)) throw new Error("Không phải gói nhập của trang này.");
  const kq = { moi: 0, coSan: 0, anh: 0, thay: 0 };
  const tai = async (c, a) => {
    const blob = await (await fetch(a.data)).blob();
    const path = await KHO.taiAnh(c.id, blob, a.k);
    await KHO.them("anh", { co_vat_id: c.id, path, chu_thich: a.ct, duyet: true });
    kq.anh++;
  };
  // món đã gộp vào món khác thì không tạo lại
  const daGop = new Set((D.co_vat_rieng || []).flatMap(r => [...String(r.ghi_chu || "").matchAll(/Đã gộp: ([^\n]+?)\./g)].map(x => x[1])));
  for (const [i, m] of goi.mon.entries()) {
    if (daGop.has(m.cv.ma) && !D.co_vat.some(x => x.ma === m.cv.ma)) continue;
    baoTienDo?.(`Đang nhập ${i + 1}/${goi.mon.length}: ${m.cv.ma}`);
    let c = D.co_vat.find(x => x.ma === m.cv.ma);
    if (c) kq.coSan++; else { c = await KHO.them("co_vat", { ...m.cv, hien: false }); kq.moi++; }
    if (!D.co_vat_rieng.some(x => x.co_vat_id === c.id)) await KHO.ghiRieng({ co_vat_id: c.id, ...m.rieng });
    const cua = D.anh.filter(a => a.co_vat_id === c.id);
    if (m.anh[0] && !m.anh[0].k) {                       // gói kiểu cũ: ảnh không có mã
      for (const a of m.anh.slice(cua.length)) await tai(c, a);
      continue;
    }
    // mỗi ảnh có mã riêng nên nhập lại không bị trùng
    const co = k => cua.some(a => String(a.path).endsWith(`/${k}.jpg`));
    const lanDau = !m.anh.some(a => co(a.k));
    for (const a of m.anh) if (!co(a.k)) await tai(c, a);
    // gỡ ảnh do gói đầu tiên đưa lên (đã được thay bằng bộ ảnh đầy đủ)
    const cu = lanDau ? [...(m.anh_cu || [])] : [];
    for (const a of cua) {
      const i = cu.indexOf(a.chu_thich || "");
      if (i < 0 || m.anh.some(x => String(a.path).endsWith(`/${x.k}.jpg`))) continue;
      cu.splice(i, 1);
      await KHO.xoaAnh(a.path); await KHO.xoa("anh", a.id); kq.thay++;
    }
  }
  return kq;
};
