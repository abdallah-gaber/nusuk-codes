export const keyOutcomes = ["several", "one_or_two", "none", "not_tried"] as const;
export const futurePreferences = ["recent_codes", "submit_code", "community_reports", "reminders", "satisfied"] as const;
export const feedbackKey = "nusuk:feedback:nov-2026:v1";
export type Outcome = typeof keyOutcomes[number];
export type Preference = typeof futurePreferences[number];
export function feedbackClosed() {
  try { return ["dismissed","queued"].includes(localStorage.getItem(feedbackKey) || ""); } catch { return false; }
}
export function rememberFeedback(value: "dismissed" | "queued") {
  try { localStorage.setItem(feedbackKey, value); } catch { /* Mounted state still prevents a repeat. */ }
}

export const feedbackLabels = {
  en: {
    open:"Share your feedback",
    title:"Two questions about your season", intro:"Optional, anonymous analytics feedback. No name or code is requested.",
    q1:"Did you receive any extra Nusuk keys using codes from this website?",
    outcomes:["Yes, several keys","Yes, one or two keys","No, none of the codes worked for me","I haven’t tried the codes yet"],
    q2:"What would you most like to see in a future challenge?",
    preferences:["More recently shared codes","The ability to submit my own code","Community reports about which codes worked","Challenge updates and reminders","I’m happy with the current experience"],
    submit:"Send feedback", dismiss:"Dismiss survey", consent:"Sending requires optional Google Analytics consent.", unavailable:"Feedback collection is unavailable in this version.", failed:"Your answers were not queued. You can try again.", queued:"Your answers were queued for analytics. This site cannot confirm delivery."
  }, ar: {
    open:"شاركنا رأيك",
    title:"سؤالان عن تجربتك هذا الموسم", intro:"ملاحظات اختيارية ومجهولة لأغراض التحليل. لا نطلب اسمك أو كودك.",
    q1:"هل حصلت على مفاتيح إضافية في نسك باستخدام أكواد من هذا الموقع؟",
    outcomes:["نعم، حصلت على عدة مفاتيح","نعم، حصلت على مفتاح أو مفتاحين","لا، لم يُقبل أي كود جرّبته","لم أجرّب الأكواد بعد"],
    q2:"ما الذي تودّ رؤيته أكثر في أي تحدٍّ مستقبلي؟",
    preferences:["أكواد شاركها المجتمع مؤخرًا","إمكانية إرسال كودي","تجارب المجتمع مع الأكواد التي قُبلت","مستجدات التحدي وتذكيرات به","أنا راضٍ عن التجربة الحالية"],
    submit:"إرسال الإجابات", dismiss:"إخفاء الاستبيان", consent:"يتطلّب الإرسال موافقتك على تحليلات Google الاختيارية.", unavailable:"لا تتوفر خدمة جمع الإجابات في هذه النسخة.", failed:"تعذّرت إضافة إجاباتك إلى قائمة الإرسال. يمكنك المحاولة مجددًا.", queued:"أُضيفت إجاباتك إلى قائمة الإرسال للتحليلات. لا يمكن للموقع تأكيد وصولها."
  }, id: {
    open:"Bagikan masukan Anda",
    title:"Dua pertanyaan tentang pengalaman Anda", intro:"Masukan analitik ini anonim dan sukarela. Kami tidak meminta nama atau kode Anda.",
    q1:"Apakah Anda mendapat kunci Nusuk tambahan dengan kode dari situs ini?",
    outcomes:["Ya, beberapa kunci","Ya, satu atau dua kunci","Tidak, semua kode yang saya coba gagal","Saya belum mencoba kodenya"],
    q2:"Apa yang paling Anda inginkan jika ada tantangan berikutnya?",
    preferences:["Kode yang baru dibagikan","Fitur untuk mengirim kode saya sendiri","Laporan komunitas tentang kode yang berhasil","Kabar dan pengingat tantangan","Saya puas dengan pengalaman saat ini"],
    submit:"Kirim masukan", dismiss:"Tutup survei", consent:"Pengiriman memerlukan persetujuan Anda untuk Google Analytics yang bersifat opsional.", unavailable:"Pengumpulan masukan tidak tersedia dalam versi ini.", failed:"Jawaban belum masuk antrean. Anda dapat mencoba lagi.", queued:"Jawaban Anda masuk antrean analitik. Situs ini tidak dapat memastikan bahwa jawaban telah diterima."
  }, ur: {
    open:"اپنی رائے دیں",
    title:"اس سیزن کے بارے میں دو سوال", intro:"یہ گمنام رائے صرف تجزیے کے لیے ہے۔ جواب دینا اختیاری ہے اور ہم آپ کا نام یا کوڈ نہیں مانگتے۔",
    q1:"کیا اس ویب سائٹ کے کوڈز استعمال کر کے آپ کو نسک کی اضافی چابیاں ملیں؟",
    outcomes:["ہاں، کئی چابیاں ملیں","ہاں، ایک یا دو چابیاں ملیں","نہیں، جو کوڈ آزمائے ان میں سے کوئی کام نہیں آیا","میں نے ابھی تک کوڈز نہیں آزمائے"],
    q2:"اگر آئندہ کوئی چیلنج ہو تو آپ سب سے زیادہ کیا دیکھنا چاہیں گے؟",
    preferences:["حال ہی میں شیئر کیے گئے کوڈز","اپنا کوڈ جمع کرانے کی سہولت","صارفین کی رائے کہ کون سے کوڈز کام آئے","چیلنج کی خبریں اور یاد دہانیاں","میں موجودہ سہولت سے مطمئن ہوں"],
    submit:"رائے بھیجیں", dismiss:"سروے بند کریں", consent:"جواب بھیجنے کے لیے اختیاری Google Analytics کی اجازت درکار ہے۔", unavailable:"اس ورژن میں رائے جمع کرنے کی سہولت دستیاب نہیں ہے۔", failed:"جوابات بھیجنے کی قطار میں شامل نہیں ہوئے۔ آپ دوبارہ کوشش کر سکتے ہیں۔", queued:"جوابات تجزیے کے لیے بھیجنے کی قطار میں شامل ہیں۔ ویب سائٹ ان کی وصولی کی تصدیق نہیں کر سکتی۔"
  },
} as const;
