package repository

// notification_bot.go — دکوراتور NotificationRepository که هر اعلان درون‌اپ
// را هم‌زمان به‌صورت کارت ساخت‌یافته به صف بله (BotOutbox) می‌فرستد.
// این لایهٔ تنها نقطهٔ اتصال همهٔ گزارش‌های پلتفرم (جلسات، مالی، تسویه،
// فراخوان، پشتیبانی، چالش، مراسم، مدیریت) به پیام‌رسان است — بدون تغییر
// در هیچ usecase. خطاها هرگز جریان اصلی را نمی‌شکنند (best-effort).

import (
	"context"
	"encoding/json"
	"log"

	"vodda/backend/internal/domain"
)

type botFanoutNotifications struct {
	base  domain.NotificationRepository
	links domain.BotLinkRepository
}

// NewBotFanoutNotifications wraps a NotificationRepository and mirrors every
// created notification to the Bale outbox of the recipient (if linked).
func NewBotFanoutNotifications(
	base domain.NotificationRepository,
	links domain.BotLinkRepository,
) domain.NotificationRepository {
	return &botFanoutNotifications{base: base, links: links}
}

func (w *botFanoutNotifications) Create(ctx context.Context, n *domain.Notification) error {
	if err := w.base.Create(ctx, n); err != nil {
		return err
	}
	w.fanout(ctx, n)
	return nil
}

func (w *botFanoutNotifications) ForUser(ctx context.Context, userID uint, limit int) ([]domain.Notification, error) {
	return w.base.ForUser(ctx, userID, limit)
}

func (w *botFanoutNotifications) MarkRead(ctx context.Context, userID, id uint) error {
	return w.base.MarkRead(ctx, userID, id)
}

func (w *botFanoutNotifications) fanout(ctx context.Context, n *domain.Notification) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("bot fanout panic: %v", r)
		}
	}()
	if n == nil || n.UserID == 0 {
		return
	}
	link, err := w.links.ActiveByUser(ctx, n.UserID, domain.BotProviderBale)
	if err != nil || link == nil {
		return
	}
	d := &domain.BotCardData{
		Title: n.Title,
		Icon:  "notif",
		Rows:  [][]string{{"📝 ", n.Body}},
		Buttons: []domain.BotButton{
			{Label: "🔔 اعلان‌ها", Section: "notifs"},
			{Label: "🏠 منوی اصلی", Callback: "menu"},
		},
	}
	raw, _ := json.Marshal(d)
	msg := &domain.BotOutbox{
		Provider: domain.BotProviderBale,
		ChatID:   link.ChatID,
		Kind:     domain.BotKindNotification,
		Text:     n.Title + "\n" + n.Body,
		Data:     string(raw),
	}
	if err := w.links.Enqueue(ctx, msg); err != nil && err != domain.ErrDuplicate {
		log.Printf("bot fanout enqueue: %v", err)
	}
}
