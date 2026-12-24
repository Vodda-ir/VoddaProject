package usecase

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"vodda/backend/internal/domain"
)

// TeacherUsecase handles teacher discovery and self-management.
type TeacherUsecase struct {
	teachers domain.TeacherRepository
	reviews  domain.ReviewRepository
	users    domain.UserRepository
	notifs   domain.NotificationRepository
	// sessions برای آمار زندهٔ پروفایل عمومی استاد (نرخ تکمیل — بند ۵).
	sessions domain.SessionRepository
}

// NewTeacherUsecase builds a TeacherUsecase.
func NewTeacherUsecase(t domain.TeacherRepository, r domain.ReviewRepository, u domain.UserRepository) *TeacherUsecase {
	return &TeacherUsecase{teachers: t, reviews: r, users: u}
}

// WithNotifier wires the optional notification repo used for live admin events.
func (uc *TeacherUsecase) WithNotifier(n domain.NotificationRepository) *TeacherUsecase {
	uc.notifs = n
	return uc
}

// WithSessions wires the optional session repository used by the public
// profile stats (نرخ تکمیل جلسات — بند ۵).
func (uc *TeacherUsecase) WithSessions(s domain.SessionRepository) *TeacherUsecase {
	uc.sessions = s
	return uc
}

// Search returns approved, verified and available teachers matching the public filter.
func (uc *TeacherUsecase) Search(ctx context.Context, f domain.TeacherFilter) ([]domain.Teacher, int64, error) {
	f.Status = domain.TeacherApproved
	f.PublicOnly = true
	return uc.teachers.List(ctx, f)
}

// Get returns a public teacher profile. Pending, rejected, disabled or unavailable
// profiles are intentionally indistinguishable from missing records.
func (uc *TeacherUsecase) Get(ctx context.Context, id uint) (*domain.Teacher, []domain.Review, error) {
	t, err := uc.teachers.ByID(ctx, id)
	if err != nil {
		return nil, nil, err
	}
	if !publicTeacher(t) {
		return nil, nil, domain.ErrNotFound
	}
	activeServices := make([]domain.Service, 0, len(t.Services))
	for _, service := range t.Services {
		if service.Active {
			activeServices = append(activeServices, service)
		}
	}
	t.Services = activeServices

	reviews, err := uc.reviews.ForTeacher(ctx, id)
	if err != nil {
		return nil, nil, err
	}
	return t, reviews, nil
}

// RatingBreakdown is the public multi-factor profile block (بند ۶) shown on
// the teacher page. Rounding keeps the API stable for the app's star bars.
type RatingBreakdown struct {
	Quality      float64 `json:"quality"`
	Punctuality  float64 `json:"punctuality"`
	Interaction  float64 `json:"interaction"`
	RatedFactors int64   `json:"rated_factors"`
}

// RatingBreakdownOf computes the factor averages for one teacher. A profile
// with no factor-rated reviews returns zeros with RatedFactors=0 so the client
// can hide the block instead of showing misleading zeros.
func (uc *TeacherUsecase) RatingBreakdownOf(ctx context.Context, teacherID uint) (*RatingBreakdown, error) {
	quality, punctuality, interaction, count, err := uc.reviews.FactorAverages(ctx, teacherID)
	if err != nil {
		return nil, err
	}
	return &RatingBreakdown{
		Quality:      quality,
		Punctuality:  punctuality,
		Interaction:  interaction,
		RatedFactors: count,
	}, nil
}

// TeacherProfileStats بلوک آمار زندهٔ پروفایل عمومی استاد (بند ۵) است؛ هیچ‌کدام
// از این مقادیر ذخیره نمی‌شوند و در هر درخواست از روی رکوردها محاسبه می‌شوند.
type TeacherProfileStats struct {
	FactorAverages RatingBreakdown `json:"factor_averages"`
	MemberSince    time.Time       `json:"member_since"`
	// CompletionRate درصد جلساتِ انجام‌شده از کل چرخهٔ فعال (pending/confirmed/
	// done) است؛ awaiting_payment و canceled کنار گذاشته می‌شوند و بدون جلسه صفر است.
	CompletionRate int `json:"completion_rate"`
}

// ProfileStats آمار پروفایل عمومی استاد را می‌سازد: میانگین عوامل (تا یک رقم
// اعشار، بدون ردیف‌های بدون نمره)، تاریخ عضویت و نرخ تکمیل جلسات.
func (uc *TeacherUsecase) ProfileStats(ctx context.Context, t *domain.Teacher) (*TeacherProfileStats, error) {
	if t == nil {
		return nil, domain.ErrNotFound
	}
	quality, punctuality, interaction, _, err := uc.reviews.FactorAverages(ctx, t.ID)
	if err != nil {
		return nil, err
	}
	stats := &TeacherProfileStats{
		FactorAverages: RatingBreakdown{
			Quality:     round1(quality),
			Punctuality: round1(punctuality),
			Interaction: round1(interaction),
		},
		MemberSince: t.CreatedAt,
	}
	if uc.sessions != nil {
		done, considered, err := uc.sessions.CompletionStats(ctx, t.ID)
		if err != nil {
			return nil, err
		}
		if considered > 0 {
			stats.CompletionRate = int(done * 100 / considered)
		}
	}
	return stats, nil
}

// (گردکردن تا یک رقم اعشار با round1 مشترک در challenge.go انجام می‌شود.)

// Mine returns the teacher profile owned by the user. It never auto-approves or
// auto-creates a profile; onboarding must go through BecomeTeacher and admin review.
func (uc *TeacherUsecase) Mine(ctx context.Context, userID uint) (*domain.Teacher, error) {
	return uc.teacherForUser(ctx, userID)
}

// MyWorkTimes returns the work times for the calling teacher.
func (uc *TeacherUsecase) MyWorkTimes(ctx context.Context, userID uint) ([]domain.WorkTime, error) {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	return uc.teachers.WorkTimes(ctx, t.ID)
}

// UpdateMine updates editable teacher fields while preserving moderation state.
func (uc *TeacherUsecase) UpdateMine(ctx context.Context, userID uint, in BecomeTeacherInput) (*domain.Teacher, error) {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	if err := validateTeacherProfileInput(in); err != nil {
		return nil, err
	}

	if value := strings.TrimSpace(in.Tag); value != "" {
		t.Tag = value
	}
	if value := strings.TrimSpace(in.Field); value != "" {
		t.Field = value
	}
	if value := strings.TrimSpace(in.Level); value != "" {
		t.Level = value
	}
	if value := strings.TrimSpace(in.City); value != "" {
		t.City = value
	}
	if value := strings.TrimSpace(in.Bio); value != "" {
		t.Bio = value
	}
	if len(in.Skills) > 0 {
		clean := make([]string, 0, len(in.Skills))
		for _, skill := range in.Skills {
			if value := strings.TrimSpace(skill); value != "" {
				clean = append(clean, value)
			}
		}
		t.Skills = strings.Join(clean, ",")
	}
	if in.Price30 > 0 {
		t.Price30 = in.Price30
	}
	if in.Price60 > 0 {
		t.Price60 = in.Price60
	}
	// ── بند ۵ — پروفایل استاد نسخهٔ دو ── فیلدهای خالی مقدار قبلی را نگه
	// می‌دارند (همان سبک سایر فیلدها) و اعتبارسنجی در validateTeacherProfileInput است.
	if value := strings.TrimSpace(in.Education); value != "" {
		t.Education = value
	}
	if len(in.Certificates) > 0 {
		clean := make([]string, 0, len(in.Certificates))
		for _, item := range in.Certificates {
			if value := strings.TrimSpace(item); value != "" {
				clean = append(clean, value)
			}
		}
		t.Certificates = strings.Join(clean, ",")
	}
	if in.ExperienceYears > 0 {
		t.ExperienceYears = in.ExperienceYears
	}
	if len(in.Languages) > 0 {
		clean := make([]string, 0, len(in.Languages))
		for _, item := range in.Languages {
			if value := strings.TrimSpace(item); value != "" {
				clean = append(clean, value)
			}
		}
		t.Languages = strings.Join(clean, ",")
	}
	if value := strings.TrimSpace(in.IntroVideoURL); value != "" {
		t.IntroVideoURL = value
	}
	if value := strings.TrimSpace(in.TeachingStyle); value != "" {
		t.TeachingStyle = value
	}
	if in.Available != nil {
		t.Available = *in.Available
	}
	// کلیدهای سریع داشبورد استاد — جلسهٔ فوری و جلسات رایگان. این دو فیلد
	// قبلاً از ورودی خوانده می‌شدند اما هرگز روی رکورد اعمال نمی‌شدند و
	// سوییچ‌ها پس از خروج از داشبورد به حالت قبل برمی‌گشتند.
	if in.InstantEnabled != nil {
		t.InstantEnabled = *in.InstantEnabled
	}
	if in.FreeEnabled != nil {
		t.FreeEnabled = *in.FreeEnabled
	}
	if err := uc.teachers.Update(ctx, t); err != nil {
		return nil, err
	}
	return t, nil
}

// ResubmitMine returns a previously rejected teacher profile to the moderation
// queue. This closes the dead end where a rejected teacher could edit their
// profile but had no way to actually request a re-review. The profile must
// still satisfy the minimal public bar (bio and a positive 30-minute price);
// admins are notified so the resubmission is not silently missed.
func (uc *TeacherUsecase) ResubmitMine(ctx context.Context, userID uint) (*domain.Teacher, error) {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	if t.Status != domain.TeacherRejected {
		return nil, domain.ErrConflict
	}
	if strings.TrimSpace(t.Bio) == "" || t.Price30 <= 0 {
		return nil, domain.ErrValidation
	}
	t.Status = domain.TeacherPending
	t.Verified = false
	if err := uc.teachers.Update(ctx, t); err != nil {
		return nil, err
	}
	name := ""
	if t.User != nil {
		name = strings.TrimSpace(t.User.Name)
	}
	if name == "" {
		name = "کاربر #" + strconv.FormatUint(uint64(t.UserID), 10)
	}
	NotifyAdminsTyped(ctx, uc.notifs, uc.users, "teachers", "ارسال دوبارهٔ پروفایل استادی",
		"«"+name+"» پس از اصلاح، پروفایل خود را دوباره برای بررسی ارسال کرد. لطفاً در بخش مدیریت اساتید پیگیری کنید.")
	return t, nil
}

// ── official catalog ──

func (uc *TeacherUsecase) teacherForUser(ctx context.Context, userID uint) (*domain.Teacher, error) {
	t, err := uc.teachers.ByUserID(ctx, userID)
	if errors.Is(err, domain.ErrNotFound) {
		return nil, domain.ErrTeacherProfileRequired
	}
	return t, err
}

// publicTeacher decides whether a profile is publicly viewable. Offline
// (available=false) teachers remain viewable — the UI marks them with a
// blinking red light — while booking and فراخوان guard availability separately.
func publicTeacher(t *domain.Teacher) bool {
	return t != nil && t.Status == domain.TeacherApproved && t.Verified && t.User != nil && t.User.Active
}

func validateTeacherProfileInput(in BecomeTeacherInput) error {
	if len([]rune(strings.TrimSpace(in.Field))) > 60 ||
		len([]rune(strings.TrimSpace(in.Tag))) > 60 ||
		len([]rune(strings.TrimSpace(in.Level))) > 30 ||
		len([]rune(strings.TrimSpace(in.City))) > 80 ||
		len([]rune(strings.TrimSpace(in.Bio))) > 1000 ||
		in.Price30 < 0 || in.Price60 < 0 || in.Price30 > 1_000_000_000 || in.Price60 > 1_000_000_000 ||
		len(in.Skills) > 20 {
		return domain.ErrValidation
	}
	for _, skill := range in.Skills {
		if len([]rune(strings.TrimSpace(skill))) > 50 {
			return domain.ErrValidation
		}
	}
	// ── بند ۵ — پروفایل استاد نسخهٔ دو ── سقف طول‌ها، سابقهٔ ۰..۷۰، زبان‌های
	// حداکثر ۱۲کاراکتری و لینک ویدیوی معرفی که فقط https مجاز است.
	if len([]rune(strings.TrimSpace(in.Education))) > 255 ||
		len([]rune(strings.TrimSpace(in.TeachingStyle))) > 500 ||
		len(in.Certificates) > 20 || len(in.Languages) > 8 ||
		in.ExperienceYears < 0 || in.ExperienceYears > 70 {
		return domain.ErrValidation
	}
	for _, item := range in.Certificates {
		if len([]rune(strings.TrimSpace(item))) > 100 {
			return domain.ErrValidation
		}
	}
	for _, item := range in.Languages {
		if len([]rune(strings.TrimSpace(item))) > 12 {
			return domain.ErrValidation
		}
	}
	if value := strings.TrimSpace(in.IntroVideoURL); value != "" {
		if !strings.HasPrefix(value, "https://") || len([]rune(value)) > 255 {
			return domain.ErrValidation
		}
	}
	return nil
}
