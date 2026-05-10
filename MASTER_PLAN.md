# Master Plan — تطبيق iPhone متعدد الاستخدامات
## Go IDE + Terminal + Smart File Actions + Deep iOS Integration

> وثيقة هندسية ومنتجية شاملة، مكتوبة بأسلوب تنفيذي عملي. كل قسم ينتهي بـ **القرار / Recommendation**. كل ادعاء مهم مرتبط بمصدر. الافتراضات مذكورة بوضوح.
>
> **مصطلح "التطبيق"** يُشار به إلى المنتج النهائي (الاسم لم يُحسم بعد — يُقترح لاحقًا في قسم 20).

---

## القسم 1 — Executive Summary

### 1.1 ما هو المنتج؟
تطبيق iPhone احترافي يجمع وظيفتين عادةً ما تُبنيان منفصلتين:
1. **Go IDE خفيف** — محرر أكواد + Terminal مخصّص + إدارة مشاريع Go.
2. **محرّك إجراءات للملفات (Smart File Actions / Workflow Engine)** — يستقبل ملفات من نظام iOS عبر Share Extension و App Intents و Widgets ويُنفّذ عليها إجراءات ذكية (تحويل، OCR، تصنيف، حفظ).

التطبيق يربط الجانبين عبر بنية واحدة موحّدة: **Action Registry**. كل ميزة، سواء كانت في Terminal أو في Share Extension أو في Siri، تتحوّل إلى تنفيذ Action مُسجّل ومُوقّع داخل التطبيق.

### 1.2 لمن؟
| الشريحة | السبب |
|---|---|
| مطوّرو Go الأفراد | تحرير وتجريب كود Go على iPhone بلا laptop |
| طلاب يتعلمون Go | بيئة عمل محمولة، خفيفة، آمنة |
| Power users منتجون | أتمتة معالجة ملفات (PDF / صور / OCR / فواتير) من أي تطبيق على iPhone |
| Indie devs / DevOps | أداة سريعة لتشغيل scripts صغيرة وعمليات تحويل، بلا shell خطير |

### 1.3 لماذا مهم؟
- التطبيقات المنافسة في كل جانب **منفصلة وضيقة**:
  - تطبيقات terminal مثل **iSH** و **a-Shell** هي محاكيات Linux عامة، خطر رفض/تقييد من App Store، وتجربة مستخدم ثقيلة على iPhone.
  - تطبيقات تحويل الملفات (Adobe Scan، PDF Expert، Documents) **مغلقة وغير قابلة للتوسيع** — لا تسمح ببناء workflows.
  - أدوات الأتمتة (Shortcuts) قوية لكنها **محدودة بـActions الجاهزة** ولا تعطي بيئة برمجة حقيقية.
- لا يوجد منتج يجمع: **Go على الجوال + إجراءات ملفات قابلة للتوسيع + تكامل iOS أصيل (Share/Intents/Widgets)** في تطبيق واحد محترم على App Store.

### 1.4 الفرق الواضح
- **ليس محاكي Linux** (لا x86 emulation، لا fork/exec، لا shell مفتوح). هذا قرار متعمَّد لتقليل خطر App Store ولرفع جودة UX.
- **ليس مجرد converter ملفات** — كل إجراء قابل للتنفيذ من Share Extension، Siri، Spotlight، Widget، Terminal، أو من داخل التطبيق.
- **Go-first** بدل polyglot. التركيز على لغة واحدة يُتيح عمق ميزات (LSP، format، module manager) بدل سطحية أدوات متعددة.

### القرار / Recommendation
نُموضع التطبيق كـ **"developer-grade automation app"**: واجهة جميلة باستخدام React Native، نواة أصيلة بـSwift، وتكامل عميق مع نظام iOS. Go IDE هو ذراع المطوّرين، Smart File Actions هي ذراع الإنتاجية، و**Action Registry** هو العمود الفقري الذي يخدم كليهما.

---

## القسم 2 — Product Scope

### 2.1 ما الذي ندعمه في v1 (MVP)
**Go IDE:**
- محرّر أكواد Go داخل workspace (قراءة/كتابة/إنشاء/حذف ملفات).
- تظليل صياغي عبر **tree-sitter-go**.
- Outline (functions / types) من شجرة tree-sitter.
- `gofmt` على الجهاز عبر **gomobile bind** (نص → نص، آمن).
- Diagnostics + autocomplete عبر **Cloud LSP** (gopls يعمل على الخادم).
- إدارة مشاريع: workspaces متعدّدة في sandbox مُنفصل.
- Go modules: عرض go.mod، إضافة/إزالة modules، resolve عبر **Cloud Build Service**.
- بناء/تشغيل/اختبار في cloud sandbox (`go build`, `go test`)، النتائج تُعرض في Terminal.

**Smart File Actions (V1 يحوي 8 إجراءات):**
1. Image → PDF (PDFKit + UIGraphics).
2. PDF → Images (PDFKit).
3. OCR (Apple **Vision** / `VNRecognizeTextRequest`).
4. Searchable PDF (Vision text + PDFKit annotations).
5. PDF → Text (PDFKit).
6. PDF → Word (text-only باستخدام nativ docx writer؛ تنسيق متقدّم في cloud اختياري).
7. Save to Workspace (نسخ الملف إلى workspace محدّد).
8. Compress / Merge PDFs (PDFKit).

**System Integration:**
- Share Extension (يستلم ملفات من أي تطبيق).
- App Intents (5 intents أساسية، ستُذكر في القسم 4).
- Widgets (2 على الأقل: Quick Actions + Recent Workspace).
- Spotlight indexing (workspaces، آخر الملفات).
- Siri عبر App Intents (لا SiriKit Intent Extension قديم).

**Terminal:**
- Terminal مخصّص (ليس shell). 8–12 commands مُسجّلة فقط (ls, cd, cat, grep, gofmt, go build, go test, action run, …).
- Sandbox صارم: workspace boundary، لا fork/exec.

### 2.2 ما الذي **لا** ندعمه في v1
| غير مدعوم | السبب |
|---|---|
| Shell عام (bash/zsh) | App Store risk + تعقيد + UX سيء |
| محاكاة Linux (iSH-style) | حجم، بطء، خطر 2.5.2، تكرار غير مبرّر |
| تشغيل Go arbitrary على الجهاز | يخالف 2.5.2 (تنفيذ كود مُنزَّل) |
| SSH / Remote shells | خارج النطاق + يُؤجّل لـv2 |
| Background long-running | iOS يقتل العمليات؛ نستخدم BGTask فقط للـrefresh |
| Android | تأجيل صريح |
| لغات أخرى (Python/Lua/JS runtime) | تشتت + خارج التركيز |
| Workflows متفرّعة (DAG) | v1 = تسلسل خطّي فقط |
| Action packs قابلة للتثبيت من المستخدم | v1 = إجراءات مُجمَّعة مع التطبيق فقط |

### 2.3 نطاق Go IDE
- **داخل النطاق:** تحرير، تظليل، تنسيق، diagnostics عبر cloud، modules، build/test عبر cloud، ملفات المشروع.
- **خارج النطاق:** Debugger خطوة-بخطوة، Profiler، CGO، تبعيات native معقّدة، multi-module monorepos.

### 2.4 نطاق Smart File Actions
- **داخل النطاق:** الإجراءات الـ8 المذكورة، تشغيل واحد-بعد-الآخر (chain خطّي).
- **خارج النطاق:** workflows مرئية متفرّعة، triggers زمنية، expressions/DSL متقدّمة.

### 2.5 نطاق تكامل النظام
- **داخل النطاق:** Share Extension، 5 App Intents، 2 Widgets، Spotlight indexing، Universal Links.
- **خارج النطاق:** WatchKit، CarPlay، Live Activities، Focus filters.

### القرار / Recommendation
**MVP محدود ومُركَّز.** أي feature غير مذكورة أعلاه تُؤجّل صراحةً وتُسجَّل في Backlog. مبدأ "Go-first + 8 actions + 5 intents + 2 widgets" يُعطي نقطة انطلاق قابلة للقياس وقابلة للإطلاق.

---

## القسم 3 — Reference Projects Research

### 3.1 جدول التحليل المُلخَّص

| المشروع | ما يقدمه | كيف نستفيد | استخدام مباشر أم مرجعي؟ | المخاطر | القرار |
|---|---|---|---|---|---|
| **iSH** (`ish-app/ish`) [README](https://github.com/ish-app/ish/blob/master/README.md) | محاكي x86 + syscall translation لتشغيل Alpine Linux على iOS | مرجع conceptual للـsandbox/filesystem/audit | **مرجعي فقط** | Assembly-heavy، خطر App Store، حجم ضخم، تعقيد صيانة | لا نأخذ المحاكي. نأخذ مفهوم virtual root + audit log + submodule discipline |
| **SwiftTerm** (`migueldeicaza/SwiftTerm`) | VT100/Xterm UI library كامل (UIView/NSView)، MIT | محرّك العرض الفعلي للـTerminal لدينا | **استخدام مباشر** كـSPM dependency | مساحة سطح ANSI parser، dependency على swift-nio-ssh اختياري | يُتبنّى |
| **gopls** ([go.dev/gopls](https://go.dev/gopls/)) | LSP الرسمي لـGo | autocomplete/diagnostics/refs/format | **استخدام مباشر لكن في cloud** (ليس على iOS) | يحتاج Go toolchain + filesystem كامل، لا يعمل في sandbox | gopls يعمل على خوادم خلفية، التطبيق يتكلم LSP عبر WebSocket |
| **golang/mobile** (gomobile, `gobind`) | تجريبي؛ يولّد iOS frameworks من Go packages | لـ gofmt + linter خفيف على الجهاز | **استخدام مباشر مقيَّد** | تجريبي رسميًا، حجم framework كبير، threading caveats، CGO قيود | نُجرّب ونعزله خلف interface واحد |
| **tree-sitter** (`tree-sitter/tree-sitter`) | Incremental parser library، C runtime، MIT | تظليل + outline على الجهاز | **استخدام مباشر** (C runtime + grammar) | minimal | يُتبنّى كنواة المحرر |
| **tree-sitter-go** | Grammar لـGo | يُربط مع tree-sitter runtime | **استخدام مباشر** | minimal | يُتبنّى |
| **a-Shell** (`holzschu/a-shell`) | Terminal على iOS، multi-language، **متاح على App Store** | درس عملي على البقاء في App Store + ios_system pattern | **مرجعي** | ios_system مبني على C كثيف، ليس متوافقًا مع تركيزنا الموجَّه | نأخذ نمط الـin-process commands. لا نأخذ ios_system كاملًا |
| **a-Shell-Intents / IntentsUI** (داخل a-shell repo) | تكامل Shortcuts/Intents لـterminal | مرجع لتعريف intents يأخذ ملف ويُشغّل أمرًا | **مرجعي** | minimal | نتبنّى نمط "Execute Action / Put File / Get File" |
| **Monaco wrappers** (`suren-atoyan/monaco-react`, `react-monaco-editor`) | محرر ضخم مبني للويب | بديل للمحرر | **مرفوض كـprimary** | حجم >1MB JS، أداء سيء على iPhone، WebView غير ضرورية | لا نتبنّى |
| **OpenTerm** | Terminal قديم لـiOS، توقّف الدعم | مرجع تاريخي فقط | لا | --- | لا نستخدم |
| **Apple App Intents** [docs](https://developer.apple.com/documentation/appintents) | الـAPI الرسمي للتكامل مع Siri/Shortcuts/Spotlight | كل تكامل النظام يمر عبره | **استخدام مباشر** | iOS 16+ (نقبل الحد) | يُتبنّى كـAPI رسمي وحيد |
| **Apple WidgetKit** [docs](https://developer.apple.com/documentation/widgetkit) | إطار Widgets | Quick Actions + Recent Workspace | **استخدام مباشر** | widget run as separate process — قيود ذاكرة | يُتبنّى |
| **Apple App Extensions** [docs](https://developer.apple.com/app-extensions/) | إطار Share/Action extensions | Share Extension | **استخدام مباشر** | حدّ ذاكرة Share Extension تاريخيًا ~120MB | يُتبنّى مع نمط "stage and defer" |

### 3.2 ملاحظات مهمة من iSH (مرجعية)
- iSH يصف نفسه: *"x86 usermode emulation and syscall translation"* (المصدر: [README](https://github.com/ish-app/ish/blob/master/README.md)). الـemulator مكتوب بشكل كبير في **assembly** — أداء عالٍ لكن صيانته مكلفة، وليس ما نريده.
- يستخدم Meson + Ninja للـbuild، Python للأدوات (مثل `fakefsify` لتوليد filesystem). نأخذ منه الانضباط في **submodule structure** وفصل layers.
- مطلوب `--recurse-submodules` عند clone — درس عملي: إذا استخدمنا dependencies native مهمة، نضع build script يضمن initialization.
- iSH متاح على App Store حاليًا، لكن مع تاريخ من tightening من Apple. الدرس: **لا نبني محاكيًا عامًا، نبني runtime محدودًا وقابلًا للإثبات بأن كل أمر مُسجَّل ومُدقَّق.**

### 3.3 ملاحظات من SwiftTerm
- Library ناضجة، تُستخدم في تطبيقات تجارية (Secure Shellfish، CodeEdit).
- يدعم: ANSI/256/TrueColor، Sixel، iTerm2 graphics protocol، GPU Metal rendering اختياريًا، mouse، hyperlinks (OSC 8)، session recording.
- على iOS: `TerminalView` (UIView) + `TerminalViewDelegate`.
- ليس shell — نحتاج backend منفصل (PTY على macOS، أو SSH، أو **في حالتنا: command dispatcher داخلي**).

### 3.4 ملاحظات من gopls
- لا يُعمَل به على iOS في sandbox: يحتاج `go install` + filesystem كامل + spawning subprocess.
- الحل العملي: gopls يعمل على **خادم backend** يُدير workspace في container per-user؛ التطبيق يتصل عبر WebSocket-LSP.
- التكلفة: قابلة للضبط (workspace inactive → container suspended).

### 3.5 ملاحظات من gomobile
- وسمها فريق Go نفسه: *"experimental"*، *"neither Google nor the Go team can provide end-user support"* (المصدر: [README](https://github.com/golang/mobile)).
- Use case الأنسب لنا: **`gomobile bind`** على Go packages **ثابتة text-in/text-out**: gofmt، goimports، static linters. هذه لا تحتاج syscalls خطرة.
- لا نُمرّر اختيارًا للمستخدم بتشغيل Go arbitrary code عبر gomobile — هذا يُعيدنا لمشكلة 2.5.2.
- نعزل gomobile خلف interface واحد (`GoToolingService`) ليكون استبداله سهلًا لو فشل.

### 3.6 ملاحظات من tree-sitter
- Pure C runtime + Rust أيضًا، MIT — ممتاز لـiOS.
- استخدام نموذجي: نُضمّن `libtree-sitter` كـstatic library، grammar `tree-sitter-go` كـlibrary أخرى، نضع Swift wrapper يُعرّض API بسيطة (`parse(source) -> Tree`, `query(tree) -> Highlights`).
- أداء عالٍ، incremental — مناسب للمحرر.

### 3.7 ملاحظات من a-Shell
- موجود **بالفعل** على App Store — يُثبت إمكانية وجود "shell-like" تطبيق على iOS، لكنه استثمر سنوات في `ios_system`.
- يستخدم **App Intents مع 3 intents أساسية**: `Execute Command`, `Put File`, `Get File`. هذا تصميم بسيط نتبنّى مفهومه.
- بنية build معقّدة (Python + xcFrameworks + ios_system C). لا نستنسخها؛ نختار stack أبسط (Swift + RN + tree-sitter + SwiftTerm).

### القرار / Recommendation
- **iSH = مرجع conceptual فقط.** لا نستنسخ المحاكي.
- **SwiftTerm + tree-sitter + gomobile (محدود) + Apple frameworks = الـstack الأساسي.**
- **gopls + go build = خدمات cloud.**
- **a-Shell = درس عملي للبقاء على App Store.**
- نُسجّل كل dependency في `THIRD_PARTY.md` مع version pin + license.

---

## القسم 4 — iOS System Integration

### 4.1 الصورة الكلّية
كل نقطة دخول من النظام إلى التطبيق تنتهي بنفس النتيجة المنطقية: **استدعاء Action مُسجّل في Action Registry**. هذا يضمن منطقًا واحدًا، اختبارات واحدة، وسلوكًا متوقّعًا في كل مكان.

```
Share Sheet → Share Extension → AppGroup stage → Main App → ActionRegistry.run(actionID, file)
Siri/Shortcuts → AppIntent perform() → ActionRegistry.run(actionID, file)
Widget tap → AppIntent perform() → ActionRegistry.run(actionID, file)
Spotlight tap → Universal Link → Main App → ActionRegistry.run(actionID, file)
In-App tap → Direct call → ActionRegistry.run(actionID, file)
```

### 4.2 Share Extension
- نوع الإطار: **Share Extension** عبر `NSExtension` + `NSExtensionPrincipalClass`.
- النمط المعتمد: **"Stage and Defer"**:
  1. الـExtension يستلم `NSExtensionContext.inputItems`.
  2. يستخرج `NSItemProvider`s ويُحوّلها إلى ملفات داخل **App Group container**.
  3. يبني payload صغير (JSON: مسار، نوع، metadata) ويفتح التطبيق الرئيسي عبر Universal Link `theapp://share?token=<id>`.
  4. التطبيق الرئيسي يقرأ الـtoken من App Group، يعرض **Action Picker** على الملف، يُشغّل Action.
- لماذا هذا النمط؟
  - حدّ الذاكرة في Share Extension ~120MB؛ لا نريد تحميل OCR/PDF داخل الـextension.
  - الـextension يُعلَّق سريعًا؛ لا يصلح للتنفيذ الطويل.
  - يفصل OS-side (capture) عن business logic (action) — اختبار أسهل.
- حالات input مدعومة في v1: PDF، صورة واحدة، صور متعددة، URL ويب، نص خام.

### 4.3 Widgets (WidgetKit)
- نُقدّم Widget واحد على الأقل بـ3 أحجام (small, medium, large).
- محتوى:
  - **Small:** زر "Quick Action" واحد (آخر action مُستخدَم).
  - **Medium:** Recent Workspace + 3 quick actions.
  - **Large:** قائمة بآخر 5 إجراءات + workspace الحالي.
- iOS 17+ يدعم **interactive widgets** عبر AppIntent مباشرة على tap → نُلغي الحاجة لفتح التطبيق لإجراءات سريعة.
- الـWidget عملية منفصلة: لا state مشترك، يقرأ من App Group + UserDefaults (suite).

### 4.4 App Intents (iOS 16+)
نُعرّف intents بالاسم والوظيفة:

| Intent | Inputs | Output | استخدامه |
|---|---|---|---|
| `RunActionOnFileIntent` | `action: ActionType` (enum)، `file: IntentFile` | `IntentFile` | Run أي action مُسجَّل على ملف |
| `OpenWorkspaceIntent` | `workspace: WorkspaceEntity` | none (يفتح UI) | فتح workspace |
| `ConvertImageToPDFIntent` | `images: [IntentFile]`، `name: String?` | `IntentFile` (PDF) | Shortcut شائع |
| `OCRFileIntent` | `file: IntentFile` | `String` | استخراج نص |
| `SaveToWorkspaceIntent` | `file: IntentFile`، `workspace: WorkspaceEntity` | `IntentFile` | حفظ مع تنظيم |

كل intent يُمكَّن ضمن **AppShortcutsProvider** ليظهر تلقائيًا في:
- Shortcuts app
- Spotlight (search)
- Action Button (iPhone 15 Pro+)
- Siri voice
- Lock Screen / Home Screen widgets

### 4.5 Siri / Shortcuts
- نُهمل **SiriKit Intents Extension القديم** (deprecated path).
- App Intents يكفي.
- نُضيف `phrases` لكل intent (مثل: *"Run OCR on this with The App"*).
- نختبر التشغيل من Shortcuts app + Siri Voice + Action Button.

### 4.6 Spotlight (Core Spotlight)
- نُفهرس:
  - كل workspace (`CSSearchableItem` بـcontentType `kUTTypeFolder`)
  - كل ملف داخل workspace (تحديث عند CRUD)
  - الـactions نفسها (يبحث المستخدم: "OCR" → يفتح Action Picker مباشرة)
- نتيجة الضغط على Spotlight result → Universal Link → فتح UI المناسب.

### 4.7 App Groups والـShared Logic
- **App Group identifier:** `group.com.you.theapp`
- مُفعَّل على: التطبيق الرئيسي، Share Extension، Widget Extension، Intents Extension (إن وُجد).
- مساحات مشتركة:
  - **App Group container:** staging files، session tokens، action queue، آخر state للـwidget.
  - **UserDefaults(suiteName:)**: إعدادات بسيطة، تفضيلات.
  - **NSFileCoordinator** عند الكتابة المتزامنة.
- منطق مشترك يُنشَر عبر **Swift Package "Core"** (SPM) مدمج في كل target:
  - `ActionRegistry`، `ActionManifest`، `FileStager`، `WorkspaceLocator`، `Logger`، `IntentEntities`.
  - **القاعدة:** الـCore لا يستورد UIKit/SwiftUI لتجنّب تعارضات في الـextensions.

### 4.8 قيود مهمّة (يجب وعيها)
- Extensions = عمليات منفصلة. لا تشارك singletons أو in-memory state.
- Share Extension يُعلَّق فورًا بعد إغلاق الـsheet — لا تشغّل عمل طويل.
- Widget timeline محدود؛ نُحدّثه على أحداث ذات معنى لا في حلقات.
- كل extension يحتاج توقيع منفصل + entitlements + provisioning + App Group.
- Memory budgets:
  - Share Extension: استهدف <80MB peak.
  - Widget: استهدف <30MB.
- Darwin notifications للتنبيه السريع بين العمليات (مثلًا: "workspace updated" → widget reload).

### القرار / Recommendation
- نُوحّد كل نقاط الدخول حول **Action Registry**.
- نُطبّق **"Stage and Defer"** في Share Extension.
- App Intents هو الـAPI الوحيد لـShortcuts/Siri/Spotlight tap actions.
- Swift Package "Core" مشترك بين كل targets، ولا يستورد UI frameworks ثقيلة.

---

## القسم 5 — iOS Constraints & App Store Risk

### 5.1 الإرشادات الحرجة
| الإرشاد | الفحوى | الأثر علينا |
|---|---|---|
| **2.5.2** | لا تُحمّل/تُنفّذ كودًا يُغيّر سلوك التطبيق ([guidelines](https://developer.apple.com/app-store/review/guidelines/#software-requirements)) | **لا نسمح بتنفيذ Go arbitrary code على الجهاز.** كل Action handler مُجمَّع مع التطبيق. كل manifest يُحمَّل من Bundle فقط في v1. |
| **2.5.6** | Apps that browse the web must use WKWebView | إن استخدمنا HTML mini-tools، نستخدم WKWebView حصرًا. |
| **4.7** | HTML5 / mini-program rules | إن سمحنا للمستخدم لاحقًا بـmini-tools داخل التطبيق، يجب أن تكون مُجمَّعة معه أو من مصدر مُوقَّع. |
| **5.1.1 (Privacy)** | بيانات المستخدم تُجمَع بشفافية | Privacy Manifest كامل، tracking domains موثَّقة. |
| Background Execution | محدود جدًا | نستخدم **BGAppRefreshTask** للـtelemetry فقط. لا long tasks. |

### 5.2 قيود تنفيذية
| الجانب | القيد | تصميمنا |
|---|---|---|
| Code execution | لا فتح subprocess | كل أمر = Swift function في command registry |
| Terminal | لا shell عام | command registry محدودة، sandbox صارم |
| Downloads | كل تحميل يجب أن يكون آمنًا ومُعرَّفًا | proxy whitelist (proxy.golang.org افتراضيًا)، لا git URLs مفتوحة |
| Script-like | لا Turing-complete user scripts | manifests JSON declarative + handlers مُجمَّعة |
| OCR/PDF | يُفضَّل native | Vision (OCR)، PDFKit (PDF)، UIGraphics (rendering) |
| Background | محدود | نُلغي مفهوم "long-running terminal" — كل action بـtimeout |
| Memory في extensions | <120MB Share Ext، <30MB Widget | "Stage and Defer" + native-only في الـextension |

### 5.3 ما يجب أن يكون **ممنوعًا** صراحةً في التطبيق
- لا تنزيل binaries قابلة للتنفيذ (حتى للمستخدم).
- لا تشغيل JavaScript خارج WKWebView لـmini-tools.
- لا فتح ports/sockets غير معروفة.
- لا إذن "كامل filesystem" — كل عملية محصورة بـworkspace.
- لا commands ديناميكية مُسجَّلة من خادم خارجي.
- لا "إخفاء" شاشات/ميزات للـreviewer (يُرفض دائمًا).

### 5.4 كيف نُقلّل خطر الرفض عمليًا
1. **مراجعة داخلية للـguidelines قبل كل submission** (checklist).
2. **Review notes شفّافة:** نشرح "Terminal" أنه command runner مُغلق غير قابل لتشغيل code خارجي + نُرفق فيديو 30 ثانية.
3. **TestFlight داخلي قبل أي submission** للتحقّق من الـcrash rate.
4. **Feature flags** على كل ميزة حساسة (Terminal commands، Cloud build) — نُعطّلها remote إذا اشتكى reviewer.
5. **Privacy Manifest** كامل من اليوم الأول.
6. **No tracking** في v1 (نؤخّر analytics SDK إلى ما بعد القبول الأول).

### القرار / Recommendation
- نُصمّم **capability whitelist** صارم: كل manifest يذكر `capabilities: ["read.shared", "write.workspace", "network.cloudbuild"]`. أي manifest يطلب capability خارج القائمة الموثّقة — يُرفَض تشغيله.
- نُحضّر **review notes** + demo video جاهزة قبل أول submission.
- نُؤجّل أي feature ذكية تحتاج "تنفيذ كود مُحمَّل" إلى ما بعد إثبات قبول النسخة الأولى.

---

## القسم 6 — Architecture Options

### 6.1 المقارنة

| الخيار | الأداء | سهولة التطوير | الصيانة | جمال UI | تكامل النظام | سرعة الإطلاق | التوسع | الحكم |
|---|---|---|---|---|---|---|---|---|
| **C-only** | 10/10 | 2/10 | 4/10 | 3/10 (UI صعب) | 6/10 | 2/10 | 5/10 | ❌ |
| **Swift-only** | 9/10 | 6/10 | 8/10 | 9/10 (SwiftUI) | 10/10 | 5/10 | 8/10 | ✅ بديل ممكن |
| **RN-only** | 6/10 | 9/10 | 7/10 | 8/10 | 4/10 (تكامل ضعيف) | 8/10 | 6/10 | ❌ (تكامل) |
| **Hybrid: RN + Swift + C limited** | 8/10 | 8/10 | 7/10 | 9/10 | 10/10 | 8/10 | 9/10 | ✅ **مختار** |

### 6.2 لماذا Hybrid وليس Swift-only؟
- **سرعة UI iteration:** RN + Hot Reload يُسرّع التطوير 2–3×.
- **مشاركة المنطق غير-UI** (state، types، API client) عبر TypeScript واحد.
- **أداء الـUI الأساسية على iPhone جيد** مع New Architecture (Fabric + TurboModules).
- **لا نخسر تكامل النظام** — كل تكامل عبر Swift modules مع RN bridge.

### 6.3 لماذا ليس C-only؟
- بناء UI أصيل بـC مستحيل عمليًا.
- مساحة سطح أمنية واسعة (memory bugs).
- لا قيمة مضافة لمعظم منطق التطبيق.

### 6.4 لماذا ليس RN-only؟
- Share Extension، Widgets، App Intents، PDFKit، Vision — كلها native APIs. JS bridges لها إما غير موجودة أو هشّة.
- الـExtensions يجب أن تعمل في وقت سريع (<1s) وذاكرة منخفضة — RN runtime ثقيل لذلك.

### 6.5 المخاطر في Hybrid وكيف نُديرها
| الخطر | الإدارة |
|---|---|
| Bridge يُصبح bottleneck | TurboModules + JSI، نقل الكتلة الثقيلة (OCR، PDF) إلى Swift فقط |
| تكرار state بين JS و Swift | مصدر حقيقة واحد لكل entity (Swift) + RN يستهلكه عبر hooks |
| Build time طويل | Hermes + caching، CI matrix محدود |
| Maintainability مع فريقَين | ADRs + ownership واضح |

### القرار / Recommendation
**Hybrid: React Native (UI) + Swift (Native Core + Extensions) + C limited (tree-sitter + grammars).** الـUI كلها RN. الـExtensions كلها Swift خالص. النواة (Action Registry، Workspace، File، Terminal core) Swift. الـbridge عبر TurboModules.

---

## القسم 7 — Recommended Architecture

### 7.1 الطبقات

```
┌──────────────────────────────────────────────────────────┐
│  Layer 1: UI (React Native + TypeScript)                  │
│  Screens, Navigation, Theming, RTL, State (Zustand/Redux) │
└────────────────┬──────────────────────────────────────────┘
                 │ TurboModules / JSI
┌────────────────▼──────────────────────────────────────────┐
│  Layer 2: Native Bridge (Swift)                            │
│  RN-exposed modules: ActionsModule, EditorModule,          │
│  TerminalModule, FilesModule, WorkspacesModule, IntentsModule│
└────────────────┬──────────────────────────────────────────┘
                 │
┌────────────────▼──────────────────────────────────────────┐
│  Layer 3: Native Services (Swift)                          │
│  ActionRegistry, WorkflowEngine, FileStager,                │
│  WorkspaceManager, OCRService (Vision), PDFService (PDFKit),│
│  GoToolingService (gomobile bridge), CloudClient            │
└────────────────┬──────────────────────────────────────────┘
                 │
┌────────────────▼──────────────────────────────────────────┐
│  Layer 4: Terminal Core (Swift, with C tokenizer if needed)│
│  Lexer, Parser, CommandRegistry, Sandbox, SessionManager,   │
│  StreamPipeline, AuditLog                                   │
└────────────────┬──────────────────────────────────────────┘
                 │
┌────────────────▼──────────────────────────────────────────┐
│  Layer 5: Editor Core                                       │
│  tree-sitter (C runtime) + tree-sitter-go grammar           │
│  Swift wrapper exposing parse tree, queries, highlights     │
└────────────────┬──────────────────────────────────────────┘
                 │
┌────────────────▼──────────────────────────────────────────┐
│  Layer 6: Shared Models (Swift Package "Core")              │
│  Used by Main App + Share Ext + Widgets + Intents Ext       │
│  ActionManifest, IntentEntities, FilePointer, Logger        │
└──────────────────────────────────────────────────────────┘
                 │
                 ▼ (network)
┌──────────────────────────────────────────────────────────┐
│  Cloud Services (Go backend, separate repo)                │
│  CloudLSPService (gopls), CloudBuildService (go build/test),│
│  ModuleResolver (go mod download), AuthService              │
└──────────────────────────────────────────────────────────┘
```

### 7.2 ما يُبنى أين؟

| المكوِّن | اللغة | السبب |
|---|---|---|
| Screens، Forms، Settings UI | **RN/TS** | iteration speed |
| State store (UI-side) | **TS (Zustand)** | بسيط، خفيف |
| Action Registry | **Swift (Core SPM)** | يُشارَك مع extensions، cannot live in JS |
| Action handlers (OCR، PDF، Image) | **Swift** | Vision/PDFKit native |
| Workflow Engine interpreter | **Swift** | يجب أن يعمل في Share Extension بدون RN |
| Terminal core (lexer/parser/dispatcher) | **Swift** | أداء + sandbox |
| ANSI rendering | **SwiftTerm (Swift)** | جاهز |
| Editor parse tree | **C (tree-sitter)** + **Swift wrapper** | C library ناضجة |
| Editor view (text input، gutter) | **RN-native component أو SwiftUI داخل RN view** | اختياري — نختار RN-native للسرعة |
| gofmt على الجهاز | **Go (gomobile bind) → Swift wrapper** | Go رسمي |
| Cloud LSP client | **Swift (URLSessionWebSocket)** | bridge to RN |
| Cloud build | **Go (backend)** + **Swift client** | sandbox holder |
| Share Extension UI | **Swift / SwiftUI** | لا RN داخل extension |
| Widget UI | **SwiftUI** (إلزامي WidgetKit) | لا خيار |
| App Intents | **Swift** (إلزامي AppIntents framework) | لا خيار |

### 7.3 Module / Package Boundaries
- `Core/` (SPM): Models، ActionManifest، IntentEntities، Logger، Errors. **لا UIKit imports**.
- `ActionsKit/` (SPM): ActionRegistry، WorkflowEngine، built-in handlers.
- `EditorKit/` (SPM): tree-sitter wrapper، grammar bindings.
- `TerminalKit/` (SPM): command registry، lexer، sessions، SwiftTerm integration.
- `IntegrationsKit/` (SPM): Cloud client (LSP + Build)، GoTooling (gomobile bridge).
- `App/` (target): RN host + bridges.
- `ShareExtension/` (target): Swift only، يستورد Core + ActionsKit.
- `WidgetExtension/` (target): SwiftUI، يستورد Core.
- `IntentsExtension/` (إن لزم؛ في iOS 16+ يكفي in-app) — مبدئيًا لا نحتاجه.

### 7.4 خيارات قابلة للتأجيل (لكن المعمارية تدعمها)
- استبدال LSP cloud بـon-device subset.
- إضافة لغات أخرى (يُضيف grammar في EditorKit + handlers في ActionsKit).
- مشاركة Core مع تطبيق macOS مستقبلًا.

### القرار / Recommendation
- **Hybrid معماري نظيف**: RN فقط للـUI، Swift للنواة، Core SPM موزَّع على كل targets، C محدود في tree-sitter فقط.
- **Cloud هو امتداد الجهاز** — gopls و go build هناك. سياسة الخصوصية واضحة: لا نُرسل إلا ما هو مطلوب لـbuild، نحذف بعد runtime.

---

## القسم 8 — Terminal Design

### 8.1 المفهوم
**ليس shell.** هو **Command Runner** مغلق ومُسجَّل. كل أمر = Swift function تُطبّق `Command` protocol.

### 8.2 المكوّنات

#### 8.2.1 Lexer
- يأخذ سطر مدخل، يُولّد tokens.
- يدعم: quotes (`"..."`, `'...'`), escapes (`\n` فقط)، pipes (`|`)، redirects (`>`, `>>`)، args معتمدة على whitespace.
- لا backticks، لا command substitution `$()`، لا env interpolation `$VAR` (في v1).

#### 8.2.2 Parser
- يبني AST بسيط: `Pipeline = [CommandInvocation]`، كل invocation = `(name, args, redirects)`.
- يرفض constructs غير معروفة برسائل واضحة.

#### 8.2.3 Command Registry
```swift
protocol Command {
    static var name: String { get }
    static var capabilities: Set<Capability> { get }
    func execute(args: [String], stdin: AsyncThrowingStream<Data, Error>?, ctx: CommandContext) async throws -> AsyncThrowingStream<Data, Error>
}
```
- Registry مُهيَّأ عند التشغيل، مُغلق (لا تسجيل وقت التشغيل في v1).
- v1 commands: `ls`, `cd`, `pwd`, `cat`, `grep`, `mkdir`, `rm`, `cp`, `mv`, `gofmt`, `go` (subcommands: build/test/run عبر cloud)، `action`, `workflow`, `clear`, `history`.

#### 8.2.4 Permissions
- Capability set: `read.workspace`, `write.workspace`, `network.cloudbuild`, `network.cloudlsp`, `read.shared` (App Group)، `write.shared`.
- كل أمر يطلب capabilities صراحةً؛ تُمنح على مستوى workspace مع إمكانية revoke.
- UI يعرض warning إذا أمر يطلب capability خارج norm.

#### 8.2.5 Sandbox
- جذر افتراضي = workspace path.
- لا أمر يخرج عن الجذر إلا `cp`/`mv` المُتجِّهة إلى App Group staging (وحتى ذاك مُقيَّد).
- لا fork/exec إلى OS.
- لا net في الأوامر الافتراضية (إلا cloud-explicit).

#### 8.2.6 Session Model
- `Session = (id, workspaceID, env, cwd, history, audit)`.
- env محدود (TERM، PATH وهمي يشير إلى registry).
- cwd داخل workspace فقط.

#### 8.2.7 Filesystem Boundaries
- نستخدم Apple `FileManager` مع `URL.standardizedFileURL` + فحص prefix على workspace root.
- مفهوم "**virtual root**" مُستوحى من iSH (لكن بدون fakefs): الـterminal يرى المسارات نسبية للـworkspace، ويُحوّل داخليًا لـabsolute آمن.

#### 8.2.8 Streaming
- stdout/stderr = `AsyncThrowingStream<Data, Error>`.
- UI يستهلك streams ويُمرّرها لـSwiftTerm.
- pipes تُربط stream أمر بـstdin أمر آخر (قابل للتنفيذ في Swift بسهولة).

#### 8.2.9 ANSI Rendering
- SwiftTerm يأخذ stream raw bytes، يفسّر ANSI، ويرسم.
- نستخدم 256-color؛ TrueColor اختياري.

#### 8.2.10 History
- SQLite في App Group، per-session + per-workspace.
- `history -n 50` يعرض آخر 50.
- البحث: `Ctrl+R` (UI keybinding في RN keyboard wrapper).

#### 8.2.11 Audit Logging
- كل تنفيذ يكتب: `(timestamp, sessionID, workspaceID, command, args_redacted, capabilities_used, exitCode, durationMs)`.
- ملف SQLite منفصل، rotation عند 50MB.
- UI: شاشة "Activity" تُعرض الأحداث.
- المنطق: لو تطبيق رُفض يومًا لـ"unknown behavior"، نُظهر الـaudit log كدليل.

#### 8.2.12 Timeout / Cancel
- كل أمر له `defaultTimeout: TimeInterval` (10s افتراضيًا، 5min لـbuild).
- `CancellationToken` عبر Swift Concurrency: `Task` يُلغى → `try Task.checkCancellation()` في الأمر → cleanup → exit code 130.
- UI يعرض زر "Cancel" دائمًا.

### 8.3 ما نأخذه من iSH conceptually
- مفهوم virtual root + capability boundary.
- audit-first design.
- submodule discipline لو ضممنا dependencies native (مثل tree-sitter).

### 8.4 ما لا نأخذه من iSH
- x86 emulator (assembly-heavy، تعقيد، خطر App Store).
- Alpine rootfs.
- ELF execution path.
- generic shell semantics (fork/exec، signal).

### 8.5 لماذا custom runtime > terminal عام؟
1. **App Store safety**: كل أمر مُسجَّل ومُدقَّق؛ لا "unknown" surface.
2. **UX على iPhone**: شاشة صغيرة → autocomplete على args + dropdowns مفيدة بدل typing مستمر.
3. **Performance**: لا overhead emulation؛ Swift نَيْتيف.
4. **اختبار**: 12 commands نختبرها 100%، vs محاولة اختبار bash.
5. **تحكّم في الأخطاء**: رسائل خطأ متّسقة بدل "command not found" غير المفيدة.

### القرار / Recommendation
- نبني **Command Runner** مُغلق، 12 commands في v1، Swift خالص، SwiftTerm كـUI.
- audit log + capability whitelist من اليوم الأول.
- نُؤجّل أي توسعة "user-defined commands" حتى ما بعد إثبات قبول v1 على App Store.

---

## القسم 9 — Go IDE Strategy

### 9.1 الميزات وما يعمل أين

| الميزة | على الجهاز | في Cloud | المكتبة |
|---|---|---|---|
| Syntax highlight | ✅ | — | tree-sitter + tree-sitter-go |
| Outline (functions/types) | ✅ | — | tree-sitter queries |
| Format (gofmt) | ✅ | — | gomobile bind لـgofmt |
| Imports management (goimports) | ✅ (best-effort) أو cloud | ✅ | gomobile bind أو cloud |
| Diagnostics (vet/types) | جزئيًا (offline staticcheck subset) | ✅ كامل | gopls cloud |
| Autocomplete (semantic) | ❌ | ✅ | gopls cloud |
| Go to definition | ❌ | ✅ | gopls cloud |
| Find references | ❌ | ✅ | gopls cloud |
| Hover docs | ❌ | ✅ | gopls cloud |
| Refactoring (rename) | ❌ | ✅ | gopls cloud |
| Build / Test / Run | ❌ | ✅ | go toolchain in container |
| Modules: resolve/download | ❌ | ✅ | go mod في container |

### 9.2 Architecture للتكامل
```
RN Editor View
    ↕ (highlight events, diagnostics, completions)
Swift Bridge (EditorModule)
    ↓                     ↓
EditorKit               IntegrationsKit
(tree-sitter)           (LSP client over WebSocket)
    ↓                     ↓
local parse tree        Cloud LSP (gopls in container)
    ↓
Highlights/Outline       Cloud Build (go build/test)
                         Cloud ModuleResolver (go mod)
```

### 9.3 Cloud LSP Service
- Backend Go service يستضيف `gopls` per session.
- Container per-workspace (suspended عند idle، destroyed بعد 24h).
- Workspace files تُرفع كـsnapshot (delta sync بعد ذلك).
- LSP messages عبر WebSocket (طبقة JSON-RPC قياسية).
- Auth: token قصير العمر مُولَّد من تطبيق (Sign in with Apple).
- Cost control: cap على عدد containers، rate limit، session quota مجاني (مثلًا 30min/day) ثم Pro tier.

### 9.4 Cloud Build Service
- يأخذ: tarball من workspace + go.mod/go.sum.
- يُنفّذ: `go build` / `go test` / `go run` في sandbox container (firecracker-style isolation).
- يُرجع: stdout/stderr stream + exit code + artifacts (binaries لا يتم تنزيلها للـiPhone مباشرة لـguideline 2.5.2 — تُحفَظ النتائج النصية فقط).
- Logs streamed إلى Terminal في التطبيق.

### 9.5 ما يعمل offline
- محرر، تظليل، outline، format.
- كتابة كود + حفظ.
- قراءة go.mod/go.sum.
- تشغيل actions غير-cloud (Image→PDF، OCR على ملف موجود).

### 9.6 خيارات بديلة للـcloud LSP
| خيار | تقييم |
|---|---|
| Compile gopls to iOS via gomobile | معقّد، gopls يستخدم spawn، threading قيود؛ غير عملي |
| WASM gopls | حجم كبير، أداء سيء، يخالف 2.5.2 محتمل |
| Static analyzers محلية (subset of staticcheck) عبر gomobile | ممكن كـfallback offline + انتقائي |

### القرار / Recommendation
- **Hybrid**: tree-sitter محليًا، gopls cloud، gofmt محلي عبر gomobile.
- **Cloud build/run** كخدمة backend مُدارة، sandbox container، quotas واضحة.
- نعزل كل تكامل خلف interface (`GoToolingProvider`) لاستبدال offline ↔ cloud لاحقًا.

---

## القسم 10 — Smart File Actions / Workflow Engine

### 10.1 المفاهيم الأساسية
- **Action**: عملية ذرّية (input → output)، declarative manifest + handler.
- **Workflow**: تسلسل أعمال، v1 خطّي فقط، لكل خطوة input/output متطابقَين.
- **Manifest**: JSON يصف الـaction بدون كود.
- **Handler**: Swift function مُسجَّلة باسم symbolic، تُجمَّع مع التطبيق.
- **Capability**: تذكرة للوصول (read.shared، write.workspace، network.cloudbuild، …).

### 10.2 لماذا manifest+handler وليس script؟
| الخيار | ✅ | ❌ |
|---|---|---|
| User scripts (JS/Lua) | مرونة | App Store risk، أمان، اختبار صعب |
| Manifest JSON + handler مُجمَّع | App Store آمن، قابل للاختبار، قابل للتوقيع، deterministic | مرونة محدودة |
| Visual workflow builder كامل | UX قوي | تطوير ضخم |

في v1 نختار manifest + handler. مرونة المستخدم = اختيار من قائمة + تركيب workflow خطّي. v2 يفتح "signed action packs".

### 10.3 شكل الـManifest

```json
{
  "id": "com.theapp.actions.image_to_pdf",
  "version": "1.0.0",
  "displayName": { "en": "Images to PDF", "ar": "صور إلى PDF" },
  "icon": "doc.fill",
  "category": "pdf",
  "inputs": [
    { "name": "images", "type": "image", "multiple": true, "required": true }
  ],
  "outputs": [
    { "name": "pdf", "type": "file/pdf" }
  ],
  "parameters": [
    { "name": "pageSize", "type": "enum", "values": ["A4", "Letter", "Auto"], "default": "A4" }
  ],
  "capabilities": ["read.shared", "write.workspace"],
  "handler": "native.imageToPDF",
  "expectedDurationMs": 2000,
  "minIOS": "16.0",
  "signature": "<base64 signature>"
}
```

### 10.4 ActionRegistry (Swift)

```swift
final class ActionRegistry {
    static let shared = ActionRegistry()
    private var manifests: [String: ActionManifest] = [:]
    private var handlers: [String: any ActionHandler] = [:]

    func loadFromBundle() throws { /* read JSON files in /Actions */ }
    func register(handler: any ActionHandler, for handlerID: String) { /* ... */ }
    func run(actionID: String, inputs: ActionInputs, params: ActionParams, ctx: ActionContext)
        async throws -> ActionOutputs { /* validate caps, dispatch handler, audit */ }
}
```

- يُحمَّل من Bundle في app launch + من كل extension launch.
- لا تسجيل ديناميكي في v1.
- v2: signed packs من خادم خاص (مع publisher key check).

### 10.5 أمثلة Actions (v1 = 8)

| ID | Inputs | Outputs | Handler | يعمل offline؟ | ملاحظات |
|---|---|---|---|---|---|
| `image_to_pdf` | `image[]` | `pdf` | `native.imageToPDF` (PDFKit + UIGraphics) | ✅ | بسيط ومضمون |
| `pdf_to_images` | `pdf` | `image[]` | `native.pdfToImages` (PDFKit) | ✅ | |
| `ocr_text` | `image | pdf` | `text` | `native.ocr` (Vision) | ✅ | يدعم العربية والإنجليزية |
| `searchable_pdf` | `pdf | image[]` | `pdf` | `native.searchablePDF` (Vision + PDFKit) | ✅ | يضيف نص خفي |
| `pdf_to_text` | `pdf` | `text` | `native.pdfText` (PDFKit) | ✅ | |
| `pdf_to_word` | `pdf` | `docx` | `native.pdfToWord` (text-only) أو `cloud.pdfToWord` | ✅ نص فقط، ☁️ تنسيق متقدم | text-only في v1 |
| `save_to_workspace` | `file` | `file` (in workspace) | `native.saveToWorkspace` | ✅ | |
| `compress_pdf` | `pdf` | `pdf` | `native.compressPDF` (PDFKit + JPEG re-encode) | ✅ | |

### 10.6 Workflow Engine
- Workflow = JSON: `{ steps: [{actionID, params, bindings}] }`.
- Engine يُمرّر outputs خطوة سابقة كـinputs خطوة لاحقة (نفس الـtype).
- v1 خطّي. v2 يدعم branching.
- Persistence: workflows مخزّنة في workspace folder `.workflows/`.

### 10.7 UX للـAction Picker
- بعد share → bottom sheet:
  - أعلى: المعاينة (thumbnail الملف).
  - وسط: قائمة actions مفلترة بالـinput type.
  - أسفل: زر "Run" + checkbox "Save as Workflow".
- بعد التشغيل: progress + cancel + "Save where?".

### 10.8 توسعات مستقبلية بدون فتح الباب على runtime خطير
- **Signed Action Packs (v2)**: شركة تنشر pack يحوي manifests + native binary (بـgomobile bind لـGo handlers مثلًا) — توقيع Apple Developer + توقيع publisher. يُحمَّل من خادم explicit + يُتحقَّق منه على الجهاز.
- **DSL محدود (v3)**: expressions بسيطة (`{{input.name}}.uppercased()`) لكنها non-Turing-complete.
- **HTML mini-tools (v3)**: WKWebView يعرض tool مُجمَّع مع التطبيق (لا remote)؛ يتواصل مع Action Registry عبر JS bridge.

### القرار / Recommendation
- **Manifests JSON + Swift handlers** هو النمط الوحيد في v1.
- **8 actions** مع full test coverage على corpus متنوع (عربي/إنجليزي).
- **Capability whitelist + audit** على كل تنفيذ.
- نُسجِّل خارطة طريق لـAction Packs بعد إثبات قبول v1.

---

## القسم 11 — Package & Dependency Model

### 11.1 لماذا Go Modules؟
- المعيار الرسمي. كل مطوّر Go يفهمه.
- semver + checksums (go.sum) جاهزة.
- proxy.golang.org + sum.golang.org بنية تحتية ناضجة.

### 11.2 لماذا لا نُشغّل `go mod download` على الجهاز؟
- يحتاج Go toolchain على iOS (مشكلة 2.5.2).
- يُنفّذ subprocess + filesystem ops كاملة.
- حجم Go toolchain ~500MB.

### 11.3 التدفّق المعتمد

```
[1] User: "Add module github.com/foo/bar v1.2.3"
       ↓
[2] App → CloudModuleResolver: POST /modules/resolve
       { module, version, workspaceID }
       ↓
[3] Service: في sandbox container، go mod download
       يقرأ proxy.golang.org، يتحقق من sum.golang.org
       يُرجع: { module, version, sum, deps[], size, advisories[] }
       ↓
[4] App: يحدّث go.mod + go.sum محليًا، يحفظ metadata
       ↓
[5] User: "Build"
       ↓
[6] App → CloudBuild: tarball workspace + go.mod/go.sum
       Service: go build/test في container
       يُرجع: stdout/stderr/exit + (لا binary للـiPhone)
```

### 11.4 Cache Strategy
- Client cache: metadata only (module info، deps، sums) في SQLite App Group.
- Server cache: built artifacts cache by go.mod hash → يُسرّع cold start.
- TTL: 30 يوم على client، 7 أيام على server.

### 11.5 Allowed Sources
- v1: `proxy.golang.org` فقط.
- v2: قائمة proxies مُوقّعة (goproxy.io، Artifactory، Athens).
- v3 (لـtypes متقدّمة): private proxy per-workspace + auth.
- لا git URLs مباشرة في v1.

### 11.6 Versioning & Integrity
- semver enforced (مع pre-release pinned).
- go.sum يُرسَل من server وقت resolve؛ client يحفظه.
- على build، server يُعيد التحقّق من sums (defense in depth).
- vulnerability advisories: server يقرأ من GHSA + Go vuln DB ويعرضها.

### 11.7 UI/UX للـDependencies
| العنصر | الوصف |
|---|---|
| Modules screen | قائمة بـ direct deps، كل صف: name, version, size, last update, advisories |
| Add module | نموذج: path، version (latest افتراضيًا)، زر Resolve |
| Update available | badge أصفر بجانب الـmodule، tap → preview changelog |
| Remove module | swipe → confirm → cloud يُعيد حساب graph |
| Vulnerability | badge أحمر، tap → تفاصيل + link الـadvisory |

### 11.8 لماذا أفضل من package managers عامة (npm-like) داخل التطبيق؟
- لا نحتاج registry جديد — proxy.golang.org كافٍ.
- لا نُنفّذ install scripts (مخاطرة هائلة في npm).
- التحقّق التشفيري (sum.golang.org) جزء من البروتوكول.
- معالجة dep graph تتم على server، الـiPhone يستهلك metadata فقط.

### القرار / Recommendation
- **Cloud Module Resolver + Cloud Build = البنية المعتمدة.**
- proxy.golang.org كـsource وحيد في v1.
- Vulnerability scanning من اليوم الأول.
- UX يعرض كل التغييرات بشفافية قبل التنفيذ (no silent updates).

---

## القسم 12 — UI/UX Plan

### 12.1 مبادئ التصميم
- **Apple HIG-first** + جماليات RN قابلة للتخصيص.
- **شاشة واحدة = هدف واحد**.
- **Primary action واضح في كل شاشة** (زر كبير/CTA).
- **Dark mode أولًا**، light mode مدعوم.
- **RTL كامل** (سوق عربي خط أساسي).
- **iPad-aware**: split view في المحرر، sidebar على iPad.
- **Accessibility**: VoiceOver، Dynamic Type، high contrast.

### 12.2 الشاشات

| # | الشاشة | المحتوى | Primary Action |
|---|---|---|---|
| 1 | **Home / Dashboard** | تبويبات: Workspaces / Actions / Activity | اختيار workspace أو action سريع |
| 2 | **Workspace Browser** | tree للملفات، شريط بحث، breadcrumb | "New File" |
| 3 | **Editor** | محرر ملف + tab bar + sidebar (outline) + bottom sheet (Terminal/Output) | "Run" / "Save" |
| 4 | **Terminal Panel** | SwiftTerm view + input bar + autocomplete chips | تنفيذ command |
| 5 | **Share-Import Flow** | bottom sheet داخل أي تطبيق: thumbnail + actions list + Run | "Run" |
| 6 | **Action Picker (in-app)** | قائمة actions مفلترة بـinput type | "Run" |
| 7 | **Conversion Progress** | full-screen sheet: progress + cancel + ETA | "Cancel" / "Save where?" بعد النهاية |
| 8 | **Modules Screen** | direct deps + advisories + "Add Module" | "Add Module" |
| 9 | **Settings** | workspaces, integrations, telemetry toggle, theme, language | --- |
| 10 | **Activity / Audit Log** | جدول الأحداث | filter / export |
| 11 | **Widget — Quick Actions (small)** | 1-3 أزرار سريعة | tap → AppIntent |
| 12 | **Widget — Recent Workspace (medium)** | اسم workspace + 3 ملفات + 3 actions | tap → AppIntent |

### 12.3 Navigation
- Bottom tab bar في التطبيق الرئيسي: **Workspaces / Editor / Actions / Activity / Settings** (5 tabs).
- داخل كل tab: stack navigation.
- Universal Links تُفتح shortcut paths بدون فقد الـstate.

### 12.4 Theming
- Tokens للألوان: primary، secondary، success، warning، error، surface×4.
- خط: SF Pro افتراضيًا، اختيار للـmonospace في المحرر (JetBrains Mono / SF Mono).
- icons: SF Symbols دائمًا (sf-symbols-react-native للـRN).

### 12.5 Onboarding
- 3 شاشات قصيرة (skip متاح):
  1. "Edit Go anywhere"
  2. "Smart File Actions for everything"
  3. "Works with Share, Siri, and Widgets"
- ثم: انشاء workspace افتراضي + tour سريع 30 ثانية.

### 12.6 Empty States
- كل شاشة لها empty state يقترح next action واضح.
- Workspace فارغ → "Create your first Go file" + "Import from Files".
- Activity فارغ → "Try running an action" + 3 أمثلة.

### 12.7 Performance budgets (UX-side)
- Cold start ≤1.2s على iPhone 13.
- فتح ملف 10KB ≤200ms.
- بدء OCR على صورة 5MB ≤1s، إكمال ≤3s.
- استجابة Terminal لـenter ≤50ms.

### القرار / Recommendation
- **5 tabs، 12 شاشة في v1**، لا أكثر.
- نبدأ من design system مُختصر (10 tokens + 8 components RN reusable).
- نُنفّذ RTL منذ اليوم الأول، لا "بعد الإطلاق".
- نُجري **3 جلسات user testing** قبل MVP submission.

---

## القسم 13 — Development Plan

### 13.1 Overview Timeline (~6 أشهر)

| Phase | Duration | Deliverable |
|---|---|---|
| 0 — Research / Spike | 2 أسابيع | 5 prototypes صغيرة تثبت كل dependency |
| 1 — Architecture Spike | 3 أسابيع | end-to-end "Image→PDF" via Share + AppIntent |
| 2 — Prototype | 6 أسابيع | TestFlight داخلي، 4 actions + editor + terminal |
| 3 — MVP | 8–10 أسابيع | TestFlight Beta 100 user، كل المزايا |
| 4 — Integration Polish | 4 أسابيع | App Store-ready، RTL، accessibility |
| 5 — Release Prep | 3 أسابيع | submit + iterate على review |
| 6 — Post-launch | مستمر | تحسينات، action packs، v2 features |

### 13.2 Phase 0 — Research / Spike (أسبوعان)

**الهدف:** نُثبت أن كل dependency أساسي يعمل قبل بناء البنية.

| Spike | السؤال | معيار النجاح |
|---|---|---|
| 1 | هل tree-sitter-go يعمل في iOS app ويُعطي شجرة لـGo file؟ | 200 LOC، 5MB binary، parse 1MB Go file <100ms |
| 2 | هل SwiftTerm + RN bridge يعمل؟ | TerminalView داخل RN screen، يستقبل text، يُعرّض ANSI |
| 3 | هل gomobile bind يولّد framework يستدعي gofmt من Swift؟ | Swift code يستدعي `Gofmt(source) -> formatted` |
| 4 | هل App Intent يعمل end-to-end من Siri؟ | "Hey Siri, run OCR on this" يفتح التطبيق ويُنفّذ |
| 5 | هل Share Extension يفتح التطبيق برسم بياني واضح؟ | share PDF من Files app → app يفتح Action Picker |

**Blockers محتملة:** gomobile bind size كبير جدًا (mitigation: نُجرّب dynamic framework + symbol stripping). tree-sitter binary size (mitigation: static link grammar فقط).

### 13.3 Phase 1 — Architecture Spike (3 أسابيع)

**الهدف:** بنية SPM + التدفّق "Share → Action → Save" في loop واحد.

**Features:**
- Swift Package "Core" + "ActionsKit"
- ActionRegistry (skeleton)
- 1 action: `image_to_pdf` كامل
- Share Extension (Stage and Defer)
- Main app: شاشة بسيطة + action picker
- AppIntent: `RunImageToPDFIntent`

**Deliverable:** TestFlight داخلي. share image من Photos → action picker → PDF يُحفَظ في workspace.

**Success criteria:**
- الذاكرة في Share Extension <100MB peak.
- الـloop يعمل 10/10 محاولات.
- AppIntent يعمل من Shortcuts app.

**Dependencies:** spike 1+2+5 من Phase 0 ناجحة.

### 13.4 Phase 2 — Prototype (6 أسابيع)

**Features:**
- RN UI شامل: Home, Workspace browser, Editor, Settings, Activity.
- Editor مع tree-sitter highlighting + outline.
- Terminal مع 6 commands (ls/cd/cat/pwd/grep/clear).
- 4 actions (Image→PDF, OCR, Save, Compress PDF).
- Workspace CRUD.
- Spotlight indexing.
- 1 widget (Recent Workspace).

**Deliverable:** TestFlight داخلي مع 5 testers.

**Success criteria:**
- editor يفتح 10MB Go file <1s.
- crash-free rate >99% خلال أسبوع testing.
- كل action ينتهي <30s على ملف اختبار 5MB.

**Blockers محتملة:** RN-Swift bridge performance (mitigation: TurboModules).

### 13.5 Phase 3 — MVP (8–10 أسابيع)

**Features:**
- كل الـ8 actions.
- Cloud LSP integration (autocomplete + diagnostics).
- Cloud Build Service (go build/test).
- Cloud Module Resolver.
- 5 App Intents.
- 2 Widgets (Quick Actions + Recent Workspace).
- Share Extension production-ready.
- Audit log + activity screen.
- Authentication (Sign in with Apple).
- Privacy Manifest + Data Collection disclosure.

**Deliverable:** TestFlight Beta عام (100 testers via public link).

**Success criteria:**
- Crash-free sessions ≥99%.
- Cloud LSP P95 latency <800ms.
- Cloud Build P95 <30s لـsmall projects.
- Memory في Share Extension <80MB.
- 80% من testers يُكملون onboarding.

### 13.6 Phase 4 — Integration Polish (4 أسابيع)

**Features:**
- Localization: Arabic + English (RTL تام).
- Accessibility audit: VoiceOver، Dynamic Type، high contrast.
- Empty states, error states, network error retry UX.
- Deep link coverage (كل شاشة مفتوحة via Universal Link).
- Onboarding النهائي.
- Settings كامل (telemetry toggle، delete account).

**Deliverable:** Build مرشّح لـApp Store.

**Success criteria:**
- VoiceOver pass على كل شاشة.
- 100% deep links مغطّاة بـuniversal link tests.
- First-time user-to-first-action <60s.

### 13.7 Phase 5 — Release Prep (3 أسابيع)

**Features:**
- App Review notes + demo video.
- Privacy Policy + Terms.
- App Store screenshots (5 لكل device).
- Marketing landing page.
- Backend production deployment.

**Deliverable:** Submission to App Review.

**Success criteria:** قبول خلال ≤2 جولات review.

### 13.8 Phase 6 — Post-launch (مستمر)

**Sprint 1 (أسبوع 1-4):** هوّامش الأخطاء، crash hot-fixes، UX feedback السريع.

**Sprint 2 (شهر 2-3):** action pack #1 (Invoices)، widget interactivity، performance optimizations.

**Sprint 3 (شهر 4-6):** Workflow Engine v2 (DAG)، Action Packs marketplace beta، Cloud cost optimization، iPad-specific UI.

### القرار / Recommendation
- **6 أشهر MVP** بفريق صغير: 1 Senior iOS (Swift)، 1 Mid RN، 1 Backend Go، part-time Designer.
- **Phase Gates** صارمة: لا تقدّم لـPhase التالية بدون كل success criteria.
- **TestFlight داخلي + خارجي** قبل أي submission.

---

## القسم 14 — Future-Friendly Design

### 14.1 Modular Boundaries
- 5 SPM packages: `Core`, `ActionsKit`, `EditorKit`, `TerminalKit`, `IntegrationsKit`.
- كل package: own tests، own README، own changelog، own owners.
- لا cross-imports غير معلَنة. يُمنع `Core` من استيراد `ActionsKit`.

### 14.2 Shared Core
- `Core` يحوي: types، protocols، logger، errors، manifest schemas.
- لا UIKit/SwiftUI داخله — يضمن استخدامه في extensions.

### 14.3 Extension-Safe Architecture
- كل extension يستورد فقط: `Core` + الـkit الذي يحتاجه (مثلًا Share Extension يستورد ActionsKit فقط).
- لا dependency ضخمة (مثل تحميل ML model) في extension launch.

### 14.4 Feature Flags
- `Flags` service (in `Core`): يحمل flags من remote config (مثل GrowthBook self-hosted).
- استخدام:
  - تجربة ميزة مع 10% من المستخدمين.
  - kill switch لميزة حساسة (Terminal command).
  - tier gating (Pro features).
- Cache محلي + refresh عند launch.

### 14.5 Plug-in Style Action Registration
- في v1: actions تُسجَّل من `/Actions/*.json` في bundle.
- في v2: signed action packs تُحمَّل من خادم publisher موثوق.
- البنية لا تتغيّر — مجرد source إضافي للـmanifests.

### 14.6 Versioned Workflows
- كل manifest يحمل `schemaVersion`.
- WorkflowEngine يحمل migrators: `migrate(v1 → v2)`.
- workflows قديمة تستمر بعد updates.

### 14.7 Migration Strategy
- لكل breaking change في data model: migrator في app launch.
- Versioning في DB: `PRAGMA user_version` في SQLite.
- Rollback plan: الـapp يقرأ احدث schema، إذا فشل migration → backup قديم + warning.

### 14.8 API Stability Across Layers
- bridge (Native ↔ RN) يستخدم contract types (TypeScript types مولّدة من Swift via codegen).
- Cloud APIs: versioned (`/v1/build`, `/v2/build`)، deprecation policy 6 شهور.

### القرار / Recommendation
- **5 packages + Core يخدم الكل + flags + versioning من اليوم 1.**
- نُسجّل **ADR (Architecture Decision Record)** لكل قرار غير ابن البديهة، في `docs/adr/`.

---

## القسم 15 — Testing Strategy

> هذه خطة منفصلة عن الـDevelopment Plan. تُنفَّذ بالتوازي.

### 15.1 الفلسفة
- Test pyramid: 70% unit، 20% integration، 10% UI/E2E.
- Tests = جزء من الـmerge gate. PR لا يُدمَج بدون green CI.
- Regression test لكل bug fix.

### 15.2 Unit Tests
| البند | التفصيل |
|---|---|
| الهدف | التحقّق من logic ذرّي |
| الأدوات | XCTest (Swift)، Jest (RN/TS) |
| ما يُختبَر | كل function في ActionRegistry، WorkflowEngine، manifest parser، command lexer/parser، Cloud client (mocked) |
| متى | pre-commit (subset) + كل PR (كامل) |
| النجاح | line coverage ≥85% على Core, ActionsKit, TerminalKit |

### 15.3 Integration Tests
| البند | التفصيل |
|---|---|
| الهدف | تفاعل عدة modules |
| الأدوات | XCTest مع fixtures حقيقية |
| ما يُختبَر | Share Extension → Main App → Action → Save؛ Workflow بـ3 خطوات؛ Module resolve → Build (mocked cloud) |
| متى | nightly + قبل release |
| النجاح | ≥95% من scenarios pass |

### 15.4 UI / E2E Tests
| البند | التفصيل |
|---|---|
| الهدف | golden paths من منظور المستخدم |
| الأدوات | XCUITest (iOS native UI)، Detox (RN)، Maestro (fallback) |
| ما يُختبَر | onboarding، create workspace، edit & save، run action، share flow، widget tap → action |
| متى | nightly + قبل release |
| النجاح | 100% من golden paths pass |

### 15.5 Automation Tests (Smoke)
| البند | التفصيل |
|---|---|
| الهدف | smoke check سريع على كل PR |
| الأدوات | fastlane scan + Maestro flows |
| ما يُختبَر | app يفتح، main screens load، 1 action ينتهي بنجاح |
| متى | كل PR |
| النجاح | <5 دقائق، green required |

### 15.6 Manual / Exploratory
| البند | التفصيل |
|---|---|
| الهدف | اكتشاف ما تفشل scripts في رؤيته |
| الأدوات | TestFlight + bug bash sessions |
| ما يُختبَر | weird files (corrupt PDF، huge image)، low storage، airplane mode، interrupted share |
| متى | قبل كل release (4 ساعات bug bash) |
| النجاح | 0 Sev1/Sev2 مفتوحة |

### 15.7 Regression Tests
| البند | التفصيل |
|---|---|
| الهدف | منع تكرار bugs |
| الأدوات | tagged XCTest cases |
| ما يُختبَر | كل bug ثابت → unit/integration test يحرسه |
| متى | كل PR |
| النجاح | فشل = blocker |

### 15.8 Performance Tests
| البند | التفصيل |
|---|---|
| الهدف | الالتزام بـUX budgets |
| الأدوات | XCTest performance metrics + Instruments + custom profiling harness |
| ما يُختبَر | cold start، editor open، terminal scroll، OCR latency، Share Extension memory |
| متى | nightly |
| النجاح | regressions ≥10% تُطلق alert |

### 15.9 Memory Tests
| البند | التفصيل |
|---|---|
| الهدف | لا leaks، تحت extension budgets |
| الأدوات | Instruments Leaks + Allocations + custom Memory probes |
| ما يُختبَر | Share Extension peak؛ editor جلسات طويلة (1 ساعة)؛ OCR على PDF كبير (50 صفحة) |
| متى | weekly + قبل release |
| النجاح | Share Ext <80MB peak، main app <250MB steady |

### 15.10 Extension Tests
| البند | التفصيل |
|---|---|
| الهدف | كل extension correctness |
| الأدوات | XCUITest مع extension hosts |
| ما يُختبَر | Share/Widget/Intents كل سيناريو |
| متى | كل PR يُلامس extension |
| النجاح | 100% pass |

### 15.11 Share Flow Tests
| البند | التفصيل |
|---|---|
| الهدف | كل input type يُوجَّه |
| الأدوات | XCUITest يُحاكي share intents |
| ما يُختبَر | PDF, image, image[], URL, plain text, Files folder |
| متى | قبل release |
| النجاح | Action Picker يظهر صحيح لكل type |

### 15.12 App Intents / Shortcuts Tests
| البند | التفصيل |
|---|---|
| الهدف | كل intent قابل للاكتشاف والتشغيل |
| الأدوات | XCUITest + manual run via Shortcuts |
| ما يُختبَر | كل intent: من Shortcuts app، Spotlight، Action Button، Siri |
| متى | قبل release |
| النجاح | 100% intents تشتغل من 4 entry points |

### 15.13 Widget Tests
| البند | التفصيل |
|---|---|
| الهدف | timeline + render |
| الأدوات | XCTest + snapshot tests |
| ما يُختبَر | كل widget kind، كل size، dark/light، Dynamic Type |
| متى | قبل release |
| النجاح | snapshot diff <1% |

### 15.14 File Import/Export Tests
| البند | التفصيل |
|---|---|
| الهدف | round-trip integrity |
| الأدوات | XCTest + checksums |
| ما يُختبَر | PDF, DOCX, XLSX, PNG, JPG, plain text، multilingual content |
| متى | nightly |
| النجاح | round-trip checksums متطابقة (نص قابل للاستخراج بنفس الـUTF-8) |

### 15.15 Terminal Command Tests
| البند | التفصيل |
|---|---|
| الهدف | كل أمر مُسجَّل صحيح |
| الأدوات | XCTest + golden output files |
| ما يُختبَر | كل أمر: stdout/stderr/exit code/audit entry |
| متى | كل PR يُلامس terminal |
| النجاح | exact match مع goldens |

### 15.16 PDF / OCR Conversion Tests
| البند | التفصيل |
|---|---|
| الهدف | الدقة على corpus حقيقي |
| الأدوات | XCTest + corpus + Levenshtein/IoU metrics |
| ما يُختبَر | 50+ test PDFs و images (عربي، إنجليزي، خطوط مختلفة، scans منخفضة الجودة) |
| متى | nightly |
| النجاح | text recall ≥95% (Latin)، ≥90% (Arabic) |

### 15.17 Error Handling Tests
| البند | التفصيل |
|---|---|
| الهدف | فشل أنيق |
| الأدوات | XCTest + fault injection |
| ما يُختبَر | cancelled actions، low memory، no network، corrupt file، expired token |
| متى | قبل release |
| النجاح | لا crash، رسالة للمستخدم واضحة، state معاد |

### 15.18 Offline Tests
| البند | التفصيل |
|---|---|
| الهدف | subset مُحدَّد يعمل offline |
| الأدوات | Network Link Conditioner |
| ما يُختبَر | editor، OCR، Image→PDF، Save to Workspace |
| متى | قبل release |
| النجاح | offline subset يعمل 100% |

### 15.19 Low-Storage Tests
| البند | التفصيل |
|---|---|
| الهدف | تَسَامُح |
| الأدوات | simulator مع disk fill |
| ما يُختبَر | save flow، conversion temp files |
| متى | قبل release |
| النجاح | warning واضح، لا data loss |

### 15.20 خلاصة
| نوع | تكرار | مالك |
|---|---|---|
| Unit | كل push | كل dev يكتب tests لكوده |
| Integration | nightly | iOS lead |
| UI/E2E | nightly + pre-release | QA lead |
| Smoke | كل PR | CI pipeline |
| Performance | nightly | iOS lead |
| Memory | weekly | iOS lead |
| Manual bug bash | pre-release | الفريق كامل |
| Conversion accuracy | nightly | ML/QA lead |

### القرار / Recommendation
- **خطة test مزدوجة المسار**: tests مؤتمتة (CI-driven) + manual bug bash قبل كل release.
- **corpus دقيق للـOCR/PDF**: 50 ملف اختبار محدّد يدويًا، يحوي عربي/إنجليزي/scans.
- **Coverage gates**: ≥85% على Core packages، lint clean، 0 Sev1/Sev2 → required.

---

## القسم 16 — Quality Plan

### 16.1 Test Environments

| Env | Use | Backend | يُختَبر بواسطة |
|---|---|---|---|
| **Local Sim** | dev | Mock + local mock services | dev |
| **TestFlight Internal** | sanity check | staging cloud | core team (5–10) |
| **TestFlight External** | beta | staging cloud → prod-mirror | 100 beta users |
| **Production** | live | prod | end users |

### 16.2 Device Matrix

| Device | iOS | فئة |
|---|---|---|
| iPhone 15 Pro | latest | High-end (Action Button) |
| iPhone 13 | latest, latest-1 | Mid baseline |
| iPhone SE 3rd gen | latest, latest-1 | Low-end / older battery |
| iPad Air (5th gen) | latest | Tablet baseline |
| iPad Pro 12.9 | latest | Split view + Pencil |

### 16.3 iOS Versions
- **Minimum supported**: iOS 16.0 (لـApp Intents framework).
- **Tested**: iOS 16، 17، 18 (current).
- **Strategy**: نُغطّي الإصدارَين الأخيرَين من الجمهور النشط.

### 16.4 Crash Monitoring
- **Apple MetricKit**: للـcrash + hangs + power.
- **Sentry**: symbolicated crashes + breadcrumbs + user feedback.
- **Threshold**: crash-free sessions ≥99.5% → release gate.
- **Daily review** للـcrash dashboard.

### 16.5 Logging Strategy
- 4 levels: error, warn, info, debug.
- **Privacy first**: no PII، file paths مُختصَرة، queries مُختزلة.
- **Storage**: in-memory ring buffer (آخر 1000 entries) + spool to disk عند flush.
- **Export**: في settings، زر "Send Diagnostics" — أرشيف ZIP يبعثه المستخدم.
- **Telemetry to backend**: opt-in فقط، aggregated metrics (لا individual events).

### 16.6 Release Gates
PR لا يُدمج إلا إذا:
- ✅ Lint clean (SwiftLint + ESLint).
- ✅ TypeCheck clean (tsc --noEmit).
- ✅ Unit + integration tests pass.
- ✅ UI smoke tests pass.
- ✅ Memory budget met (Share Ext <80MB).
- ✅ No Sev1/Sev2 newly introduced.
- ✅ Privacy Manifest current.
- ✅ Changelog updated.

### 16.7 Bug Triage Flow

| Severity | تعريف | SLA |
|---|---|---|
| **S1 — Critical** | crash, data loss, app broken لـmajority | 24h fix or hotfix release |
| **S2 — Major** | feature broken لـmany users، workaround موجود | 1 week |
| **S3 — Normal** | issue نوعية، workaround سهل | next sprint |
| **S4 — Minor** | cosmetic، rare | backlog |

كل bug: severity, area, repro steps, target version, owner.

### 16.8 Staging / Pre-production
- backend staging environment يُماثل production schema 1:1.
- Pre-release builds تشير لـstaging لمدة أسبوع.
- staging يحوي feature flags = production + 1 (الميزة القادمة مُفعّلة).
- staging dataset: synthetic (لا production data ever).

### القرار / Recommendation
- **Sentry + MetricKit** للـcrash.
- **Device matrix من 5 أجهزة + 3 إصدارات iOS**.
- **Release gates صارمة**.
- **Staging environment يدور لمدة أسبوع** قبل أي submission.

---

## القسم 17 — Automation & CI/CD

### 17.1 الأدوات المختارة
- **CI**: GitHub Actions (مرونة، تكلفة معقولة) أو Xcode Cloud (تكامل أعمق مع Apple). نقترح **GitHub Actions** للمرونة، مع **Xcode Cloud** كـbackup للـmacOS-specific tasks.
- **Distribution**: fastlane (deliver, pilot, match).
- **Code signing**: fastlane match مع private repo.
- **Linters**: SwiftLint، SwiftFormat، ESLint، Prettier، go vet (cloud).
- **Static analysis**: Periphery (Swift dead code)، ts-prune.
- **Testing**: XCTest، Jest، Detox، Maestro.

### 17.2 Pipeline

```
[Pre-commit (Husky)]
  └─ lint, format, typecheck (changed files only)

[PR Open]
  ├─ Build (iPhone Sim + iPad Sim)
  ├─ Unit tests (Swift + Jest)
  ├─ Integration tests (subset)
  ├─ Smoke UI test (Maestro flow: launch + 1 action)
  └─ Bundle size check (RN bundle <5MB increase warn)

[Merge to main]
  └─ Same as PR + push to internal TestFlight nightly

[Nightly]
  ├─ Full UI test suite
  ├─ Performance tests (regression detection)
  ├─ Memory profiling
  ├─ OCR/PDF conversion accuracy (50 file corpus)
  └─ Distribute build to internal testers

[Release Branch]
  ├─ Full regression + manual approval gate
  ├─ Beta build → external TestFlight
  ├─ 1-week burn-in
  └─ App Store submission via fastlane deliver
```

### 17.3 Linting & Formatting
- pre-commit hook عبر Husky.
- SwiftLint config على repo + auto-fix فيها يلزم.
- Prettier على RN + Swift via SwiftFormat.

### 17.4 Static Analysis
- Periphery (weekly): ينظف dead code.
- SwiftLint: 100+ rules مُفعَّلة.
- ts-prune: imports unused في RN.
- Go vet + staticcheck (cloud services).

### 17.5 Build Verification
- 3 build targets: Debug Sim، Release Sim، Archive Device.
- Validate: archive plist، entitlements، App Group، Intents bundle.
- Bundle size monitoring (App Thinning report).

### 17.6 Test Automation
- كل ما ذُكر في القسم 15 + مؤتمت في pipeline.
- Flake detection: tests فاشلة 3× في 7 أيام → quarantine + bug filed.

### 17.7 Nightly Builds
- يُبنى على main كل ليلة بعد passing regression.
- يُوزَّع على TestFlight Internal فورًا.
- يُرفق changelog مولَّد من commits.

### 17.8 Beta Distribution
- TestFlight External كل أسبوعين على الأقل.
- Public beta link (مُحدَّد سعة).
- شاشة "What's new" تُولَّد من changelog.

### 17.9 Release Candidate Validation
- RC = nightly + 1 أسبوع burn-in.
- RC checklist:
  - [ ] All tests pass for 3 consecutive nights
  - [ ] Crash-free sessions ≥99.5% on TestFlight
  - [ ] Manual smoke on 5 devices
  - [ ] Privacy Manifest reviewed
  - [ ] Review notes prepared
  - [ ] Demo video recorded
  - [ ] Backend staging green for 1 week

### 17.10 Sensitive Feature Automation
- **Capability check job**: كل manifest جديد → unit test يتحقّق أن capabilities المعلَنة فقط مُستخدَمة.
- **App Group access scan**: detect overuse من extensions.
- **Memory budget enforcement**: nightly Instruments runs مع thresholds.
- **App Review readiness check**: ملف YAML يُسرد كل feature + رسالة شرحها للـreview، يُولَّد منه review notes تلقائيًا.

### القرار / Recommendation
- **GitHub Actions + fastlane + Maestro** كـstack أساسي.
- **Pipeline متعدد المراحل**: pre-commit → PR → main → nightly → release.
- **Capability check + memory budget** كـpolicy CI.
- **Demo video** يُحدَّث آليًا قبل كل submission (Maestro flow + screen recording).

---

## القسم 18 — Risk Matrix

| الخطر | احتمالية | التأثير | Mitigation | Fallback |
|---|---|---|---|---|
| **App Store rejection** (terminal، code execution) | متوسط | عالٍ | capability whitelist + review notes واضحة + demo video + manifest-only architecture | hotfix يُعطّل ميزة عبر feature flag، إعادة submit في 48h |
| **Complexity explosion** | عالٍ | عالٍ | SPM modular + ADRs + phase gates + scope discipline | drop scope (تأجيل Workflow Engine v2 / cloud build إلى ما بعد MVP إن لزم) |
| **OSS dependency risks** (license، abandonment) | متوسط | متوسط | license audit pre-integration، pin versions، vendor critical libs (tree-sitter-go grammar) | استبدال بمكتبة بديلة، لذلك نحتفظ بـinterface stable |
| **Performance bottleneck** (RN bridge، editor، OCR) | متوسط | متوسط | perf tests CI، Instruments، TurboModules، lazy loading | feature flag يُعطّل feature ثقيلة |
| **Memory pressure في Share Extension** | عالٍ | عالٍ | "Stage and Defer"، Swift-only في extension، profiling pre-release | native-only minimal extension، نحذف RN كلية من الـextension |
| **Maintainability** | متوسط | عالٍ | SPM boundaries، ADRs، code ownership، 50% rule (لا ملف >500 سطر) | refactor sprint مُخصَّص |
| **UX confusion** | متوسط | متوسط | onboarding، 3 جلسات user testing، empty states واضحة | UX sprint، إعادة تصميم شاشات إشكالية |
| **Inaccurate OCR/conversion** | عالٍ | متوسط | corpus test، cloud fallback، confidence indicator في UI | "best-effort" labeling + edit-after option |
| **Terminal misuse** (محاولة استخدامه shell) | منخفض | عالٍ | capability gating، audit log، رسائل خطأ صريحة | remote feature flag يُعطّل أمرًا، إصدار patch |
| **Cloud cost overrun** | متوسط | متوسط | per-user quota، rate limits، abuse detection، Pro tier | container suspension agressive، Pro paywall أقدم |
| **gomobile breaking change** | منخفض | متوسط | Pin Go version، GoToolingService interface محايد | reimplementation in Swift، أو نقل feature إلى cloud |
| **Apple deprecates API** (مثلًا Share Extension) | منخفض | متوسط | استمرار monitor، minimum iOS policy، code defensive | conditional compile، migrate إلى new API |
| **gopls server cost** | متوسط | متوسط | container suspension، quota مجاني محدّد، Pro tier | على-جهاز lite mode (tree-sitter only) |
| **Store policies تغيُّر** | متوسط | عالٍ | mailing list متابعة، quarterly review للـguidelines | feature flagging، plan لتعديل scope |
| **Build cluster outage** | منخفض | متوسط | multi-region، failover، graceful degradation message | offline workflow yang documented |
| **Localization quality (Arabic)** | متوسط | متوسط | native Arabic reviewer، test على RTL | iterative fixes في hotfix |

### القرار / Recommendation
- **3 أعلى مخاطر للمراقبة الأسبوعية**: App Store rejection، complexity explosion، Share Extension memory.
- **Risk Review** كل sprint (15 دقيقة): مراجعة المصفوفة، تحديث الاحتماليات.
- **Fallback documented** لكل خطر — مكتوب، مُتدرَّب عليه، مُمكّن سريعًا.

---

## القسم 19 — Final Recommendation

### 19.1 ماذا نبني أولًا؟ (MVP الواقعي)
1. **Action Registry + Workflow Engine (linear) + Share Extension routing**
2. **Workspace + Editor (tree-sitter syntax + outline)**
3. **Custom Terminal (8 commands فقط)**
4. **8 Smart File Actions** (Image→PDF، PDF→Images، OCR، Searchable PDF، PDF→Text، PDF→Word text-only، Save، Compress)
5. **5 App Intents**
6. **2 Widgets** (Quick Actions + Recent Workspace)
7. **Cloud LSP Service** (autocomplete + diagnostics)
8. **Cloud Build Service** (go build/test) + **Cloud Module Resolver**
9. **Spotlight indexing + Universal Links**
10. **Localization: Arabic + English** (RTL كامل)

### 19.2 ماذا نُؤجّل؟
- DOCX/XLSX دقّة عالية (اكتفاء بـtext-only)
- Action Packs قابلة للتثبيت من المستخدم
- Workflow DAG / branching
- HTML mini-tools
- لغات أخرى (Python، Lua)
- على-جهاز ML invoice classification
- Android port
- WatchKit، CarPlay، Live Activities
- Multi-module Go monorepos
- Profiler / Debugger
- SSH / Remote shells

### 19.3 ماذا نأخذ من iSH؟
- **مفهومي:** virtual root + capability boundary + audit-first design + submodule discipline.
- **عملي:** كيفية شرح "terminal-like" feature لـreview team في الـreview notes (كيف نُبرّر السماح بأمر مثل ls).
- **درس:** الانضباط في فصل layers (UI، command core، filesystem layer).

### 19.4 ماذا لا نأخذ من iSH؟
- x86 emulator (assembly-heavy، خطر، تعقيد).
- Alpine rootfs (لا حاجة).
- ELF execution path.
- generic shell semantics (fork/exec، signal handling).
- Linux-style mount/devices/proc.

### 19.5 Terminal كامل أم Custom Runtime؟
**Custom Runtime — قطعًا.**
- App Store risk أقل بكثير.
- صيانة أسهل.
- اختبار 100%.
- UX على iPhone أفضل.
- لا قيمة مضافة من shell عام لـuse case تطبيقنا.

### 19.6 توزيع العمل
| الطبقة | اللغة | الحجم التقريبي |
|---|---|---|
| UI (screens, navigation, theming) | RN/TS | 35% |
| State (UI-side) | TS | 5% |
| Native bridge + services | Swift | 35% |
| Extensions (Share, Widget, Intents) | Swift | 10% |
| tree-sitter integration | Swift wrapper + C runtime | 5% |
| gomobile bridge (gofmt) | Swift + Go | 3% |
| Backend (Cloud LSP + Build + Resolver) | Go | 7% (separate repo) |

### 19.7 أفضل MVP واقعي
- **6 أشهر** بفريق:
  - 1 Senior iOS engineer (Swift)
  - 1 Mid React Native engineer (TS)
  - 1 Backend engineer (Go)
  - Part-time Designer
  - Part-time QA (Phase 2 fwd)
- **متوقع:** 5,000 weekly active users في أول شهر post-launch، 100 actions/day median user، crash-free ≥99%.

### 19.8 المخاطر الثلاثة الكبرى التي تستحق المتابعة الأسبوعية
1. **App Store rejection** (Terminal feature)
2. **Share Extension memory budget**
3. **Cloud cost / scaling** بعد launch

### القرار / Recommendation النهائي
> **نبني تطبيقًا واحدًا متماسكًا بلا تنازلات في الجودة، ضيّق النطاق بلا مساومة، عميق التكامل مع iOS، آمن من ناحية App Store، ومُهيَّأ معماريًا للنمو إلى Action Packs marketplace في v2. النواة Swift، الواجهة RN، العمود الفقري Action Registry، والنظام البيئي iOS-first بلا compromises.**

---

## القسم 20 — Output Style & Assumptions

### 20.1 الأسلوب
- اللغة: عربي للسياق + إنجليزي للمصطلحات التقنية.
- الجمل قصيرة، التركيز على القرارات والأرقام والمعايير.
- جداول حيث توجد مقارنات.
- كل قسم ينتهي بـ **القرار / Recommendation**.
- لا كلام إنشائي.

### 20.2 الافتراضات
1. **Project name** لم يُحسم — مقترحات: *Codex* (موجود في README الحالي)، *GoForge*، *Wakil*، *Sahel*. القرار يُتَّخذ قبل phase 4.
2. **Backend infrastructure** سيُبنى (cloud LSP + cloud build + module resolver). Cost-conscious: نبدأ بمزود واحد (مثل Fly.io / Railway) ونوسّع لاحقًا.
3. **Markets at launch**: عربي + إنجليزي. RTL من اليوم الأول.
4. **Pricing model**: free tier (limited cloud quota) + Pro tier (subscription، iOS in-app purchase).
5. **Apple Developer account** للفريق + provisioning profiles + capabilities (App Group، App Intents، Push if needed).
6. **min iOS = 16.0** لـApp Intents.
7. **License** محسوم — Apache License 2.0 لكامل الـrepo. القرار في `docs/adr/0006-license-apache-2.md`. (سابقًا: open-source plan غير محسوم — تم تقريره.)
8. **Privacy stance**: لا tracking في v1، analytics opt-in فقط.

### 20.3 المصادر / Citations
- iSH — [github.com/ish-app/ish](https://github.com/ish-app/ish) ([README](https://github.com/ish-app/ish/blob/master/README.md))
- SwiftTerm — [github.com/migueldeicaza/SwiftTerm](https://github.com/migueldeicaza/SwiftTerm)
- gomobile — [github.com/golang/mobile](https://github.com/golang/mobile)
- gopls — [go.dev/gopls](https://go.dev/gopls/)
- tree-sitter — [github.com/tree-sitter/tree-sitter](https://github.com/tree-sitter/tree-sitter)
- tree-sitter-go — [github.com/tree-sitter/tree-sitter-go](https://github.com/tree-sitter/tree-sitter-go)
- a-Shell — [github.com/holzschu/a-shell](https://github.com/holzschu/a-shell)
- Apple App Intents — [developer.apple.com/documentation/appintents](https://developer.apple.com/documentation/appintents)
- Apple WidgetKit — [developer.apple.com/documentation/widgetkit](https://developer.apple.com/documentation/widgetkit)
- Apple App Extensions — [developer.apple.com/app-extensions/](https://developer.apple.com/app-extensions/)
- App Review Guidelines — [developer.apple.com/app-store/review/guidelines/](https://developer.apple.com/app-store/review/guidelines/)
- Apple Vision Framework — [developer.apple.com/documentation/vision](https://developer.apple.com/documentation/vision)
- Apple PDFKit — [developer.apple.com/documentation/pdfkit](https://developer.apple.com/documentation/pdfkit)
- Apple Core Spotlight — [developer.apple.com/documentation/corespotlight](https://developer.apple.com/documentation/corespotlight)

### 20.4 ما هو غير موثَّق في هذه الوثيقة (تُعالَج لاحقًا في ADRs)
- اختيار state library في RN (Zustand vs Redux Toolkit) — قرار في Phase 1.
- اختيار cloud provider الأخير — قرار في Phase 2.
- Pricing tiers تفصيلًا — قرار في Phase 3.
- Open source policy — قرار قبل launch.

### القرار / Recommendation
- نُبقي هذه الوثيقة **living document** — تُحدَّث بعد كل phase gate.
- ADRs في `docs/adr/` لكل قرار غير بديهي.
- review الوثيقة شهريًا في الفريق.

---

**نهاية الوثيقة.**
