package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"vodda/backend/internal/domain"
)

// ── بند ۴ — آزمون تعیین‌سطح و پروفایل یادگیری ──
//
// سؤال‌ها از بانک seedشده خوانده می‌شوند، پاسخ‌ها همیشه سمت سرور تصحیح
// می‌شوند و کلید درست هرگز به کلاینت نمی‌رسد. هر کاربر حداکثر هر ۷ روز
// یک‌بار می‌تواند آزمون بدهد؛ سطح نهایی روی پروفایل یادگیری او ثبت می‌شود.

// placementSource برچسب منبع سطحی که از آزمون تعیین‌سطح می‌آید.
const placementSource = "placement"

// knownGoals مجموعهٔ رسمی اهداف یادگیری است؛ فرم پروفایل فقط از همین‌ها
// انتخاب می‌کند و مقدار بیرون این مجموعه رد می‌شود.
var knownGoals = map[string]bool{
	"روخوانی":      true,
	"تجوید":        true,
	"حفظ":          true,
	"فهم و مفاهیم": true,
	"مصحف‌خوانی":   true,
	"تلاوت":        true,
}

// maxGoals/maxInterests سقف تعداد اهداف و علاقه‌مندی‌ها با توجه به ستون‌های
// CSV (size:300) است و هر عبارت هم سقف کاراکتری دارد.
const (
	maxGoals           = 10
	maxInterests       = 10
	maxGoalRunes       = 40
	maxInterestRunes   = 60
	maxWeeklyTargetMin = 1440
)

// LearningUsecase serves the placement exam and the learning profile (بند ۴).
type LearningUsecase struct {
	learning domain.LearningRepository
	sessions domain.SessionRepository
}

// NewLearningUsecase builds a LearningUsecase.
func NewLearningUsecase(l domain.LearningRepository, s domain.SessionRepository) *LearningUsecase {
	return &LearningUsecase{learning: l, sessions: s}
}

// PlacementStatusResult پاسخ GET /me/placement است.
type PlacementStatusResult struct {
	Eligible      bool                       `json:"eligible"`
	NextAllowedAt *time.Time                 `json:"next_allowed_at"`
	Questions     []domain.PlacementQuestion `json:"questions"`
	LastAttempt   *domain.PlacementAttempt   `json:"last_attempt"`
}

// PlacementStatus وضعیت آزمون را می‌دهد: اگر کاربر تلاشِ اخیر داشته باشد تا
// پایان پنجرهٔ ۷روزه غیرمجاز است و سؤال‌ها خالی برمی‌گردند.
func (uc *LearningUsecase) PlacementStatus(ctx context.Context, userID uint) (*PlacementStatusResult, error) {
	res := &PlacementStatusResult{}
	if last, err := uc.learning.LatestAttempt(ctx, userID); err == nil && last != nil {
		res.LastAttempt = last
		if next := last.CreatedAt.Add(domain.PlacementRetakeWindow); next.After(time.Now()) {
			res.NextAllowedAt = &next
		}
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}
	res.Eligible = res.NextAllowedAt == nil
	if res.Eligible {
		questions, err := uc.learning.ActiveQuestions(ctx)
		if err != nil {
			return nil, err
		}
		res.Questions = questions
	}
	return res, nil
}

// PlacementAnswer پاسخ کاربر به یک سؤال است.
type PlacementAnswer struct {
	QuestionID uint `json:"question_id"`
	Choice     int  `json:"choice"`
}

// PlacementResult کارنامهٔ تصحیح‌شدهٔ آزمون است.
type PlacementResult struct {
	Level       string              `json:"level"`
	Score       int                 `json:"score"`
	Total       int                 `json:"total"`
	Percent     int                 `json:"percent"`
	SkillScores []domain.SkillScore `json:"skill_scores"`
}

// SubmitPlacement پاسخ‌ها را سمت سرور تصحیح می‌کند، کارنامه را ذخیره و سطح
// پروفایل یادگیری را به‌روز می‌کند. همهٔ سؤال‌های فعال مبنای نمره‌اند؛ سؤال
// بی‌پاسخ غلط حساب می‌شود تا حذف سؤال‌ها نتواند درصد را بالا ببرد و پاسخ‌های
// با شناسهٔ ناشناخته نادیده گرفته می‌شوند (برای سؤال تکراری آخرین انتخاب ملاک است).
func (uc *LearningUsecase) SubmitPlacement(ctx context.Context, userID uint, answers []PlacementAnswer) (*PlacementResult, error) {
	if len(answers) == 0 {
		return nil, domain.ErrValidation
	}
	// قید فاصلهٔ دو آزمون — تلاش زودتر از پنجرهٔ ۷روزه تعارض می‌گیرد.
	if last, err := uc.learning.LatestAttempt(ctx, userID); err == nil && last != nil &&
		last.CreatedAt.Add(domain.PlacementRetakeWindow).After(time.Now()) {
		return nil, domain.ErrConflict
	} else if err != nil && !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}

	questions, err := uc.learning.ActiveQuestions(ctx)
	if err != nil {
		return nil, err
	}
	if len(questions) == 0 {
		return nil, domain.ErrInternal
	}

	choices := make(map[uint]int, len(answers))
	for _, answer := range answers {
		choices[answer.QuestionID] = answer.Choice
	}

	score := 0
	skillOrder := make([]string, 0, 4)
	seenSkills := make(map[string]bool, 4)
	skillTotals := make(map[string]int, 4)
	skillCorrect := make(map[string]int, 4)
	answersJSON := make(map[uint]int, len(answers))
	for _, question := range questions {
		if !seenSkills[question.Skill] {
			seenSkills[question.Skill] = true
			skillOrder = append(skillOrder, question.Skill)
		}
		skillTotals[question.Skill]++
		choice, answered := choices[question.ID]
		if answered {
			answersJSON[question.ID] = choice
		}
		if answered && choice == question.Correct {
			score++
			skillCorrect[question.Skill]++
		}
	}

	total := len(questions)
	percent := score * 100 / total
	skillScores := make([]domain.SkillScore, 0, len(skillOrder))
	for _, skill := range skillOrder {
		skillScore := domain.SkillScore{
			Skill:   skill,
			Correct: skillCorrect[skill],
			Total:   skillTotals[skill],
			Percent: skillCorrect[skill] * 100 / skillTotals[skill],
		}
		skillScores = append(skillScores, skillScore)
	}

	skillPayload, err := json.Marshal(skillScores)
	if err != nil {
		return nil, err
	}
	answersPayload, err := json.Marshal(answersJSON)
	if err != nil {
		return nil, err
	}

	attempt := &domain.PlacementAttempt{
		UserID:      userID,
		Score:       score,
		Total:       total,
		Percent:     percent,
		Level:       domain.LearningLevel(percent),
		SkillScores: string(skillPayload),
		Answers:     string(answersPayload),
	}
	if err := uc.learning.CreateAttempt(ctx, attempt); err != nil {
		return nil, err
	}

	// سطح آزمون روی پروفایل یادگیری کاربر ثبت می‌شود (منبع: placement).
	profile, err := uc.ensureProfile(ctx, userID)
	if err != nil {
		return nil, err
	}
	profile.Level = attempt.Level
	profile.LevelSource = placementSource
	if err := uc.learning.SaveProfile(ctx, profile); err != nil {
		return nil, err
	}

	return &PlacementResult{
		Level:       attempt.Level,
		Score:       score,
		Total:       total,
		Percent:     percent,
		SkillScores: skillScores,
	}, nil
}

// LearningStats آمار جمعی جلسات انجام‌شدهٔ کاربر است (بند ۴).
type LearningStats struct {
	SessionsDone int64 `json:"sessions_done"`
	TotalMinutes int64 `json:"total_minutes"`
}

// LearningReport پاسخ GET /me/learning-profile است: پروفایل + کارنامهٔ اخیر +
// تاریخچه + آمار جلسات.
type LearningReport struct {
	Profile       *domain.LearnerLearningProfile `json:"profile"`
	LatestAttempt *domain.PlacementAttempt       `json:"latest_attempt"`
	History       []domain.PlacementAttempt      `json:"history"`
	Stats         LearningStats                  `json:"stats"`
}

// LearningReport پروفایل یادگیری کاربر را (با ساخت ردیف پیش‌فرض در نبود)
// همراه کارنامهٔ اخیر، تاریخچهٔ ۱۰تایی و آمار جلسات برمی‌گرداند.
func (uc *LearningUsecase) LearningReport(ctx context.Context, userID uint) (*LearningReport, error) {
	profile, err := uc.ensureProfile(ctx, userID)
	if err != nil {
		return nil, err
	}
	report := &LearningReport{Profile: profile, History: []domain.PlacementAttempt{}}
	if last, err := uc.learning.LatestAttempt(ctx, userID); err == nil && last != nil {
		report.LatestAttempt = last
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}
	history, err := uc.learning.AttemptsHistory(ctx, userID, 10)
	if err != nil {
		return nil, err
	}
	report.History = history
	if uc.sessions != nil {
		done, minutes, err := uc.sessions.DoneStats(ctx, userID)
		if err != nil {
			return nil, err
		}
		report.Stats = LearningStats{SessionsDone: done, TotalMinutes: minutes}
	}
	return report, nil
}

// GoalsUpdate ورودی PUT /me/learning-profile است؛ فیلدِ nil یعنی دست‌نخورده
// بماند تا کلاینت بتواند مقدار خالی را هم صریح ذخیره کند.
type GoalsUpdate struct {
	Goals               *[]string
	Interests           *[]string
	WeeklyTargetMinutes *int
}

// UpdateGoals اهداف، علاقه‌مندی‌ها و هدف هفتگی را با اعتبارسنجی صریح ذخیره
// می‌کند؛ منبع سطح (LevelSource) دست‌نخورده می‌ماند و گزارش کامل برمی‌گردد.
func (uc *LearningUsecase) UpdateGoals(ctx context.Context, userID uint, in GoalsUpdate) (*LearningReport, error) {
	profile, err := uc.ensureProfile(ctx, userID)
	if err != nil {
		return nil, err
	}
	if in.Goals != nil {
		clean, err := cleanGoalList(*in.Goals, maxGoals, maxGoalRunes)
		if err != nil {
			return nil, err
		}
		profile.GoalList = clean
		profile.Goals = strings.Join(clean, ",")
	}
	if in.Interests != nil {
		clean, err := cleanFreeList(*in.Interests, maxInterests, maxInterestRunes)
		if err != nil {
			return nil, err
		}
		profile.InterestList = clean
		profile.Interests = strings.Join(clean, ",")
	}
	if in.WeeklyTargetMinutes != nil {
		if *in.WeeklyTargetMinutes < 0 || *in.WeeklyTargetMinutes > maxWeeklyTargetMin {
			return nil, domain.ErrValidation
		}
		profile.WeeklyTargetMinutes = *in.WeeklyTargetMinutes
	}
	if err := uc.learning.SaveProfile(ctx, profile); err != nil {
		return nil, err
	}
	profile.Normalize()
	return uc.LearningReport(ctx, userID)
}

// cleanGoalList ورودی اهداف را به مجموعهٔ رسمی محدود و تکراری‌ها را حذف می‌کند.
func cleanGoalList(values []string, maxCount, maxRunes int) ([]string, error) {
	if len(values) > maxCount {
		return nil, domain.ErrValidation
	}
	clean := make([]string, 0, len(values))
	seen := make(map[string]bool, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if !knownGoals[value] || len([]rune(value)) > maxRunes || seen[value] {
			return nil, domain.ErrValidation
		}
		seen[value] = true
		clean = append(clean, value)
	}
	return clean, nil
}

// cleanFreeList علاقه‌مندی‌های آزاد را تریم و تکراری‌ها را حذف می‌کند.
func cleanFreeList(values []string, maxCount, maxRunes int) ([]string, error) {
	if len(values) > maxCount {
		return nil, domain.ErrValidation
	}
	clean := make([]string, 0, len(values))
	seen := make(map[string]bool, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if len([]rune(value)) > maxRunes || seen[value] {
			return nil, domain.ErrValidation
		}
		seen[value] = true
		clean = append(clean, value)
	}
	return clean, nil
}

// ensureProfile ردیف پروفایل یادگیری کاربر را در نبود، با مقادیر پیش‌فرض می‌سازد.
func (uc *LearningUsecase) ensureProfile(ctx context.Context, userID uint) (*domain.LearnerLearningProfile, error) {
	profile, err := uc.learning.ProfileByUser(ctx, userID)
	if err == nil {
		return profile, nil
	}
	if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}
	profile = &domain.LearnerLearningProfile{UserID: userID}
	if err := uc.learning.SaveProfile(ctx, profile); err != nil {
		return nil, err
	}
	return profile, nil
}
