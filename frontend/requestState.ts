export type RequestIssue = {
  title: string;
  description: string;
  retry: { url: string; replace: boolean } | null;
};

/** A failed write has an unknown outcome. Never offer to replay its POST. */
export function requestIssue(
  url: string,
  isWrite: boolean,
  replace = false,
): RequestIssue {
  if (url.split("?")[0] === "/login/")
    return {
      title: "Belum dapat terhubung ke OneFlow",
      description:
        "Periksa koneksi, lalu coba masuk kembali. Isian tetap tersedia.",
      retry: null,
    };
  if (isWrite && globalThis.navigator?.onLine === false)
    return {
      title: "Tindakan ini butuh koneksi",
      description:
        "Tindakan ini perlu diperiksa langsung oleh server. Coba lagi saat tersambung.",
      retry: null,
    };
  if (!isWrite && globalThis.navigator?.onLine === false)
    return {
      title: "Halaman belum tersimpan di perangkat",
      description: "Buka halaman ini saat terhubung agar tersedia tanpa koneksi.",
      retry: { url, replace },
    };
  return isWrite
    ? {
        title: "Status penyimpanan belum dapat dipastikan",
        description:
          "Koneksi terputus. Isian tetap ada di halaman ini. Periksa riwayat di tab lain sebelum mengirim ulang agar tidak tercatat dua kali.",
        retry: null,
      }
    : {
        title: "Halaman belum berhasil dimuat",
        description:
          "Periksa koneksi, lalu coba lagi. Halaman sebelumnya tetap tersedia.",
        retry: { url, replace },
      };
}
