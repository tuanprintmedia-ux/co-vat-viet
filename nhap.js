// Nhập hàng loạt từ gói JSON (chỉ chủ). Chạy lại được: món đã có mã thì không tạo trùng.
window.nhapGoi = async (goi, KHO, D, baoTienDo) => {
  if (goi?.goi !== "co-vat-cv" || !Array.isArray(goi.mon)) throw new Error("Không phải gói nhập của trang này.");
  const kq = { moi: 0, coSan: 0, anh: 0 };
  for (const [i, m] of goi.mon.entries()) {
    baoTienDo?.(`Đang nhập ${i + 1}/${goi.mon.length}: ${m.cv.ma}`);
    let c = D.co_vat.find(x => x.ma === m.cv.ma);
    if (c) kq.coSan++; else { c = await KHO.them("co_vat", { ...m.cv, hien: false }); kq.moi++; }
    if (!D.co_vat_rieng.some(x => x.co_vat_id === c.id)) await KHO.ghiRieng({ co_vat_id: c.id, ...m.rieng });
    // ảnh: chỉ tải phần còn thiếu (lần trước đứt giữa chừng)
    const daCo = D.anh.filter(a => a.co_vat_id === c.id).length;
    for (const a of m.anh.slice(daCo)) {
      const blob = await (await fetch(a.data)).blob();
      const path = await KHO.taiAnh(c.id, blob);
      await KHO.them("anh", { co_vat_id: c.id, path, chu_thich: a.ct, duyet: true });
      kq.anh++;
    }
  }
  return kq;
};
