# Nexus Studio · MVP 0.7.0

**Code is connected. Your editor should be too.**

A spatial code editor with an infinite canvas, floating editors, and live connections between code, files, and functions.

[Open the web IDE](https://nexus-studio-henna.vercel.app/ide/) · [Download Nexus Studio](https://nexus-studio-henna.vercel.app/#downloads) · [MIT license](LICENSE)

Open a local project, arrange multiple views of the same files and follow dependencies between them. Drag a wire from an exported function to a compatible target to review an AST-generated diff. Applying a diff changes the editor buffer. Saving to the original folder requires a separate action.

![Nexus Studio showing the authentication workspace](landing/assets/studio.png)

## Desktop downloads

[GitHub Releases](https://github.com/The3ePe1r/nexus-studio/releases) contains the independently packaged desktop installers when the release workflow has completed:

- Windows x64: NSIS setup (.exe)
- macOS Intel and Apple Silicon: disk images (.dmg)
- Linux x64: AppImage and Debian package (.deb)

These packages include Electron and do not require Node.js or npm. Windows installers are unsigned; macOS builds are ad-hoc signed, not notarized. Check the SHA256SUMS.txt supplied with the release. The build workflow runs tests and launches the packaged editor before publishing.

## Quick start

Use Node.js 24 and npm. Clone the project and start the desktop app.

```sh
git clone https://github.com/The3ePe1r/nexus-studio.git
cd nexus-studio
npm ci
npm start
```

- **Desktop** starts at Projects. Use **New project** to create a fresh directory inside a parent you choose, **New file** to start with a file, or **Open project** to select an existing folder. No demo is installed. Press Ctrl+N inside a project for a new file, including nested paths such as `src/lib/math.ts`.
- **Web** runs with `npm run dev`. Open [the landing page](http://localhost:3000/) or [the IDE](http://localhost:3000/ide/). You can import local copies of files, folders or a ZIP, or start a new project.
- **Tests** run with `npm run typecheck` and `npm test`. Run `npm run test:desktop` for the Electron interaction tests on a graphical desktop.
- **Live Wiring** handles specific JavaScript and TypeScript imports, function calls and JSX patterns. It never executes project code. Press Ctrl+Shift+L to choose endpoints, then review the proposed diff.

Builds, dependencies, test recordings and user projects stay out of the repository. The desktop packages are built separately. See the Persian guide below for packaging, keyboard controls, safety limits and the wiring exercise.

## Mobile and browser projects

- Use **Files** to browse the project. Swipe across the editor while the keyboard is closed to change tabs, or swipe right from its left edge to reveal the active file. Open **Canvas** to pan with one finger and zoom with two. Tap an input and output port, or use **Wire** to review a proposed connection.
- Tap code to show undo, redo, cursor movement, indentation and paired symbols. Open the **…** menu to find and replace in a file, jump to a JS/TS definition, see references, inspect problems or undo wiring. Mobile is a responsive web app that can be installed from supported browsers.
- Start from **Projects**. New browser projects use **This browser** by default. Choose a temporary session or a local directory when supported. Use **New file** or Ctrl+N in the editor, or create a file inside a folder from Files. On small screens, tap a connected file on the canvas to open the editor. Zoom out further to see folders.
- Quick imports are temporary. Choose **Keep on device** in the editor or select **Keep a copy in this browser** before importing from **Open project**. Wait for **On device** before leaving. IndexedDB stores the text locally. Refresh resumes the saved copy in the same tab. In a new tab use **Projects**. Switch away from a project before deleting its saved copy. If another tab saves changes, use **Draft failed → Save as copy** to preserve the current tab as a separate project or export a ZIP before reloading.
- **Projects** lists saved browser projects as folders. Use the menu on a folder to rename, duplicate, export or remove the stored copy. Search appears from four projects onward. Duplicates are independent and inherit available local view preferences. A project rename changes its display name and ZIP filename. These actions leave the original files on disk untouched.
- While creating a file, tap a suffix to replace the last extension. Frequently used project extensions appear first. Type any supported name directly to skip the shortcuts. In the web editor, use the **…** menu on mobile or the command search on desktop to **Download current file**. This downloads the current buffer even if there are unsaved edits.
- **Manage files** can rename, move or delete files in imported and browser copies. Deleting needs confirmation. Structural edits reset wiring undo history. Review imports manually after moving files.
- Temporary copies are memory-only. Stored copies can be lost when site data is cleared or evicted. Browser storage is accessible to users of that browser profile. Use **Export ZIP** for an independent backup of the supported text files. Check your download before closing. In-place folder editing requires a compatible browser and local permission. Offline access requires a previous online visit.
- The ZIP reader accepts standard, unencrypted, single-volume archives with UTF-8 paths, using store or deflate compression. The archive limit is 16 MiB. Imported text is limited to 1,500 files, 512 KiB per file and 12 MiB in total. Unsupported files and dependency folders are skipped. A ZIP export contains the imported text and edits only. Keep the original archive for everything else.
- Run `npm run build:site` and `npm run test:site` with Chromium available. The suite uses emulated touch and viewport sizes, including landscape and tablet layouts. Hardware keyboards, soft keyboards and browser-specific behavior still need testing on actual devices.

## Accounts and profiles

Select the profile icon on Projects or in the editor. On a phone open **… → Accounts and profiles**. Choose **New profile** to copy the current theme, code size and motion preference. Switch back to **Default** at any time. These profiles share the device's project library and provide no access control. Removing a profile removes its preferences only.

The default build works offline with local profiles. Online sign-in is hidden until an operator configures Supabase. To run an account-enabled build on your own infrastructure:

1. Apply the migration in [supabase/migrations](supabase/migrations) to a dedicated Supabase project. Check [the isolation test](tests/account-rls.sql) against a disposable local Supabase database with `psql -v ON_ERROR_STOP=1 -f tests/account-rls.sql`. It runs inside a transaction and rolls back.
2. In [core/service.ts](core/service.ts), set the exact project origin and its public `sb_publishable_…` key. Keep private keys and provider secrets out of the repository, app and build. Set the authentication Site URL to your web IDE. Enable email sign-in and configure SMTP for public confirmation emails.
3. For optional [GitHub login](https://supabase.com/docs/guides/auth/social-login/auth-github), configure the OAuth application with the Supabase callback `https://<project-ref>.supabase.co/auth/v1/callback`. Set the client ID and secret in the Supabase provider dashboard only. Add the exact IDE callback `https://nexus-studio-henna.vercel.app/ide/github.html` to the Supabase redirect allow list. If you host a fork, update `accountCallback` to your own HTTPS origin, including the callback path, before enabling the provider.
4. Rebuild the website and desktop app. Sign in from **Accounts and profiles**. GitHub appears only if the server reports it enabled. On desktop, return the single-use code from the browser to the original sign-in dialog. Session data persists in this app's local storage. Sign out on shared devices.

**Settings Sync** requires explicit opt-in on each device. It stores a single set of display settings per account. Changes sync after an edit, on focus, on reconnection or via **Sync now**. When both copies differ, choose **Use this device** or **Use cloud**. Switching local profiles or signing out turns sync off. **Remove cloud settings** deletes the synced copy after confirmation. Code, projects, layout, local profile names and file paths stay on the device.

## Languages

Open UTF-8 text with any extension or no extension. Click the bottom bar language or press Ctrl+Shift+M to search 144 CodeMirror modes. This count includes dialects and templates. Highlighting loads on demand. The browser needs a connection the first time it fetches an additional mode. Unrecognized files open as plain text with word completion.

Vue, Svelte, JSX, TSX and Angular templates have dedicated modes. Astro uses HTML highlighting, MDX uses Markdown, and Blade uses PHP. The Outline panel navigates selected declarations such as Python classes, Rust functions, Java methods and Go types. It skips files over 150,000 characters and shows at most 200 entries. Other languages may have no outline. Selecting a mode does not enable compilation, debugging, type analysis or Live Wiring for that language.

## راهنمای فارسی

یک محیط برنامه‌نویسی محلی برای کار با کد و ارتباط میان فایل‌ها روی بوم. رابط برنامه انگلیسی است.

## حساب و پروفایل

در صفحهٔ پروژه‌ها روی آیکون کاربر بزنید. روی موبایل از داخل ویرایشگر، **… ← Accounts and profiles** را باز کنید. هر پروفایل تم، اندازهٔ متن و میزان حرکت خودش را دارد. پروژه‌های محلی بین پروفایل‌ها مشترک‌اند و حذف پروفایل به فایل‌ها دست نمی‌زند.

در نسخهٔ پیش‌فرض فقط پروفایل محلی فعال است. برای ورود آنلاین باید Supabase طبق راهنمای بالا پیکربندی شود. در نسخهٔ متصل، پس از ورود هم همگام‌سازی به انتخاب شما فعال می‌شود و فقط سه تنظیم نمایش را منتقل می‌کند. در صورت تعارض می‌توان نسخهٔ محلی یا ابری را انتخاب کرد. با خروج از حساب یا تعویض پروفایل، همگام‌سازی این دستگاه متوقف می‌شود.

## اجرا

در بستهٔ آمادهٔ Linux x64، آرشیو را استخراج کنید و در محیط گرافیکی با کاربر عادی اجرا کنید.

```sh
tar -xzf Nexus-Studio-linux-x64.tar.gz
./Nexus-Studio-linux-x64/nexus-studio
```

این نسخهٔ قابل حمل امضا نشده است. به توزیع لینوکس سازگار با Electron، کتابخانه‌های گرافیکی و پشتیبانی از sandbox کرومیوم نیاز دارد. به Node یا نصب وابستگی‌های npm روی دستگاه مقصد نیاز ندارد. برای هرکدام از Windows، macOS و Linux دو بستهٔ قابل حمل x64 و ARM64 ساخته می‌شود. ویندوز و مک را پس از استخراج ZIP با Nexus Studio.exe و Nexus Studio.app اجرا کنید. مدل‌های Apple Silicon از ARM64 استفاده می‌کنند. در مک در بیشتر فرمان‌ها می‌توانید به جای Ctrl از Command استفاده کنید. بسته‌های Windows بدون امضای ناشر هستند. امضای موقت محلی macOS فاقد Developer ID و notarization است. سیستم‌عامل ممکن است جلوی اجرا را بگیرد. در این حالت از نسخهٔ مرورگر یا اجرای سورس استفاده کنید. آزمایش اجرای باینری دسکتاپ در این محیط فقط روی Linux x64 صورت گرفته است.

برای اجرا از سورس، در ریشهٔ همین پروژه با Node.js نسخهٔ ۲۴ و npm اجرا کنید. حداقل نسخهٔ Node در package.json مشخص است. نصب اولیه و دریافت اولین باینری Electron به اینترنت نیاز دارد. برنامهٔ ساخته‌شده آفلاین کار می‌کند.

```sh
npm ci
npm start
```

از صفحهٔ Projects با **New project** در پوشهٔ والد دلخواه پروژه بسازید، با **New file** از یک فایل شروع کنید یا با **Open project** پوشهٔ موجود را باز کنید. پروژهٔ نمونه همراه برنامه نصب نمی‌شود. نسخه‌های قبلی که روی دیسک خودتان ذخیره کرده‌اید باقی می‌مانند. در پروژه با Ctrl+N فایل و زیرپوشه بسازید. چیدمان پروژه با انتخاب دوبارهٔ پوشه بازیابی می‌شود.

## وب، موبایل و صفحهٔ محصول

لندینگ دوزبانه در ریشه و نسخهٔ وب در مسیر `/ide/` است. برای اجرای محلی پس از نصب وابستگی‌ها از فرمان‌های زیر استفاده کنید.

```sh
npm run build:site
npm run serve:site
```

در مرورگر `http://localhost:3000` را باز کنید. نصب برنامهٔ وب و کار آفلاین نیاز به HTTPS یا localhost و پشتیبانی مرورگر دارد. در Android از گزینهٔ نصب مرورگر و در Safari روی iOS از Share و Add to Home Screen در مسیر /ide/ استفاده کنید. اپ بومی موبایل ارائه نشده است. پس از اولین بارگذاری کامل، فایل‌های ثابت IDE در حافظهٔ نهان مرورگر قرار می‌گیرند. صفحهٔ معرفی و بسته‌های اجرایی برای استفادهٔ آفلاین ذخیره نمی‌شوند.

در نمای گوشی از نوار پایین بین فایل‌ها، ادیتور، بوم، Trace و Wire جابه‌جا شوید. وقتی کیبورد بسته است با کشیدن افقی روی ادیتور تب را عوض کنید. با یک انگشت بوم را حرکت دهید و با دو انگشت زوم کنید. برای پیشنهاد اتصال، دو پورت را به‌ترتیب لمس کنید و Diff را بررسی کنید. منوی سه‌نقطه جست‌وجو و جایگزینی، رفتن به تعریف و ارجاع‌های JS و TS و بازگرداندن اتصال را در دسترس می‌گذارد.

برای پروژهٔ جدید در وب، انتخاب پیش‌فرض **This browser** است. می‌توانید نشست موقت یا در مرورگرهای سازگار پوشهٔ واقعی با مجوز ویرایش را انتخاب کنید. از Files یا New file با مسیری مانند `src/lib/math.ts` فایل و زیرپوشه بسازید. Manage files برای مدیریت فایل‌های کپی‌شده است. بعد از تغییر ساختار، تاریخچهٔ Undo سیم‌کشی پاک می‌شود و باید مسیرهای Import را دستی بررسی کنید. روی گوشی در نمای Canvas با لمس هر فایل به ویرایشگر بروید و با دو انگشت زوم کنید.

هنگام ساخت فایل در دسکتاپ یا وب، دکمه‌های پسوند فایل‌های پرکاربرد پروژه را زیر مسیر می‌بینید. می‌توانید هر نام مجاز دیگری را هم تایپ کنید. در وب از منوی سه‌نقطهٔ موبایل یا جست‌وجوی فرمان‌ها در رایانه با **Download current file** محتوای فعلی ویرایشگر را دانلود کنید.

در صفحهٔ Projects منوی هر پوشهٔ ذخیره‌شده در مرورگر امکان تغییر نام، ساخت کپی مستقل، خروجی ZIP و حذف با تأیید را دارد. از چهار پروژه به بعد کادر جست‌وجو ظاهر می‌شود. این عملیات به فایل‌های اصلی روی دیسک دست نمی‌زند.

ورود سریع فایل و ZIP موقت است. برای ذخیره در IndexedDB از **Keep on device** در ویرایشگر یا گزینهٔ **Keep a copy in this browser** هنگام ورود از Open project استفاده کنید. بعد از نمایش On device با رفرش همان تب پروژه بازیابی می‌شود. در تب جدید پروژه‌ها را در Projects پیدا کنید. اگر تب دیگری زودتر پروژه را ذخیره کرده باشد، روی **Draft failed** بزنید و با **Save as copy** ویرایش‌های این تب را در پروژه‌ای جدا ذخیره کنید یا قبل از بارگذاری دوباره خروجی ZIP بگیرید. کپی موقت با خروج از صفحه از دست می‌رود. برای حفاظت در برابر پاک شدن داده‌های مرورگر، پشتیبان ZIP بگیرید.

ورودی ZIP استاندارد و بدون رمز تا ۱۶ مِبی‌بایت با مسیرهای UTF-8 و فشرده‌سازی Store یا Deflate پذیرفته می‌شود. مجموع متن‌های واردشده تا ۱۲ مِبی‌بایت، هر فایل تا ۵۱۲ کیبی‌بایت و حداکثر ۱۵۰۰ فایل است. خروجی Export ZIP فقط متن‌های مجاز و تغییرات آن‌ها را دارد. برای حفظ تصاویر، وابستگی‌ها و سایر موارد حذف‌شده، نسخهٔ اصلی را نگه دارید.

برای ساخت توزیع کامل روی Linux با Node 24، tar و zip، از `npm run bundle:all` و سپس `npm run build:site` استفاده کنید. برای بسته‌های macOS ابزار [rcodesign](https://github.com/indygreg/apple-platform-rs) نسخهٔ ۰٫۲۹ روی PATH یا مسیر اجرایی آن در متغیر RCODESIGN لازم است. برای یک هدف پس از build از `node scripts/distribute.mjs windows-x64` یا یکی از اهداف متناظر با macos، linux و arm64 استفاده کنید. بسته‌ها و فایل SHA256SUMS.txt در release/product/downloads قرار می‌گیرند. در صورت استفاده از آرشیوهای محلی Electron، پوشهٔ آن‌ها را با ELECTRON_ZIP_DIR مشخص کنید. تطبیق SHA-256 پیش از استخراج انجام می‌شود. خروجی لندینگ بدون بسته‌های محلی هم از نسخهٔ وب پشتیبانی می‌کند. برای بررسی نسخهٔ کامل از `npm run test:site` و `python3 scripts/check_archives.py` استفاده کنید. دستور قدیمی bundle:linux نیز برای خروجی تکی قبلی باقی مانده است.

## زبان‌ها و فریم‌ورک‌ها

از نام زبان پایین پنجره یا Ctrl+Shift+M برای جست‌وجو میان ۱۴۴ حالت شامل زبان‌ها، گویش‌ها و قالب‌ها استفاده کنید. انتخاب در پروژه ذخیره می‌شود و همهٔ پنجره‌های همان فایل آن را به اشتراک می‌گذارند. در وب، بار اول برای دریافت حالت‌های اضافی اتصال اینترنت لازم است. فایل ناشناخته به صورت متن ساده با تکمیل کلمه باز می‌شود. پنل Outline برای بعضی زبان‌ها از جمله Python، Go، Rust و Java محل تعریف‌های قابل تشخیص را نشان می‌دهد. تشخیص نوع فایل و رنگ‌بندی، به معنی اجرای پروژه یا اعتبارسنجی نوع در همهٔ زبان‌ها نیست.

## آزمایش دستی Live Wiring

برای این تمرین در نسخهٔ توسعه، با **Open project** یک کپی از پوشهٔ `example` مخزن را باز کنید. فایل‌های `LoginForm.tsx`، `auth.ts` و `session.ts` را روی بوم باز کنید و Ctrl+0 بزنید. این پوشه فقط برای آزمون در مخزن نگهداری می‌شود.

1. روی برچسب `login()` کلیک کنید. محل تعریف، Import و استفاده را ببینید. با حذف موقت Import و فراخوانی مربوط به `saveSession` در LoginForm ارتباط مربوطه ناپدید می‌شود. با Undo ویرایش را برگردانید.
2. در بخش Workspaces دکمهٔ + را بزنید و تیک **Copy current layout** را بردارید. یک فضای خالی بسازید. به ترتیب `Button.tsx` و `auth.ts` را از Explorer باز کنید و در صورت نیاز Ctrl+0 بزنید.
3. از دایرهٔ خروجی لبهٔ چپ auth به ورودی لبهٔ راست Button بکشید. راه دیگر Ctrl+Shift+L و انتخاب خروجی و ورودی از فهرست است. پورت هر فایل چند نماد را در یک انتخاب‌گر جمع می‌کند. خط‌چین فقط در زمان کشیدن سیم دیده می‌شود.
4. برای آزمون رد، `saveSession` را از `session.ts` و `<button> onClick` را از Button انتخاب کنید. **Review diff** نبود پارامتر اجباری User را گزارش می‌دهد. کد دست‌نخورده می‌ماند.
5. برای آزمون موفق، خروجی `login` و همان ورودی Button را انتخاب کنید. **Review diff** افزودن Import و `onClick={() => login()}` را نشان می‌دهد. **Cancel** پیشنهاد را کنار می‌گذارد. **Apply changes** فقط بافر ادیتور را تغییر می‌دهد. Ctrl+S فایل فعال را روی دیسک ذخیره می‌کند.
6. **Undo wiring** یا Ctrl+Alt+Z یک عملیات تأییدشده را در حافظه بازمی‌گرداند. اگر پیش‌تر ذخیره کرده‌اید، برای برگرداندن دیسک دوباره Ctrl+S بزنید. اگر بعد از عملیات بافر تغییر کرده باشد، Undo گروهی از بازنویسی آن خودداری می‌کند.
7. پنجره‌ای را جابه‌جا کنید، زوم را تغییر دهید و به فضای دیگری بروید. بازگشت به فضای قبلی و انتخاب مجدد همان پروژه باید چیدمان را حفظ کنند.

## دنبال کردن وابستگی‌ها و بازگشت به کد

روی پنجرهٔ LoginForm.tsx کلیک کنید و **Trace** یا Ctrl+R را بزنید. ستون چپ فایل‌هایی را نشان می‌دهد که از LoginForm استفاده می‌کنند. در ستون راست وابستگی‌های مستقیم آن، از جمله auth.ts و session.ts، دیده می‌شوند.

- با بردن نشانگر یا فوکوس روی یک فایل، فهرست Importها، فراخوانی‌ها و استفاده‌های JSX در پایین نما ظاهر می‌شود. دکمه‌های **Use** و **Definition** خط مربوطه را در ادیتور باز می‌کنند. با Space از گره انتخابی به محل‌های استفاده بروید.
- روی هر فایل کلیک کنید یا Enter بزنید تا آن را در مرکز ببینید. با فلش برگشت یا مسیر بالای نقشه به گام‌های قبلی برگردید. هر سمت حداکثر سه فایل در هر صفحه دارد. ترتیب بر اساس تعداد ارتباط‌های شناسایی‌شده و سپس نام مسیر است.
- **Create workspace** از فایل مرکزی و فایل‌های صفحهٔ جاری یک بوم جدید می‌سازد. اگر وابستگی حلقوی باشد، هر فایل فقط یک بار باز می‌شود. بوم قبلی و متن فایل‌ها تغییر نمی‌کنند. این نقشه فقط ارتباط‌های محلی تشخیص‌داده‌شده توسط موتور تحلیل را دارد.
- روی بوم با قرار دادن نشانگر روی برچسب سیم یا فوکوس روی آن، مسیر از تعریف به مصرف‌کننده برجسته می‌شود. حرکت خط بیانگر مسیر ارتباط است و وضعیت اجرای برنامه را نشان نمی‌دهد. **Settings → Reduce motion** انیمیشن‌ها را خاموش می‌کند. ترجیح کاهش حرکت سیستم‌عامل هم رعایت می‌شود.

## کنترل‌ها

| کار | روش |
| --- | --- |
| جست‌وجوی فایل، متن و فرمان | Ctrl+K، سپس جهت بالا یا پایین و Enter |
| باز کردن پروژه و نمایش Explorer | Ctrl+O و Ctrl+B |
| ذخیرهٔ فایل یا همهٔ تغییرات | Ctrl+S یا Ctrl+Shift+S |
| فضای کاری جدید | Ctrl+Shift+N |
| بستن نما و بازگرداندن آخرین نمای بسته‌شده | Ctrl+W و Ctrl+Shift+T |
| تمرکز روی فایل و خروج | Ctrl+Enter و Escape یا دوبار کلیک روی عنوان |
| نمای دوم همان فایل | Ctrl+Backslash یا Shift همراه کلیک روی فایل |
| برگشت و حرکت به جلو | Alt همراه جهت چپ یا راست |
| زوم، نمایش همه و حرکت روی بوم | چرخ ماوس روی فضای خالی، Ctrl همراه + یا -، Ctrl+0 و جهت‌ها |
| حرکت با ماوس | کشیدن فضای خالی، H برای دست و V برای انتخاب |
| جابه‌جایی پنجرهٔ فعال | کشیدن عنوان یا Shift همراه جهت‌ها خارج از ادیتور |
| تغییر اندازه، جمع کردن، گروه‌بندی | کشیدن گوشهٔ پایین راست، دکمهٔ منفی، Shift همراه کلیک روی عنوان‌ها و سپس Group |
| شروع ویرایش و تکمیل | F2 و Ctrl+Space |
| تعریف، ارجاع‌ها و نمای Trace | F12، Shift+F12 و Ctrl+R |
| باز کردن اتصال و Undo | Ctrl+Shift+L و Ctrl+Alt+Z |

پنجره‌ها، گروه‌ها، بزرگ‌نمایی، مرکز بوم، پنل‌ها، فیلتر سیم‌ها و Snap به‌صورت خودکار و محلی ذخیره می‌شوند. دکمهٔ Group بدون انتخاب چندگانه همهٔ پنجره‌ها را گروه می‌کند. Auto layout فقط با فرمان کاربر موقعیت‌ها را عوض می‌کند. ویرایش کد جای پنجره‌ها را تغییر نمی‌دهد. زوم کمتر از ۴۴٪ پوشه‌های باز و ارتباط‌هایشان را نشان می‌دهد. از ۴۴٪ تا کمتر از ۷۰٪ خلاصهٔ فایل‌ها و در زوم بالاتر کد واقعی نمایش داده می‌شود. مینی‌مپ قابل کلیک و کشیدن است.

آخرین ۲۰ نمای بسته‌شدهٔ هر بوم با موقعیت و ابعادشان در همان پروژه قابل بازگشایی هستند. پنجره در حالت باز برمی‌گردد. پس از بستن نمای فعال، تمرکز به آخرین پنجرهٔ استفاده‌شده در آن بوم برمی‌گردد. در طول نشست، برای حداکثر ۳۲ نمای موقتاً خارج از دید، انتخاب متن، پیمایش و Undo در حافظه نگهداری می‌شود. اگر متن فایل در نمای دیگری تغییر کند، ادیتور از آخرین متن مشترک استفاده می‌کند و سابقهٔ قدیمی را روی آن برنمی‌گرداند. محتوای ذخیره‌نشده و Undo با خروج از برنامه پاک می‌شوند.

## پیاده‌سازی و مرزهای آن

| بخش | قابلیت عملیاتی | محدودیت نسخهٔ اول |
| --- | --- | --- |
| Editor Core | CodeMirror 6، برجسته‌سازی، چند نما از یک بافر، جست‌وجو، تکمیل و ناوبری محلی JS و TS | هر نما انتخاب متن و تاریخچهٔ تایپ خودش را دارد. بستن یا خارج شدن نما از دید می‌تواند تاریخچهٔ تایپ و موقعیت اسکرول آن را از بین ببرد. متن در حافظه می‌ماند. |
| Canvas و Workspace | React، تبدیل مختصات DOM، سیم‌های SVG، حذف ادیتورهای خارج دید، تغییر سطح اطلاعات و چیدمان‌های مستقل | هم‌پوشانی دستی مجاز است. مسیریابی سیم دور مانع پیاده نشده است. چیدمان بر اساس وابستگی به فایل‌های نمای Trace محدود است. در تراکم زیاد پورت‌ها ممکن است هم‌پوشانی داشته باشند. |
| Graph و Language | TypeScript Language Service در Web Worker محلی، تحلیل مجدد فایل تغییرکرده و وابسته‌های شناخته‌شده، نمایش Import نسبی، فراخوانی بین فایل‌ها و استفادهٔ JSX | مدل داخلی با ESNext، Bundler، strict و چند کتابخانهٔ استاندارد همراه کار می‌کند. tsconfig پروژه، path alias، وابستگی‌های خارجی، CommonJS، بازصادر کردن، import پویا و قراردادهای API را کامل تفسیر نمی‌کند. خطاهای نبود بسته‌های خارجی و تعریف JSX در بررسی محلی فیلتر می‌شوند. برای صحت کل پروژه Type Check واقعی آن لازم است. |
| Wiring | ایجاد گره‌های AST با TypeScript Factory و چاپ آن‌ها در مرزهای نحوی، بررسی نام و نوع و چرخه، تأیید مجدد اتصال در snapshot موقت و Diff | خروجی تابع نام‌دار export شده یا تابع متغیری در سطح ماژول است. ورودی Import، بدنهٔ بلوکی تابع سطح بالا یا تک دکمهٔ بومی JSX بدون handler و spread است. آرگومان‌های اجباری باید پارامتر هم‌نام با نوع سازگار داشته باشند. برای onClick تابع باید بدون آرگومان قابل فراخوانی باشد. امضاهای پیچیده، generic، rest، destructuring و جایگزینی handler پشتیبانی نمی‌شوند. |
| تأیید و Undo | تغییر در بافرها با بررسی پیش‌شرط و بازگردانی گروهی چند فایل در موتور | هر پیشنهاد فعلی یک فایل مقصد دارد. Save all مستقل برای هر فایل نوشته می‌شود و تراکنش اتمیک بین چند فایل نیست. تاریخچهٔ Undo در حافظهٔ همان نشست است. |
| پنل‌ها | دکمهٔ پنل در پایین پنجره، فهرست نمادها و ارتباط‌ها، JSON درختی و متنی، پیش‌نمایش Markdown و لینک محلی، رنگ‌های hex، متغیرها، فونت‌ها و قواعد CSS و ابزار alignment برای Flex و Grid | JSON Schema فقط برای مسیر نسبی محلی در فیلد $schema و زیرمجموعهٔ type، required، properties، items و enum ساده بررسی می‌شود. CSS با CSSOM خوانده می‌شود و انتخاب alignment یک قاعدهٔ جدید در بافر اضافه می‌کند. پیش‌نمایش Markdown کد یا محتوای خارجی اجرا نمی‌کند. |
| Git | در تنظیمات پروژهٔ دسکتاپ، خواندن اختیاری و فقط‌خواندنی شاخه یا detached HEAD از .git/HEAD، بدون اجرای Git | فقط پوشهٔ استاندارد Git، بدون worktree، stage، commit یا push |
| اندازه | حداکثر ۱۵۰۰ فایل، ۵۱۲ KiB برای هر فایل، ۱۲ MiB مجموع، عمق ۲۴ و سقف پیمایش ۲۰۰۰۰ ورودی | اسکن اولیه محدود است. تغییر نام، حذف یا افزودن فایل و تغییر بیرونی فایل بسته نیازمند انتخاب مجدد پروژه است. کارایی مخزن‌های بسیار بزرگ بنچمارک نشده است. |

نقشهٔ کد از بافرهای فعلی بازسازی می‌شود. ارتباط‌ها در چیدمان ذخیره نمی‌شوند. یک سیم می‌تواند چند محل استفاده یا چند Import داشته باشد. روی برچسب آن کلیک کنید تا همهٔ آن‌ها را ببینید. بررسی نوع، خطاهای زمان اجرا یا درستی منطق برنامه را تضمین نمی‌کند.

### امنیت و نگهداری داده

- برنامهٔ دسکتاپ از IPC محدود، context isolation، sandbox رندرر، محدودیت ناوبری و CSP محلی استفاده می‌کند. ارتباط شبکهٔ برنامه به‌طور پیش‌فرض بسته است. در ساخت متصل فقط درخواست‌های HTTPS حساب و تنظیمات به مقصد مشخص Supabase مجازند. ورود اختیاری GitHub در مرورگر سیستم انجام می‌شود. رابط به Node یا shell دسترسی مستقیم ندارد. دستورات، hookها، تنظیمات اجرایی و وابستگی‌های پروژهٔ انتخابی اجرا نمی‌شوند.
- دسترسی خواندن و نوشتن محدود به فایل‌های جدید و موجود UTF-8 با هر پسوند یا بدون پسوند در فهرست پروژه است. مسیرهای مخفی، خروجی‌های شناخته‌شده، node_modules، فایل باینری، symlink و فایل چندپیوندی پذیرفته نمی‌شوند. متادیتای Git فقط به درخواست صریح خوانده می‌شود. در لینوکس دایرکتوری‌ها با descriptor و O_NOFOLLOW باز می‌شوند. در سیستم‌های دیگر بررسی lstat و realpath جایگزین می‌شود و این مسیرها در این تحویل آزمایش نشده‌اند.
- ذخیره از فایل موقت هم‌پوشه، sync، بررسی مجدد محتوای قبلی و rename استفاده می‌کند. تغییر بیرونی فایل باز هنگام بازگشت به پنجره، به‌طور دوره‌ای و هنگام ذخیره بررسی می‌شود. Compare امکان بررسی تفاوت و بارگذاری مجدد با تصمیم کاربر را می‌دهد. قفل انحصاری در برابر پردازه‌های خارجی وجود ندارد. بین آخرین بررسی و rename یک بازهٔ رقابت کوچک باقی می‌ماند. مجوزهای معمول فایل حفظ می‌شوند ولی ACL و متادیتای خاص تضمین نمی‌شوند.
- چیدمان و تم در localStorage برنامه ذخیره می‌شوند. فایل‌های ذخیره‌نشده در حافظه‌اند. خروج عادی و تعویض پروژه با تغییر ذخیره‌نشده هشدار دارند. بازیابی خودکار متن فقط برای کپی‌های وب با انتخاب صریح کاربر فعال است.
- `npm run web` صرفاً برای توسعهٔ رابط است. انتخاب پوشهٔ واقعی به File System Access API و مجوز مرورگر وابسته است. تضمین‌های descriptor، rename و Git مخصوص نسخهٔ دسکتاپ‌اند.

### مسیر آینده

ترمینال، اجرای برنامهٔ کاربر، پیش‌نمایش اجرایی React یا HTML، OpenAPI، YAML، SQL، Dockerfile، Git کامل، LSP زبان‌های دیگر، اتصال معماری ماندگار بدون کد، و AI در این نسخه عرضه نشده‌اند.

## ساخت و تست

```sh
npm run typecheck
npm test
npm run test:desktop
npm run bundle:linux
```

Type Check خود برنامه و نمونه را بررسی می‌کند. تست‌های Node شامل فایل‌های واقعی موقت، مسیرها و لینک‌های غیرمجاز، تداخل، AST، تشخیص چرخه، اتصال نامعتبر، Undo چندفایلی، JSON و چیدمان‌اند. تست Playwright خود Electron را اجرا می‌کند. تنها پاسخ انتخاب‌گر پوشه به مسیر یک کپی موقت نمونه هدایت می‌شود. این تست از UI وارد می‌شود، پورت‌ها را می‌کشد، Diff و وضعیت دیسک را بررسی می‌کند، روی پروژهٔ تغییرکرده tsc و تست نمونه را اجرا می‌کند و بعد Undo، بازیابی، پنل‌ها و تداخل را می‌آزماید. همچنین پیمایش Trace، ساخت بوم، کشیدن فایل، ستاره‌ها، کاهش حرکت و ماندگاری نشانگر و Undo پس از زوم را بررسی می‌کند. برای اجرای همین تست روی بستهٔ استخراج‌شده، متغیر NEXUS_BINARY را به مسیر اجرایی بدهید و `node tests/desktop.mjs` را اجرا کنید. بستهٔ Linux x64 در release ساخته می‌شود.

## تصمیم‌های فنی و مستندات رسمی

نسخه‌ها با package-lock.json تثبیت شده‌اند. محیط ساخت Linux x64 با Node 24 بود. پس از بررسی [پیش‌نیازهای Tauri](https://v2.tauri.app/start/prerequisites/) و نبود Rust و WebKitGTK در این محیط، [Electron 45](https://www.electronjs.org/docs/latest/tutorial/process-model) با [تنظیمات امنیتی](https://www.electronjs.org/docs/latest/tutorial/security) و [بسته‌بندی محلی](https://www.electronjs.org/docs/latest/tutorial/application-distribution) انتخاب شد. برای نماهای متعدد سبک از [CodeMirror 6](https://codemirror.net/examples/split/) و برای مدیریت بوم از [React 19](https://react.dev/reference/react-dom/client/createRoot) و SVG استفاده شد. [TypeScript Compiler API](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API) نسخهٔ ۵.۹.۳ تحلیل، ساخت AST و بررسی نوع را در یک موتور انجام می‌دهد. ساخت با [Vite 8](https://vite.dev/guide/) و esbuild انجام می‌شود.

کد اصلی را در core/language.ts، core/graph.ts، core/navigation.ts، src/Trace.tsx، core/wiring.ts، core/workspace.ts، src/Canvas.tsx، src/Editor.tsx، src/Panels.tsx، desktop/project.ts و desktop/git.ts ببینید.

## مرورگر شناور پوشه‌ها

- روی ستارهٔ کنار نام یک فایل بزنید تا در فهرست منتخب همان پروژه بماند. ستارهٔ بالای فهرست همهٔ فایل‌های نشان‌دار پروژه را یکجا نمایش می‌دهد. برای بازگشت دوباره آن را بزنید. میان‌بر Tab هم برای دسترسی به ستاره‌ها کار می‌کند.
- در حالت بوم، فایل را از Explorer بکشید و روی محل دلخواه رها کنید. کادر خط‌چین محل پنجره را نشان می‌دهد. اگر فایل قبلاً باز شده، یک نمای دیگر از همان بافر مشترک ساخته می‌شود. این کار فایل را روی دیسک جابه‌جا نمی‌کند. برای همین کار با کیبورد نمای دوم را با Ctrl+Backslash بسازید و با Shift و جهت‌ها حرکت دهید.

- در نمای پوشه‌ها، هر آیکون تعداد فایل‌های مجاز داخل آن شاخه، شامل زیرپوشه‌ها، را نشان می‌دهد. نشانگر را روی پوشه ببرید تا فایل‌های همان شاخه در فهرست مشخص شوند. با کلیک وارد پوشه شوید. در پروژه‌هایی که فایل فعال زیر src است، شروع پیش‌فرض از src است.
- برای برگشت از فلش بالا، مسیر بالای پنل یا Backspace استفاده کنید. آیکون مکعب شما را به ریشهٔ پروژه می‌برد. دکمهٔ Tree view ساختار درختی را باز می‌کند. جست‌وجوی داخل پنل فقط نام و مسیر فایل‌های شاخهٔ جاری را فیلتر می‌کند. Ctrl+K همچنان کل پروژه را جست‌وجو می‌کند.
- با کشیدن زبانهٔ Explorer، پنل را شناور کنید. رها کردن کنار چپ یا راست پنجره، برای پنل در آن لبه فضا رزرو می‌کند. وقتی پنل را روی بخش میانی رها کنید، می‌تواند روی کد قرار بگیرد. دکمهٔ منفی آن را به یک زبانهٔ کوچک تبدیل می‌کند. مسیر، نمای درختی یا پوشه‌ای، وضعیت جمع شدن و موقعیت پنل به‌صورت محلی برای هر پروژه حفظ می‌شوند.
- برای یافتن فایل فعال Ctrl+Shift+E را بزنید. وقتی پنل فوکوس دارد با کلیدهای جهت حرکت کنید، با Enter انتخاب کنید و با / فیلتر را باز کنید. Ctrl+B پنل و بخش Workspaces را پنهان یا آشکار می‌کند. هیچ‌یک از این جابه‌جایی‌ها تغییری در پوشه‌های واقعی پروژه ایجاد نمی‌کند.

## Compact desktop download and hosting

`npm run build:site` builds the landing page, web IDE and a cross-platform app ZIP in `release/product/desktop/`. This ZIP contains compiled code, notices, an npm lockfile and a pinned Electron dependency. Extract it, install Node.js 24 and run `npm ci --ignore-scripts` followed by `npm start` inside the extracted folder. The initial launch downloads Electron for the local operating system and architecture. For an offline distribution, build the native archives separately.

The Vercel configuration publishes only `release/product`. The production web paths are `/` and `/ide/`. Exclude offline archives when deploying a prebuilt site. To serve the compact ZIP from Supabase Storage, upload the generated ZIP to a public-read bucket with administrator-only writes. Set the build variable `SUPABASE_RELEASE_URL` to the public Storage folder URL ending in a slash. The build checks the HTTPS origin, file name and SHA-256 against the locally generated ZIP before enabling that link. Without the variable the ZIP is served directly from the site. Never set an administrative key in the app or in a public environment variable.
