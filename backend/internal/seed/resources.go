package seed

import (
	"context"
	"log"

	"gorm.io/gorm"

	"vodda/backend/internal/domain"
)

// ── بند ۹ — کتابخانهٔ منابع آموزشی ──
//
// فهرست منتخب منابع یادگیری قرآن — پیوندهای بیرونی معتبر و مسیرهای داخلی
// وُدّا (مسیر نسبی درون‌اپ به‌جای URL کامل) — باید در هر محیطی موجود باشد.
// Idempotent است: فقط وقتی جدول resources خالی باشد seed می‌شود و اجرای
// دوباره هیچ تغییری ایجاد نمی‌کند. برچسب‌ها CSV هستند و نباید خودشان ویرگول
// داشته باشند.

type resourceSeed struct {
	title    string
	desc     string
	category string
	kind     string
	level    string
	url      string
	tags     string
	featured bool
	sort     int
}

var resourceLibrary = []resourceSeed{
	// ── منابع بیرونی معتبر ──
	{title: "قرآن‌کام — متن و ترجمهٔ تعاملی", category: "پایه و روخوانی", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "https://quran.com", tags: "متن,ترجمه,قرائت", featured: true, sort: 10,
		desc: "خواندن قرآن با ترجمه‌های گوناگون، تلاوت‌های انتخابی و امکان نشان‌گذاری آیه‌ها"},
	{title: "تنزیل — متن عثمانی و ترجمه‌ها", category: "پایه و روخوانی", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "https://tanzil.net", tags: "متن,ترجمه", featured: false, sort: 20,
		desc: "متن دقیق مصحف عثمانی همراه با ترجمه‌های معتبر برای مقایسه و جست‌وجو"},
	{title: "قرائت‌های صوتی قرآن", category: "صوت و لحن", kind: domain.ResourceKindAudio, level: domain.ResourceLevelAll,
		url: "https://quranicaudio.com", tags: "تلاوت,قاری", featured: false, sort: 30,
		desc: "تلاوت‌های کامل با انتخاب قاری برای تمرین گوش و تقلید لحن"},
	{title: "مصحف آنلاین — مرور با ورق‌زدن", category: "حفظ و مرور", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "https://quranflash.com", tags: "مرور,مصحف", featured: false, sort: 40,
		desc: "ورق‌زدن مصحف در مرورگر برای مرور روزانهٔ حفظ به شیوهٔ مصحف سنتی"},
	{title: "کتابخانهٔ تفسیر و علوم قرآن", category: "ترجمه و تفسیر", kind: domain.ResourceKindLink, level: domain.ResourceLevelIntermediate,
		url: "https://altafsir.com", tags: "تفسیر,علوم قرآن", featured: false, sort: 50,
		desc: "دسترسی به تفاسیر کلاسیک و منابع علوم قرآن برای تعمق در معانی آیه‌ها"},
	{title: "ترجمه‌های چندزبانهٔ قرآن", category: "ترجمه و تفسیر", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "https://quranenc.com", tags: "ترجمه,چندزبانه", featured: false, sort: 60,
		desc: "مقایسهٔ ترجمه‌های معتبر قرآن به زبان‌های گوناگون جهان"},
	{title: "پیکرهٔ زبانی قرآن — واژه‌به‌واژه", category: "ترجمه و تفسیر", kind: domain.ResourceKindLink, level: domain.ResourceLevelIntermediate,
		url: "https://corpus.quran.com", tags: "واژه‌به‌واژه,گرامر", featured: false, sort: 70,
		desc: "تحلیل دستوری و ریشه‌شناسی واژه‌های قرآن برای فهم دقیق‌تر ساختار آیه"},
	{title: "تارتیل — یار صوتی حفظ", category: "حفظ و مرور", kind: domain.ResourceKindLink, level: domain.ResourceLevelBeginner,
		url: "https://tarteel.ai", tags: "حفظ,ابزار صوتی", featured: false, sort: 80,
		desc: "شناسایی صوتی خطاهای حفظ هنگام مرور؛ یادآور هوشمند برای حافظان قرآن"},

	// ── ابزارهای وُدّا — مسیرهای داخلی اپ ──
	{title: "آزمون تعیین‌سطح وُدّا", category: "ابزارهای وُدّا", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "/app/placement", tags: "تعیین‌سطح,سنجش", featured: true, sort: 5,
		desc: "سنجش سطح قرآنی خود در چهار مهارت روخوانی، تجوید، حفظ و فهم؛ مسیر پیشنهادی یادگیری می‌سازد"},
	{title: "دوره‌های آموزشی وُدّا", category: "ابزارهای وُدّا", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "/app/courses", tags: "دوره,درس‌نامه", featured: true, sort: 6,
		desc: "درس‌نامه‌های ساختاریافتهٔ اساتید تأییدشده با پیشرفت مرحله‌به‌مرحله"},
	{title: "چالش‌های حفظ و روخوانی", category: "ابزارهای وُدّا", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "/app/challenges", tags: "چالش,انگیزه", featured: false, sort: 7,
		desc: "شرکت در چالش‌های قرآنی با داوری اساتید برای تمرین منظم و انگیزهٔ پایدار"},
	{title: "جست‌وجوی استاد تخصصی", category: "ابزارهای وُدّا", kind: domain.ResourceKindLink, level: domain.ResourceLevelAll,
		url: "/app/search", tags: "استاد,جست‌وجو", featured: false, sort: 8,
		desc: "یافتن استاد مناسب بر اساس تخصص، سطح و سبک تدریس برای ادامهٔ مسیر"},
}

// RunResources کتابخانهٔ منابع آموزشی را فقط در جدول خالی seed می‌کند.
func RunResources(db *gorm.DB) error {
	ctx := context.Background()
	var count int64
	if err := db.WithContext(ctx).Model(&domain.Resource{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	rows := make([]domain.Resource, 0, len(resourceLibrary))
	for _, item := range resourceLibrary {
		resource := domain.Resource{
			Title:       item.title,
			Description: item.desc,
			Category:    item.category,
			Kind:        item.kind,
			Level:       item.level,
			URL:         item.url,
			Tags:        item.tags,
			Featured:    item.featured,
			SortOrder:   item.sort,
			Published:   true,
		}
		resource.Normalize()
		rows = append(rows, resource)
	}
	if err := db.WithContext(ctx).Create(&rows).Error; err != nil {
		return err
	}
	log.Printf("seed: resource library ensured (%d resources)", len(rows))
	return nil
}
