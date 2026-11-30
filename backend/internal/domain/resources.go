package domain

import (
	"strings"
	"time"
)

// ── بند ۹ — کتابخانهٔ منابع آموزشی ──
//
// کتابخانهٔ منابع، فهرستی منتخب از ابزارهای یادگیری قرآن است: هم پیوندهای
// بیرونی معتبر (متن، ترجمه، تلاوت، تفسیر) و هم مسیرهای داخلی وُدّا (آزمون
// تعیین‌سطح، دوره‌ها، چالش‌ها و …). فهرست عمومی است، فقط ردیف‌های منتشرشده
// نمایش داده می‌شوند و ترتیب نمایش با Featured و SortOrder ساخته می‌شود.
// منابع داخلی به‌جای URL کامل، مسیر نسبی درون‌اپ دارند.

// انواع مجاز منبع.
const (
	ResourceKindLink  = "link"
	ResourceKindVideo = "video"
	ResourceKindAudio = "audio"
	ResourceKindPdf   = "pdf"
)

// ValidResourceKind بررسی می‌کند نوع منبع از مجموعهٔ مجاز باشد.
func ValidResourceKind(kind string) bool {
	switch kind {
	case ResourceKindLink, ResourceKindVideo, ResourceKindAudio, ResourceKindPdf:
		return true
	}
	return false
}

// سطوح مجاز منبع — مقادیر همان سطوح دوره (بند ۳) به‌علاوهٔ «همه».
const (
	ResourceLevelAll          = "all"
	ResourceLevelBeginner     = CourseLevelBeginner
	ResourceLevelIntermediate = CourseLevelIntermediate
	ResourceLevelAdvanced     = CourseLevelAdvanced
)

// ValidResourceLevel بررسی می‌کند سطح منبع از مجموعهٔ مجاز باشد.
func ValidResourceLevel(level string) bool {
	switch level {
	case ResourceLevelAll, ResourceLevelBeginner, ResourceLevelIntermediate, ResourceLevelAdvanced:
		return true
	}
	return false
}

// ResourceCategories دسته‌های رسمی کتابخانه به ترتیب نمایش است.
var ResourceCategories = []string{
	"پایه و روخوانی",
	"صوت و لحن",
	"حفظ و مرور",
	"ترجمه و تفسیر",
	"ابزارهای وُدّا",
}

// Resource یک منبع منتخب در کتابخانهٔ آموزشی است.
type Resource struct {
	ID          uint   `gorm:"primaryKey" json:"id"`
	Title       string `gorm:"size:160" json:"title"`
	Description string `gorm:"size:600" json:"description"`
	Category    string `gorm:"size:40;index" json:"category"`
	Kind        string `gorm:"size:12;index" json:"kind"` // link | video | audio | pdf
	Level       string `gorm:"size:16" json:"level"`      // all | beginner | intermediate | advanced
	URL         string `gorm:"size:500" json:"url"`
	Tags        string `gorm:"size:200" json:"tags"` // CSV
	Featured    bool   `gorm:"default:false;index" json:"featured"`
	SortOrder   int    `gorm:"default:0" json:"sort_order"`
	// Published منبع را در فهرست عمومی نشان می‌دهد؛ پنهان‌سازی بدون حذف.
	Published bool      `gorm:"default:true;index" json:"published"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// Normalize رشته‌های منبع را پاک و به محدودهٔ ستون‌ها محدود می‌کند؛ نوع و
// سطح خالی یا نامعتبر به پیش‌فرض (link و all) بازمی‌گردد. مقدار پیش‌فرض
// انتشار در مخزن/seed ست می‌شود و اینجا دست‌نخورده می‌ماند.
func (r *Resource) Normalize() {
	if r == nil {
		return
	}
	r.Title = truncateRunes(strings.TrimSpace(r.Title), 160)
	r.Description = truncateRunes(strings.TrimSpace(r.Description), 600)
	r.Category = truncateRunes(strings.TrimSpace(r.Category), 40)
	r.Kind = strings.ToLower(strings.TrimSpace(r.Kind))
	if !ValidResourceKind(r.Kind) {
		r.Kind = ResourceKindLink
	}
	r.Level = strings.ToLower(strings.TrimSpace(r.Level))
	if !ValidResourceLevel(r.Level) {
		r.Level = ResourceLevelAll
	}
	r.URL = truncateRunes(strings.TrimSpace(r.URL), 500)
	r.Tags = truncateRunes(strings.TrimSpace(r.Tags), 200)
}

// truncateRunes متن را به حداکثر نویسه می‌بُرد (رانه‌آگاه برای متن فارسی).
func truncateRunes(value string, max int) string {
	runes := []rune(value)
	if len(runes) <= max {
		return value
	}
	return string(runes[:max])
}

// ResourceFilter فیلترهای فهرست عمومی کتابخانهٔ منابع است.
type ResourceFilter struct {
	Category string
	Kind     string
	Level    string
	Query    string
	Limit    int
}

// Normalize فیلتر را پاک و معتبر می‌کند: نوع/سطح نامعتبر و سطح «all» یعنی
// بدون فیلتر، و حد نمایش به‌پیش‌فرض ۶۰ با سقف ۱۰۰ می‌رسد.
func (f *ResourceFilter) Normalize() {
	if f == nil {
		return
	}
	f.Category = strings.TrimSpace(f.Category)
	f.Query = strings.TrimSpace(f.Query)
	f.Kind = strings.ToLower(strings.TrimSpace(f.Kind))
	if !ValidResourceKind(f.Kind) {
		f.Kind = "" // بدون فیلتر نوع
	}
	f.Level = strings.ToLower(strings.TrimSpace(f.Level))
	if f.Level == ResourceLevelAll || !ValidResourceLevel(f.Level) {
		f.Level = "" // بدون فیلتر سطح
	}
	if f.Limit <= 0 {
		f.Limit = 60
	}
	if f.Limit > 100 {
		f.Limit = 100
	}
}
