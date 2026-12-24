package repository

import (
	"context"
	"time"
	"vodda/backend/internal/domain"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func (r *financialRepo) CreateFundedSession(ctx context.Context, session *domain.Session) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var teacher domain.Teacher
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&teacher, session.TeacherID).Error; err != nil {
			return recordError(err)
		}
		if teacher.Status != domain.TeacherApproved || !teacher.Verified || !teacher.Available || teacher.UserID == session.LearnerID {
			return domain.ErrTeacherNotReady
		}

		var teacherUser domain.User
		if err := tx.Select("id", "active").First(&teacherUser, teacher.UserID).Error; err != nil {
			return recordError(err)
		}
		if !teacherUser.Active {
			return domain.ErrTeacherNotReady
		}

		var service domain.Service
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&service, session.ServiceID).Error; err != nil {
			return recordError(err)
		}
		if service.TeacherID != teacher.ID || !service.Active || service.Price < 0 || service.Duration <= 0 || service.Duration > 240 {
			return domain.ErrValidation
		}

		var learner domain.User
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&learner, session.LearnerID).Error; err != nil {
			return recordError(err)
		}
		if !learner.Active {
			return domain.ErrForbidden
		}
		if learner.Wallet < service.Price {
			return domain.ErrInsufficient
		}

		end := session.ScheduledAt.Add(time.Duration(service.Duration) * time.Minute)
		var overlaps int64
		if err := tx.Model(&domain.Session{}).
			Where("status IN ?", []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed}).
			Where("(teacher_id = ? OR learner_id = ?)", teacher.ID, session.LearnerID).
			Where(r.sessionEndOverlapExpr(), end, session.ScheduledAt).
			Count(&overlaps).Error; err != nil {
			return err
		}
		if overlaps > 0 {
			return domain.ErrConflict
		}

		session.ID = 0
		session.TeacherID = teacher.ID
		session.ServiceID = service.ID
		session.Title = service.Title
		session.Duration = service.Duration
		session.Price = service.Price
		session.Status = domain.SessionPending
		if err := tx.Create(session).Error; err != nil {
			return err
		}

		result := tx.Model(&domain.User{}).
			Where("id = ? AND active = ? AND wallet >= ?", learner.ID, true, service.Price).
			UpdateColumn("wallet", gorm.Expr("wallet - ?", service.Price))
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return domain.ErrInsufficient
		}

		return tx.Create(&domain.Transaction{
			UserID: learner.ID,
			Type:   domain.TxSession,
			Title:  "رزرو جلسه: " + service.Title,
			Amount: -service.Price,
			RefID:  session.ID,
		}).Error
	})
}

// CreateFreeSession books a zero-price service (خدمات رایگان) atomically:
// same teacher/service/overlap guards as funded bookings, but no wallet debit
// and no ledger rows — nothing financial happens.
func (r *financialRepo) CreateFreeSession(ctx context.Context, session *domain.Session) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var teacher domain.Teacher
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&teacher, session.TeacherID).Error; err != nil {
			return recordError(err)
		}
		if teacher.Status != domain.TeacherApproved || !teacher.Verified || !teacher.Available || teacher.UserID == session.LearnerID {
			return domain.ErrTeacherNotReady
		}

		var teacherUser domain.User
		if err := tx.Select("id", "active").First(&teacherUser, teacher.UserID).Error; err != nil {
			return recordError(err)
		}
		if !teacherUser.Active {
			return domain.ErrTeacherNotReady
		}

		var service domain.Service
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&service, session.ServiceID).Error; err != nil {
			return recordError(err)
		}
		if service.TeacherID != teacher.ID || !service.Active || service.Price != 0 || service.Duration <= 0 || service.Duration > 240 {
			return domain.ErrValidation
		}

		var learner domain.User
		if err := tx.Select("id", "active").First(&learner, session.LearnerID).Error; err != nil {
			return recordError(err)
		}
		if !learner.Active {
			return domain.ErrForbidden
		}

		end := session.ScheduledAt.Add(time.Duration(service.Duration) * time.Minute)
		var overlaps int64
		if err := tx.Model(&domain.Session{}).
			Where("status IN ?", []domain.SessionStatus{domain.SessionPending, domain.SessionConfirmed}).
			Where("(teacher_id = ? OR learner_id = ?)", teacher.ID, session.LearnerID).
			Where(r.sessionEndOverlapExpr(), end, session.ScheduledAt).
			Count(&overlaps).Error; err != nil {
			return err
		}
		if overlaps > 0 {
			return domain.ErrConflict
		}

		session.ID = 0
		session.TeacherID = teacher.ID
		session.ServiceID = service.ID
		session.Title = service.Title
		session.Duration = service.Duration
		session.Price = service.Price
		session.Status = domain.SessionPending
		return tx.Create(session).Error
	})
}
