package repository

import (
	"context"
	"vodda/backend/internal/domain"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func (r *financialRepo) CancelAndRefundSession(ctx context.Context, session *domain.Session, allowed []domain.SessionStatus, reason string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var locked domain.Session
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, session.ID).Error; err != nil {
			return recordError(err)
		}
		if !sessionStatusAllowed(locked.Status, allowed) {
			return domain.ErrConflict
		}

		locked.Status = domain.SessionCanceled
		locked.RejectNote = reason
		if err := tx.Model(&domain.Session{}).Where("id = ?", locked.ID).Updates(map[string]any{
			"status":      locked.Status,
			"reject_note": locked.RejectNote,
		}).Error; err != nil {
			return err
		}
		// جلسات رایگان: پولی در کار نیست — بدون برگشت وجه و بدون ردیف تراکنش صفر
		if locked.Price > 0 {
			if err := tx.Model(&domain.User{}).Where("id = ?", locked.LearnerID).
				UpdateColumn("wallet", gorm.Expr("wallet + ?", locked.Price)).Error; err != nil {
				return err
			}
			if err := tx.Create(&domain.Transaction{
				UserID: locked.LearnerID,
				Type:   domain.TxCharge,
				Title:  "بازگشت وجه جلسه: " + locked.Title,
				Amount: locked.Price,
				RefID:  locked.ID,
			}).Error; err != nil {
				return err
			}
		}
		*session = locked
		return nil
	})
}

// CancelSessionSplitRefund cancels an active session and splits its price
// between the learner refund, the teacher reserved-slot share and the platform
// commission in one transaction (بند ۱۰ — سیاست لغو پله‌ای). teacherShare must
// already be net of commission; the teacher ledger still records the gross
// share plus the negative commission row so سود و کارمزد همیشه قابل حسابرسی است.
func (r *financialRepo) CancelSessionSplitRefund(ctx context.Context, session *domain.Session, allowed []domain.SessionStatus, learnerRefund, teacherShare, commission int64, reason string) error {
	if learnerRefund < 0 || teacherShare < 0 || commission < 0 || learnerRefund+teacherShare+commission != session.Price {
		return domain.ErrValidation
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var locked domain.Session
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, session.ID).Error; err != nil {
			return recordError(err)
		}
		if !sessionStatusAllowed(locked.Status, allowed) {
			return domain.ErrConflict
		}

		locked.Status = domain.SessionCanceled
		locked.RejectNote = reason
		if err := tx.Model(&domain.Session{}).Where("id = ?", locked.ID).Updates(map[string]any{
			"status":      locked.Status,
			"reject_note": locked.RejectNote,
		}).Error; err != nil {
			return err
		}
		// جلسات رایگان: پولی در کار نیست — فقط لغو.
		if locked.Price > 0 {
			if learnerRefund > 0 {
				if err := tx.Model(&domain.User{}).Where("id = ?", locked.LearnerID).
					UpdateColumn("wallet", gorm.Expr("wallet + ?", learnerRefund)).Error; err != nil {
					return err
				}
				if err := tx.Create(&domain.Transaction{
					UserID: locked.LearnerID,
					Type:   domain.TxCharge,
					Title:  "بازگشت بخشی از وجه جلسه: " + locked.Title,
					Amount: learnerRefund,
					RefID:  locked.ID,
				}).Error; err != nil {
					return err
				}
			}
			var teacherRow struct {
				UserID uint
			}
			if err := tx.Model(&domain.Teacher{}).Where("id = ?", locked.TeacherID).
				Select("user_id").Take(&teacherRow).Error; err != nil {
				return err
			}
			teacherUserID := teacherRow.UserID
			if teacherShare > 0 {
				if err := tx.Model(&domain.User{}).Where("id = ?", teacherUserID).
					UpdateColumn("wallet", gorm.Expr("wallet + ?", teacherShare)).Error; err != nil {
					return err
				}
				if err := tx.Create(&domain.Transaction{
					UserID: teacherUserID,
					Type:   domain.TxEarning,
					Title:  "سهم جلسهٔ لغوشده (رزرو وقت): " + locked.Title,
					Amount: teacherShare + commission,
					RefID:  locked.ID,
				}).Error; err != nil {
					return err
				}
			}
			if commission > 0 && teacherShare > 0 {
				if err := tx.Create(&domain.Transaction{
					UserID: teacherUserID,
					Type:   domain.TxCommission,
					Title:  "کارمزد پلتفرم",
					Amount: -commission,
					RefID:  locked.ID,
				}).Error; err != nil {
					return err
				}
			}
		}
		*session = locked
		return nil
	})
}

func (r *financialRepo) CompleteAndSettleSession(ctx context.Context, session *domain.Session, teacherUserID uint, earning, commission int64) error {
	if earning < 0 || commission < 0 || earning+commission != session.Price {
		return domain.ErrValidation
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var locked domain.Session
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, session.ID).Error; err != nil {
			return recordError(err)
		}
		if locked.Status != domain.SessionConfirmed {
			return domain.ErrConflict
		}
		if earning+commission != locked.Price {
			return domain.ErrConflict
		}

		var teacher domain.Teacher
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&teacher, locked.TeacherID).Error; err != nil {
			return recordError(err)
		}
		if teacher.UserID != teacherUserID {
			return domain.ErrForbidden
		}

		locked.Status = domain.SessionDone
		if err := tx.Model(&domain.Session{}).Where("id = ? AND status = ?", locked.ID, domain.SessionConfirmed).
			Update("status", domain.SessionDone).Error; err != nil {
			return err
		}
		// جلسات رایگان: درآمدی نیست — فقط وضعیت جلسه و شمارندهٔ جلسات به‌روز می‌شود
		if locked.Price > 0 {
			if err := tx.Model(&domain.User{}).Where("id = ?", teacherUserID).
				UpdateColumn("wallet", gorm.Expr("wallet + ?", earning)).Error; err != nil {
				return err
			}
			if err := tx.Create(&domain.Transaction{
				UserID: teacherUserID,
				Type:   domain.TxEarning,
				Title:  "درآمد ناخالص جلسه: " + locked.Title,
				Amount: locked.Price,
				RefID:  locked.ID,
			}).Error; err != nil {
				return err
			}
		}
		if commission > 0 {
			if err := tx.Create(&domain.Transaction{
				UserID: teacherUserID,
				Type:   domain.TxCommission,
				Title:  "کارمزد پلتفرم",
				Amount: -commission,
				RefID:  locked.ID,
			}).Error; err != nil {
				return err
			}
		}
		if err := tx.Model(&domain.Teacher{}).Where("id = ?", teacher.ID).
			UpdateColumn("sessions", gorm.Expr("sessions + 1")).Error; err != nil {
			return err
		}
		*session = locked
		return nil
	})
}
