// LS Studio: English (default) / Bahasa Melayu.
// Pages are written in Malay. In English mode, every Malay text on the page (static or added later by scripts,
// including server messages) is swapped for its English version from the table below as it appears.
// Long pages (Terms, Privacy) carry both languages in <div data-lang="en|ms"> blocks instead.
(function () {
  let LANG = "en";
  try { LANG = localStorage.getItem("studio_lang") === "ms" ? "ms" : "en"; } catch {}
  window.LANG = LANG;
  window.LOC = LANG === "en" ? "en-GB" : "ms-MY";
  const root = document.documentElement;
  root.lang = LANG;
  const css = document.createElement("style");
  css.textContent = `html[lang=en] [data-lang=ms],html[lang=ms] [data-lang=en]{display:none!important}
.lng{display:inline-flex;border:1px solid #2e2626;border-radius:999px;overflow:hidden;font:700 12px "DM Sans",system-ui,sans-serif;background:#ffffff0d}
.lng button{border:0;background:none;color:#a39a90;padding:8px 10px;cursor:pointer;font:inherit}
.lng button.on{background:#f3e6d0;color:#1a0b0e}
.lng.fixed{position:fixed;top:12px;right:12px;z-index:30}`;
  document.head.appendChild(css);

  window.setLang = (l) => { try { localStorage.setItem("studio_lang", l); } catch {} location.reload(); };
  function addToggle() {
    if (document.querySelector(".lng")) return;
    const el = document.createElement("div");
    el.className = "lng"; el.setAttribute("data-noi18n", "");
    el.innerHTML = `<button class="${LANG === "en" ? "on" : ""}" onclick="setLang('en')">EN</button><button class="${LANG === "ms" ? "on" : ""}" onclick="setLang('ms')">BM</button>`;
    const header = document.querySelector("header");
    if (header) header.appendChild(el); else { el.classList.add("fixed"); document.body.appendChild(el); }
  }
  document.addEventListener("DOMContentLoaded", addToggle);

  if (LANG !== "en") { window.tr = (s) => s; return; }

  const D = {
    // titles, header, footer
    "LS Studio · Video AI": "LS Studio · AI Video",
    "Buat video AI dari teks, gambar dan rujukan. Bayar ikut guna, top up dengan FPX.": "Make AI videos from text, images and references. Pay as you go, top up with FPX.",
    "Aset · LS Studio": "Assets · LS Studio",
    "Terma & Syarat · LS Studio": "Terms & Conditions · LS Studio",
    "Dasar Privasi · LS Studio": "Privacy Policy · LS Studio",
    "Aset": "Assets", "Akaun": "Account", "Terma & Syarat": "Terms & Conditions", "Privasi": "Privacy",
    // guest
    "Buat video AI dengan teks, gambar & rujukan.": "Make AI videos with text, images & references.",
    "Dikuasakan oleh HappyWan (Alibaba). Tiada langganan bulanan. Top up dengan FPX dan bayar ikut video yang anda buat sahaja.": "Powered by HappyWan (Alibaba). No monthly subscription. Top up with FPX and pay only for the videos you make.",
    "Log masuk": "Log in", "Mula sekarang ↗": "Get started ↗", "Harga": "Pricing", "Daftar": "Sign up", "Daftar akaun": "Create account",
    "Dengan meneruskan dengan Google, anda bersetuju dengan": "By continuing with Google, you agree to the",
    "atau guna emel": "or use email", "Nama": "Name", "No. telefon": "Phone number", "Emel": "Email", "Kata laluan": "Password",
    "Saya setuju dengan": "I agree to the",
    "Lupa kata laluan? Hubungi admin LS Studio untuk set semula.": "Forgot your password? Contact the LS Studio admin to reset it.",
    // studio form
    "Teks": "Text", "Gambar": "Image", "Rujukan": "Reference",
    "Gambar awal": "Start image", "Gambar akhir (pilihan)": "End image (optional)", "Ketik untuk pilih": "Tap to choose",
    "Pilih dari Aset": "Choose from Assets",
    "Pilih dari Aset (fail yang pernah dimuat naik / video anda)": "Choose from Assets (files you uploaded before / your videos)",
    "Cukup satu gambar awal. Gambar akhir hanya jika mahu video berakhir pada gambar itu.": "One start image is enough. Add an end image only if you want the video to end on it.",
    "Rujukan (gambar, video, audio)": "References (images, video, audio)",
    "+ Gambar": "+ Image",
    "Ketik label (contoh @Image1) atau taip @ dalam kotak di bawah untuk kunci rujukan. Contoh: \"@Image1 menyanyi lagu @Audio1 di pentas seperti dalam @Video1\". Video (MP4/MOV) & audio: 2–45 saat, jumlah maksimum 45 saat. Saat video rujukan turut dikira dalam harga.":
      "Tap a label (e.g. @Image1) or type @ in the box below to link a reference. Example: \"@Image1 sings the song @Audio1 on stage like in @Video1\". Video (MP4/MOV) & audio: 2–45 seconds, 45 seconds total at most. Reference video seconds are included in the price.",
    "Ketik label (contoh @Image1) atau taip @ dalam kotak di bawah untuk kunci rujukan. Contoh: \"@Image1 menyanyi lagu @Audio1 di pentas seperti dalam @Video1\".":
      "Tap a label (e.g. @Image1) or type @ in the box below to link a reference. Example: \"@Image1 sings the song @Audio1 on stage like in @Video1\".",
    "Pantas dan jimat. Sehingga 45 saat, 3 kualiti.": "Fast and affordable. Up to 45 seconds, 3 quality levels.",
    "Model Meta. 720p dengan bunyi, 4–30 saat.": "Meta's model. 720p with sound, 4–30 seconds.",
    "Kualiti sinematik paling tinggi (ByteDance). Lebih mahal.": "Top cinematic quality (ByteDance). Costs more.",
    "Murah, gerakan halus. 5–15 saat, sehingga 2K.": "Low cost, smooth motion. 5–15 seconds, up to 2K.",
    "1080p dengan bunyi, sehingga 30 saat (Sand AI).": "1080p with sound, up to 30 seconds (Sand AI).",
    "Apa yang berlaku dalam video?": "What happens in the video?",
    "Label berlatar kelabu = sudah dipautkan pada rujukan. Merah = tiada rujukan dengan nombor itu.": "Grey label = linked to a reference. Red = no reference with that number.",
    "Tip: Bahasa Inggeris biasanya lebih tepat. Terangkan subjek, aksi, tempat, cahaya dan pergerakan kamera.": "Tip: describe the subject, action, place, lighting and camera movement.",
    "Ikut panjang video rujukan": "Match the reference video length", "Kualiti": "Quality", "Bentuk": "Shape", "Panjang": "Length",
    "Kemaskan prompt": "Tidy up my prompt", "Kemaskan prompt secara automatik": "Tidy up my prompt automatically", "Prompt dikemas": "Prompt tidied up",
    "Guna semula prompt asal": "Go back to my prompt", "Satu soalan dulu": "One question first", "Saya betulkan": "I'll fix it", "Teruskan tanpa kemas": "Continue without tidying",
    "Prompt anda sudah elok.": "Your prompt is already good.", "Cadangan prompt baru": "Suggested new prompt", "Guna prompt ini": "Use this prompt", "Batal": "Cancel", "Mengemas prompt": "Tidying your prompt",
    "Kemas prompt belum tersedia untuk model ini.": "Prompt tidy-up isn't available for this model yet.",
    "Anda sudah guna 5 kali kemas prompt. Buat satu video, dan anda dapat 5 kali lagi.": "You've used all 5 prompt tidy-ups. Make a video and you get 5 more.",
    "Percubaan percuma sudah habis. Top up untuk terus guna kemas prompt.": "Your free tries are used up. Top up to keep tidying prompts.",
    "Top up untuk nampak prompt penuh dan guna terus.": "Top up to see the full prompt and use it.",
    "Tidak dapat mengemas prompt sekarang. Cuba lagi sebentar.": "Couldn't tidy your prompt right now. Try again in a moment.",
    "Dengan bunyi / audio": "With sound / audio", "Buat Video": "Make Video",
    "Contoh: @Image1 menyanyi di atas pentas seperti dalam @Video1, ikut rentak lagu @Audio1, lampu ungu, kamera zoom perlahan.": "Example: @Image1 sings on stage like in @Video1, to the beat of @Audio1, purple lights, slow camera zoom.",
    "Contoh: Orang dalam gambar tersenyum dan melambai, rambut ditiup angin, kamera bergerak perlahan ke kiri.": "Example: The person in the picture smiles and waves, hair blowing in the wind, camera slowly moving left.",
    "Contoh: Seorang penyanyi rock berambut panjang menyanyi di atas pentas, lampu ungu berkelip, kamera zoom masuk perlahan, penonton bersorak.": "Example: A long-haired rock singer sings on stage, purple lights flashing, camera slowly zooms in, the crowd cheers.",
    "Harga:": "Price:", "baki tidak cukup": "not enough balance",
    "memuat naik": "uploading", "dari Aset": "from Assets", "gagal": "failed", "MP4/MOV sahaja": "MP4/MOV only",
    "Gambar gagal": "Image failed", "Gambar tidak dapat dibuka": "Image could not be opened",
    // @ list
    "Semua": "All", "Belum ada rujukan.": "No references yet.", "Belum ada rujukan jenis ini.": "No references of this type yet.", "Tambah rujukan": "Add reference",
    // latest videos
    "Video terkini": "Latest videos", "🇲🇾 FPX / DuitNow": "🇲🇾 FPX / DuitNow", "Kad Visa/Master": "Visa/Master card", "Bayar dengan kad Visa / Mastercard dari mana-mana negara (Indonesia, Amerika dan lain-lain) melalui Stripe. Harga dalam RM, bank anda akan tukar ke mata wang anda secara automatik.": "Pay by Visa / Mastercard from any country (Indonesia, USA and more) via Stripe. Prices are in RM; your bank converts to your currency automatically.", "Membuka Stripe…": "Opening Stripe…", "Bayaran kad belum dibuka lagi.": "Card payment is not open yet.", "Cipta video sinematik dengan AI": "Create cinematic videos with AI", "Tukar idea, gambar dan rujukan anda jadi video dalam beberapa minit.": "Turn your ideas, images and references into video in minutes.", "Buat sekarang": "Create now", "Kredit saya": "My credits", "Tindakan pantas": "Quick actions", "Video baru": "New video", "admin sahaja": "admin only", "1 kredit = RM0.10": "1 credit = RM0.10", "Lihat semua video di Aset": "See all videos in Assets",
    "Simpan video anda ke peranti. Pautan video mungkin tamat tempoh selepas beberapa hari.": "Save your videos to your device. Video links may expire after a few days.",
    "Semua video dan fail anda disimpan secara kekal dalam Aset sehingga anda padam.": "All your videos and files are kept permanently in Assets until you delete them.",
    "Belum ada video. Video yang sedang dibuat dan yang terbaru akan muncul di sini.": "No videos yet. Videos in progress and the latest ones will appear here.",
    "Simpan": "Save", "Buka": "Open", "Guna semula": "Reuse", "Cuba lagi": "Try again", "Guna": "Reuse", "Padam": "Delete",
    "kredit dipulangkan": "credits refunded", "Sedang dibuat… (biasanya 1–5 minit)": "Making… (usually 1–5 minutes)",
    "Boleh tutup halaman ini. Video akan muncul bila anda kembali.": "You can close this page. The video will be here when you come back.",
    "Memuat turun": "Downloading", "Menghantar": "Sending",
    // Aset picker
    "Muat naik": "Upload", "Video saya": "My videos", "Muat naik fail": "Upload file", "Siap": "Done", "Memuatkan": "Loading",
    "Pilih gambar awal": "Choose start image", "Pilih gambar akhir": "Choose end image",
    "Ketik untuk tambah atau buang rujukan. Video & audio mesti 2–45 saat.": "Tap to add or remove a reference. Video & audio must be 2–45 seconds.",
    "Belum ada video siap.": "No finished videos yet.",
    // top up & account
    "Top up kredit": "Top up credits",
    "Bayar dengan FPX (online banking) atau DuitNow QR (TNG eWallet, Boost, app bank). Kredit masuk sebaik sahaja bayaran berjaya.": "Pay with FPX (online banking) or DuitNow QR (TNG eWallet, Boost, bank apps). Credits arrive as soon as the payment succeeds.",
    "No. telefon (untuk bil ToyyibPay)": "Phone number (for the ToyyibPay bill)", "Tutup": "Close",
    "Tukar kata laluan": "Change password", "Kata laluan lama": "Old password", "Kata laluan baru (8+ aksara)": "New password (8+ characters)",
    "Simpan kata laluan": "Save password", "Log keluar": "Log out", "Kata laluan ditukar.": "Password changed.",
    "Top up belum dibuka lagi. Cuba sebentar lagi.": "Top up is not open yet. Please try again later.", "Membuka ToyyibPay": "Opening ToyyibPay",
    "MOD UJIAN: bayaran di ToyyibPay sandbox, tiada wang sebenar.": "TEST MODE: payments go to ToyyibPay sandbox, no real money.",
    "Top up berjaya. Baki anda sudah dikemas kini.": "Top up successful. Your balance has been updated.",
    "Bayaran belum berjaya atau dibatalkan. Jika wang sudah ditolak, ia akan masuk dalam beberapa minit. Muat semula halaman ini.": "The payment did not go through or was cancelled. If money was deducted, it will arrive within a few minutes. Reload this page.",
    "Pangkalan data belum disambung.": "Database not connected yet.", "Penjanaan video belum diaktifkan.": "Video generation not enabled yet.",
    // client messages
    "Ralat sambungan. Cuba lagi.": "Connection error. Please try again.",
    "Tulis dulu apa yang anda mahu dalam video.": "First write what you want in the video.",
    "Tunggu sebentar, gambar masih dimuat naik…": "Please wait, the image is still uploading…",
    "Pilih sekurang-kurangnya satu gambar.": "Choose at least one image.",
    "Tambah sekurang-kurangnya satu rujukan.": "Add at least one reference.",
    "Tunggu sebentar, rujukan masih dimuat naik…": "Please wait, references are still uploading…",
    "Buang rujukan yang gagal (merah) dahulu.": "Remove the failed (red) references first.",
    "Baki tidak cukup. Sila top up.": "Not enough balance. Please top up.",
    // server messages
    "Akaun ini telah digantung. Hubungi admin.": "This account has been suspended. Contact the admin.",
    "Baki kosong. Sila top up dahulu.": "Your balance is empty. Please top up first.",
    "Baki tidak boleh jadi negatif.": "Balance cannot go negative.", "Bukan admin.": "Not an admin.",
    "Emel atau kata laluan salah.": "Wrong email or password.", "Emel ini sudah didaftarkan. Sila log masuk.": "This email is already registered. Please log in.",
    "Emel tidak sah.": "Invalid email.", "Fail tidak sah.": "Invalid file.",
    "Jenis fail tidak disokong. Video mesti MP4/MOV, audio MP3/WAV.": "File type not supported. Video must be MP4/MOV, audio MP3/WAV.",
    "Jumlah tidak sah.": "Invalid amount.", "Kata laluan baru sekurang-kurangnya 8 aksara.": "The new password needs at least 8 characters.",
    "Kata laluan lama salah.": "Wrong old password.", "Kata laluan sekurang-kurangnya 8 aksara.": "Password needs at least 8 characters.",
    "Nombor telefon tidak sah.": "Invalid phone number.", "Sila isi nama.": "Please enter your name.",
    "Sila isi nombor telefon untuk bil ToyyibPay.": "Please enter a phone number for the ToyyibPay bill.",
    "Sila log masuk.": "Please log in.", "Sila setuju dengan Terma & Syarat.": "Please agree to the Terms & Conditions.",
    "Tidak dapat membaca panjang video rujukan. Guna fail MP4/MOV.": "Could not read the reference video length. Use an MP4/MOV file.",
    "Tindakan tidak sah.": "Invalid action.", "Top up belum dibuka lagi.": "Top up is not open yet.",
    "Tulis apa yang anda mahu dalam video.": "Write what you want in the video.", "Ralat": "Error", "Gagal": "Failed", "Tiada": "None",
    "Pangkalan data belum disambung (DATABASE_URL).": "Database not connected (DATABASE_URL).",
    "Studio belum aktif (FAL_KEY).": "Studio not active yet (FAL_KEY).", "Sumber fail tidak sah.": "Invalid file source.",
    "storan belum aktif": "storage not active yet",
    "dibatalkan": "cancelled", "Format audio tidak disokong": "Audio format not supported",
    // Aset page
    "Aset saya": "My assets",
    "Video yang anda buat dan fail rujukan yang anda muat naik, tersimpan dalam akaun anda.": "Videos you made and reference files you uploaded, saved in your account.",
    "Cari": "Search", "Cari video ikut prompt… (contoh: pentas, kucing, hujan)": "Search videos by prompt… (e.g. stage, cat, rain)", "Cari ikut nama fail": "Search by file name",
    "+ Muat naik": "+ Upload", "Muat lagi": "Load more", "Video rujukan": "Reference videos", "fail": "file",
    "Semua fail disimpan secara kekal dalam akaun anda sehingga anda padam.": "All files are kept permanently in your account until you delete them.",
    "Simpan video penting ke peranti anda. Pautan video mungkin tamat tempoh selepas beberapa hari.": "Save important videos to your device. Video links may expire after a few days.",
    "Belum ada video. Buat video pertama anda di Studio.": "No videos yet. Make your first video in the Studio.",
    "Belum ada fail. Fail yang anda muat naik di Studio (mod Gambar & Rujukan) akan disimpan di sini, atau tekan + Muat naik.": "No files yet. Files you upload in the Studio (Image & Reference modes) are saved here, or press + Upload.",
    "Padam video ini dari Aset? Tindakan ini tidak boleh dibatalkan.": "Delete this video from Assets? This cannot be undone.",
    "Padam fail ini dari Aset? Tindakan ini tidak boleh dibatalkan.": "Delete this file from Assets? This cannot be undone.",
    // admin
    "Admin Studio": "Studio Admin", "Pengguna": "Users", "Cari emel atau nama": "Search email or name",
    "Top up masuk:": "Top ups in:", "Video siap:": "Videos done:", "Jualan video:": "Video sales:", "Kos fal.ai:": "fal.ai cost:", "Untung anggaran:": "Estimated profit:",
    "Baki kredit belum diguna (milik pengguna):": "Unused credit balance (owned by users):",
    "Pastikan baki fal.ai anda cukup untuk jumlah ini.": "Make sure your fal.ai balance covers this amount.",
    "DIGANTUNG": "SUSPENDED", "+ / − Kredit": "+ / − Credits", "Set semula kata laluan": "Reset password", "Aktifkan": "Enable", "Gantung": "Suspend",
    "Tiada.": "None.", "lihat": "view",
    "Berapa kredit? (contoh 100 untuk tambah, -50 untuk tolak). 10 kredit = RM1": "How many credits? (e.g. 100 to add, -50 to deduct). 10 credits = RM1",
    "Nota (pilihan)": "Note (optional)", "Set semula kata laluan pengguna ini?": "Reset this user's password?",
    "Kata laluan sementara (salin & beri kepada pengguna):": "Temporary password (copy & give to the user):",
    "Gantung akaun ini?": "Suspend this account?", "Aktifkan semula akaun ini?": "Re-enable this account?",
  };
  const R = [
    [/^(\d+(?:\.\d+)?) kredit$/, (m, n) => n + (n === "1" ? " credit" : " credits")],
    [/^(.+) tidak terima (video|audio|image) rujukan\.$/, (m, n, k) => n + " doesn't take reference " + (k === "image" ? "images" : k === "video" ? "videos" : "audio") + "."],
    [/^Tinggal (\d+) kali$/, (m, n) => n + " left"],
    [/^(\d+) saat$/, (m, n) => n + (n === "1" ? " second" : " seconds")],
    [/^video (\d+) saat$/, (m, n) => n + "-second video"],
    [/^≈ (\d+) video (.*)$/, (m, n, r) => "≈ " + n + " videos " + r],
    [/^termasuk (.*) video rujukan$/, (m, s) => "includes " + s + " of reference video"],
    [/^termasuk (.*) video rujukan, diskaun (\d+)%$/, (m, s, d) => "includes " + s + " of reference video, " + d + "% off"],
    [/^Admin: kos fal\.ai (.*)$/, (m, s) => "Admin: fal.ai cost " + s],
    [/^untung (.*)$/, (m, s) => "profit " + s],
    [/^Gagal: (.*)$/s, (m, s) => "Failed: " + tr(s)],
    [/^Dalam giliran(?: \(no\. (\d+)\))?$/, (m, n) => "In queue" + (n ? " (no. " + n + ")" : "")],
    [/^Maksimum (\d+)\.$/, (m, n) => "Maximum " + n + "."],
    [/^Fail ini (.*) saat\. Mesti 2–(\d+) saat\.$/, (m, s, x) => "This file is " + s + " seconds. It must be 2–" + x + " seconds."],
    [/^Jumlah (video|audio) rujukan (\d+) saat\. Maksimum (\d+) saat\.$/, (m, k, n, x) => "Total reference " + k + " is " + n + " seconds. Maximum is " + x + " seconds."],
    [/^Ketik untuk tambah atau buang rujukan\. Video & audio mesti 2–(\d+) saat\.$/, (m, x) => "Tap to add or remove a reference. Video & audio must be 2–" + x + " seconds."],
    [/^dari (\d+(?:\.\d+)?) kredit\/saat$/, (m, n) => "from " + n + (n === "1" ? " credit" : " credits") + "/sec"],
    [/^(.+) \(admin sahaja\)$/, (m, n) => n + " (admin only)"],
    [/^"(.*)" panjangnya (\S+)\. Hanya (\d+) saat akan digunakan\. Mula dari minit:saat berapa\? \(contoh 1:05\)$/s, (m, n, d, x) => "\"" + n + "\" is " + d + " long. Only " + x + " seconds will be used. Start from which minute:second? (e.g. 1:05)"],
    [/^tambah lagu ini di Studio \(mod Rujukan > \+ Audio\), ia akan dipotong & ditukar secara automatik$/, () => "add this song in the Studio (Reference mode > + Audio), it will be trimmed & converted automatically"],
    [/^(.+) perlukan gambar awal\.$/, (m, n) => n + " needs a start image."],
    [/^(.+): maksimum (\d+) (rujukan|gambar|video|audio)\.$/, (m, n, x, k) => n + ": maximum " + x + " " + ({ rujukan: "references", gambar: "images", video: "videos", audio: "audio files" })[k] + "."],
    [/^(.+): maksimum (\d+) gambar, (\d+) video, (\d+) audio\. Video \(MP4\/MOV\) & audio: 2–(\d+) saat, jumlah maksimum (\d+) saat\. Saat video rujukan turut dikira dalam harga\.$/s,
      (m, n, i, v, a, x) => n + ": up to " + i + " images, " + v + " videos, " + a + " audio. Video (MP4/MOV) & audio: 2–" + x + " seconds, " + x + " seconds total at most. Reference video seconds are included in the price."],
    [/^Baki tidak cukup\. Video ini (.*) kredit\. Sila top up\.$/, (m, n) => "Not enough balance. This video costs " + n + " credits. Please top up."],
    [/^Maksimum (\d+) video serentak\. Tunggu yang lain siap dulu\.$/, (m, n) => "Maximum " + n + " videos at once. Wait for the others to finish first."],
    [/^(.*) Kredit dipulangkan\.$/s, (m, s) => tr(s) + " Credits refunded."],
    [/^Log masuk Google gagal \((.*)\)\.$/, (m, s) => "Google sign-in failed (" + s + ")."],
    [/^Muat naik gagal \((.*)$/s, (m, s) => "Upload failed (" + s],
    [/^gagal (\d+)$/, (m, n) => "failed " + n],
    [/^Fail tidak dapat dimuat turun \((.*)$/s, (m, s) => "File could not be downloaded (" + s],
    [/^Studio sedang disediakan: (.*)$/s, (m, s) => "Studio is being set up: " + tr(s)],
    [/^Tiada yang sepadan dengan "(.*)"\.$/s, (m, s) => "Nothing matches \"" + s + "\"."],
    [/^Memuat naik (\d+)\/(\d+): (.*)$/s, (m, a, b, f) => "Uploading " + a + "/" + b + ": " + f],
    [/^(\d+) fail dimuat naik(?:, (\d+) gagal)?\.$/, (m, a, b) => a + (a === "1" ? " file" : " files") + " uploaded" + (b ? ", " + b + " failed" : "") + "."],
    [/^(\d+) (jam|hari)$/, (m, n, u) => n + (u === "jam" ? " hours" : " days")],
    [/^(\d+) pengguna$/, (m, n) => n + (n === "1" ? " user" : " users")],
    [/^(\d+) video$/, (m, n) => n + (n === "1" ? " video" : " videos")],
    [/^daftar (.*)$/, (m, s) => "joined " + s],
    [/^bayar (.*)$/, (m, s) => "paid " + s],
    [/^(.*) \(log masuk di \/studio dengan emel admin\)$/s, (m, s) => tr(s) + " (log in at /studio with the admin email)"],
  ];
  const norm = (s) => s.replace(/\s+/g, " ");
  function core(s) {
    if (Object.prototype.hasOwnProperty.call(D, s)) return D[s];
    for (const [re, fn] of R) if (re.test(s)) return s.replace(re, fn);
    return null;
  }
  function tr(str) {
    if (str == null) return str;
    const m = String(str).match(/^(\s*)([\s\S]*?)(\s*)$/);
    const body = norm(m[2]);
    if (!body || !/[a-z]/i.test(body)) return str;
    let out = core(body);
    if (out == null) {
      // emoji / symbol prefix and "…", "→", ")" style endings
      const p = body.match(/^([^\p{L}\p{N}"@]*)([\s\S]*?)([\s…→:·]*)$/u);
      if (p && (p[1] || p[3]) && p[2]) { const c = core(p[2]); if (c != null) out = p[1] + c + p[3]; }
    }
    if (out == null && body.includes(" · ")) {
      const parts = body.split(" · "), t = parts.map(tr);
      if (t.some((x, i) => x !== parts[i])) out = t.join(" · ");
    }
    if (out == null) {
      const parts = body.split(/(?<=[.!?])\s+/);
      if (parts.length > 1) { const t = parts.map(tr); if (t.some((x, i) => x !== parts[i])) out = t.join(" "); }
    }
    if (out == null) {
      const c = body.match(/^(.+?): (.+)$/s);
      if (c) { const t = tr(c[2]); if (t !== c[2]) out = c[1] + ": " + t; }
    }
    return out == null ? str : m[1] + out + m[3];
  }
  window.tr = tr;

  const SKIP = "script,style,textarea,.p,.hl,[data-lang],[data-noi18n]";
  const ATTRS = ["placeholder", "title", "aria-label"];
  function doText(n) {
    const p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    const t = tr(n.data); if (t !== n.data) n.data = t;
  }
  const SKIP_ATTR = "script,style,.hl,[data-lang],[data-noi18n]";
  function doEl(el) {
    if (el.closest && el.closest(SKIP_ATTR)) return;
    for (const a of ATTRS) if (el.hasAttribute && el.hasAttribute(a)) { const v = el.getAttribute(a), t = tr(v); if (t !== v) el.setAttribute(a, t); }
    if (el.tagName === "META" && el.name === "description") { const t = tr(el.content); if (t !== el.content) el.content = t; }
  }
  function walk(node) {
    if (node.nodeType === 3) return doText(node);
    if (node.nodeType !== 1) return;
    doEl(node);
    if (node.matches(SKIP)) return;
    const it = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = it.nextNode())) { if (n.nodeType === 3) doText(n); else doEl(n); }
  }
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === "characterData") doText(m.target);
      else if (m.type === "attributes") doEl(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener("DOMContentLoaded", () => walk(root));

  const oa = window.alert.bind(window), oc = window.confirm.bind(window), op = window.prompt.bind(window);
  window.alert = (m) => oa(tr(m));
  window.confirm = (m) => oc(tr(m));
  window.prompt = (m, d) => op(tr(m), d);
})();
