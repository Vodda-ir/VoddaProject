/**
 * فرگمنت ترجمهٔ فارسی→انگلیسی حوزهٔ «دوره‌ها» (فاز ۲ — بند ۳):
 * مرور دوره‌ها، جزئیات دوره و چک‌لیست پیشرفت، پنل دوره‌های استاد و
 * نمای شرکت‌کنندگان — کلید = متن فارسیِ دقیقِ داخل کد.
 * (هنوز در phrases.ts ثبت نشده — ثبت با هماهنگی coordinator انجام می‌شود.)
 */
const f: Record<string, string> = {};

/* ───────────  مشترک حوزهٔ دوره‌ها  ─────────── */
f["دوره‌های آموزشی"] = "Courses";
f["دروس منظّم قرآنی با چک‌لیست پیشرفت — درس‌به‌درس جلو بروید"] =
  "Structured Quran courses with a progress checklist — move lesson by lesson";
f["همهٔ دوره‌ها"] = "All courses";
f["دوره‌های من"] = "My courses";
f["دورهٔ جدید"] = "New course";
f["ساخت دورهٔ جدید"] = "Create a new course";
f["همهٔ دسته‌ها"] = "All categories";
f["همهٔ سطوح"] = "All levels";
f["مبتدی"] = "Beginner";
f["متوسط"] = "Intermediate";
f["پیشرفته"] = "Advanced";
f["منتشرشده"] = "Published";
f["پیش‌نویس"] = "Draft";
f["مشاهده"] = "View";
f["مشاهدهٔ {title}"] = "View {title}";
f["مشاهدهٔ دورهٔ {title}"] = "Open course {title}";
f["{n} درس"] = "{n} lessons";
f["{n} دقیقه"] = "{n} minutes";
f["{n} شرکت‌کننده"] = "{n} enrolled";
f["{n} از {m} درس"] = "{n} of {m} lessons";
f["تکمیل شد"] = "Completed";
f["مرور دوره"] = "Review course";
f["ادامهٔ یادگیری"] = "Continue learning";
f["دیدن دوره‌ها"] = "Browse courses";
f["تلاش دوباره"] = "Try again";
f["انصراف"] = "Cancel";
f["حذف"] = "Delete";
f["ذخیره"] = "Save";
f["ویرایش"] = "Edit";
f["ویرایش {title}"] = "Edit {title}";
f["شناسه دوره نامعتبر است."] = "Invalid course ID.";
f["شناسه درس نامعتبر است."] = "Invalid lesson ID.";
f["دورهٔ بدون عنوان"] = "Untitled course";
f["درس بدون عنوان"] = "Untitled lesson";

/* ───────────  مرور دوره‌ها (CoursesBrowseScreen)  ─────────── */
f["در حال دریافت دوره‌ها…"] = "Loading courses…";
f["دریافت دوره‌ها ناموفق بود"] = "Failed to load courses";
f["دوره‌ای یافت نشد"] = "No course found";
f["با ترکیب دیگری از فیلترها جستجو کنید؛ دوره‌های تازه به‌مرور اضافه می‌شوند."] =
  "Try a different filter combination; new courses are added over time.";
f["در حال دریافت دوره‌های شما…"] = "Loading your courses…";
f["دریافت دوره‌های شما ناموفق بود"] = "Failed to load your courses";
f["هنوز در دوره‌ای شرکت نکرده‌اید"] = "You haven't joined a course yet";
f["از تب «همهٔ دوره‌ها» یک دورهٔ قرآنی انتخاب کنید و درس‌به‌درس پیش بروید."] =
  "Pick a Quran course from the “All courses” tab and move lesson by lesson.";

/* ───────────  جزئیات دوره و پیشرفت (CourseDetailScreen)  ─────────── */
f["در حال دریافت دوره…"] = "Loading the course…";
f["دریافت دوره ناموفق بود"] = "Failed to load the course";
f["این دوره در دسترس نیست."] = "This course is not available.";
f["پیش‌نویس — هنوز منتشر نشده است"] = "Draft — not published yet";
f["پیشرفت شما"] = "Your progress";
f["پیشرفت شما در دوره"] = "Your progress in this course";
f["شرکت در دوره"] = "Join the course";
f["این دوره هنوز منتشر نشده است"] = "This course is not published yet";
f["با ثبت‌نام، چک‌لیست درس‌ها برای شما فعال می‌شود و پیشرفتان ذخیره می‌گردد."] =
  "Joining unlocks the lesson checklist and saves your progress.";
f["در دوره ثبت‌نام شدید — از اولین درس شروع کنید"] =
  "You joined the course — start with the first lesson";
f["دوره را مرور کنید"] = "Review the course";
f["همهٔ درس‌های این دوره را تکمیل کرده‌اید — آفرین!"] =
  "You completed every lesson of this course — well done!";
f["درس‌های دوره"] = "Course lessons";
f["برای این دوره هنوز درسی ثبت نشده است."] = "No lessons have been added to this course yet.";
f["تکمیل شده"] = "Completed";
f["تکمیل نشده"] = "Not completed";
f["{title} — {state}"] = "{title} — {state}";
f["شما استاد این دوره هستید؛ ویرایش درس‌ها و مشاهدهٔ شرکت‌کنندگان از پنل استاد انجام می‌شود."] =
  "You are the teacher of this course; editing lessons and viewing enrollees happens in the teacher panel.";
f["مدیریت دوره"] = "Manage course";
f["خروج از دوره"] = "Leave the course";
f["با خروج از دوره، پیشرفت ثبت‌شدهٔ شما پاک می‌شود. برای بازگشت باید دوباره ثبت‌نام کنید. ادامه می‌دهید؟"] =
  "Leaving the course erases your recorded progress. You'll have to join again to come back. Continue?";
f["از دوره خارج شدید"] = "You left the course";
f["امتیاز {n} از ۵"] = "Rating {n} of 5";

/* ───────────  پنل دوره‌های استاد (TeacherCoursesScreen)  ─────────── */
f["درس‌نامهٔ منظّم بسازید و پیشرفت یادگیرندگان را درس‌به‌درس دنبال کنید"] =
  "Build a structured syllabus and follow each learner's progress lesson by lesson";
f["هنوز دوره‌ای نساخته‌اید"] = "You haven't created a course yet";
f["اولین دورهٔ قرآنی خود را با درس‌های ترتیبی بسازید؛ پس از انتشار، قرآن‌آموزان ثبت‌نام می‌کنند."] =
  "Create your first Quran course with ordered lessons; once published, learners can join.";
f["شرکت‌کنندگان"] = "Enrollees";
f["دیدن شرکت‌کنندگان"] = "View enrollees";
f["حذف دوره"] = "Delete course";
f["دوره حذف شد"] = "Course deleted";
f["ویرایش «{title}»"] = "Edit “{title}”";
f["«{title}» و چک‌لیست پیشرفت شرکت‌کنندگانش حذف شود؟ این کار بازگشت‌پذیر نیست."] =
  "Delete “{title}” and its learners' progress checklists? This cannot be undone.";

/* فرم ویرایشگر دوره */
f["عنوان دوره"] = "Course title";
f["مثلاً: دورهٔ جامع روان‌خوانی قرآن"] = "e.g. Comprehensive Quran fluency course";
f["توضیح دوره"] = "Course description";
f["این دوره برای کیست و چه چیزی می‌آموزد؟"] = "Who is this course for and what does it teach?";
f["عنوان دوره را کامل بنویسید."] = "Write the full course title.";
f["دستهٔ دوره"] = "Course category";
f["انتخاب دستهٔ دوره"] = "Pick the course category";
f["از فهرست رسمی انتخاب کنید…"] = "Choose from the official list…";
f["جستجوی دسته…"] = "Search categories…";
f["دسته"] = "categories";
f["دسته‌های رسمی خدمات"] = "Official service categories";
f["دستهٔ دوره را از فهرست رسمی انتخاب کنید."] = "Pick the course category from the official list.";
f["سطح دوره"] = "Course level";
f["منتشرشده — قابل ثبت‌نام"] = "Published — open for enrollment";
f["پیش‌نویس — فقط خودم می‌بینم"] = "Draft — only visible to you";
f["دوره در فهرست عمومی «همهٔ دوره‌ها» نمایش داده می‌شود."] =
  "The course appears in the public “All courses” list.";
f["با انتشار، دوره برای ثبت‌نام قرآن‌آموزان باز می‌شود."] =
  "Publishing opens the course for learner enrollment.";

/* ویرایشگر درس‌ها */
f["درس‌های دوره ({n})"] = "Course lessons ({n})";
f["درس {n}"] = "Lesson {n}";
f["عنوان درس {n}"] = "Lesson {n} title";
f["توضیح درس {n}"] = "Lesson {n} description";
f["مدت درس {n} به دقیقه"] = "Lesson {n} duration in minutes";
f["حذف درس {n}"] = "Delete lesson {n}";
f["انتقال به بالا"] = "Move up";
f["انتقال به پایین"] = "Move down";
f["عنوان درس — مثلاً: آشنایی با مخارج حروف"] = "Lesson title — e.g. Introduction to letter articulation";
f["توضیح کوتاه درس (اختیاری)…"] = "Short lesson description (optional)…";
f["مدت دلخواه"] = "Custom minutes";
f["افزودن درس"] = "Add lesson";
f["عنوان همهٔ درس‌ها را بنویسید."] = "Give every lesson a title.";
f["مدت هر درس باید بین {a} تا {b} دقیقه باشد."] = "Each lesson must be between {a} and {b} minutes.";
f["دوره ذخیره شد"] = "Course saved";
f["دورهٔ جدید ساخته شد"] = "New course created";
f["ثبت دوره انجام نشد."] = "Failed to create the course.";
f["ذخیرهٔ دوره انجام نشد."] = "Failed to save the course.";

/* ───────────  نمای شرکت‌کنندگان (EnrolleesSheet)  ─────────── */
f["شرکت‌کنندگان «{title}»"] = "Enrollees of “{title}”";
f["در حال دریافت شرکت‌کنندگان…"] = "Loading enrollees…";
f["دریافت شرکت‌کنندگان ناموفق بود"] = "Failed to load enrollees";
f["پیشرفت هر یادگیرنده فقط‌خواندنی است — ثبت تکمیل درس‌ها در دست خود قرآن‌آموز است."] =
  "Each learner's progress is read-only — lesson completion is controlled by the learner.";
f["هنوز کسی ثبت‌نام نکرده است"] = "Nobody has joined yet";
f["با انتشار دوره، قرآن‌آموزان می‌توانند در آن ثبت‌نام کنند."] =
  "Once the course is published, learners can join it.";

export default f;
