package domain

import (
	"encoding/json"
	"strings"
	"time"
)

// ── بند ۴ — آزمون تعیین‌سطح و پروفایل یادگیری ──
//
// بانک سؤال تعیین‌سطح در seed (internal/seed/placement.go) نگه‌داری می‌شود و
// پاسخ‌ها همیشه سمت سرور تصحیح می‌شوند؛ ستون Correct هرگز در پاسخ API منتشر
// نمی‌شود. هر کاربر حداکثر هر ۷ روز یک‌بار می‌تواند آزمون بدهد.

// Skill values of the placement question bank.
const (
	PlacementSkillRecitation    = "recitation"
	PlacementSkillTajweed       = "tajweed"
	PlacementSkillMemorization  = "memorization"
	PlacementSkillComprehension = "comprehension"
)

// PlacementRetakeWindow فاصلهٔ مجاز بین دو آزمون تعیین‌سطح است.
const PlacementRetakeWindow = 7 * 24 * time.Hour

// LearningLevel سطح خروجی آزمون تعیین‌سطح را از درصد پاسخ درست می‌سازد:
// ≥۸۵ expert | ≥۷۰ advanced | ≥۵۵ intermediate | ≥۴۰ elementary | بقیه beginner.
func LearningLevel(percent int) string {
	switch {
	case percent >= 85:
		return "expert"
	case percent >= 70:
		return "advanced"
	case percent >= 55:
		return "intermediate"
	case percent >= 40:
		return "elementary"
	default:
		return "beginner"
	}
}

// PlacementQuestion is one multiple-choice question of the placement exam.
// گزینه‌ها بدون ویرگول هستند و به‌صورت CSV در ستون options ذخیره می‌شوند.
type PlacementQuestion struct {
	ID         uint     `gorm:"primaryKey" json:"id"`
	Skill      string   `gorm:"size:20;index" json:"skill"`  // recitation | tajweed | memorization | comprehension
	Difficulty int      `gorm:"default:1" json:"difficulty"` // 1..3
	Prompt     string   `gorm:"size:500" json:"prompt"`
	Options    string   `gorm:"size:1000" json:"-"` // CSV چهار گزینه
	OptionList []string `gorm:"-" json:"options"`
	// Correct ایندکس گزینهٔ درست است و هیچ‌گاه به کلاینت فرستاده نمی‌شود.
	Correct   int  `json:"-"`
	Active    bool `gorm:"default:true" json:"active"`
	SortOrder int  `json:"sort_order"`
}

// Normalize گزینه‌های CSV ذخیره‌شده را برای پاسخ API به لیست تبدیل می‌کند.
func (q *PlacementQuestion) Normalize() {
	if q == nil {
		return
	}
	q.OptionList = nil
	for _, option := range strings.Split(q.Options, ",") {
		if option = strings.TrimSpace(option); option != "" {
			q.OptionList = append(q.OptionList, option)
		}
	}
}

// SkillScore نمرهٔ یک مهارت در کارنامهٔ آزمون تعیین‌سطح است.
type SkillScore struct {
	Skill   string `json:"skill"`
	Correct int    `json:"correct"`
	Total   int    `json:"total"`
	Percent int    `json:"percent"`
}

// PlacementAttempt is one graded run of the placement exam for a user.
type PlacementAttempt struct {
	ID      uint   `gorm:"primaryKey" json:"id"`
	UserID  uint   `gorm:"index" json:"user_id"`
	Score   int    `json:"score"`
	Total   int    `json:"total"`
	Percent int    `json:"percent"`
	Level   string `gorm:"size:20" json:"level"`
	// SkillScores JSON نمرهٔ هر مهارت است که برای API به SkillScoreList باز می‌شود.
	SkillScores    string       `gorm:"size:500" json:"-"`
	SkillScoreList []SkillScore `gorm:"-" json:"skill_scores"`
	// Answers JSON انتخاب کاربر به شکل {"qid": choice} است و خصوصی می‌ماند.
	Answers   string    `gorm:"size:1000" json:"-"`
	CreatedAt time.Time `json:"created_at"`
}

// Normalize JSONهای ذخیره‌شده را برای پاسخ API به ساختار باز می‌کند.
func (a *PlacementAttempt) Normalize() {
	if a == nil {
		return
	}
	a.SkillScoreList = nil
	if payload := strings.TrimSpace(a.SkillScores); payload != "" {
		_ = json.Unmarshal([]byte(payload), &a.SkillScoreList)
	}
}

// LearnerLearningProfile is the per-user learning profile fed by the placement
// exam and the goal form. سطح فقط از آزمون یا فرم دستی تغییر می‌کند.
type LearnerLearningProfile struct {
	ID     uint `gorm:"primaryKey" json:"id"`
	UserID uint `gorm:"uniqueIndex" json:"user_id"`
	// Level آخرین سطح تعیین‌شده از آزمون تعیین‌سطح است.
	Level       string `gorm:"size:20;default:''" json:"level"`
	LevelSource string `gorm:"size:20;default:''" json:"level_source"` // placement | manual
	// Goals/Interests به‌صورت CSV ذخیره می‌شوند و با Normalize باز می‌گردند.
	Goals               string    `gorm:"size:300;default:''" json:"-"`
	GoalList            []string  `gorm:"-" json:"goals"`
	Interests           string    `gorm:"size:300;default:''" json:"-"`
	InterestList        []string  `gorm:"-" json:"interests"`
	WeeklyTargetMinutes int       `gorm:"default:0" json:"weekly_target_minutes"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

// Normalize اهداف و علاقه‌مندی‌های CSV را برای پاسخ API به لیست تبدیل می‌کند.
func (p *LearnerLearningProfile) Normalize() {
	if p == nil {
		return
	}
	p.GoalList = nil
	for _, goal := range strings.Split(p.Goals, ",") {
		if goal = strings.TrimSpace(goal); goal != "" {
			p.GoalList = append(p.GoalList, goal)
		}
	}
	p.InterestList = nil
	for _, interest := range strings.Split(p.Interests, ",") {
		if interest = strings.TrimSpace(interest); interest != "" {
			p.InterestList = append(p.InterestList, interest)
		}
	}
}
