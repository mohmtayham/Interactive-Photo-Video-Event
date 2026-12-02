(function () {
  const STORAGE_KEY = 'event_studio_lang';
  const listeners = [];

  const DICT = {
    ar: {
      // Navigation
      nav_brand: 'Event Activation Studio',
      nav_entrance: 'QR الدخول',
      nav_register: 'تسجيل الزوار',
      nav_station1: 'المحطة 1: التصوير',
      nav_station2: 'المحطة 2: الفيديو',
      nav_station1_short: 'المحطة 1',
      nav_station2_short: 'المحطة 2',
      nav_admin: 'لوحة التحكم',
      lang_switch: '🌐 English',

      // Hub (index.html)
      hub_badge: 'تجربة التصوير والفيديو التفاعلية',
      hub_title: 'نظام تجربة الزوار التفاعلية',
      hub_subtitle: 'تسجيل مرة واحدة برمز QR ← صورة مطبوعة تلقائياً بالاسم ← فيديو 10 ثواني ← إرسال تلقائي للإيميل',
      hub_c1_title: '1. بوستر QR الدخول',
      hub_c1_desc: 'شاشة أو بوستر قابل للطباعة عند مدخل الفعالية ليمسحه الزوار ويفتحوا فورم التسجيل.',
      hub_c2_title: '2. تسجيل الزائر (Form)',
      hub_c2_desc: 'نموذج سريع للموبايل يولّد للزائر رقماً فريداً (Unique ID) وبطاقة QR شخصية فورية.',
      hub_c3_title: '3. المحطة 1: التصوير والطباعة',
      hub_c3_desc: 'مسح QR الزائر، التقاط أو سحب الصورة (Webcam / DSLR)، دمج الاسم والإطار، وطباعة فورية.',
      hub_c4_title: '4. المحطة 2: فيديو 10 ثواني',
      hub_c4_desc: 'مسح نفس الـ QR، تصوير فيديو 10 ثواني بعدّاد تلقائي (أو رفع ملف)، وربطه بنفس الرقم الفريد.',
      hub_c5_title: '5. لوحة التحكم والإيميل التلقائي',
      hub_c5_desc: 'متابعة الزوار والملفات المرتبطة، حالة إرسال الإيميلات، إعدادات الهوية، وتصدير CSV.',
      hub_c6_title: 'روابط الشبكة المحلية (LAN)',
      hub_c6_desc: 'افتح النظام من الأجهزة الأخرى على نفس شبكة الواي فاي:',
      loading: 'جاري التحميل...',

      // Entrance QR
      entrance_warn_localhost: 'الرابط الأساسي مضبوط حالياً على localhost ولن يفتح على هواتف الزوار. عدّله من لوحة التحكم إلى رابط HTTPS أو IP الشبكة.',
      entrance_badge: 'مرحباً بك في الفعالية',
      entrance_generating: 'جاري توليد الرمز...',
      entrance_error: 'تعذر تحميل رمز الـ QR.',
      retry: 'إعادة المحاولة',
      entrance_scan_heading: 'امسح الكود لتسجيل حضورك',
      entrance_scan_desc: 'سجّل مرة واحدة واحصل على بطاقتك الرقمية لتصوير صورتك المطبوعة وفيديو الـ 10 ثواني واستلامهما على إيميلك تلقائياً.',
      entrance_print_btn: '🖨️ طباعة بوستر الدخول',
      entrance_open_reg: 'فتح صفحة التسجيل مباشرة',

      // Register
      reg_badge: 'تسجيل سريع للزوار',
      reg_heading: 'تسجيل الحضور',
      reg_name_label: 'الاسم الكامل *',
      reg_name_ph: 'مثال: أحمد العجلاني',
      reg_email_label: 'البريد الإلكتروني * (لاستلام الصور والفيديو)',
      reg_phone_label: 'رقم الهاتف / واتساب *',
      reg_company_label: 'الشركة أو حساب إنستغرام (اختياري)',
      reg_company_ph: 'مثال: @username أو اسم الشركة',
      reg_submit_btn: 'احصل على بطاقتك الرقمية (QR Pass)',
      reg_submitting: 'جاري إنشاء البطاقة...',
      reg_success_badge: 'تم التسجيل بنجاح ✓',
      reg_uid_label: 'رقمك التعريفي الفريد (Unique ID)',
      reg_pass_hint: 'أظهر هذا الكود في محطة التصوير (Station 1) ومحطة الفيديو (Station 2) لربط ملفاتك تلقائياً وإرسالها إلى إيميلك.',
      reg_download_pass: '💾 حفظ البطاقة كصورة',
      reg_open_gallery: '🖼️ صفحتي الخاصة',
      reg_new_visitor: 'تسجيل زائر آخر',
      reg_toast_existing: 'تم استرجاع بطاقتك المسجلة مسبقاً بنجاح!',
      reg_toast_new: 'تم التسجيل بنجاح! احتفظ برمز الـ QR الخاص بك.',

      // Station 1
      s1_brand: 'المحطة 1: التصوير والطباعة',
      s1_step1: '1. تعريف الزائر',
      uid_input_label: 'الرقم الفريد للزائر (Unique ID)',
      uid_input_ph: 'مثال: EV-12345 أو 12345',
      btn_search: 'بحث',
      btn_scan_qr: '📷 مسح QR',
      s1_step2: '2. مصدر الصورة',
      btn_start_cam: '🎥 تشغيل الكاميرا',
      btn_stop_cam: '⏹️ إيقاف الكاميرا',
      s1_btn_capture: '📸 التقاط (عدّاد 3 ثواني)',
      s1_btn_upload_file: '📁 رفع صورة',
      s1_hotfolder_waiting: 'مجلد كاميرا DSLR: بانتظار صور جديدة...',
      s1_hotfolder_ready: 'مجلد DSLR: {count} صور جاهزة (الأحدث: {file})',
      s1_btn_use_latest: 'استخدام الأحدث',
      s1_cam_placeholder: 'شغّل الكاميرا أو ارفع صورة من الجهاز / مجلد DSLR لدمج الإطار والاسم تلقائياً',
      s1_step3: '3. المعاينة مع الإطار والاسم',
      s1_ratio_portrait: 'عمودي للطباعة (4:6 Portrait)',
      s1_ratio_landscape: 'أفقي للطباعة (6:4 Landscape)',
      s1_uploading_photo: 'جاري رفع الصورة...',
      s1_btn_save: '💾 حفظ وربط الصورة بالزائر',
      s1_saving: 'جاري تجهيز ورفع الصورة...',
      btn_cancel: 'إلغاء',
      s1_btn_print: '🖨️ طباعة فورية',
      s1_canvas_placeholder: 'معاينة الصورة مع الإطار ستظهر هنا',
      s1_guest_placeholder: 'اسم الزائر',
      s1_toast_cam_ok: 'تم تشغيل الكاميرا بنجاح.',
      s1_toast_cam_stopped: 'تم إيقاف الكاميرا.',
      s1_toast_captured: 'تم التقاط الصورة ودمج الإطار تلقائياً!',
      s1_toast_loaded: 'تم تحميل الصورة ودمج الإطار!',
      s1_toast_dslr_loaded: 'تم تحميل صورة DSLR: {file}',
      s1_toast_saved: 'تم حفظ الصورة وربطها بالزائر بنجاح!',
      s1_result_saved: '✓ تم ربط الصورة بالزائر {name} ({uid}) — {reason}',
      toast_wait_upload: 'يرجى انتظار انتهاء الرفع الحالي قبل تبديل الزائر.',
      toast_enter_uid: 'أدخل الرقم الفريد أو امسح رمز الـ QR أولاً.',
      toast_found_visitor: 'تم التعرف على الزائر: {name}',

      // Station 2
      s2_brand: 'المحطة 2: فيديو 10 ثواني',
      s2_step2: '2. تصوير فيديو (10 ثواني) أو رفع ملف',
      s2_btn_record: '🔴 ابدأ تسجيل 10 ثواني',
      s2_btn_cancel_rec: 'إلغاء التسجيل',
      s2_btn_upload_file: '📁 رفع فيديو',
      s2_cam_placeholder: 'شغّل الكاميرا لتسجيل فيديو 10 ثواني تلقائياً أو ارفع فيديو جاهز من 360 Booth / كاميرا',
      s2_recording_label: '● جاري التسجيل...',
      s2_step3: '3. معاينة الفيديو وربطه بالزائر',
      s2_preview_placeholder: 'سيظهر الفيديو المسجّل أو المرفوع هنا للمراجعة قبل الحفظ والربط',
      s2_uploading_video: 'جاري رفع الفيديو...',
      s2_btn_upload: '☁️ حفظ وربط الفيديو بالرقم الفريد للزائر',
      s2_uploading_btn: 'جاري رفع وربط الفيديو...',
      s2_btn_cancel_upload: 'إلغاء الرفع',
      s2_toast_cam_av: 'الكاميرا والمايك جاهزان لتسجيل فيديو 10 ثواني.',
      s2_toast_cam_v: 'تم تشغيل الكاميرا بدون صوت (المايك غير متاح أو مرفوض).',
      s2_toast_rec_done: 'انتهى تسجيل الـ 10 ثواني! راجع الفيديو ثم اضغط حفظ وربط.',
      s2_toast_rec_cancelled: 'تم إلغاء التسجيل.',
      s2_toast_file_picked: 'تم اختيار الفيديو: {file}',
      s2_toast_saved: 'تم حفظ الفيديو وربطه بنجاح!',
      s2_result_saved: '✓ تم ربط الفيديو بالزائر {name} ({uid}) — {reason}',

      // Gallery
      gal_loading: 'جاري تحميل ملفاتك...',
      gal_not_found_title: 'لم يتم العثور على الصفحة',
      gal_not_found_desc: 'تأكد من صحة الرابط أو الرقم التعريفي الخاص بك.',
      gal_retry: '🔄 إعادة المحاولة',
      gal_welcome: 'أهلاً',
      gal_uid_prefix: 'رقمك التعريفي:',
      gal_uid_suffix: '— يمكنك استعراض وتحميل صورك وفيديوهاتك بجودتها الكاملة.',
      gal_photo_title: '📸 صورتك الفوتوغرافية',
      gal_photo_empty: 'لم يتم التقاط الصورة في المحطة 1 بعد',
      gal_photo_error: 'تعذر تحميل الصورة حالياً — اضغط تحديث الملفات.',
      gal_photo_dl: '⬇️ تحميل الصورة (HD)',
      gal_video_title: '🎬 فيديو الـ 10 ثواني',
      gal_video_empty: 'لم يتم تصوير الفيديو في المحطة 2 بعد',
      gal_video_error: 'تعذر تشغيل الفيديو داخل المتصفح — يمكنك تحميله مباشرة من الزر أدناه.',
      gal_video_dl: '⬇️ تحميل الفيديو',
      gal_refresh: '🔄 تحديث الملفات',
      gal_share: '🔗 مشاركة رابط صفحتي',
      gal_refreshed: 'تم تحديث حالة الملفات.',
      gal_copied: 'تم نسخ رابط صفحتك الخاصة!',

      // Admin
      adm_brand: 'لوحة التحكم والإدارة',
      adm_kpi_total: 'إجمالي الزوار المسجلين',
      adm_kpi_media: 'صور المحطة 1 / فيديو 2',
      adm_kpi_smtp: 'إيميلات فعلية (SMTP)',
      adm_kpi_local: 'معاينة محلية / بانتظار',
      adm_smtp_checking: 'جاري فحص حالة البريد الإلكتروني...',
      adm_btn_verify_smtp: '🔍 فحص اتصال SMTP',
      adm_verifying: 'جاري الفحص...',
      adm_btn_test_email: '✉️ رسالة تجريبية',
      adm_sending: 'جاري الإرسال...',
      adm_visitors_title: 'سجل الزوار والملفات المرتبطة',
      adm_search_ph: 'بحث بالاسم أو الرقم أو الإيميل...',
      adm_filter_all: 'الكل',
      adm_filter_complete: 'مكتمل (صورة + فيديو)',
      adm_filter_pending: 'بانتظار إرسال فعلي',
      adm_filter_failed: 'فشل الإرسال',
      adm_btn_send_all: '✉️ إرسال للجاهزين',
      adm_btn_csv: '📊 تصدير CSV',
      adm_btn_refresh: '🔄 تحديث',
      adm_th_uid: 'Unique ID',
      adm_th_name: 'الاسم',
      adm_th_contact: 'الإيميل / الهاتف',
      adm_th_s1: 'المحطة 1 (صورة)',
      adm_th_s2: 'المحطة 2 (فيديو)',
      adm_th_email: 'حالة الإيميل',
      adm_th_actions: 'إجراءات',
      adm_empty_table: 'لا يوجد زوار مطابقون للبحث.',
      adm_photo_ready: 'صورة جاهزة ↗',
      adm_video_ready: 'فيديو جاهز ↗',
      adm_preview_email: 'معاينة الإيميل',
      adm_btn_gallery: 'المعرض',
      adm_btn_send: 'إرسال إيميل',
      adm_btn_delete: 'حذف',
      adm_badge_sent: 'قبله خادم البريد ✓',
      adm_badge_local: 'معاينة محلية فقط',
      adm_badge_queued: 'قيد الإرسال...',
      adm_badge_failed: 'فشل الإرسال',
      adm_badge_pending: 'بانتظار الإرسال',
      adm_settings_title: 'إعدادات الفعالية والهوية والإرسال التلقائي',
      adm_localhost_warn: 'الرابط الأساسي مضبوط على localhost — لن تعمل روابط الـ QR أو الإيميل على هواتف الزوار حتى تضبطه على رابط HTTPS أو IP الشبكة.',
      adm_set_name: 'اسم الفعالية (يظهر على إطار الصورة والإيميل)',
      adm_set_subtitle: 'الوصف الفرعي / التاريخ',
      adm_set_baseurl: 'الرابط الأساسي للنظام (Base URL لرموز QR والإيميل)',
      adm_set_email_mode: 'توقيت الإرسال التلقائي للإيميل',
      adm_mode_both: 'تلقائي عند اكتمال الصورة + الفيديو معاً (مُوصى به)',
      adm_mode_any: 'تلقائي فور رفع أي ملف (صورة أو فيديو)',
      adm_mode_manual: 'يدوي (إرسال دفعة واحدة نهاية اليوم)',
      adm_set_overlay_pos: 'موضع شريط الاسم والإطار في المحطة 1',
      adm_pos_bottom: 'أسفل الصورة (Bottom Bar)',
      adm_pos_top: 'أعلى الصورة (Top Bar)',
      adm_set_subject: 'عنوان رسالة الإيميل',
      adm_set_primary: 'اللون الأساسي لإطار الصورة (Primary)',
      adm_set_accent: 'اللون الثانوي (Accent)',
      adm_btn_save_settings: '💾 حفظ الإعدادات',
      adm_toast_saved: 'تم حفظ إعدادات الفعالية بنجاح!',
      adm_toast_deleted: 'تم الحذف بنجاح.',
      adm_toast_queued_one: 'تمت جدولة إرسال الإيميل للزائر {uid}',
      adm_toast_queued_all: 'تمت جدولة إرسال {count} إيميل بالخلفية.',
      adm_confirm_delete: 'هل تريد حذف سجل الزائر {uid} وملفاته نهائياً؟',
      adm_toast_test_ok: '✅ تم إرسال الرسالة التجريبية بنجاح إلى {email}',
      adm_toast_test_missing: 'أدخل بريدك الإلكتروني لإرسال رسالة تجريبية.'
    },
    en: {
      // Navigation
      nav_brand: 'Event Activation Studio',
      nav_entrance: 'Entrance QR',
      nav_register: 'Registration',
      nav_station1: 'Station 1: Photo',
      nav_station2: 'Station 2: Video',
      nav_station1_short: 'Station 1',
      nav_station2_short: 'Station 2',
      nav_admin: 'Admin',
      lang_switch: '🌐 عربي',

      // Hub
      hub_badge: 'Interactive Photo & Video Activation',
      hub_title: 'Interactive Event Visitor System',
      hub_subtitle: 'Register once via QR → Auto-branded printed photo → 10-second video → Automated email delivery',
      hub_c1_title: '1. Entrance QR Poster',
      hub_c1_desc: 'Printable stand poster or welcome screen at the venue entrance for instant mobile registration.',
      hub_c2_title: '2. Visitor Registration',
      hub_c2_desc: 'Fast mobile form that generates a Unique ID and a downloadable personal QR digital pass.',
      hub_c3_title: '3. Station 1: Photo & Print',
      hub_c3_desc: 'Scan visitor QR, capture via Webcam/DSLR/upload, auto-apply name & event frame, and print instantly.',
      hub_c4_title: '4. Station 2: 10-Second Video',
      hub_c4_desc: 'Scan the same QR, record a 10-second countdown video (or upload from 360 Booth), and auto-link.',
      hub_c5_title: '5. Admin & Email Automation',
      hub_c5_desc: 'Track visitors, linked media, live SMTP email status, event branding, and CSV export.',
      hub_c6_title: 'Local Network (LAN) URLs',
      hub_c6_desc: 'Open the system from other devices on the same Wi-Fi network:',
      loading: 'Loading...',

      // Entrance QR
      entrance_warn_localhost: 'Base URL is currently set to localhost and will not open on visitor phones. Update it in Admin to an HTTPS URL or LAN IP.',
      entrance_badge: 'Welcome to the Event',
      entrance_generating: 'Generating QR code...',
      entrance_error: 'Failed to load QR code.',
      retry: 'Retry',
      entrance_scan_heading: 'Scan to Register',
      entrance_scan_desc: 'Register once to get your personal QR pass for your branded printed photo, 10-second video, and automatic email delivery.',
      entrance_print_btn: '🖨️ Print Entrance Poster',
      entrance_open_reg: 'Open Registration Form',

      // Register
      reg_badge: 'Quick Visitor Check-In',
      reg_heading: 'Event Registration',
      reg_name_label: 'Full Name *',
      reg_name_ph: 'e.g. Alex Morgan',
      reg_email_label: 'Email Address * (to receive your photo & video)',
      reg_phone_label: 'Phone / WhatsApp *',
      reg_company_label: 'Company or Instagram Handle (Optional)',
      reg_company_ph: 'e.g. @username or Company Name',
      reg_submit_btn: 'Get Your Digital QR Pass',
      reg_submitting: 'Creating your pass...',
      reg_success_badge: 'Registered Successfully ✓',
      reg_uid_label: 'Your Unique ID',
      reg_pass_hint: 'Show this QR code at Station 1 (Photo) and Station 2 (Video) to automatically link and email your files.',
      reg_download_pass: '💾 Save Pass as Image',
      reg_open_gallery: '🖼️ My Personal Gallery',
      reg_new_visitor: 'Register Another Visitor',
      reg_toast_existing: 'Your existing pass was retrieved!',
      reg_toast_new: 'Registration complete! Keep your personal QR pass ready.',

      // Station 1
      s1_brand: 'Station 1: Photo & Print',
      s1_step1: '1. Identify Visitor',
      uid_input_label: 'Visitor Unique ID',
      uid_input_ph: 'e.g. EV-12345 or 12345',
      btn_search: 'Find',
      btn_scan_qr: '📷 Scan QR',
      s1_step2: '2. Photo Source',
      btn_start_cam: '🎥 Start Camera',
      btn_stop_cam: '⏹️ Stop Camera',
      s1_btn_capture: '📸 Capture (3s Timer)',
      s1_btn_upload_file: '📁 Upload Photo',
      s1_hotfolder_waiting: 'DSLR Hot-Folder: Waiting for new photos...',
      s1_hotfolder_ready: 'DSLR Hot-Folder: {count} photos ready (Latest: {file})',
      s1_btn_use_latest: 'Use Latest',
      s1_cam_placeholder: 'Start camera or upload a photo from device / DSLR folder to apply the branded frame automatically',
      s1_step3: '3. Branded Overlay Preview',
      s1_ratio_portrait: 'Portrait Print (4:6)',
      s1_ratio_landscape: 'Landscape Print (6:4)',
      s1_uploading_photo: 'Uploading photo...',
      s1_btn_save: '💾 Save & Link Photo to Visitor',
      s1_saving: 'Preparing & uploading photo...',
      btn_cancel: 'Cancel',
      s1_btn_print: '🖨️ Instant Print',
      s1_canvas_placeholder: 'Branded photo preview will appear here',
      s1_guest_placeholder: 'Visitor Name',
      s1_toast_cam_ok: 'Camera started successfully.',
      s1_toast_cam_stopped: 'Camera stopped.',
      s1_toast_captured: 'Photo captured with branded overlay!',
      s1_toast_loaded: 'Photo loaded with branded overlay!',
      s1_toast_dslr_loaded: 'Loaded DSLR photo: {file}',
      s1_toast_saved: 'Photo saved and linked to visitor!',
      s1_result_saved: '✓ Linked photo to {name} ({uid}) — {reason}',
      toast_wait_upload: 'Please wait for the current upload to finish before switching visitors.',
      toast_enter_uid: 'Enter a Unique ID or scan a QR code first.',
      toast_found_visitor: 'Visitor identified: {name}',

      // Station 2
      s2_brand: 'Station 2: 10-Second Video',
      s2_step2: '2. Record 10s Video or Upload File',
      s2_btn_record: '🔴 Record 10 Seconds',
      s2_btn_cancel_rec: 'Cancel Recording',
      s2_btn_upload_file: '📁 Upload Video',
      s2_cam_placeholder: 'Start camera to record an automatic 10-second clip, or upload a video from a 360 Booth / external camera',
      s2_recording_label: '● Recording...',
      s2_step3: '3. Preview & Link Video',
      s2_preview_placeholder: 'Recorded or uploaded video will appear here for review before linking',
      s2_uploading_video: 'Uploading video...',
      s2_btn_upload: '☁️ Save & Link Video to Visitor ID',
      s2_uploading_btn: 'Uploading & linking video...',
      s2_btn_cancel_upload: 'Cancel Upload',
      s2_toast_cam_av: 'Camera & mic ready for 10-second recording.',
      s2_toast_cam_v: 'Camera started without audio (mic unavailable or denied).',
      s2_toast_rec_done: '10-second recording complete! Review and click Save.',
      s2_toast_rec_cancelled: 'Recording cancelled.',
      s2_toast_file_picked: 'Selected video: {file}',
      s2_toast_saved: 'Video saved and linked successfully!',
      s2_result_saved: '✓ Linked video to {name} ({uid}) — {reason}',

      // Gallery
      gal_loading: 'Loading your media...',
      gal_not_found_title: 'Page Not Found',
      gal_not_found_desc: 'Please check your link or Unique ID.',
      gal_retry: '🔄 Try Again',
      gal_welcome: 'Hello',
      gal_uid_prefix: 'Unique ID:',
      gal_uid_suffix: '— Preview and download your full-quality event photo and video below.',
      gal_photo_title: '📸 Your Branded Photo',
      gal_photo_empty: 'No photo captured at Station 1 yet',
      gal_photo_error: 'Unable to load photo right now — click Refresh.',
      gal_photo_dl: '⬇️ Download Photo (HD)',
      gal_video_title: '🎬 Your 10-Second Video',
      gal_video_empty: 'No video recorded at Station 2 yet',
      gal_video_error: 'Unable to play video in browser — use the download button below.',
      gal_video_dl: '⬇️ Download Video',
      gal_refresh: '🔄 Refresh Media',
      gal_share: '🔗 Share My Page',
      gal_refreshed: 'Media status refreshed.',
      gal_copied: 'Gallery link copied to clipboard!',

      // Admin
      adm_brand: 'Admin Dashboard',
      adm_kpi_total: 'Total Registered Visitors',
      adm_kpi_media: 'Station 1 Photos / Station 2 Videos',
      adm_kpi_smtp: 'Live Emails Sent (SMTP)',
      adm_kpi_local: 'Local Previews / Queued',
      adm_smtp_checking: 'Checking email configuration...',
      adm_btn_verify_smtp: '🔍 Verify SMTP',
      adm_verifying: 'Verifying...',
      adm_btn_test_email: '✉️ Send Test Email',
      adm_sending: 'Sending...',
      adm_visitors_title: 'Visitors & Linked Media',
      adm_search_ph: 'Search by name, ID, or email...',
      adm_filter_all: 'All Visitors',
      adm_filter_complete: 'Complete (Photo + Video)',
      adm_filter_pending: 'Pending Live Email',
      adm_filter_failed: 'Failed Emails',
      adm_btn_send_all: '✉️ Email All Ready',
      adm_btn_csv: '📊 Export CSV',
      adm_btn_refresh: '🔄 Refresh',
      adm_th_uid: 'Unique ID',
      adm_th_name: 'Name',
      adm_th_contact: 'Email / Phone',
      adm_th_s1: 'Station 1 (Photo)',
      adm_th_s2: 'Station 2 (Video)',
      adm_th_email: 'Email Status',
      adm_th_actions: 'Actions',
      adm_empty_table: 'No matching visitors found.',
      adm_photo_ready: 'Photo Ready ↗',
      adm_video_ready: 'Video Ready ↗',
      adm_preview_email: 'Preview Email',
      adm_btn_gallery: 'Gallery',
      adm_btn_send: 'Send Email',
      adm_btn_delete: 'Delete',
      adm_badge_sent: 'Accepted by Mail Server ✓',
      adm_badge_local: 'Local Preview Only',
      adm_badge_queued: 'Queued...',
      adm_badge_failed: 'Failed',
      adm_badge_pending: 'Pending',
      adm_settings_title: 'Event Branding & Email Automation Settings',
      adm_localhost_warn: 'Base URL is set to localhost — QR codes and email links will not open on visitor phones until updated to HTTPS or LAN IP.',
      adm_set_name: 'Event Name (shown on photo overlay & email)',
      adm_set_subtitle: 'Subtitle / Event Date',
      adm_set_baseurl: 'Base URL (used for QR codes & gallery links)',
      adm_set_email_mode: 'Automated Email Trigger',
      adm_mode_both: 'Auto-send when BOTH Photo + Video are ready (Recommended)',
      adm_mode_any: 'Auto-send immediately on ANY file (Photo or Video)',
      adm_mode_manual: 'Manual (send batch at end of event)',
      adm_set_overlay_pos: 'Station 1 Name & Frame Bar Position',
      adm_pos_bottom: 'Bottom of Photo (Bottom Bar)',
      adm_pos_top: 'Top of Photo (Top Bar)',
      adm_set_subject: 'Email Subject Line',
      adm_set_primary: 'Primary Brand Color',
      adm_set_accent: 'Accent Brand Color',
      adm_btn_save_settings: '💾 Save Settings',
      adm_toast_saved: 'Event settings saved!',
      adm_toast_deleted: 'Visitor deleted.',
      adm_toast_queued_one: 'Queued email for visitor {uid}',
      adm_toast_queued_all: 'Queued {count} emails in background.',
      adm_confirm_delete: 'Delete visitor {uid} and all associated files permanently?',
      adm_toast_test_ok: '✅ Test email sent successfully to {email}',
      adm_toast_test_missing: 'Enter an email address to send a test message.'
    }
  };

  function detectInitialLang() {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    if (urlLang === 'en' || urlLang === 'ar') {
      localStorage.setItem(STORAGE_KEY, urlLang);
      return urlLang;
    }
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'en' ? 'en' : 'ar';
  }

  let currentLang = detectInitialLang();

  function t(key, vars = {}) {
    const table = DICT[currentLang] || DICT.ar;
    let text = table[key] ?? DICT.ar[key] ?? key;
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v ?? ''));
    }
    return text;
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });

    const toggleBtn = document.getElementById('lang-toggle-btn');
    if (toggleBtn) toggleBtn.textContent = t('lang_switch');

    listeners.forEach((cb) => {
      try { cb(currentLang); } catch (_) {}
    });
  }

  function setLang(lang) {
    if (lang !== 'ar' && lang !== 'en') return;
    currentLang = lang;
    localStorage.setItem(STORAGE_KEY, lang);
    applyTranslations();
  }

  function toggleLang() {
    setLang(currentLang === 'ar' ? 'en' : 'ar');
  }

  function mountLangToggle() {
    if (document.getElementById('lang-toggle-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'lang-toggle-btn';
    btn.type = 'button';
    btn.className = 'lang-toggle-btn';
    btn.textContent = t('lang_switch');
    btn.addEventListener('click', toggleLang);

    const nav = document.querySelector('.topbar .nav-links');
    if (nav) {
      nav.appendChild(btn);
    } else {
      const bar = document.createElement('div');
      bar.className = 'lang-floating-bar';
      bar.appendChild(btn);
      document.body.prepend(bar);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    mountLangToggle();
    applyTranslations();
  });

  window.t = t;
  window.getLang = () => currentLang;
  window.setLang = setLang;
  window.toggleLang = toggleLang;
  window.onLangChange = (cb) => listeners.push(cb);
})();
