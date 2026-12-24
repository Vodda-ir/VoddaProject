package usecase

import (
	"context"
	"vodda/backend/internal/domain"
)

// CreateReport ثبت گزارش تخلف یک اثر توسط کاربر. دلیل باید از فهرست مجاز باشد،
// گزارشِ خودِ اثر ممنوع است و برای هر گزارش‌دهنده فقط یک گزارشِ در انتظار بررسی
// روی هر اثر می‌ماند (دفع گزارش تکراری) تا صف مدیریت شلوغ نشود.
func (uc *ChallengeUsecase) CreateReport(ctx context.Context, challengeID, participantID, reporterID uint, reason, note string) (*domain.ContentReport, error) {
	reason = trimSpace(reason)
	note = capRunes(trimSpace(note), 300)
	if !domain.ValidReportReason(reason) {
		return nil, domain.ErrChallengeReportReason
	}
	p, err := uc.challenges.ParticipantByID(ctx, challengeID, participantID)
	if err != nil {
		return nil, err
	}
	if p.UserID == reporterID {
		return nil, domain.ErrChallengeReportSelf
	}
	if _, dupErr := uc.challenges.PendingReportFor(ctx, reporterID, participantID); dupErr == nil {
		return nil, domain.ErrChallengeReportDuplicate
	}
	report := &domain.ContentReport{
		ChallengeID:   challengeID,
		ParticipantID: participantID,
		ReporterID:    reporterID,
		Reason:        reason,
		Note:          note,
		Status:        domain.ReportStatusPending,
	}
	if err := uc.challenges.CreateReport(ctx, report); err != nil {
		return nil, err
	}
	return report, nil
}

// ListReports فهرست گزارش‌های تخلف برای پنل مدیریت؛ با پالایش وضعیت اختیاری
// (pending/resolved/dismissed) و صفحه‌بندی limit/offset.
func (uc *ChallengeUsecase) ListReports(ctx context.Context, status string, limit, offset int) ([]AdminContentReportRow, int64, error) {
	if status != "" && !domain.ValidReportStatus(status) {
		return nil, 0, domain.ErrValidation
	}
	reports, total, err := uc.challenges.ListReports(ctx, status, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	rows := make([]AdminContentReportRow, 0, len(reports))
	for i := range reports {
		r := &reports[i]
		row := AdminContentReportRow{ContentReport: *r}
		if ch, cerr := uc.challenges.ByID(ctx, r.ChallengeID); cerr == nil {
			row.ChallengeTitle = ch.Title
		}
		if p, perr := uc.challenges.ParticipantByID(ctx, r.ChallengeID, r.ParticipantID); perr == nil {
			row.ParticipantUserID = p.UserID
			if p.User != nil {
				row.ParticipantName = p.User.Name
			}
		}
		rows = append(rows, row)
	}
	return rows, total, nil
}

// ResolveReport رسیدگی به گزارش تخلف توسط مدیر ادمین: تعیین وضعیت نهایی
// (resolved یا dismissed) و یادداشت مدیر. با action=hide اثرِ گزارش‌شده
// دستوری به «فقط داوران» منتقل می‌شود تا محتوای متخلف از نمایشگاه خارج شود.
func (uc *ChallengeUsecase) ResolveReport(ctx context.Context, reportID uint, status, adminNote, action string) (*domain.ContentReport, error) {
	if status != domain.ReportStatusResolved && status != domain.ReportStatusDismissed {
		return nil, domain.ErrValidation
	}
	if action != "" && action != "hide" {
		return nil, domain.ErrValidation
	}
	adminNote = capRunes(trimSpace(adminNote), 300)
	report, err := uc.challenges.ReportByID(ctx, reportID)
	if err != nil {
		return nil, err
	}
	report.Status = status
	report.AdminNote = adminNote
	if err := uc.challenges.UpdateReport(ctx, report); err != nil {
		return nil, err
	}
	if action == "hide" {
		p, perr := uc.challenges.ParticipantByID(ctx, report.ChallengeID, report.ParticipantID)
		if perr != nil {
			return nil, perr
		}
		p.Visibility = domain.SubmissionVisibilityJudgesOnly
		if uerr := uc.challenges.UpdateParticipant(ctx, p); uerr != nil {
			return nil, uerr
		}
	}
	return report, nil
}
