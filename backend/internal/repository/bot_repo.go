package repository

import (
        "context"
        "errors"
        "strings"
        "time"

        "gorm.io/gorm"

        "vodda/backend/internal/domain"
)

// botRepo implements domain.BotLinkRepository on GORM.
type botRepo struct{ db *gorm.DB }

// isUniqueViolation reports whether the error is a unique-index violation
// (MySQL error 1061/1062 family via gorm's translated ErrDuplicatedKey or
// the raw driver message).
func isUniqueViolation(err error) bool {
        return errors.Is(err, gorm.ErrDuplicatedKey) ||
                (err != nil && strings.Contains(strings.ToLower(err.Error()), "unique"))
}

// NewBotRepository builds a domain.BotLinkRepository.
func NewBotRepository(db *gorm.DB) domain.BotLinkRepository { return &botRepo{db: db} }

func (r *botRepo) ActiveByChat(ctx context.Context, provider, chatID string) (*domain.BotLink, error) {
        var link domain.BotLink
        err := r.db.WithContext(ctx).
                Where("provider = ? AND chat_id = ? AND status = ?", provider, chatID, domain.BotLinkStatusActive).
                First(&link).Error
        if errors.Is(err, gorm.ErrRecordNotFound) {
                return nil, domain.ErrNotFound
        }
        if err != nil {
                return nil, err
        }
        return &link, nil
}

func (r *botRepo) ActiveByUser(ctx context.Context, userID uint, provider string) (*domain.BotLink, error) {
        var link domain.BotLink
        err := r.db.WithContext(ctx).
                Where("user_id = ? AND provider = ? AND status = ?", userID, provider, domain.BotLinkStatusActive).
                Order("id desc").
                First(&link).Error
        if errors.Is(err, gorm.ErrRecordNotFound) {
                return nil, domain.ErrNotFound
        }
        if err != nil {
                return nil, err
        }
        return &link, nil
}

func (r *botRepo) ActiveByPhone(ctx context.Context, phone, provider string) ([]*domain.BotLink, error) {
        var links []*domain.BotLink
        err := r.db.WithContext(ctx).
                Where("phone = ? AND provider = ? AND status = ?", phone, provider, domain.BotLinkStatusActive).
                Find(&links).Error
        return links, err
}

// UpsertLink attaches a chat to an account. Semantics:
//   - chat already active on the same user → refresh phone/linked_at.
//   - chat active on another user → revoke that row, attach to the new user
//     (a chat always follows its latest owner).
//   - user had an older active link on this provider → revoke it (one chat
//     per user per provider keeps reminders unambiguous).
func (r *botRepo) UpsertLink(ctx context.Context, link *domain.BotLink) error {
        return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
                now := time.Now().UTC()

                var conflicts []*domain.BotLink
                if err := tx.WithContext(ctx).
                        Where("provider = ? AND chat_id = ? AND status = ? AND user_id <> ?",
                                link.Provider, link.ChatID, domain.BotLinkStatusActive, link.UserID).
                        Find(&conflicts).Error; err != nil {
                        return err
                }
                // Same user re-linking a chat that has an active row: update it.
                var existing domain.BotLink
                err := tx.WithContext(ctx).
                        Where("provider = ? AND chat_id = ? AND status = ? AND user_id = ?",
                                link.Provider, link.ChatID, domain.BotLinkStatusActive, link.UserID).
                        First(&existing).Error
                switch {
                case err == nil:
                        existing.Phone = link.Phone
                        existing.LinkedAt = now
                        return tx.WithContext(ctx).Model(&existing).
                                Updates(map[string]any{"phone": existing.Phone, "linked_at": existing.LinkedAt}).Error
                case !errors.Is(err, gorm.ErrRecordNotFound):
                        return err
                }

                // One active chat per user per provider: revoke the previous one.
                if err := tx.WithContext(ctx).
                        Model(&domain.BotLink{}).
                        Where("user_id = ? AND provider = ? AND status = ?",
                                link.UserID, link.Provider, domain.BotLinkStatusActive).
                        Updates(map[string]any{"status": domain.BotLinkStatusRevoked, "revoked_at": now}).Error; err != nil {
                        return err
                }
                for _, c := range conflicts {
                        if err := tx.WithContext(ctx).Model(c).
                                Updates(map[string]any{"status": domain.BotLinkStatusRevoked, "revoked_at": now}).Error; err != nil {
                                return err
                        }
                }

                link.Status = domain.BotLinkStatusActive
                link.LinkedAt = now
                link.RevokedAt = nil
                return tx.WithContext(ctx).Create(link).Error
        })
}

func (r *botRepo) RevokeChat(ctx context.Context, provider, chatID string) error {
        return r.db.WithContext(ctx).Model(&domain.BotLink{}).
                Where("provider = ? AND chat_id = ? AND status = ?", provider, chatID, domain.BotLinkStatusActive).
                Updates(map[string]any{"status": domain.BotLinkStatusRevoked, "revoked_at": time.Now().UTC()}).Error
}

func (r *botRepo) RevokeUser(ctx context.Context, userID uint, provider string) error {
        return r.db.WithContext(ctx).Model(&domain.BotLink{}).
                Where("user_id = ? AND provider = ? AND status = ?", userID, provider, domain.BotLinkStatusActive).
                Updates(map[string]any{"status": domain.BotLinkStatusRevoked, "revoked_at": time.Now().UTC()}).Error
}

func (r *botRepo) ActiveLinks(ctx context.Context, provider string, limit int) ([]*domain.BotLink, error) {
        if limit <= 0 || limit > 5000 {
                limit = 2000
        }
        var links []*domain.BotLink
        err := r.db.WithContext(ctx).
                Where("provider = ? AND status = ?", provider, domain.BotLinkStatusActive).
                Order("id asc").Limit(limit).Find(&links).Error
        return links, err
}

func (r *botRepo) UpdatePrefs(ctx context.Context, linkID uint, prefsJSON string) error {
        return r.db.WithContext(ctx).Model(&domain.BotLink{}).
                Where("id = ?", linkID).
                Update("prefs", prefsJSON).Error
}

func (r *botRepo) Enqueue(ctx context.Context, msg *domain.BotOutbox) error {
        if msg.Status == "" {
                msg.Status = domain.BotOutboxPending
        }
        if msg.CreatedAt.IsZero() {
                msg.CreatedAt = time.Now().UTC()
        }
        err := r.db.WithContext(ctx).Create(msg).Error
        if err != nil && isUniqueViolation(err) {
                return domain.ErrDuplicate
        }
        return err
}

func (r *botRepo) Pending(ctx context.Context, provider string, cursor uint, limit int) ([]*domain.BotOutbox, error) {
        if limit <= 0 || limit > 200 {
                limit = 50
        }
        var msgs []*domain.BotOutbox
        err := r.db.WithContext(ctx).
                Where("provider = ? AND status = ? AND id > ?", provider, domain.BotOutboxPending, cursor).
                Order("id asc").Limit(limit).Find(&msgs).Error
        return msgs, err
}

func (r *botRepo) LatestID(ctx context.Context, provider string) (uint, error) {
        var row struct{ Max uint }
        err := r.db.WithContext(ctx).
                Model(&domain.BotOutbox{}).
                Select("COALESCE(MAX(id), 0) AS max").
                Where("provider = ?", provider).
                Scan(&row).Error
        return row.Max, err
}

func (r *botRepo) MarkSettled(ctx context.Context, ids []uint, status string) error {
        if len(ids) == 0 {
                return nil
        }
        now := time.Now().UTC()
        return r.db.WithContext(ctx).Model(&domain.BotOutbox{}).
                Where("id IN ?", ids).
                Updates(map[string]any{"status": status, "sent_at": now}).Error
}
