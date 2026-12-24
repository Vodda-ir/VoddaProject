package repository

import (
	"context"
	"errors"
	"vodda/backend/internal/domain"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func (r *financialRepo) ChargeWallet(ctx context.Context, userID uint, amount int64, title string) error {
	if amount <= 0 {
		return domain.ErrValidation
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var user domain.User
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&user, userID).Error; err != nil {
			return recordError(err)
		}
		if !user.Active {
			return domain.ErrForbidden
		}
		if err := tx.Model(&domain.User{}).Where("id = ?", userID).
			UpdateColumn("wallet", gorm.Expr("wallet + ?", amount)).Error; err != nil {
			return err
		}
		return tx.Create(&domain.Transaction{
			UserID: userID,
			Type:   domain.TxCharge,
			Title:  title,
			Amount: amount,
		}).Error
	})
}

// AdminAdjustWallet moves a signed amount in one transaction: the balance is
// updated under a row lock and a signed ledger row is written. Negative final
// balances are rejected so adjustments can never bankrupt a wallet.
func (r *financialRepo) AdminAdjustWallet(ctx context.Context, userID uint, amount int64, title string) error {
	if amount == 0 {
		return domain.ErrValidation
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var user domain.User
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&user, userID).Error; err != nil {
			return recordError(err)
		}
		if user.Wallet+amount < 0 {
			return domain.ErrInsufficient
		}
		if err := tx.Model(&domain.User{}).Where("id = ?", userID).
			UpdateColumn("wallet", gorm.Expr("wallet + ?", amount)).Error; err != nil {
			return err
		}
		return tx.Create(&domain.Transaction{
			UserID: userID,
			Type:   domain.TxAdjust,
			Title:  title,
			Amount: amount,
		}).Error
	})
}

func (r *financialRepo) CreateFundedWithdrawal(ctx context.Context, withdrawal *domain.Withdrawal) error {
	if withdrawal.Amount <= 0 {
		return domain.ErrValidation
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var user domain.User
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&user, withdrawal.UserID).Error; err != nil {
			return recordError(err)
		}
		if !user.Active {
			return domain.ErrForbidden
		}
		if user.Wallet < withdrawal.Amount {
			return domain.ErrInsufficient
		}

		withdrawal.ID = 0
		withdrawal.Status = domain.WithdrawalPending
		if err := tx.Create(withdrawal).Error; err != nil {
			return err
		}
		result := tx.Model(&domain.User{}).
			Where("id = ? AND wallet >= ?", user.ID, withdrawal.Amount).
			UpdateColumn("wallet", gorm.Expr("wallet - ?", withdrawal.Amount))
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return domain.ErrInsufficient
		}
		return tx.Create(&domain.Transaction{
			UserID: user.ID,
			Type:   domain.TxWithdrawal,
			Title:  "درخواست برداشت وجه",
			Amount: -withdrawal.Amount,
			RefID:  withdrawal.ID,
		}).Error
	})
}

func (r *financialRepo) ProcessWithdrawal(ctx context.Context, withdrawal *domain.Withdrawal, paid bool) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var locked domain.Withdrawal
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, withdrawal.ID).Error; err != nil {
			return recordError(err)
		}
		if locked.Status != domain.WithdrawalPending {
			return domain.ErrConflict
		}

		if paid {
			locked.Status = domain.WithdrawalPaid
			if err := tx.Model(&domain.Withdrawal{}).Where("id = ? AND status = ?", locked.ID, domain.WithdrawalPending).
				Update("status", locked.Status).Error; err != nil {
				return err
			}
			*withdrawal = locked
			return nil
		}

		locked.Status = domain.WithdrawalRejected
		if err := tx.Model(&domain.Withdrawal{}).Where("id = ? AND status = ?", locked.ID, domain.WithdrawalPending).
			Update("status", locked.Status).Error; err != nil {
			return err
		}
		if err := tx.Model(&domain.User{}).Where("id = ?", locked.UserID).
			UpdateColumn("wallet", gorm.Expr("wallet + ?", locked.Amount)).Error; err != nil {
			return err
		}
		if err := tx.Create(&domain.Transaction{
			UserID: locked.UserID,
			Type:   domain.TxCharge,
			Title:  "بازگشت وجه برداشت",
			Amount: locked.Amount,
			RefID:  locked.ID,
		}).Error; err != nil {
			return err
		}
		*withdrawal = locked
		return nil
	})
}

func sessionStatusAllowed(status domain.SessionStatus, allowed []domain.SessionStatus) bool {
	for _, candidate := range allowed {
		if status == candidate {
			return true
		}
	}
	return false
}

func recordError(err error) error {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return domain.ErrNotFound
	}
	return err
}
