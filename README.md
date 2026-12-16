# الباحث الشرعي الموثق (v1.1.0)

تطبيق ويب عربي متجاوب (`dir="rtl"`) ومجهز للتصدير إلى **Android APK** عبر **Capacitor** وبناء الحزمة سحابياً باستخدام **GitHub Actions** دون الحاجة لتثبيت Android Studio محلياً.

## المزايا الأساسية
- **مصادر شرعية مقيدة وموثقة**:
  1. **القرآن الكريم**: عرض الآية الكريمة واسم السورة ورقم الآية والتفسير المختصر المعتمد.
  2. **الصحيحان (البخاري ومسلم)**: نص الحديث الشريف والراوي والمصدر ورقم الحديث.
  3. **أقوال الأئمة الأربعة وكتب الفقه المعتمدة**: الحكم الفقهي مع اسم الكتاب والباب.
- **السؤال بالصوت (جديد في v1.1.0)**:
  - زر ميكروفون أنيق بجانب مربع السؤال مع مؤشر نبضي واضح أثناء الاستماع.
  - دعم أصيل على أندرويد عبر `@capacitor-community/speech-recognition` باللغة العربية (`ar-SA`) مع طلب صلاحية الميكروفون (`RECORD_AUDIO`).
  - دعم احتياطي تلقائي لمتصفحات الويب عبر Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`).
- **أيقونة تطبيق أندرويد احترافية (جديد في v1.1.0)**:
  - ملفات مصدر عالية الدقة `1024x1024` في مجلد `resources/` (`icon.png`، `icon-only.png`، `icon-foreground.png`، `icon-background.png`).
  - توليد وتحديث جميع أيقونات أندرويد القياسية والتكيفية (`ic_launcher` و`ic_launcher_round` وAdaptive Icons) تلقائياً عبر `@capacitor/assets` أثناء البناء.
- **اتصال آمن عبر خادم وسيط + `CapacitorHttp`**:
  - يُرسل التطبيق الطلبات عبر `POST` إلى الخادم الوسيط `https://still-darkness-dbe3.m-s-bagreen02.workers.dev` مع تفعيل `CapacitorHttp` لتجاوز قيود WebView/CORS على أندرويد، وعرض تفاصيل الأخطاء التقنية بدقة عند الحاجة.
- **تجربة مستخدم متكاملة**: 4 أمثلة جاهزة، مؤشر تحميل أنيق، سجل محفوظات لآخر 20 سؤالاً وإجابة، نسخ الإجابة مع المصادر، مشاركة عبر واتساب، وتنبيه شرعي ثابت أسفل كل نتيجة.

## هيكل المشروع
```text
sharia-researcher/
├── .github/
│   └── workflows/
│       └── build-apk.yml
├── .gitignore
├── capacitor.config.json
├── package.json
├── README.md
├── resources/
│   ├── icon.png
│   ├── icon-only.png
│   ├── icon-foreground.png
│   └── icon-background.png
└── www/
    ├── index.html
    ├── style.css
    ├── app.js
    ├── manifest.json
    └── icons/
        ├── icon.svg
        ├── icon-192.png
        └── icon-512.png
```

## بناء ملف Android APK تلقائياً عبر GitHub Actions
1. ارفع هذا المجلد إلى مستودع جديد على GitHub (فرع `main` أو `master`).
2. انتقل إلى تبويب **Actions** داخل المستودع، وستعمل مهمة **Build Android APK** تلقائياً (كما يمكنك تشغيلها يدوياً عبر **Run workflow**).
3. يقوم مسار العمل تلقائياً بتثبيت الحزم، إضافة منصة أندرويد، حقن صلاحيات `INTERNET` و`ACCESS_NETWORK_STATE` و`RECORD_AUDIO` واستعلام `RecognitionService`، توليد الأيقونات عبر `@capacitor/assets`، مزامنة Capacitor، وبناء `app-debug.apk` ورفعه في قسم **Artifacts** باسم `sharia-researcher-debug-apk`.
