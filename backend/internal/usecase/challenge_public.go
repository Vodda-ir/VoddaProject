package usecase

import (
	"context"
	"errors"
	"sort"
	"vodda/backend/internal/domain"
)

// ChallengeListItem آیتم فهرست عمومی چالش.
type ChallengeListItem struct {
	domain.Challenge
	ParticipantCount int64 `json:"participants_count"`
	Joined           bool  `json:"joined"`
}

// PublicList فهرست چالش‌های قابل نمایش با وضعیت عضویت کاربر جاری — با
// bannerVisibleOnly فقط چالش‌های دارای بنرِ خانهٔ روشن برمی‌گردند.
func (uc *ChallengeUsecase) PublicList(ctx context.Context, userID uint, bannerVisibleOnly bool) ([]ChallengeListItem, error) {
	challenges, _, err := uc.challenges.List(ctx, domain.ChallengeFilter{Limit: 100, BannerVisibleOnly: bannerVisibleOnly})
	if err != nil {
		return nil, err
	}
	items := make([]ChallengeListItem, 0, len(challenges))
	for i := range challenges {
		ch := &challenges[i]
		count, err := uc.challenges.ParticipantCount(ctx, ch.ID)
		if err != nil {
			return nil, err
		}
		joined := false
		if userID > 0 {
			if _, perr := uc.challenges.ParticipantForUser(ctx, ch.ID, userID); perr == nil {
				joined = true
			}
		}
		items = append(items, ChallengeListItem{Challenge: *ch, ParticipantCount: count, Joined: joined})
	}
	return items, nil
}

// SubmissionView اثر یک شرکت‌کننده برای نمایش در رأی‌گیری و نمایشگاه آثار.
type SubmissionView struct {
	ParticipantID uint   `json:"participant_id"`
	UserID        uint   `json:"user_id"`
	Name          string `json:"name"`
	AvatarURL     string `json:"avatar_url"`
	Visibility    string `json:"visibility"`
	Text          string `json:"text"`
	AudioURL      string `json:"audio_url"`
	// Hidden یعنی محتوای اثر از بینندهٔ جاری پنهان شده (اثرِ judges_only پس از
	// اعلان نتایج برای بینندهٔ غیرمجاز)؛ متن و صوت در این حالت خالی می‌آیند.
	Hidden        bool `json:"hidden,omitempty"`
	AudienceVotes int  `json:"audience_votes"`
	JudgeVotes    int  `json:"judge_votes"`
	MyVote        bool `json:"my_vote"`
	Rank          uint `json:"rank,omitempty"`
}

// ChallengeDetail خوراک صفحهٔ جزئیات چالش برای کاربر.
type ChallengeDetail struct {
	Challenge        domain.Challenge             `json:"challenge"`
	ParticipantCount int64                        `json:"participants_count"`
	Joined           bool                         `json:"joined"`
	MyParticipant    *domain.ChallengeParticipant `json:"my_participant,omitempty"`
	Submissions      []SubmissionView             `json:"submissions,omitempty"`
}

// PublicDetail جزئیات چالش؛ از مرحلهٔ داوری اثرها با شمار رأی‌ها نمایش داده می‌شود.
// پس از اعلان نتایج، اثرهای judges_only برای بینندگان غیرمجاز بدون محتوا می‌آیند
// (نگاه کنید به redactSubmission).
func (uc *ChallengeUsecase) PublicDetail(ctx context.Context, challengeID, userID uint, viewerIsAdmin bool) (*ChallengeDetail, error) {
	ch, err := uc.advance(ctx, challengeID)
	if err != nil {
		return nil, err
	}
	count, err := uc.challenges.ParticipantCount(ctx, challengeID)
	if err != nil {
		return nil, err
	}
	detail := &ChallengeDetail{Challenge: *ch, ParticipantCount: count}
	if userID > 0 {
		if p, perr := uc.challenges.ParticipantForUser(ctx, challengeID, userID); perr == nil {
			detail.Joined = true
			detail.MyParticipant = p
		}
	}
	if ch.Status == domain.ChallengeJudging || ch.Status == domain.ChallengeFinished {
		participants, err := uc.challenges.Participants(ctx, challengeID)
		if err != nil {
			return nil, err
		}
		counts, err := uc.challenges.VoteCounts(ctx, challengeID)
		if err != nil {
			return nil, err
		}
		voteOf := make(map[uint]domain.ChallengeVoteCount, len(counts))
		for _, c := range counts {
			voteOf[c.ParticipantID] = c
		}
		var myVotes map[uint]bool
		if userID > 0 {
			myVotes = make(map[uint]bool)
			ids, err := uc.challenges.MyVotes(ctx, challengeID, userID)
			if err == nil {
				for _, id := range ids {
					myVotes[id] = true
				}
			}
		}
		// قانون پالایش اثرهای «فقط داوران»:
		//
		//   - در مرحلهٔ رأی‌گیری (judging) رفتار فعلی حفظ می‌شود و هیچ اثری پنهان
		//     نمی‌شود؛ رأی‌دهندگان برای قضاوت باید متن و صدای اثر را ببینند.
		//   - پس از اعلان نتایج (finished) اثرهایی که visibility=judges_only دارند
		//     فقط برای مالک اثر، مدیر ادمین و داور همان چالش با محتوای کامل نمایش
		//     داده می‌شوند؛ برای بقیه، متن و صوت خالی می‌شود.
		hideContent := ch.Status == domain.ChallengeFinished
		var isJudge bool
		var judgeChecked bool
		for i := range participants {
			p := &participants[i]
			view := SubmissionView{
				ParticipantID: p.ID,
				UserID:        p.UserID,
				Visibility:    p.Visibility,
				Text:          p.SubmissionText,
				AudioURL:      p.SubmissionAudioURL,
				AudienceVotes: voteOf[p.ID].Audience,
				JudgeVotes:    voteOf[p.ID].Judge,
				Rank:          p.Rank,
			}
			if p.User != nil {
				view.Name = p.User.Name
				view.AvatarURL = p.User.AvatarURL
			}
			if hideContent && p.Visibility == domain.SubmissionVisibilityJudgesOnly {
				if !judgeChecked {
					// داوریِ بیننده فقط یک‌بار برای کل فهرست بررسی می‌شود.
					isJudge, _ = uc.challenges.IsJudgeOfChallenge(ctx, challengeID, userID)
					judgeChecked = true
				}
				if hidden := uc.redactSubmission(p, userID, viewerIsAdmin, isJudge); hidden {
					view.Text = ""
					view.AudioURL = ""
					view.Hidden = true
				}
			}
			if myVotes != nil {
				view.MyVote = myVotes[p.ID]
			}
			detail.Submissions = append(detail.Submissions, view)
		}
	}
	return detail, nil
}

// redactSubmission مشخص می‌کند آیا محتوای اثر برای بینندهٔ جاری باید پنهان شود.
// مالک اثر، مدیر ادمین و داور همان چالش همیشه محتوا را کامل می‌بینند.
func (uc *ChallengeUsecase) redactSubmission(p *domain.ChallengeParticipant, viewerID uint, viewerIsAdmin, viewerIsJudge bool) bool {
	if viewerIsAdmin || p.UserID == viewerID || viewerIsJudge {
		return false
	}
	return true
}

// Join ثبت‌نام در چالش؛ رسیدن به ظرفیت چالش را خودکار آغاز می‌کند و
// امتیاز مشارکت اینستاقرآن به کاربر داده می‌شود. پارامتر visibility سطح نمایش
// اثر را هنگام ثبت‌نام تعیین می‌کند (خالی = public؛ مقدار نامعتبر خطا می‌دهد).
func (uc *ChallengeUsecase) Join(ctx context.Context, challengeID, userID uint, visibility string) (*domain.ChallengeParticipant, bool, error) {
	if visibility == "" {
		visibility = domain.SubmissionVisibilityPublic
	}
	if !domain.ValidSubmissionVisibility(visibility) {
		return nil, false, domain.ErrChallengeInvalidVisibility
	}
	ch, participant, started, err := uc.challenges.JoinChallenge(ctx, challengeID, userID, visibility, uc.now())
	if err != nil {
		return nil, false, err
	}
	if _, perr := uc.points.Grant(ctx, userID, domain.PointsChallengeJoin, domain.PointReasonChallengeJoin, challengeID); perr != nil {
		return nil, started, perr
	}
	// امتیاز مشارکت را روی سطر شرکت‌کننده هم ثبت می‌کنیم (کارنامهٔ پایدار).
	if p, perr := uc.challenges.ParticipantForUser(ctx, challengeID, userID); perr == nil {
		p.PointsJoin = domain.PointsChallengeJoin
		_ = uc.challenges.UpdateParticipant(ctx, p)
	}
	if started {
		uc.notifyParticipants(ctx, challengeID, "چالش با تکمیل ظرفیت آغاز شد",
			"چالش «"+ch.Title+"» با رسیدن به ظرفیت آغاز شد؛ مهلت ارسال اثر تا پایان "+faHourCount(ch.DurationHours)+" آینده است.")
	}
	return participant, started, nil
}

// Submit ارسال اثر (متن و/یا صوت) در مرحلهٔ اجرا و پیش از مهلت.
func (uc *ChallengeUsecase) Submit(ctx context.Context, challengeID, userID uint, text, audioURL string) (*domain.ChallengeParticipant, error) {
	text = trimSpace(text)
	audioURL = trimSpace(audioURL)
	if text == "" && audioURL == "" {
		return nil, domain.ErrChallengeNoSubmission
	}
	ch, err := uc.advance(ctx, challengeID)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeActive {
		return nil, domain.ErrChallengePhase
	}
	if ch.SubmissionDeadline != nil && uc.now().After(*ch.SubmissionDeadline) {
		return nil, domain.ErrChallengeDeadline
	}
	p, err := uc.challenges.ParticipantForUser(ctx, challengeID, userID)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.ErrChallengeNotParticipant
		}
		return nil, err
	}
	now := uc.now()
	p.SubmissionText = text
	p.SubmissionAudioURL = audioURL
	p.SubmittedAt = &now
	p.Status = domain.ChallengeSubmitted
	if err := uc.challenges.UpdateParticipant(ctx, p); err != nil {
		return nil, err
	}
	return p, nil
}

// Vote ثبت رأی در مرحلهٔ داوری. اساتید (role=teacher) به‌عنوان داور ثبت می‌شوند.
func (uc *ChallengeUsecase) Vote(ctx context.Context, challengeID, participantID, voterID uint, isJudge bool) error {
	ch, err := uc.advance(ctx, challengeID)
	if err != nil {
		return err
	}
	if ch.Status != domain.ChallengeJudging {
		return domain.ErrChallengePhase
	}
	if ch.VotingDeadline != nil && uc.now().After(*ch.VotingDeadline) {
		return domain.ErrChallengeDeadline
	}
	p, err := uc.challenges.ParticipantByID(ctx, challengeID, participantID)
	if err != nil {
		return err
	}
	if p.UserID == voterID {
		return domain.ErrChallengeSelfVote
	}
	return uc.challenges.AddVote(ctx, &domain.ChallengeVote{
		ChallengeID:   challengeID,
		ParticipantID: participantID,
		VoterID:       voterID,
		IsJudge:       isJudge,
	})
}

// RankRow یک سطر جدول نتایج و کارنامه.
type RankRow struct {
	Rank          uint    `json:"rank"`
	ParticipantID uint    `json:"participant_id"`
	UserID        uint    `json:"user_id"`
	Name          string  `json:"name"`
	AvatarURL     string  `json:"avatar_url"`
	AudienceVotes int     `json:"audience_votes"`
	JudgeVotes    int     `json:"judge_votes"`
	AdminScore    int     `json:"admin_score"`
	AudienceScore float64 `json:"audience_score"`
	JudgeScore    float64 `json:"judge_score"`
	FinalScore    float64 `json:"final_score"`
	PointsBonus   int     `json:"points_bonus"`
	IsMe          bool    `json:"is_me,omitempty"`
}

// ChallengeResults نتایج اعلام‌شده: رتبه‌بندی کامل + کارنامهٔ کاربر جاری.
type ChallengeResults struct {
	Challenge domain.Challenge `json:"challenge"`
	Ranking   []RankRow        `json:"ranking"`
	Me        *RankRow         `json:"me,omitempty"`
	Points    *PointSnapshot   `json:"points,omitempty"`
}

// PointSnapshot موجودی و آخرین تغییرات امتیاز اینستاقرآن کاربر.
type PointSnapshot struct {
	Balance int                  `json:"balance"`
	Ledger  []domain.PointLedger `json:"ledger"`
}

// Results کارنامهٔ نهایی — برای همهٔ شرکت‌کنندگان رتبهٔ خودشان نمایش داده می‌شود.
func (uc *ChallengeUsecase) Results(ctx context.Context, challengeID, userID uint) (*ChallengeResults, error) {
	ch, err := uc.challenges.ByID(ctx, challengeID)
	if err != nil {
		return nil, err
	}
	if ch.Status != domain.ChallengeFinished {
		return nil, domain.ErrChallengePhase
	}
	participants, err := uc.challenges.Participants(ctx, challengeID)
	if err != nil {
		return nil, err
	}
	sort.SliceStable(participants, func(i, j int) bool {
		if participants[i].Rank != participants[j].Rank {
			return participants[i].Rank < participants[j].Rank
		}
		return participants[i].ID < participants[j].ID
	})
	results := &ChallengeResults{Challenge: *ch}
	for i := range participants {
		p := &participants[i]
		row := RankRow{
			Rank:          p.Rank,
			ParticipantID: p.ID,
			UserID:        p.UserID,
			AudienceVotes: p.AudienceVotes,
			JudgeVotes:    p.JudgeVotes,
			AdminScore:    p.AdminScore,
			AudienceScore: p.AudienceScore,
			JudgeScore:    p.JudgeScore,
			FinalScore:    p.FinalScore,
			PointsBonus:   p.PointsBonus,
		}
		if p.User != nil {
			row.Name = p.User.Name
			row.AvatarURL = p.User.AvatarURL
		}
		if userID > 0 && p.UserID == userID {
			row.IsMe = true
			me := row
			results.Me = &me
		}
		results.Ranking = append(results.Ranking, row)
	}
	if userID > 0 {
		balance, _ := uc.points.Balance(ctx, userID)
		ledger, _ := uc.points.Ledger(ctx, userID, 20, 0)
		results.Points = &PointSnapshot{Balance: balance, Ledger: ledger}
	}
	return results, nil
}

// MyPoints امتیاز اینستاقرآن کاربر جاری.
func (uc *ChallengeUsecase) MyPoints(ctx context.Context, userID uint) (*PointSnapshot, error) {
	balance, err := uc.points.Balance(ctx, userID)
	if err != nil {
		return nil, err
	}
	ledger, err := uc.points.Ledger(ctx, userID, 50, 0)
	if err != nil {
		return nil, err
	}
	return &PointSnapshot{Balance: balance, Ledger: ledger}, nil
}

// notifyParticipants اعلان به همهٔ شرکت‌کنندگان چالش.
func (uc *ChallengeUsecase) notifyParticipants(ctx context.Context, challengeID uint, title, body string) {
	if uc.notifs == nil {
		return
	}
	participants, err := uc.challenges.Participants(ctx, challengeID)
	if err != nil {
		return
	}
	for _, p := range participants {
		_ = uc.notifs.Create(ctx, &domain.Notification{UserID: p.UserID, Title: title, Body: body})
	}
}

// ── ابزارهای کوچک قالب‌بندی فارسی ──
