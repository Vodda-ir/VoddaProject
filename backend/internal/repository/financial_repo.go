package repository

import (
	"gorm.io/gorm"

	"vodda/backend/internal/domain"
)

type financialRepo struct{ db *gorm.DB }

// NewFinancialRepository builds the transaction boundary for wallet and session flows.
func NewFinancialRepository(db *gorm.DB) domain.FinancialRepository {
	return &financialRepo{db: db}
}

// sessionEndOverlapExpr returns the dialect-aware overlap predicate for a
// session window: existing rows whose [scheduled_at, scheduled_at+duration)
// intersects [start, end).
func (r *financialRepo) sessionEndOverlapExpr() string {
	if r.db != nil && r.db.Dialector.Name() == "sqlite" {
		return "scheduled_at < ? AND datetime(scheduled_at, '+' || duration || ' minutes') > ?"
	}
	return "scheduled_at < ? AND TIMESTAMPADD(MINUTE, duration, scheduled_at) > ?"
}
