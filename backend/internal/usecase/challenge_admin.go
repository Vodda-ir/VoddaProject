package usecase

import (
	"context"
	"errors"
	"math"
	"sort"
	"time"
	"vodda/backend/internal/domain"
)

// SetAdminScore ثبت نظر مستقیم مدیریت ادمین برای یک اثر (۰ تا ۱۰۰).
func (uc *ChallengeUsecase) SetAdminScore(ctx context.Context, challengeID, participantID uint, score int) (*domain.ChallengeParticipant, error) {
	if score < 0 || score > 100 {
		return nil, domain.ErrValidation
	}
	ch, err := uc.challenges.ByID(ctx, challengeID)
	if err != nil {
		return nil, err
	}
	if ch.Status == domain.ChallengeRegistration || ch.Status == domain.ChallengeCanceled || ch.Status == domain.ChallengeFinished {
		return nil, domain.ErrChallengePhase
	}
	p, err := uc.challenges.ParticipantByID(ctx, challengeID, participantID)
	if err != nil {
		return nil, err
	}
	p.AdminScore = score
	if err := uc.challenges.UpdateParticipant(ctx, p); err != nil {
		return nil, err
	}
	return p, nil
}

// SetMySubmissionVisibility تغییر سطح نمایش اثر توسط خودِ شرکت‌کننده — فقط تا
// پایان پنجرهٔ ارسال اثر (مرحلهٔ ثبت‌نام یا در حال اجرا). پس از ورود به رأی‌گیری
// تغییر آن دیگر ممکن نیست تا سطح نمایش وسط داوری جابه‌جا نشود.
func (uc *ChallengeUsecase) SetMySubmissionVisibility(ctx context.Context, challengeID, userID uint, visibility string) (*domain.ChallengeParticipant, error) {
	if !domain.ValidSubmissionVisibility(visibility) {
		return nil, domain.ErrChallengeInvalidVisibility
	}
	ch, err := uc.challenges.ByID(ctx, challengeID)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeRegistration && ch.Status != domain.ChallengeActive {
		return nil, domain.ErrChallengePhase
	}
	p, err := uc.challenges.ParticipantForUser(ctx, challengeID, userID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.ErrChallengeNotParticipant
		}
		return nil, err
	}
	p.Visibility = visibility
	if err := uc.challenges.UpdateParticipant(ctx, p); err != nil {
		return nil, err
	}
	return p, nil
}

// AdminSetParticipantVisibility تعیین دستوری سطح نمایش یک اثر توسط مدیر ادمین
// در هر مرحلهٔ چالش — برای مثال پنهان‌کردن اثر متخلف پس از اعلان نتایج.
func (uc *ChallengeUsecase) AdminSetParticipantVisibility(ctx context.Context, challengeID, participantID uint, visibility string) (*domain.ChallengeParticipant, error) {
	if !domain.ValidSubmissionVisibility(visibility) {
		return nil, domain.ErrChallengeInvalidVisibility
	}
	if _, err := uc.challenges.ByID(ctx, challengeID); err != nil {
		return nil, err
	}
	p, err := uc.challenges.ParticipantByID(ctx, challengeID, participantID)
	if err != nil {
		return nil, err
	}
	p.Visibility = visibility
	if err := uc.challenges.UpdateParticipant(ctx, p); err != nil {
		return nil, err
	}
	return p, nil
}

// ── گزارش تخلف آثار ──

// AdminContentReportRow سطر گزارش تخلف در پنل مدیریت، همراه عنوان چالش و
// اطلاعات دارندهٔ اثرِ گزارش‌شده.
type AdminContentReportRow struct {
	domain.ContentReport
	ChallengeTitle    string `json:"challenge_title"`
	ParticipantUserID uint   `json:"participant_user_id"`
	ParticipantName   string `json:"participant_name"`
}

// publishResult محاسبهٔ کامل نتیجه: امتیاز سه‌منبعی، رتبه‌بندی و پاداش امتیاز.
func (uc *ChallengeUsecase) publishResult(ctx context.Context, ch *domain.Challenge, now time.Time) ([]domain.ChallengeParticipant, error) {
	participants, err := uc.challenges.Participants(ctx, ch.ID)
	if err != nil {
		return nil, err
	}
	counts, err := uc.challenges.VoteCounts(ctx, ch.ID)
	if err != nil {
		return nil, err
	}
	voteOf := make(map[uint]domain.ChallengeVoteCount, len(counts))
	maxAudience, maxJudge := 0, 0
	for _, c := range counts {
		voteOf[c.ParticipantID] = c
		if c.Audience > maxAudience {
			maxAudience = c.Audience
		}
		if c.Judge > maxJudge {
			maxJudge = c.Judge
		}
	}

	type scoredRow struct {
		p     *domain.ChallengeParticipant
		final float64
	}
	rows := make([]scoredRow, 0, len(participants))
	for i := range participants {
		p := &participants[i]
		votes := voteOf[p.ID]
		p.AudienceVotes = votes.Audience
		p.JudgeVotes = votes.Judge
		// امتیاز مخاطبان و داوران نرمال‌شده روی ۱۰۰ نسبت به بیشترین رأی.
		audience := 0.0
		if maxAudience > 0 {
			audience = 100.0 * float64(votes.Audience) / float64(maxAudience)
		}
		judge := 0.0
		if maxJudge > 0 {
			judge = 100.0 * float64(votes.Judge) / float64(maxJudge)
		}
		p.AudienceScore = round1(audience)
		p.JudgeScore = round1(judge)
		p.FinalScore = round1(
			(audience*float64(ch.WeightAudience) +
				judge*float64(ch.WeightJudges) +
				float64(p.AdminScore)*float64(ch.WeightAdmin)) / 100.0,
		)
		rows = append(rows, scoredRow{p: p, final: p.FinalScore})
	}

	// رتبه‌بندی رقابتی: امتیاز برابر = رتبهٔ برابر؛ بعد از آن پرش رتبه.
	sort.SliceStable(rows, func(i, j int) bool {
		if rows[i].final != rows[j].final {
			return rows[i].final > rows[j].final
		}
		return rows[i].p.ID < rows[j].p.ID
	})
	rank := uint(0)
	prevScore := math.MaxFloat64
	for i, row := range rows {
		if row.final != prevScore {
			rank = uint(i + 1)
			prevScore = row.final
		}
		row.p.Rank = rank
		bonus := domain.RankBonusPoints(rank)
		row.p.PointsBonus = bonus
		if err := uc.challenges.UpdateParticipant(ctx, row.p); err != nil {
			return nil, err
		}
		if bonus > 0 {
			if _, err := uc.points.Grant(ctx, row.p.UserID, bonus, domain.PointReasonChallengeRank, ch.ID); err != nil {
				return nil, err
			}
		}
	}

	ch.Status = domain.ChallengeFinished
	ch.PublishedAt = &now
	if err := uc.challenges.ApplyStatusUpdate(ctx, ch, map[string]any{
		"published_at": now,
	}); err != nil {
		return nil, err
	}

	for _, row := range rows {
		body := "کارنامهٔ چالش «" + ch.Title + "» آماده شد؛ رتبهٔ شما: " + faRank(row.p.Rank) + " با امتیاز نهایی " + faNumber1(row.p.FinalScore) + " از ۱۰۰."
		if row.p.PointsBonus > 0 {
			body += " پاداش " + intFa(row.p.PointsBonus) + " امتیاز اینستاقرآن به حساب شما اضافه شد."
		}
		_ = uc.notifs.Create(ctx, &domain.Notification{
			UserID: row.p.UserID, Title: "نتیجهٔ چالش اعلام شد", Body: body,
		})
	}
	return participants, nil
}

// Publish اعلام رسمی نتایج (اقدام مدیر) — از مرحلهٔ داوری.
func (uc *ChallengeUsecase) Publish(ctx context.Context, id uint) (*domain.Challenge, error) {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeJudging {
		return nil, domain.ErrChallengePhase
	}
	if _, err := uc.publishResult(ctx, ch, uc.now()); err != nil {
		return nil, err
	}
	return ch, nil
}

// AdminDetail خوراک کامل مدیریتی: چالش + همهٔ شرکت‌کنندگان با اثر و رأی‌ها.
func (uc *ChallengeUsecase) AdminDetail(ctx context.Context, id uint) (*AdminChallengeDetail, error) {
	ch, err := uc.advance(ctx, id)
	if err != nil {
		return nil, err
	}
	participants, err := uc.challenges.Participants(ctx, id)
	if err != nil {
		return nil, err
	}
	counts, err := uc.challenges.VoteCounts(ctx, id)
	if err != nil {
		return nil, err
	}
	voteOf := make(map[uint]domain.ChallengeVoteCount, len(counts))
	for _, c := range counts {
		voteOf[c.ParticipantID] = c
	}
	detail := &AdminChallengeDetail{Challenge: *ch}
	for i := range participants {
		p := &participants[i]
		row := AdminParticipantRow{
			ChallengeParticipant: *p,
			AudienceVotes:        voteOf[p.ID].Audience,
			JudgeVotes:           voteOf[p.ID].Judge,
		}
		if p.User != nil {
			row.Name = p.User.Name
			row.Mobile = p.User.Mobile
			row.AvatarURL = p.User.AvatarURL
		}
		detail.Participants = append(detail.Participants, row)
	}
	return detail, nil
}

// AdminList فهرست چالش‌ها برای پنل مدیریت (همهٔ وضعیت‌ها).
func (uc *ChallengeUsecase) AdminList(ctx context.Context) ([]AdminChallengeListItem, error) {
	challenges, _, err := uc.challenges.List(ctx, domain.ChallengeFilter{All: true, Limit: 100})
	if err != nil {
		return nil, err
	}
	items := make([]AdminChallengeListItem, 0, len(challenges))
	for i := range challenges {
		ch := &challenges[i]
		count, err := uc.challenges.ParticipantCount(ctx, ch.ID)
		if err != nil {
			return nil, err
		}
		items = append(items, AdminChallengeListItem{Challenge: *ch, ParticipantCount: count})
	}
	return items, nil
}

// AdminStats خلاصهٔ شمار چالش‌ها برای داشبورد مدیریت.
func (uc *ChallengeUsecase) AdminStats(ctx context.Context) (map[string]int64, error) {
	counts, err := uc.challenges.CountByStatus(ctx)
	if err != nil {
		return nil, err
	}
	return map[string]int64{
		"total":        counts[domain.ChallengeRegistration] + counts[domain.ChallengeActive] + counts[domain.ChallengeJudging] + counts[domain.ChallengeFinished],
		"registration": counts[domain.ChallengeRegistration],
		"active":       counts[domain.ChallengeActive],
		"judging":      counts[domain.ChallengeJudging],
		"finished":     counts[domain.ChallengeFinished],
	}, nil
}

// ── سمت کاربر ──

// advance گذرهای خودکار چرخهٔ عمر: پایان مهلت ارسال اثر → مرحلهٔ داوری.
func (uc *ChallengeUsecase) advance(ctx context.Context, id uint) (*domain.Challenge, error) {
	ch, err := uc.challenges.ByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ch.Status == domain.ChallengeActive && ch.SubmissionDeadline != nil && uc.now().After(*ch.SubmissionDeadline) {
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
	}
	return ch, nil
}

// AdminChallengeListItem آیتم فهرست مدیریتی چالش.
type AdminChallengeListItem struct {
	domain.Challenge
	ParticipantCount int64 `json:"participants_count"`
}

// AdminParticipantRow سطر شرکت‌کننده در پنل مدیریت (همراه شمار رأی‌های زنده).
type AdminParticipantRow struct {
	domain.ChallengeParticipant
	AudienceVotes int    `json:"audience_votes"`
	JudgeVotes    int    `json:"judge_votes"`
	Name          string `json:"name"`
	Mobile        string `json:"mobile"`
	AvatarURL     string `json:"avatar_url"`
}

// AdminChallengeDetail خوراک کامل پنل مدیریت.
type AdminChallengeDetail struct {
	domain.Challenge
	Participants []AdminParticipantRow `json:"participants"`
}
