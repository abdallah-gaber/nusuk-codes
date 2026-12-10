import type { Language } from "../i18n";

// This edition keeps src/winners/data.json permanently. Give a future edition its own file and route.
export const archivePath = (lang: Language) => `/${lang}/winners/2026/`;
export const archiveCopy = {
  ar: ["الفائزون بالعمرة في تحدي نسك ٢٠٢٦", "التحدي مستمر. نضيف الفائزين بعد مراجعة إعلانات نسك الرسمية.", "اختُتم التحدي. يجمع هذا الأرشيف إعلانات الفائزين التي وثّقناها."],
  en: ["2026 Nusuk Challenge Umrah winners", "The challenge is ongoing. We add winners after checking the official announcements.", "The challenge has ended. This archive preserves the winner announcements we verified."],
  id: ["Pemenang Umrah Tantangan Nusuk 2026", "Tantangan masih berlangsung. Kami menambahkan pemenang setelah memeriksa pengumuman resmi.", "Tantangan telah berakhir. Arsip ini menyimpan pengumuman pemenang yang telah kami verifikasi."],
  ur: ["نسک چیلنج 2026 کے عمرہ فاتحین", "چیلنج جاری ہے۔ ہم سرکاری اعلان کی تصدیق کے بعد فاتحین کا نام شامل کرتے ہیں۔", "چیلنج ختم ہو گیا ہے۔ یہاں فاتحین کے وہ اعلانات محفوظ ہیں جن کی ہم نے تصدیق کی ہے۔"],
} as const;
