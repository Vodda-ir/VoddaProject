package seed

import (
	"context"
	"log"
	"strings"

	"gorm.io/gorm"

	"vodda/backend/internal/domain"
)

// ── بند ۴ — بانک سؤال آزمون تعیین‌سطح ──
//
// بانک ۱۲سؤالهٔ رسمی پلتفرم است و در هر محیطی (توسعه و تولید) باید موجود
// باشد. Idempotent است: فقط وقتی جدول placement_questions خالی باشد seed
// می‌شود و اجرای دوباره هیچ تغییری ایجاد نمی‌کند. متن گزینه‌ها نباید ویرگول
// داشته باشد چون گزینه‌ها به‌صورت CSV در ستون options ذخیره می‌شوند.

type placementSeed struct {
	skill      string
	difficulty int
	prompt     string
	options    []string
	correct    int
}

var placementBank = []placementSeed{
	// ── روخوانی ──
	{skill: domain.PlacementSkillRecitation, difficulty: 1, prompt: "واژهٔ «قَالَ» چگونه خوانده می‌شود؟",
		options: []string{"قا-اِل", "قائِل", "قالَ (با فتحه)", "قِيلَ"}, correct: 2},
	{skill: domain.PlacementSkillRecitation, difficulty: 2, prompt: "حرف مشدَّد (دارای « ّ ») چگونه خوانده می‌شود؟",
		options: []string{"یک بار آرام", "دو بار با تأکید", "حذف می‌شود", "کشیده خوانده می‌شود"}, correct: 1},
	{skill: domain.PlacementSkillRecitation, difficulty: 2, prompt: "در واژهٔ «مِنْ» حرف «ن» چه حالتی دارد؟",
		options: []string{"متحرک است", "ساکن است", "مشدَّد است", "بلند خوانده می‌شود"}, correct: 1},

	// ── تجوید ──
	{skill: domain.PlacementSkillTajweed, difficulty: 1, prompt: "قاعدهٔ «إقلاب» هنگام چه چیزی رخ می‌دهد؟",
		options: []string{"نون ساکن پیش از حرف «ب»", "میم پیش از نون", "لام پیش از ر", "الف پس از همزه"}, correct: 0},
	{skill: domain.PlacementSkillTajweed, difficulty: 2, prompt: "حروف قلقله کدام‌اند؟",
		options: []string{"ق ط ب ج د", "س ش ص ض", "ه ی و ن", "ا ل م ر"}, correct: 0},
	{skill: domain.PlacementSkillTajweed, difficulty: 3, prompt: "إخفای حقیقی به چند حرف تعلق می‌گیرد؟",
		options: []string{"۶ حرف", "۱۵ حرف", "۴ حرف", "۷ حرف"}, correct: 1},

	// ── حفظ ──
	{skill: domain.PlacementSkillMemorization, difficulty: 1, prompt: "ادامهٔ آیه: «إِنَّ مَعَ الْعُسْرِ...»",
		options: []string{"يُسْرًا", "بَلَاغًا", "فَرَحًا", "عَذَابًا"}, correct: 0},
	{skill: domain.PlacementSkillMemorization, difficulty: 2, prompt: "سورهٔ «الفاتحه» چند آیه دارد؟",
		options: []string{"۵", "۶", "۷", "۹"}, correct: 2},
	{skill: domain.PlacementSkillMemorization, difficulty: 3, prompt: "آیهٔ «فَاذْكُرُونِي أَذْكُرْكُمْ» در کدام سوره است؟",
		options: []string{"بقره", "انفال", "طه", "مائده"}, correct: 0},

	// ── فهم و مفاهیم ──
	{skill: domain.PlacementSkillComprehension, difficulty: 1, prompt: "«الرَّحْمَٰن» به چه معناست؟",
		options: []string{"صاحب رحمت عام برای همهٔ آفریدگان", "خداوند حسابگر", "پادشاه روز جزا", "یکتای بی‌همتا"}, correct: 0},
	{skill: domain.PlacementSkillComprehension, difficulty: 2, prompt: "مفهوم «تزکیه» در قرآن چیست؟",
		options: []string{"پاک‌سازی نفس", "روزه گرفتن", "گردآوری مال", "سجدهٔ طولانی"}, correct: 0},
	{skill: domain.PlacementSkillComprehension, difficulty: 3, prompt: "کدام سوره «قلب قرآن» خوانده می‌شود؟",
		options: []string{"یس", "الرحمن", "کوثر", "ملک"}, correct: 0},
}

// RunPlacement بانک سؤال تعیین‌سطح را فقط در جدول خالی seed می‌کند.
func RunPlacement(db *gorm.DB) error {
	ctx := context.Background()
	var count int64
	if err := db.WithContext(ctx).Model(&domain.PlacementQuestion{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	rows := make([]domain.PlacementQuestion, 0, len(placementBank))
	for i, item := range placementBank {
		rows = append(rows, domain.PlacementQuestion{
			Skill:      item.skill,
			Difficulty: item.difficulty,
			Prompt:     item.prompt,
			Options:    strings.Join(item.options, ","),
			Correct:    item.correct,
			Active:     true,
			SortOrder:  i + 1,
		})
	}
	if err := db.WithContext(ctx).Create(&rows).Error; err != nil {
		return err
	}
	log.Printf("seed: placement question bank ensured (%d questions)", len(rows))
	return nil
}
