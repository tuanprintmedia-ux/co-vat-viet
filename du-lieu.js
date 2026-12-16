// Lớp dữ liệu: cùng một bộ hàm cho chạy thử (localStorage) và Supabase.
(() => {
  const BANG = ["co_vat", "co_vat_rieng", "anh", "binh_luan", "de_xuat", "thanh_vien"];
  const khoaChinh = b => (b === "co_vat_rieng" ? "co_vat_id" : "id");

  function chayThu() {
    const K = "co-vat-thu-v1";
    const viDu = (ma, ten, thoi_ky, nam_tu, nam_den, loai_hinh, chat_lieu, hien, trao_doi) => ({
      id: ma, ma, ten, thoi_ky, nam_tu, nam_den, loai_hinh, chat_lieu, hien, trao_doi,
      mo_ta: "Mục ví dụ để thử giao diện, không phải hiện vật thật. Xóa khi nhập món của bạn."
    });
    let db;
    try { db = JSON.parse(localStorage.getItem(K)); } catch { db = null; }
    if (!db) db = {
      co_vat: [
        viDu("VD-01", "Ví dụ: rìu đá", "hoa-binh", -9000, -7000, "Công cụ", "Đá", true, "khong"),
        viDu("VD-02", "Ví dụ: nồi gốm văn thừng", "phung-nguyen", -2000, -1500, "Đồ đun nấu", "Đất nung", true, "trao_doi"),
        viDu("VD-03", "Ví dụ: thạp đồng", "dong-son", -300, 100, "Đồ đựng", "Đồng", false, "khong"),
        viDu("VD-04", "Ví dụ: bát men ngọc", "tran", 1250, 1350, "Đồ ăn uống", "Gốm men", true, "ban"),
        viDu("VD-05", "Ví dụ: bình vôi", "nguyen", 1850, 1900, "Đồ gia dụng", "Gốm men", true, "khong")
      ],
      co_vat_rieng: [], anh: [], binh_luan: [], de_xuat: [],
      thanh_vien: [
        { id: "chu", ten: "Chủ bộ sưu tập (thử)", email: "chu@thu.test", vai_tro: "chu" },
        { id: "dt", ten: "Đối tác (thử)", email: "doitac@thu.test", vai_tro: "doi_tac" }
      ]
    };
    let toi = sessionStorage.getItem(K + "-toi");
    const luu = () => {
      try { localStorage.setItem(K, JSON.stringify(db)); }
      catch { throw new Error("Trình duyệt hết chỗ lưu ảnh ở chế độ thử. Hãy nối Supabase."); }
    };
    const nguoi = () => db.thanh_vien.find(t => t.id === toi);
    const laChu = () => nguoi()?.vai_tro === "chu";
    // Mô phỏng quyền xem giống máy chủ (chỉ để xem thử, không phải bảo mật thật)
    const thay = id => laChu() || db.co_vat.some(c => c.id === id && c.hien);
    return {
      thu: true,
      async phien() { return nguoi() || null; },
      async vao(id) { toi = id; sessionStorage.setItem(K + "-toi", id); },
      async ra() { toi = null; sessionStorage.removeItem(K + "-toi"); },
      async doc(b) {
        let r = db[b];
        if (laChu()) return structuredClone(r);
        if (b === "co_vat") r = r.filter(x => x.hien);
        else if (b === "co_vat_rieng") r = [];
        else if (b === "thanh_vien") r = r.filter(x => x.id === toi);
        else r = r.filter(x => thay(x.co_vat_id) && (b === "binh_luan" || x.duyet || x.nguoi === toi));
        return structuredClone(r);
      },
      async them(b, o) {
        const m = { id: crypto.randomUUID(), ...o };
        if (["anh", "binh_luan", "de_xuat"].includes(b)) Object.assign(m, { nguoi: toi, ten_nguoi: nguoi().ten, luc: new Date().toISOString() });
        db[b].push(m); luu(); return m;
      },
      async sua(b, id, o) {
        const k = khoaChinh(b), x = db[b].find(x => x[k] === id);
        if (x) Object.assign(x, o); else db[b].push({ [k]: id, ...o });
        luu();
      },
      async ghiRieng(o) { await this.sua("co_vat_rieng", o.co_vat_id, o); },
      async xoa(b, id) {
        db[b] = db[b].filter(x => x[khoaChinh(b)] !== id);
        if (b === "co_vat") for (const c of ["co_vat_rieng", "anh", "binh_luan", "de_xuat"]) db[c] = db[c].filter(x => x.co_vat_id !== id);
        luu();
      },
      async taiAnh(cv, blob) {
        return await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
      },
      async linkAnh(paths) { return Object.fromEntries(paths.map(p => [p, p])); },
      async xoaAnh() {}
    };
  }

  function supa({ url, khoa }) {
    const sb = window.supabase.createClient(url, khoa);
    const kq = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    return {
      thu: false,
      async phien() {
        const s = kq(await sb.auth.getSession()).session;
        if (!s) return null;
        const t = kq(await sb.from("thanh_vien").select("*").eq("id", s.user.id).maybeSingle());
        return t || { id: s.user.id, email: s.user.email, vai_tro: "cho" };
      },
      async vao(email, mk) { kq(await sb.auth.signInWithPassword({ email, password: mk })); },
      async ra() { await sb.auth.signOut(); },
      async doiMatKhau(mk) { kq(await sb.auth.updateUser({ password: mk })); },
      async doc(b) {
        const ds = [];
        for (let i = 0; ; i += 1000) {
          const d = kq(await sb.from(b).select("*").order(khoaChinh(b)).range(i, i + 999));
          ds.push(...d);
          if (d.length < 1000) return ds;
        }
      },
      async them(b, o) { return kq(await sb.from(b).insert(o).select().single()); },
      async sua(b, id, o) { kq(await sb.from(b).update(o).eq(khoaChinh(b), id).select().single()); },
      async ghiRieng(o) { kq(await sb.from("co_vat_rieng").upsert(o)); },
      async xoa(b, id) {
        if (b === "co_vat") {
          const a = kq(await sb.from("anh").select("path").eq("co_vat_id", id));
          if (a.length) kq(await sb.storage.from("anh").remove(a.map(x => x.path)));
        }
        kq(await sb.from(b).delete().eq(khoaChinh(b), id));
      },
      async taiAnh(cv, blob, ten) {
        const p = `${cv}/${ten || crypto.randomUUID()}.jpg`;
        const r = await sb.storage.from("anh").upload(p, blob, { contentType: "image/jpeg" });
        // ảnh đã lên từ lần trước nhưng chưa ghi vào bảng: dùng lại
        if (r.error && !(ten && /exist|duplicate/i.test(r.error.message))) throw new Error(r.error.message);
        return p;
      },
      async linkAnh(paths) {
        if (!paths.length) return {};
        const d = [];
        for (let i = 0; i < paths.length; i += 500)
          d.push(...kq(await sb.storage.from("anh").createSignedUrls(paths.slice(i, i + 500), 3600)));
        return Object.fromEntries(d.map(x => [x.path, x.signedUrl]));
      },
      async xoaAnh(p) { kq(await sb.storage.from("anh").remove([p])); }
    };
  }

  const c = window.CAU_HINH || {};
  window.KHO = c.url && c.khoa ? supa(c) : chayThu();
  window.CAC_BANG = BANG;
})();
