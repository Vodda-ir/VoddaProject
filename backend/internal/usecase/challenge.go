package usecase

import (
	"context"
	"time"

	"vodda/backend/internal/domain"
)

// ChallengeUsecase سامانهٔ چالش‌های قرآنی وُدّا:
//   - فقط مدیر ادمین چالش می‌سازد (با توضیحات اجباری؛ با مقطع صوتی استاد یا فقط توضیح)
//   - رسیدن شمار شرکت‌کنندگان به ظرفیت، چالش را خودکار آغاز می‌کند
//   - شرکت در چالش و کسب رتبه، امتیاز اینستاقرآن می‌دهد
//   - امتیازدهی سه‌منبعی مستقل: رأی مخاطبان، رأی اساتید داور، نظر مدیریت ادمین
//   - رتبه‌های ۱ تا ۵ اعلام و برای همهٔ شرکت‌کنندگان کارنامه ساخته می‌شود
type ChallengeUsecase struct {
	challenges domain.ChallengeRepository
	points     domain.PointRepository
	users      domain.UserRepository
	notifs     domain.NotificationRepository
	now        func() time.Time // قابل تزریق برای تست
}

// NewChallengeUsecase اتصال کابل‌های سامانهٔ چالش.
func NewChallengeUsecase(
	challenges domain.ChallengeRepository,
	points domain.PointRepository,
	users domain.UserRepository,
	notifs domain.NotificationRepository,
) *ChallengeUsecase {
	return &ChallengeUsecase{
		challenges: challenges,
		points:     points,
		users:      users,
		notifs:     notifs,
		now:        time.Now,
	}
}

// WithClock زمان را تزریق می‌کند (تست‌ها).
func (uc *ChallengeUsecase) WithClock(now func() time.Time) *ChallengeUsecase {
	uc.now = now
	return uc
}

// ── ورودی‌ها ──

// ChallengeInput ساخت/ویرایش چالش توسط مدیر ادمین.
type ChallengeInput struct {
	Title            string
	Description      string
	Mode             domain.ChallengeMode
	AudioURL         string
	AudioTeacherName string
	Capacity         int
	DurationHours    int
	VotingHours      int
	WeightAudience   int
	WeightJudges     int
	WeightAdmin      int
	// BannerVisible اختیاری (nil = بدون تغییر) — بنر خانه؛ فقط در ویرایش اعمال می‌شود.
	BannerVisible *bool
}

const (
	defaultDurationHours = 72
	defaultVotingHours   = 48
	minCapacity          = 2
	maxCapacity          = 500
	minDurationHours     = 1
	maxDurationHours     = 24 * 30
	minVotingHours       = 1
	maxVotingHours       = 24 * 14
)

// normalize مقادیر پیش‌فرض و سقف‌های منطقی را اعمال می‌کند.
func (in *ChallengeInput) normalize() error {
	in.Title = trimSpace(in.Title)
	in.Description = trimSpace(in.Description)
	in.AudioTeacherName = trimSpace(in.AudioTeacherName)
	in.AudioURL = trimSpace(in.AudioURL)
	if in.Title == "" || in.Description == "" {
		return domain.ErrValidation
	}
	if in.Mode != domain.ChallengeModeAudio && in.Mode != domain.ChallengeModeDescription {
		in.Mode = domain.ChallengeModeDescription
	}
	if in.Mode == domain.ChallengeModeAudio && in.AudioURL == "" {
		return domain.ErrValidation // مقطع صوتی برای حالت صوتی الزامی است
	}
	if in.Mode == domain.ChallengeModeDescription {
		in.AudioURL = ""
	}
	if in.Capacity < minCapacity || in.Capacity > maxCapacity {
		return domain.ErrValidation
	}
	if in.DurationHours == 0 {
		in.DurationHours = defaultDurationHours
	}
	if in.VotingHours == 0 {
		in.VotingHours = defaultVotingHours
	}
	if in.DurationHours < minDurationHours || in.DurationHours > maxDurationHours ||
		in.VotingHours < minVotingHours || in.VotingHours > maxVotingHours {
		return domain.ErrValidation
	}
	// وزن‌ها سه منبع مستقل امتیازدهی‌اند؛ مجموع باید ۱۰۰ باشد. ۰ همه = پیش‌فرض ۴۰/۴۰/۲۰.
	total := in.WeightAudience + in.WeightJudges + in.WeightAdmin
	if total == 0 {
		in.WeightAudience, in.WeightJudges, in.WeightAdmin = 40, 40, 20
	} else if total != 100 || in.WeightAudience < 0 || in.WeightJudges < 0 || in.WeightAdmin < 0 {
		return domain.ErrValidation
	}
	return nil
}

// ── دسترسی مدیر ادمین ──

// Create چالش تازهٔ مدیر را در وضعیت ثبت‌نام می‌سازد.
func (uc *ChallengeUsecase) Create(ctx context.Context, adminID uint, in ChallengeInput) (*domain.Challenge, error) {
	if err := in.normalize(); err != nil {
		return nil, err
	}
	ch := &domain.Challenge{
		Title:            in.Title,
		Description:      in.Description,
		Mode:             in.Mode,
		AudioURL:         in.AudioURL,
		AudioTeacherName: in.AudioTeacherName,
		Capacity:         in.Capacity,
		DurationHours:    in.DurationHours,
		VotingHours:      in.VotingHours,
		WeightAudience:   in.WeightAudience,
		WeightJudges:     in.WeightJudges,
		WeightAdmin:      in.WeightAdmin,
		Status:           domain.ChallengeRegistration,
		CreatedBy:        adminID,
	}
	if err := uc.challenges.Create(ctx, ch); err != nil {
		return nil, err
	}
	return ch, nil
}

// Update ویرایش چالش — فقط در مرحلهٔ ثبت‌نام.
func (uc *ChallengeUsecase) Update(ctx context.Context, id uint, in ChallengeInput) (*domain.Challenge, error) {
	if err := in.normalize(); err != nil {
		return nil, err
	}
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeRegistration {
		return nil, domain.ErrChallengePhase
	}
	ch.Title = in.Title
	ch.Description = in.Description
	ch.Mode = in.Mode
	ch.AudioURL = in.AudioURL
	ch.AudioTeacherName = in.AudioTeacherName
	ch.Capacity = in.Capacity
	ch.DurationHours = in.DurationHours
	ch.VotingHours = in.VotingHours
	ch.WeightAudience = in.WeightAudience
	ch.WeightJudges = in.WeightJudges
	ch.WeightAdmin = in.WeightAdmin
	// بنر خانه اختیاری است — فقط وقتی در درخواست آمده باشد تغییر می‌کند.
	if in.BannerVisible != nil {
		ch.BannerVisible = *in.BannerVisible
	}
	if err := uc.challenges.Update(ctx, ch); err != nil {
		return nil, err
	}
	return ch, nil
}

// SetBannerVisible خاموش/روشن‌کردن کارت چالش در صفحهٔ اصلی — بدون محدودیت فاز،
// چون نمایش بنر ارتباطی به مرحلهٔ چالش ندارد (حتی نتایج منتشرشده ممکن است
// تبلیغ شود). مقدار تازه را برمی‌گرداند.
func (uc *ChallengeUsecase) SetBannerVisible(ctx context.Context, id uint, visible bool) (*domain.Challenge, error) {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.BannerVisible == visible {
		return ch, nil
	}
	if err := uc.challenges.ApplyStatusUpdate(ctx, ch, map[string]any{"banner_visible": visible}); err != nil {
		return nil, err
	}
	ch.BannerVisible = visible
	return ch, nil
}

// Delete حذف کامل چالش در هر وضعیت (ثبت‌نام/در حال اجرا/رأی‌گیری/پایان/لغوشده)
// — تصمیم صریح مدیر. پیش از پاک‌سازی، امتیاز ثبت‌نامِ همهٔ شرکت‌کنندگان دقیقاً
// مثل لغو بازگردانده می‌شود (پاداش رتبهٔ چالش پایان‌یافته دست‌نخورده می‌ماند؛
// حذف یعنی پاک‌کردن آگاهانهٔ کل کارنامه) و شرکت‌کنندگان مطلع می‌شوند؛ سپس اعضا،
// رأی‌ها و خود چالش با هم پاک می‌شوند.
func (uc *ChallengeUsecase) Delete(ctx context.Context, id uint) error {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return err
	}
	// بازگشت امتیاز مشارکت — فقط برای هر کس که امتیازِ عضویت گرفته باشد.
	participants, err := uc.challenges.Participants(ctx, id)
	if err != nil {
		return err
	}
	for _, p := range participants {
		if p.PointsJoin <= 0 {
			continue
		}
		if _, gerr := uc.points.Grant(ctx, p.UserID, -domain.PointsChallengeJoin, domain.PointReasonChallengeJoinRefund, id); gerr == nil {
			p.PointsJoin = 0
			_ = uc.challenges.UpdateParticipant(ctx, &p)
		}
	}
	uc.notifyParticipants(ctx, id, "چالش حذف شد",
		"چالش «"+ch.Title+"» توسط مدیریت حذف شد؛ امتیاز ثبت‌نام شما بازگردانده شد.")
	if err := uc.challenges.PurgeParticipants(ctx, id); err != nil {
		return err
	}
	return uc.challenges.Delete(ctx, id)
}

// Cancel لغو چالش در هر مرحلهٔ پیش از اعلام نتایج: شرکت‌کنندگان مطلع و امتیاز
// ثبت‌نامِ اینستاقرآنشان (۱۰ امتیاز) بازگردانده می‌شود.
func (uc *ChallengeUsecase) Cancel(ctx context.Context, id uint) (*domain.Challenge, error) {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeRegistration &&
		ch.Status != domain.ChallengeActive &&
		ch.Status != domain.ChallengeJudging {
		return nil, domain.ErrChallengePhase
	}
	ch.Status = domain.ChallengeCanceled
	if err := uc.challenges.ApplyStatusUpdate(ctx, ch, map[string]any{
		"submission_deadline": nil,
		"voting_deadline":     nil,
	}); err != nil {
		return nil, err
	}

	// بازگشت امتیاز مشارکت — فقط برای هر کس که امتیازِ عضویت گرفته باشد.
	participants, err := uc.challenges.Participants(ctx, id)
	if err != nil {
		return nil, err
	}
	for _, p := range participants {
		if p.PointsJoin <= 0 {
			continue
		}
		if _, gerr := uc.points.Grant(ctx, p.UserID, -domain.PointsChallengeJoin, domain.PointReasonChallengeJoinRefund, id); gerr == nil {
			p.PointsJoin = 0
			_ = uc.challenges.UpdateParticipant(ctx, &p)
		}
	}
	uc.notifyParticipants(ctx, id, "چالش لغو شد",
		"چالش «"+ch.Title+"» توسط مدیریت لغو شد؛ امتیاز ثبت‌نام شما بازگردانده شد.")
	return ch, nil
}

// Restore بازگشایی چالش لغوشده به مرحلهٔ ثبت‌نام — ظرفیت آزاد و چرخه از نو.
func (uc *ChallengeUsecase) Restore(ctx context.Context, id uint) (*domain.Challenge, error) {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeCanceled {
		return nil, domain.ErrChallengePhase
	}
	ch.Status = domain.ChallengeRegistration
	ch.StartedAt = nil
	ch.SubmissionDeadline = nil
	ch.VotingDeadline = nil
	if err := uc.challenges.ApplyStatusUpdate(ctx, ch, map[string]any{
		"started_at":          nil,
		"submission_deadline": nil,
		"voting_deadline":     nil,
	}); err != nil {
		return nil, err
	}
	return ch, nil
}

// Start آغاز دستوری چالش پیش از تکمیل ظرفیت (اختیار مدیر).
func (uc *ChallengeUsecase) Start(ctx context.Context, id uint) (*domain.Challenge, error) {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeRegistration {
		return nil, domain.ErrChallengePhase
	}
	now := uc.now()
	deadline := now.Add(time.Duration(ch.DurationHours) * time.Hour)
	ch.Status = domain.ChallengeActive
	ch.StartedAt = &now
	ch.SubmissionDeadline = &deadline
	if err := uc.challenges.ApplyStatusUpdate(ctx, ch, map[string]any{
		"started_at":          now,
		"submission_deadline": deadline,
	}); err != nil {
		return nil, err
	}
	uc.notifyParticipants(ctx, id, "چالش آغاز شد",
		"چالش «"+ch.Title+"» آغاز شد؛ مهلت ارسال اثر تا پایان "+faHourCount(ch.DurationHours)+" آینده است.")
	return ch, nil
}

// ToJudging ورود دستوری به مرحلهٔ داوری (پایان مهلت ارسال اثر زودتر از موعد).
func (uc *ChallengeUsecase) ToJudging(ctx context.Context, id uint) (*domain.Challenge, error) {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeActive {
		return nil, domain.ErrChallengePhase
	}
	now := uc.now()
	voting := now.Add(time.Duration(ch.VotingHours) * time.Hour)
	ch.Status = domain.ChallengeJudging
	ch.VotingDeadline = &voting
	if err := uc.challenges.ApplyStatusUpdate(ctx, ch, map[string]any{
		"voting_deadline": voting,
	}); err != nil {
		return nil, err
	}
	uc.notifyParticipants(ctx, id, "رأی‌گیری چالش آغاز شد",
		"در چالش «"+ch.Title+"» می‌توانید به اثرهای دیگران رأی بدهید.")
	return ch, nil
}
